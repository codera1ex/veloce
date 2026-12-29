import { createBillingStore } from '../../packages/database/src/platform-billing.js';
import { Phase4PlatformReadRows } from '../../packages/database/src/phase4-platform-read.js';
import { PlatformAdminReads, type AdminReadPort } from '../../packages/server/src/platform-admin-product.js';
import { deriveSelectedBilling } from '../../packages/server/src/platform-subscriptions.js';

const asOf=new Date('2027-01-03T00:00:00.000Z'),start=new Date('2027-01-01T00:00:00.000Z'),
  end=new Date('2027-01-15T00:00:00.000Z'),grace=new Date('2027-01-18T00:00:00.000Z');
test('Admin detail consumes one statement snapshot and still appends its read audit',async()=>{
  let queries=0,audits=0;
  const rows=new Phase4PlatformReadRows({async query(){
    if(++queries>1)throw Error('unexpected second snapshot');
    return {rows:[{id:'gym',name:'Gym',billing_status:'ACTIVE',admin_status:'NONE',subscription_id:'sub',
      subscription_state:'ACTIVE',plan_version_id:'plan',current_period_end:end,grace_ends_at:grace,
      as_of:asOf,starts_at:start,ends_at:end}]};
  }} as unknown as ConstructorParameters<typeof Phase4PlatformReadRows>[0]);
  const port:AdminReadPort={run(fn){return fn({
    authorizeCurrentAdmin:async()=>({actorId:'synthetic'}),readGymSnapshot:id=>rows.readGymSnapshot(id),
    listGyms:async()=>({items:[],nextCursor:null}),listAudit:async()=>({items:[],nextCursor:null}),
    appendReadAudit:async()=>{audits++;}
  });}};
  const result=await new PlatformAdminReads(port).readGym('gym','correlation');
  expect(result.cacheConsistent).toBe(true);
  expect(result.projection.currentPeriodEnd).toBe(end.toISOString());
  expect([queries,audits]).toEqual([1,1]);
});

test('billing refresh rolls back a stale-boundary transaction before any cache mutation',async()=>{
  const log:string[]=[];
  const pool={async connect(){return {
    async query(sql:string){
      log.push(sql);
      if(sql.includes('current_user=session_user'))return {rowCount:1};
      if(sql.includes('phase2_platform_authority'))return {rows:[{actor_id:'example'}]};
      if(sql.includes('FROM public.tenants')&&sql.includes('FOR UPDATE'))return {rows:[{admin_status:'NONE',billing_status:'ACTIVE'}]};
      if(sql.includes('FROM public.saas_subscriptions')&&sql.includes('FOR UPDATE'))return {rows:[{plan_version_id:'sample',billing_status:'ACTIVE'}]};
      if(sql.includes('ORDER BY starts_at'))return {rows:[{starts_at:start,ends_at:end}]};
      if(sql.includes('AS stamp'))return {rows:[{stamp:asOf}]};
      if(sql.includes('AS crossed'))return {rows:[{crossed:true}]};
      if(sql==='BEGIN'||sql==='ROLLBACK'||sql.includes('set_config')||sql.includes('pg_advisory'))return {rows:[]};
      throw Error('Unexpected query');
    }, release(){}
  };}};
  const store=createBillingStore(pool as unknown as Parameters<typeof createBillingStore>[0],'a'.repeat(64));
  await expect(store.refresh('gym','sub',deriveSelectedBilling)).rejects.toThrow('Billing boundary crossed');
  expect(log.at(-1)).toBe('ROLLBACK');
  expect(log.some(sql=>sql.startsWith('UPDATE'))).toBe(false);
  expect(log.some(sql=>sql.includes('INSERT INTO public.platform_audit_logs'))).toBe(false);
});
