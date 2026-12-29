import type { Pool } from 'pg';
import {
  PHASE2_TABLES, PHASE3_TABLES, PHASE4_TABLES, PHASE2_POLICIES, PHASE3_POLICIES, PHASE4_POLICIES, PLATFORM_TABLES, PLAN_TABLES, PLATFORM_UPDATES, ADMIN_PRIVILEGES,
} from './identity-readiness-manifest.js';

/** A trusted caller explicitly chooses its intended migrated stage; absent rows
 * cannot downgrade the inventory to an earlier stage. P2 is the current
 * supported identity runtime; WF01 and P4 are explicitly requested by drills. */
export type IdentityReadinessStage = 'PHASE2' | 'PHASE3_WF01' | 'PHASE4' | 'PRIVATE_GYM';
export type IdentityReadinessResult = Readonly<{stage: IdentityReadinessStage; ok: boolean; issues: readonly string[]}>;

const PLATFORM_ROLES=['app_platform_writer','app_platform_svc'];
const BASE_ROLES = ['app_admin','app_runtime','app_worker','app_backup','app_restore','app_platform_admin','app_migrator'];
const RESOLVERS = ['app_auth_throttle','app_alias_writer','app_member_resolver','app_workforce_resolver','app_platform_resolver','app_discovery_resolver'];
type RoleRow = {name:string; login:boolean; superuser:boolean; bypassRls:boolean; createRole:boolean; createDb:boolean; replication:boolean; schemaCreate:boolean; databaseCreate:boolean};
type TableRow = {name:string; owner:string; rls:boolean; force:boolean};
type PolicyRow = {key:string; command:string; roles:string[]; permissive:boolean};
type MembershipRow = {role:string; member:string; admin:boolean; inherit:boolean; set:boolean};
type Inventory = {platformPrivileges?:string[]; generation:number[]; roles:RoleRow[]; tables:TableRow[]; policies:PolicyRow[]; memberships:MembershipRow[]};

function membership(role:string, member:string, inherit:boolean):MembershipRow {
  return {role,member,inherit,admin:false,set:true};
}
const onboardingMigrationMembership = membership('app_onboarding_writer','app_migrator',false);

export function expectedIdentityInventory(stage:IdentityReadinessStage):Inventory {
  if(stage !== 'PHASE2' && stage !== 'PHASE3_WF01' && stage !== 'PHASE4' && stage !== 'PRIVATE_GYM')throw Error('Invalid expected identity stage');
  const wf01=stage!=='PHASE2';
  const platform=stage==='PHASE4'||stage==='PRIVATE_GYM';
  const allRoles=[...(platform?PLATFORM_ROLES:[]),...BASE_ROLES,...RESOLVERS,...(wf01?['app_onboarding_writer','app_onboarding_svc']:[])];
  const tables={...PHASE2_TABLES,...(wf01?PHASE3_TABLES:{}),...(platform?{...PHASE4_TABLES,platform_restriction_receipts:true}:{})};
  const privatePolicies = [
    ['security_events/gym_finance_audit','INSERT',['app_workforce_resolver']],
    ['tenant_audit_logs/gym_audit','INSERT',['app_workforce_resolver']],
    ['saas_plan_versions/gym_version','SELECT',['app_workforce_resolver']],
    ['saas_subscriptions/gym_sub','SELECT',['app_workforce_resolver']],
    ['saas_subscriptions/gym_select','INSERT',['app_workforce_resolver']],
    ['saas_selection_receipts/gym_replay','SELECT',['app_workforce_resolver']],
    ['saas_selection_receipts/gym_receipt','INSERT',['app_workforce_resolver']],
    ['tenants/gym_pending','UPDATE',['app_workforce_resolver']],
    ['members/gym_profile','SELECT',['app_workforce_resolver']],
    ['members/gym_register','INSERT',['app_workforce_resolver']],
    ['members/gym_edit','UPDATE',['app_workforce_resolver']],
  ] as const;
  const policies=[...(stage==='PRIVATE_GYM'?privatePolicies:[]),...(platform?PHASE4_POLICIES:[]),...PHASE2_POLICIES,...(wf01?PHASE3_POLICIES:[])];
  return {
    ...(platform?{platformPrivileges:[...ADMIN_PRIVILEGES,...PLATFORM_ROLES.flatMap(role=>[
      ...PLATFORM_TABLES.flatMap(table=>['SELECT','INSERT'].map(op=>role+'/'+table+'/'+op)),
      ...Object.entries(PLATFORM_UPDATES).flatMap(([table,columns])=>columns.map(c=>role+'/'+table+'/UPDATE/'+c)),
      ...['id','billing_status','admin_status','deleted_at','archived_at'].map(c=>role+'/tenants/SELECT/'+c),
      role+'/saas_subscriptions/SELECT',role+'/phase4_projection_matches',
      role+'/phase2_platform_authority',role+'/phase4_current_actor',
    ])]}:{}),
    generation:[3],
    roles:allRoles.map(name=>({name,login:name!=='app_platform_writer'&&!RESOLVERS.includes(name)&&name!=='app_onboarding_writer',
      superuser:false,bypassRls:false,createRole:false,createDb:false,replication:false,schemaCreate:name==='app_migrator',databaseCreate:name==='app_migrator'})),
    tables:Object.entries(tables).map(([name,force])=>({name,owner:'app_migrator',rls:force||(platform&&PLAN_TABLES.includes(name)),force:force||(platform&&PLAN_TABLES.includes(name))})),
    policies:policies.map(([key,command,roles])=>({key,command,roles:[...roles],permissive:true})),
    memberships:[...(platform?[membership('app_platform_writer','app_platform_svc',true)]:[]),...RESOLVERS.map(role=>membership(role,'app_migrator',false)),
      ...(wf01?[{...onboardingMigrationMembership},membership('app_onboarding_writer','app_onboarding_svc',true)]:[])],
  };
}

