import type {PoolClient} from 'pg';

/** Purpose-limited persistence for a caller-owned, already authorized transaction.
 * No pool, credential issuance, SQL grants, authority establishment or runtime factory.
 * The application schema deliberately has no runtime write/read policies yet. */
export class Phase3DomainRows {
 constructor(private readonly tx:Pick<PoolClient,'query'>){}
 async createProfile(input:{tenantId:string;displayName:string;phone:string|null;address:string|null}){
  await this.tx.query('INSERT INTO public.gym_profiles(tenant_id,display_name,phone,address) VALUES($1,$2,$3,$4)',[input.tenantId,input.displayName,input.phone,input.address]);
 }
 async readBootstrapReceipt(ref:string){
  const r=await this.tx.query<{request_ref:string;request_fingerprint:string;tenant_id:string;owner_id:string;onboarding_kind:'SELF_SIGNUP'|'ADMIN_INVITE'}>('SELECT request_ref,request_fingerprint,tenant_id,owner_id,onboarding_kind FROM public.onboarding_receipts WHERE request_ref=$1',[ref]);
  return r.rows[0]??null;
 }
 async saveBootstrapReceipt(input:{requestRef:string;fingerprint:string;tenantId:string;ownerId:string;kind:'SELF_SIGNUP'|'ADMIN_INVITE'}){
  await this.tx.query('INSERT INTO public.onboarding_receipts(request_ref,request_fingerprint,tenant_id,owner_id,onboarding_kind) VALUES($1,$2,$3,$4,$5)',[input.requestRef,input.fingerprint,input.tenantId,input.ownerId,input.kind]);
 }
 /** No authorization is inferred from a tenant ID: caller must establish scoped Owner authority. */
 async readSubscriptionProjection(tenantId:string){
  const r=await this.tx.query<{billing_status:string;subscription_id:string|null;plan_version_id:string|null}>('SELECT t.billing_status,s.id AS subscription_id,s.plan_version_id FROM public.tenants t LEFT JOIN public.saas_subscriptions s ON s.tenant_id=t.id WHERE t.id=$1',[tenantId]);
  const row=r.rows[0];
  if(row?.billing_status==='NO_PLAN'&&row.subscription_id===null)return {state:'NO_PLAN' as const,subscription:null};
  if(row?.billing_status==='PENDING_ACTIVATION'&&row.subscription_id&&row.plan_version_id)return {state:'PENDING_ACTIVATION' as const,subscription:{id:row.subscription_id,planVersionId:row.plan_version_id,currentPeriodEnd:null,graceEndsAt:null}};
  throw Error('Subscription projection unavailable or inconsistent');
 }
}
