import type {PoolClient} from 'pg';
/** Caller-owned authorized transaction only. This adapter changes no identities,
 * grants, public routes, plan availability, administrative status or payment provider. */
export class Phase4LedgerRows {
 constructor(private readonly tx:Pick<PoolClient,'query'>){}
 /** Append an unpublished immutable version to an already defined plan identity. */
 async appendUnpublishedVersion(input:{id:string;planId:string;billingOption:'MONTHLY'|'ANNUAL';version:number;pricePaise:string;branchLimit:number;memberLimit:number;staffLimit:number;featureEntitlements:readonly string[]}){
  // Serialize revisions without granting UPDATE on an immutable identity.
  await this.tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,43))",[input.planId]);
  const plan=await this.tx.query<{billing_option:string;is_active:boolean}>('SELECT billing_option,is_active FROM public.saas_plans WHERE id=$1',[input.planId]);
  if(!plan.rows[0]||plan.rows[0].is_active||plan.rows[0].billing_option!==input.billingOption)throw Error('Draft plan unavailable');
  const last=await this.tx.query<{version:number}>('SELECT coalesce(max(version),0)::integer AS version FROM public.saas_plan_versions WHERE plan_id=$1',[input.planId]);
  if((last.rows[0]?.version??-1)+1!==input.version)throw Error('Plan version conflict');
  const rule={policyVersion:'p3-fixed-days-v1',durationDays:input.billingOption==='MONTHLY'?30:365,graceDays:3,timeZone:'Asia/Kolkata',earlyRenewal:'APPEND_AT_EXPIRY',lateRenewal:'START_AT_SETTLEMENT'};
  await this.tx.query("INSERT INTO public.saas_plan_versions(id,plan_id,billing_option,version,price_paise,currency,cycle_rule,branch_limit,member_limit,staff_limit,feature_entitlements) VALUES($1,$2,$3,$4,$5,'INR',$6,$7,$8,$9,$10)",[input.id,input.planId,input.billingOption,input.version,input.pricePaise,JSON.stringify(rule),input.branchLimit,input.memberLimit,input.staffLimit,input.featureEntitlements]);
  return input.id;
 }
 async savePlanVersionReceipt(actorId:string,requestKey:string,fingerprint:string,versionId:string){
  await this.tx.query('INSERT INTO public.platform_plan_version_receipts(actor_id,request_key,request_fingerprint,version_id) VALUES($1,$2,$3,$4)',[actorId,requestKey,fingerprint,versionId]);
 }
 async readPlanVersionReceipt(actorId:string,requestKey:string){
  const r=await this.tx.query<{version_id:string;request_fingerprint:string}>('SELECT version_id,request_fingerprint FROM public.platform_plan_version_receipts WHERE actor_id=$1 AND request_key=$2',[actorId,requestKey]);
  const row=r.rows[0];return row?{id:row.version_id,fingerprint:row.request_fingerprint}:null;
 }
 /** Plans projection only; trusted Tenancy port separately applies the tenant billing status. */
 async saveSubscriptionProjection(tenantId:string,subscriptionId:string,projection:{state:'PENDING_ACTIVATION'|'ACTIVE'|'GRACE_PERIOD'|'EXPIRED';currentPeriodEnd:string|null;graceEndsAt:string|null}){
  const r=await this.tx.query('UPDATE public.saas_subscriptions SET billing_status=$3,current_period_end=$4,grace_ends_at=$5 WHERE tenant_id=$1 AND id=$2',[tenantId,subscriptionId,projection.state,projection.currentPeriodEnd,projection.graceEndsAt]);
  if(r.rowCount!==1)throw Error('Subscription projection absent');
 }
 async recordOffline(input:{id:string;tenantId:string;subscriptionId:string;planVersionId:string;targetCycle:string;amountPaise:string;receiptRef:string;actorId:string;requestKey:string;fingerprint:string}){
  await this.tx.query("INSERT INTO public.saas_payments(id,tenant_id,subscription_id,plan_version_id,target_cycle,amount_paise,currency,mode,status,receipt_ref,authorized_by,request_key,request_fingerprint) VALUES($1,$2,$3,$4,$5,$6,'INR','OFFLINE','RECORDED',$7,$8,$9,$10)",[input.id,input.tenantId,input.subscriptionId,input.planVersionId,input.targetCycle,input.amountPaise,input.receiptRef,input.actorId,input.requestKey,input.fingerprint]);
 }
 async readOfflineReceipt(tenantId:string,requestKey:string,actorId:string){
  const r=await this.tx.query<{id:string;request_fingerprint:string}>('SELECT id,request_fingerprint FROM public.saas_payments WHERE tenant_id=$1 AND request_key=$2 AND authorized_by=$3',[tenantId,requestKey,actorId]);const row=r.rows[0];return row?{id:row.id,fingerprint:row.request_fingerprint}:null;
 }
 async readPeriods(tenantId:string,subscriptionId:string){
  const r=await this.tx.query<{starts_at:Date;ends_at:Date}>('SELECT starts_at,ends_at FROM public.saas_subscription_periods WHERE tenant_id=$1 AND subscription_id=$2 ORDER BY starts_at',[tenantId,subscriptionId]);return r.rows.map(p=>({startsAt:p.starts_at.toISOString(),endsAt:p.ends_at.toISOString()}));
 }
 async readPeriodHistory(tenantId:string,subscriptionId:string){const r=await this.tx.query<{id:string;source:'MANUAL_PILOT'|'OFFLINE_RECEIPT';plan_version_id:string;starts_at:Date;ends_at:Date}>('SELECT id,source,plan_version_id,starts_at,ends_at FROM public.saas_subscription_periods WHERE tenant_id=$1 AND subscription_id=$2 ORDER BY starts_at',[tenantId,subscriptionId]);return r.rows.map(p=>({id:p.id,source:p.source,planVersionId:p.plan_version_id,startsAt:p.starts_at.toISOString(),endsAt:p.ends_at.toISOString()}));}
 async appendPeriod(input:{id:string;tenantId:string;subscriptionId:string;targetCycle:string;planVersionId:string;startsAt:string;endsAt:string;source:'MANUAL_PILOT'|'OFFLINE_RECEIPT';actorId:string;effectKey:string;paymentId:string|null;fingerprint:string}){
  await this.tx.query("INSERT INTO public.saas_subscription_periods(id,tenant_id,subscription_id,target_cycle,plan_version_id,starts_at,ends_at,source,authorized_by,policy_version,effect_key,payment_id,request_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'p3-fixed-days-v1',$10,$11,$12)",[input.id,input.tenantId,input.subscriptionId,input.targetCycle,input.planVersionId,input.startsAt,input.endsAt,input.source,input.actorId,input.effectKey,input.paymentId,input.fingerprint]);
 }
 async readPeriodEffect(tenantId:string,effectKey:string,actorId:string){const r=await this.tx.query<{id:string;request_fingerprint:string}>('SELECT id,request_fingerprint FROM public.saas_subscription_periods WHERE tenant_id=$1 AND effect_key=$2 AND authorized_by=$3',[tenantId,effectKey,actorId]);const row=r.rows[0];return row?{id:row.id,fingerprint:row.request_fingerprint}:null;}
 async recordPilotConversion(input:{tenantId:string;subscriptionId:string;pilotPeriodId:string;planVersionId:string;actorId:string;verifiedConsentRef:string;requestKey:string;fingerprint:string}){
  await this.tx.query('INSERT INTO public.saas_pilot_conversion_receipts(tenant_id,subscription_id,pilot_period_id,plan_version_id,approved_by,verified_consent_ref,request_key,request_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[input.tenantId,input.subscriptionId,input.pilotPeriodId,input.planVersionId,input.actorId,input.verifiedConsentRef,input.requestKey,input.fingerprint]);
 }
 async readPilotConversion(tenantId:string,subscriptionId:string,pilotPeriodId:string,planVersionId:string){
  const r=await this.tx.query<{verified_consent_ref:string}>('SELECT verified_consent_ref FROM public.saas_pilot_conversion_receipts WHERE tenant_id=$1 AND subscription_id=$2 AND pilot_period_id=$3 AND plan_version_id=$4',[tenantId,subscriptionId,pilotPeriodId,planVersionId]);return r.rows[0]?.verified_consent_ref??null;
 }
 async reviewDeletionRequest(input:{requestId:string;tenantId:string;reviewerId:string;outcome:'APPROVED'|'REJECTED';evidenceRef:string;reviewKey:string;fingerprint:string}){
  const target=await this.tx.query<{requested_by:string;status:string}>('SELECT requested_by,status FROM public.deletion_requests WHERE id=$1 AND tenant_id=$2 FOR UPDATE',[input.requestId,input.tenantId]);
  const row=target.rows[0];if(!row||row.status!=='PENDING'||row.requested_by===input.reviewerId)throw Error('Separate pending request review required');
  await this.tx.query('INSERT INTO public.deletion_request_reviews(request_id,tenant_id,requester_id,reviewer_id,outcome,evidence_ref,review_key,request_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[input.requestId,input.tenantId,row.requested_by,input.reviewerId,input.outcome,input.evidenceRef,input.reviewKey,input.fingerprint]);
  await this.tx.query('UPDATE public.deletion_requests SET status=$3,approved_by=$4 WHERE id=$1 AND tenant_id=$2',[input.requestId,input.tenantId,input.outcome,input.outcome==='APPROVED'?input.reviewerId:null]);
 }
 async readDeletionReview(reviewerId:string,reviewKey:string){const r=await this.tx.query<{request_id:string;outcome:'APPROVED'|'REJECTED';request_fingerprint:string}>('SELECT request_id,outcome,request_fingerprint FROM public.deletion_request_reviews WHERE reviewer_id=$1 AND review_key=$2',[reviewerId,reviewKey]);const v=r.rows[0];return v?{requestId:v.request_id,outcome:v.outcome,fingerprint:v.request_fingerprint}:null;}
 async readDeletionRequest(tenantId:string,requestKey:string,actorId:string){const r=await this.tx.query<{id:string;request_fingerprint:string}>('SELECT id,request_fingerprint FROM public.deletion_requests WHERE tenant_id=$1 AND request_key=$2 AND requested_by=$3',[tenantId,requestKey,actorId]);const row=r.rows[0];return row?{id:row.id,fingerprint:row.request_fingerprint}:null;}
 async recordArchiveRequest(input:{id:string;tenantId:string;actorId:string;requestKey:string;fingerprint:string}){
  await this.tx.query("INSERT INTO public.deletion_requests(id,scope,tenant_id,status,requested_by,request_key,request_fingerprint) VALUES($1,'GYM',$2,'PENDING',$3,$4,$5)",[input.id,input.tenantId,input.actorId,input.requestKey,input.fingerprint]);
 }
}