function issueResult(stage:IdentityReadinessStage,issues:string[]):IdentityReadinessResult{
  const unique=Object.freeze([...new Set(issues)]);
  return Object.freeze({stage,ok:unique.length===0,issues:unique});
}
function record(value:unknown): value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}
function rows(value:unknown):Record<string,unknown>[] | null{
  if(!Array.isArray(value))return null;
  const entries=Array.from(value);
  return entries.every(record)?entries:null;
}
function sameFields(value:Record<string,unknown>, expected:object):boolean{
  return Object.entries(expected).every(([key,wanted])=>value[key]===wanted);
}
function samePolicy(value:Record<string,unknown>,expected:PolicyRow):boolean{
  return value.key===expected.key&&value.command===expected.command&&value.permissive===expected.permissive&&
    Array.isArray(value.roles)&&value.roles.length===expected.roles.length&&
    Array.from(value.roles).every(role=>typeof role==='string')&&
    [...value.roles].sort().join(',')===[...expected.roles].sort().join(',');
}

/** Compare plain catalog metadata with the reviewed manifest. Diagnostics
 * contain only fixed categories and expected identifiers, never unknown names,
 * connection strings, raw database errors or policy predicate text. */
export function validateIdentityInventory(stage:IdentityReadinessStage,value:unknown):IdentityReadinessResult{
  const expected=expectedIdentityInventory(stage);
  if(!record(value))return issueResult(stage,['CATALOG_SHAPE']);
  const roleRows=rows(value.roles),tableRows=rows(value.tables),policyRows=rows(value.policies),memberships=rows(value.memberships);
  if(!roleRows||!tableRows||!policyRows||!memberships)return issueResult(stage,['CATALOG_SHAPE']);
  const issues:string[]=[];
  if(expected.platformPrivileges){
    const actual=value.platformPrivileges;
    if(!Array.isArray(actual)||actual.some(v=>typeof v!=='string')||
      JSON.stringify([...actual].sort())!==JSON.stringify(expected.platformPrivileges.sort()))issues.push('PLATFORM_PRIVILEGES');
  }
  if(!Array.isArray(value.generation)||value.generation.length!==1||value.generation[0]!==3)issues.push('IDENTITY_GENERATION');
  for(const role of expected.roles){
    const found=roleRows.filter(r=>r.name===role.name);
    if(found.length!==1)issues.push('ROLE_INVENTORY:'+role.name);
    else {
      const row=found[0]!;
      if(row.superuser!==false)issues.push('ROLE_SUPERUSER:'+role.name);
      if(row.bypassRls!==false)issues.push('ROLE_BYPASSRLS:'+role.name);
      if(row.createRole!==false)issues.push('ROLE_CREATEROLE:'+role.name);
      if(row.createDb!==false)issues.push('ROLE_CREATEDB:'+role.name);
      if(row.replication!==false)issues.push('ROLE_REPLICATION:'+role.name);
      if(!sameFields(row,{name:role.name,login:role.login,schemaCreate:role.schemaCreate,databaseCreate:role.databaseCreate}))issues.push('ROLE_ATTRIBUTES:'+role.name);
    }
  }
  if(roleRows.some(r=>!expected.roles.some(e=>e.name===r.name)))issues.push('UNEXPECTED_ROLE_METADATA');
  // An upgraded WF01 catalog must carry all three FORCE flags and all six policies together.
  if(stage==='PHASE3_WF01' && policyRows.some(p=>PLAN_TABLES.some(t=>String(p.key).startsWith(t+'/')))){
    const successor=expectedIdentityInventory('PHASE4');
    expected.tables=expected.tables.map(t=>PLAN_TABLES.includes(t.name)?{...t,rls:true,force:true}:t);
    expected.policies.push(...successor.policies.filter(p=>PLAN_TABLES.some(t=>p.key.startsWith(t+'/'))));
  }
  for(const table of expected.tables){
    const found=tableRows.filter(r=>r.name===table.name);
    if(found.length!==1)issues.push('TABLE_INVENTORY:'+table.name);
    else if(!sameFields(found[0]!,table))issues.push('TABLE_OWNERSHIP_OR_RLS:'+table.name);
  }
  if(tableRows.some(r=>!expected.tables.some(e=>e.name===r.name)))issues.push('UNEXPECTED_TABLE_METADATA');
  // A P2-only runtime may share an explicitly migrated successor database.
  // Allow its named forward WF01 and P4 policy additions only with reviewed metadata.
  // They are required whenever the trusted intended stage is WF01 or later.
  const forwardPolicies=stage!=='PHASE4'&&stage!=='PRIVATE_GYM'?expectedIdentityInventory('PHASE4').policies.filter(p=>
    !expected.policies.some(required=>required.key===p.key)&&expected.tables.some(t=>p.key.startsWith(t.name+'/'))):[];
  const allowedPolicies=[...expected.policies,...forwardPolicies];
  for(const policy of expected.policies){
    const found=policyRows.filter(r=>r.key===policy.key);
    if(found.length!==1)issues.push('POLICY_INVENTORY:'+policy.key);
  }
  for(const policy of allowedPolicies){
    const found=policyRows.filter(r=>r.key===policy.key);
    if(found.length>1||(found.length===1&&!samePolicy(found[0]!,policy)))issues.push('POLICY_METADATA:'+policy.key);
  }
  if(policyRows.some(r=>!allowedPolicies.some(e=>e.key===r.key)))issues.push('UNEXPECTED_POLICY_METADATA');
  // The disposable P2 recovery drill preprovisions the WF01 writer for a
  // possible later migration. Only this documented migrator membership is
  // optional; a runtime or resolver may not inherit unspecified roles.
  const allowedMemberships=stage==='PHASE2'?[...expected.memberships,onboardingMigrationMembership]:expected.memberships;
  for(const entry of expected.memberships){
    if(memberships.filter(r=>sameFields(r,entry)).length!==1)issues.push('MEMBERSHIP_INVENTORY:'+entry.role+'/'+entry.member);
  }
  if(memberships.some(r=>!allowedMemberships.some(e=>sameFields(r,e))))issues.push('UNEXPECTED_ROLE_MEMBERSHIP');
  if(memberships.length!==new Set(memberships.map(m=>JSON.stringify([m.role,m.member]))).size)issues.push('DUPLICATE_ROLE_MEMBERSHIP');
  return issueResult(stage,issues);
}

