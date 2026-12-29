import type {PoolClient} from 'pg';
/** Transaction-bound descriptive planning adapter; authorization/transaction must
 * already be established by a future approved Plans port. No pool/role grants. */
export type DraftEditRow={planId:string;code:string;tier:'Starter'|'Growth'|'Multi-Branch';billingOption:'MONTHLY'|'ANNUAL';expectedRevision:number;displayName:string;description:string};
export class Phase3DraftRows {
 constructor(private readonly tx:Pick<PoolClient,'query'>){}
 async editDraft(input:DraftEditRow){
  // Explicit first-version initialization; uniqueness preserves the stable slot identity.
  if(input.expectedRevision===0)await this.tx.query('INSERT INTO public.saas_plans(id,code,tier,billing_option) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO NOTHING',[input.planId,input.code,input.tier,input.billingOption]);
  // Serialize revisions without granting UPDATE on an immutable identity.
  await this.tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,43))",[input.planId]);
  const identity=await this.tx.query<{code:string;tier:string;billing_option:string;is_active:boolean}>('SELECT code,tier,billing_option,is_active FROM public.saas_plans WHERE id=$1',[input.planId]);
  const row=identity.rows[0];
  if(!row||row.is_active||row.code!==input.code||row.tier!==input.tier||row.billing_option!==input.billingOption)throw Error('Draft identity unavailable or changed');
  const last=await this.tx.query<{revision:number}>('SELECT coalesce(max(revision),0)::integer AS revision FROM public.saas_plan_draft_edits WHERE plan_id=$1',[input.planId]);
  if(last.rows[0]?.revision!==input.expectedRevision)throw Error('Draft revision conflict');
  const revision=input.expectedRevision+1;
  await this.tx.query('INSERT INTO public.saas_plan_draft_edits(plan_id,revision,display_name,description) VALUES($1,$2,$3,$4)',[input.planId,revision,input.displayName,input.description]);
  return Object.freeze({planId:input.planId,revision,displayName:input.displayName,description:input.description,publicationAllowed:false as const,pricePaise:null,limits:null,terms:null});
 }
 async readDraft(planId:string){
  const r=await this.tx.query<{plan_id:string;revision:number;display_name:string;description:string}>('SELECT plan_id,revision,display_name,description FROM public.saas_plan_draft_edits WHERE plan_id=$1 ORDER BY revision DESC LIMIT 1',[planId]);
  const v=r.rows[0];return v?Object.freeze({planId:v.plan_id,revision:v.revision,displayName:v.display_name,description:v.description,publicationAllowed:false as const,pricePaise:null,limits:null,terms:null}):null;
 }
}
