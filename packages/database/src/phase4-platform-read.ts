import type {PoolClient} from 'pg';
/** Minimal data projection from an already authorized, audited Admin transaction.
 * No pool acquisition, role grants, credential fields, payload metadata, or scope establishment. */
export class Phase4PlatformReadRows {
 constructor(private readonly tx:Pick<PoolClient,'query'>){}
 async listGyms(after:string|null,limit:number){
  if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid page limit');
  const counts=after===null?(await this.tx.query<{total:number;active:number;pending:number;suspended:number}>(`
  SELECT count(*)::int AS total,
    (count(*) FILTER(WHERE billing_status IN ('NO_PLAN','PENDING_ACTIVATION') AND admin_status='NONE'))::int AS pending,
    (count(*) FILTER(WHERE billing_status IN ('ACTIVE','GRACE_PERIOD') AND admin_status='NONE'))::int AS active,
    (count(*) FILTER(WHERE admin_status IN ('SUSPENDED','LOCKED')))::int AS suspended
  FROM public.tenants`)).rows[0]:undefined;
  const r=await this.tx.query<{id:string;name:string;billing_status:string;admin_status:string;subscription_id:string|null}>('SELECT t.id,t.name,t.billing_status,t.admin_status,s.id AS subscription_id FROM public.tenants t LEFT JOIN public.saas_subscriptions s ON s.tenant_id=t.id WHERE ($1::uuid IS NULL OR t.id>$1) ORDER BY t.id LIMIT $2',[after,limit+1]);
  const page=r.rows.slice(0,limit);return {...(counts?{counts}:{}),items:page.map(v=>({id:v.id,name:v.name,cachedBillingState:v.billing_status,administrativeState:v.admin_status,subscriptionId:v.subscription_id})),nextCursor:r.rows.length>limit?page.at(-1)!.id:null};
 }
 async readGymSnapshot(tenantId:string){
  // Detail, ledger rows and the instant used to interpret them must share one statement snapshot.
  const r=await this.tx.query<{
   id:string;name:string;billing_status:string;admin_status:string;subscription_id:string|null;
   subscription_state:string|null;plan_version_id:string|null;current_period_end:Date|null;
   grace_ends_at:Date|null;as_of:Date;starts_at:Date|null;ends_at:Date|null;
  }>(`SELECT t.id,t.name,t.billing_status,t.admin_status,s.id AS subscription_id,
      s.billing_status AS subscription_state,s.plan_version_id,s.current_period_end,s.grace_ends_at,
      statement_timestamp() AS as_of,p.starts_at,p.ends_at
    FROM public.tenants t
    LEFT JOIN public.saas_subscriptions s ON s.tenant_id=t.id
    LEFT JOIN public.saas_subscription_periods p ON p.tenant_id=t.id AND p.subscription_id=s.id
    WHERE t.id=$1 ORDER BY p.starts_at`,[tenantId]);
  const v=r.rows[0];if(!v)return null;
  return {id:v.id,name:v.name,cachedBillingState:v.billing_status,administrativeState:v.admin_status,
   subscriptionId:v.subscription_id,subscriptionState:v.subscription_state,planVersionId:v.plan_version_id,
   currentPeriodEnd:v.current_period_end?.toISOString()??null,graceEndsAt:v.grace_ends_at?.toISOString()??null,
   asOf:v.as_of.toISOString(),periods:r.rows.flatMap(row=>row.starts_at&&row.ends_at?
    [{startsAt:row.starts_at.toISOString(),endsAt:row.ends_at.toISOString()}]:[])};

 }
 async listAudit(after:string|null,limit:number){
  if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid page limit');
  const r=await this.tx.query<{id:string;actor_id:string;action:string;target_tenant_id:string|null;created_at:Date}>('SELECT id,actor_id,action,target_tenant_id,created_at FROM public.platform_audit_logs WHERE ($1::uuid IS NULL OR id>$1) ORDER BY id LIMIT $2',[after,limit+1]);
  const page=r.rows.slice(0,limit);return {items:page.map(v=>({id:v.id,actorId:v.actor_id,action:v.action,targetTenantId:v.target_tenant_id,createdAt:v.created_at.toISOString()})),nextCursor:r.rows.length>limit?page.at(-1)!.id:null};
 }
}