/** Read-only catalog checks with no auth data or mutation. A failure or
 * incomplete result fails closed. The role scopes are from fixed manifests. */
export async function attestIdentityInventory(pool:Pick<Pool,'query'>,stage:IdentityReadinessStage):Promise<IdentityReadinessResult>{
  try{
    const expected=expectedIdentityInventory(stage);
    if(stage==='PRIVATE_GYM'){
      const privateInventory=await pool.query(`
        SELECT
          (SELECT count(*)=10 AND bool_and(c.relname IN ('approvals','events','profiles','plans','terms','charges','payments','allocations','reversals','expenses')
            AND c.relowner='app_migrator'::regrole AND c.relrowsecurity AND c.relforcerowsecurity
            AND NOT has_table_privilege('app_runtime',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
            AND NOT has_table_privilege('app_platform_admin',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
            AND NOT has_table_privilege('app_workforce_resolver',c.oid,'UPDATE,DELETE,TRUNCATE'))
           FROM pg_class c WHERE c.relnamespace='gym_private'::regnamespace AND c.relkind='r')
          AND (SELECT count(*)=6 AND bool_and(p.proname IN ('context','selection','operate','staff_capacity','operations_v5','finance_report')
            AND p.proowner='app_workforce_resolver'::regrole AND p.prosecdef
            AND p.proconfig @> ARRAY['search_path=pg_catalog']
            AND NOT has_function_privilege('app_platform_admin',p.oid,'EXECUTE')
            AND has_function_privilege('app_runtime',p.oid,'EXECUTE')=(p.proname IN ('context','selection','operate')))
           FROM pg_proc p WHERE p.pronamespace='gym_private'::regnamespace)
          AND EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.gym_users'::regclass AND tgname='gym_staff_capacity'
            AND tgenabled='O' AND tgfoid=(SELECT oid FROM pg_proc WHERE pronamespace='gym_private'::regnamespace AND proname='staff_capacity'))
          AND NOT EXISTS (
            WITH scoped AS (
              SELECT tab, '((tenant_id)::text = current_setting(''gym.scope''::text, true))' AS predicate
              FROM unnest(ARRAY['approvals','events','profiles','plans','terms','charges','payments','allocations','reversals','expenses']) AS tables(tab)
            ), expected(tab,policy,command,roles,mode,using_expr,check_expr) AS (
              SELECT tab,'scoped_read','SELECT',ARRAY['app_workforce_resolver'],'PERMISSIVE',predicate,NULL::text FROM scoped
              UNION ALL SELECT tab,'scoped_append','INSERT',ARRAY['app_workforce_resolver'],'PERMISSIVE',NULL,predicate
                FROM scoped WHERE tab<>'approvals'
              UNION ALL SELECT 'approvals','enroll','INSERT',ARRAY['app_migrator'],'PERMISSIVE',NULL,'true'
              UNION ALL SELECT 'charges','lock_charge','UPDATE',ARRAY['app_workforce_resolver'],'PERMISSIVE',predicate,'false' FROM scoped WHERE tab='charges'
              UNION ALL SELECT 'payments','lock_payment','UPDATE',ARRAY['app_workforce_resolver'],'PERMISSIVE',predicate,'false' FROM scoped WHERE tab='payments'
              UNION ALL SELECT 'terms','pending_only','INSERT',ARRAY['app_workforce_resolver'],'RESTRICTIVE',NULL,'(NOT prior_fixture)'
            ), actual AS (
              SELECT tablename::text,policyname::text,cmd,roles::text[],permissive,qual,with_check
              FROM pg_catalog.pg_policies WHERE schemaname='gym_private'
            )
            (SELECT * FROM expected EXCEPT ALL SELECT * FROM actual)
            UNION ALL
            (SELECT * FROM actual EXCEPT ALL SELECT * FROM expected)
          )
          AS ok`);
      if(privateInventory.rows[0]?.ok!==true)return issueResult(stage,['PRIVATE_GYM_CATALOG']);
    }
    const result=await pool.query<{inventory:unknown}>(`
      SELECT jsonb_build_object(
        'platformPrivileges',(WITH roles AS (
          SELECT oid,rolname FROM pg_roles WHERE rolname::text=ANY($3::text[])
        ), relations AS (
          SELECT r.oid AS rid,r.rolname,c.oid AS tid,c.relname
          FROM roles r CROSS JOIN pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p','v','m','f')
        ), effective AS (
          SELECT rolname||'/'||relname||'/'||op AS privilege FROM relations
          CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) op
          WHERE has_table_privilege(rid,tid,op)
          UNION ALL
          SELECT rolname||'/'||relname||'/'||op||'/'||attname FROM relations
          JOIN pg_attribute ON attrelid=tid AND attnum>0 AND NOT attisdropped
          CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) op
          WHERE NOT has_table_privilege(rid,tid,op) AND has_column_privilege(rid,tid,attnum,op)
          UNION ALL
          SELECT 'grantable' FROM relations
          JOIN pg_attribute ON attrelid=tid AND attnum>0 AND NOT attisdropped
          CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) op
          WHERE has_column_privilege(rid,tid,attnum,op||' WITH GRANT OPTION')
          UNION ALL
          SELECT rolname||'/'||proname FROM roles r CROSS JOIN pg_proc p
          WHERE pronamespace='public'::regnamespace AND proname IN ('phase2_platform_authority','phase2_transition_tenant_restriction','phase4_current_actor','phase4_projection_matches')
          AND has_function_privilege(r.oid,p.oid,'EXECUTE')
          AND NOT has_function_privilege(r.oid,p.oid,'EXECUTE WITH GRANT OPTION')
          AND ((proname IN ('phase2_platform_authority','phase2_transition_tenant_restriction') AND proowner=to_regrole('app_platform_resolver') AND prosecdef)
            OR (proname IN ('phase4_current_actor','phase4_projection_matches') AND proowner=to_regrole('app_migrator') AND NOT prosecdef))
        ) SELECT coalesce(jsonb_agg(privilege),'[]'::jsonb) FROM effective),
        'generation',(SELECT COALESCE(jsonb_agg(generation),'[]'::jsonb) FROM public.phase2_identity_version),
        'roles',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'name',r.rolname,'login',r.rolcanlogin,
          'superuser',r.rolsuper,'bypassRls',r.rolbypassrls,'createRole',r.rolcreaterole,
          'createDb',r.rolcreatedb,'replication',r.rolreplication,
          'schemaCreate',has_schema_privilege(r.oid,'public','CREATE'),
          'databaseCreate',has_database_privilege(r.oid,current_database(),'CREATE')
        )),'[]'::jsonb) FROM pg_catalog.pg_roles r WHERE r.rolname::text=ANY($1::text[])),
        'tables',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'name',c.relname,'owner',r.rolname,'rls',c.relrowsecurity,'force',c.relforcerowsecurity
        )),'[]'::jsonb) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
        JOIN pg_catalog.pg_roles r ON r.oid=c.relowner
        WHERE n.nspname='public' AND c.relkind='r' AND c.relname::text=ANY($2::text[])),
        'policies',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'key',p.tablename::text||'/'||p.policyname::text,'command',p.cmd,'roles',p.roles,
          'permissive',p.permissive='PERMISSIVE'
        )),'[]'::jsonb) FROM pg_catalog.pg_policies p
        WHERE p.schemaname='public' AND p.tablename::text=ANY($2::text[])),
        'memberships',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'role',r.rolname,'member',m.rolname,'admin',a.admin_option,'inherit',a.inherit_option,'set',a.set_option
        )),'[]'::jsonb) FROM pg_catalog.pg_auth_members a
        JOIN pg_catalog.pg_roles r ON r.oid=a.roleid JOIN pg_catalog.pg_roles m ON m.oid=a.member
        WHERE m.rolname::text=ANY($1::text[]) OR r.rolname::text=ANY($3::text[]))
      ) AS inventory
      `,[expected.roles.map(r=>r.name),expected.tables.map(t=>t.name),stage==='PHASE4'||stage==='PRIVATE_GYM'?[...PLATFORM_ROLES,'app_platform_admin']:[]]);
    if(result.rowCount!==1)return issueResult(stage,['CATALOG_UNAVAILABLE']);
    return validateIdentityInventory(stage,result.rows[0]?.inventory);
  }catch{return issueResult(stage,['CATALOG_UNAVAILABLE']);}
}
