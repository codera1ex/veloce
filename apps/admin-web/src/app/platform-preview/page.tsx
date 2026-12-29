import {
 buildSaasPlanStructureDraft,projectSubscription,tenantAccessUpperBounds,
 PHASE4_APPROVED_POLICY,SAAS_FIXED_CYCLE_POLICY,
 type AdministrativeState,type BillingState
} from '@gym-erp/contracts';
import {formatInrFromPaise,parsePaiseString} from '@gym-erp/validation';

export const dynamic='force-dynamic';
export const metadata={title:'Platform operations preview',robots:{index:false,follow:false}};
const samples=[
 {id:'example-a',label:'Example A',description:'Active subscription without administrative restriction',selected:true,periods:[{startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-31T00:00:00.000Z'}],now:'2027-01-15T00:00:00.000Z',admin:'NONE' as const},
 {id:'example-b',label:'Example B',description:'Grace period with a separate suspension',selected:true,periods:[{startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-31T00:00:00.000Z'}],now:'2027-02-01T00:00:00.000Z',admin:'SUSPENDED' as const},
 {id:'example-c',label:'Example C',description:'Expired subscription without administrative restriction',selected:true,periods:[{startsAt:'2027-01-01T00:00:00.000Z',endsAt:'2027-01-31T00:00:00.000Z'}],now:'2027-02-04T00:00:00.000Z',admin:'NONE' as const}
];
const billingLabels:Record<BillingState,string>={
 NO_PLAN:'No plan selected',PENDING_ACTIVATION:'Pending activation',ACTIVE:'Active',GRACE_PERIOD:'Grace period',EXPIRED:'Expired'
};
const adminLabels:Record<AdministrativeState,string>={
 NONE:'No administrative restriction',LOCKED:'Locked',SUSPENDED:'Suspended',ARCHIVED:'Archived',DELETED:'Deleted'
};
type AccessBound=ReturnType<typeof tenantAccessUpperBounds>['owner'|'staff'|'member'];
const accessLabels:Record<AccessBound,string>={
 DENIED:'Denied',ONBOARDING_BILLING_ONLY:'Onboarding and billing only',BILLING_ONLY:'Billing only',OWN_READ_ONLY:'Own records, read only',AUTHORIZED_OPERATIONS:'Authorized operations only'
};
const formatter=new Intl.DateTimeFormat('en-IN',{
 timeZone:SAAS_FIXED_CYCLE_POLICY.timeZone,year:'numeric',month:'short',day:'2-digit',
 hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
function PreviewTime({value}:{value:string|null}){
 return value===null?<span>Not applicable</span>:<time dateTime={value}>{formatter.format(new Date(value))} IST</time>;
}
function StateText({label,code}:{label:string;code:string}){
 return <><span className="font-medium text-white">{label}</span><span aria-hidden="true" className="block break-words text-xs text-slate-400">{code}</span></>;
}

export default function PlatformPreview(){
 const draft=buildSaasPlanStructureDraft();
 const pilotPrice=formatInrFromPaise(parsePaiseString(PHASE4_APPROVED_POLICY.pilotPricePaise));
 return <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16">
  <header className="border-b border-slate-700 pb-6">
   <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">Platform · Phase 4 development preview</p>
   <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Platform operations preview</h1>
   <p className="mt-3 max-w-3xl leading-7 text-slate-300">Fictional development examples only. No real tenant records, payments, grants, published prices or operator commands. The actual platform workflows stay unavailable pending approved authority and configuration.</p>
  </header>
  <section className="mt-8" aria-labelledby="catalog">
   <h2 id="catalog" className="text-2xl font-bold text-white">Unpublished plan structure</h2>
   <p className="mt-2 text-slate-300">Fixed 30 / 365-day cycle options. Published plan prices, limits and terms remain pending.</p>
   <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {draft.options.map(o=><li key={`${o.tier}:${o.billingOption}`} className="rounded-xl border border-slate-600 bg-slate-800 p-4">
     <h3 className="font-semibold text-white">{o.tier} · {o.billingOption==='MONTHLY'?'Monthly':'Annual'}</h3>
     <p className="mt-1 text-sm text-slate-300">{o.durationDays} days · Unpublished · No price configured</p>
    </li>)}
   </ul>
  </section>
  <section className="mt-9" aria-labelledby="ledger">
   <h2 id="ledger" className="text-2xl font-bold text-white">Subscription and administrative axes</h2>
   <p className="mt-2 text-slate-300">Examples are computed from fictional entitlement periods. Grace is exactly 72 hours from expiry; administrative restrictions remain independent. All displayed dates and times use India Standard Time (IST).</p>
   <div className="mt-4 grid gap-3 lg:grid-cols-3">
    {samples.map(sample=>{const p=projectSubscription(sample),rights=tenantAccessUpperBounds(p.state,sample.admin);return <article key={sample.id} aria-labelledby={sample.id} className="min-w-0 rounded-xl border border-slate-600 bg-slate-800 p-5">
     <h3 id={sample.id} className="font-semibold text-white">{sample.label}</h3>
     <p className="mt-1 text-sm text-slate-300">{sample.description}.</p>
     <dl className="mt-4 space-y-3 text-sm text-slate-300">
      <div><dt className="font-semibold text-cyan-200">As of</dt><dd><PreviewTime value={sample.now}/></dd></div>
      <div><dt className="font-semibold text-cyan-200">Service period ends</dt><dd><PreviewTime value={p.currentPeriodEnd}/></dd></div>
      <div><dt className="font-semibold text-cyan-200">Grace ends</dt><dd><PreviewTime value={p.graceEndsAt}/></dd></div>
      <div><dt className="font-semibold text-cyan-200">Billing</dt><dd><StateText label={billingLabels[p.state]} code={p.state}/></dd></div>
      <div><dt className="font-semibold text-cyan-200">Administrative</dt><dd><StateText label={adminLabels[sample.admin]} code={sample.admin}/></dd></div>
     </dl>
     <h4 className="mt-4 border-t border-slate-600 pt-3 text-sm font-semibold text-cyan-200">Access upper bounds</h4>
     <dl className="mt-2 space-y-2 text-sm text-slate-300">
      <div><dt>Owner</dt><dd><StateText label={accessLabels[rights.owner]} code={rights.owner}/></dd></div>
      <div><dt>Staff</dt><dd><StateText label={accessLabels[rights.staff]} code={rights.staff}/></dd></div>
      <div><dt>Member</dt><dd><StateText label={accessLabels[rights.member]} code={rights.member}/></dd></div>
     </dl>
     <p className="mt-3 text-xs text-slate-300">Illustrative limits only. Actual permissions and authorization are not established here.</p>
    </article>})}
   </div>
  </section>
  <section className="mt-9 rounded-xl border border-slate-600 bg-slate-800 p-5" aria-labelledby="commands">
   <h2 id="commands" className="text-xl font-bold text-white">Future platform operations</h2>
   <p className="mt-2 text-slate-300">Offline receipt recording is separate from an approved entitlement period. Plan changes are prospective from the next period start. Archive precedes a deletion request; separate reviewer approval is required and execution is not in Phase 4.</p>
   <ul className="mt-4 space-y-2 text-slate-300">
    <li>Plan version and publication: unavailable</li>
    <li>{PHASE4_APPROVED_POLICY.pilotDays}-day free manual pilot · <span className="font-medium text-white">{pilotPrice}</span> (pilot only); explicit paid conversion: unavailable</li>
    <li>Offline money receipt: unavailable</li>
    <li>Restriction, archive and separate reviewer approval: unavailable</li>
   </ul>
   <h3 className="mt-5 border-t border-slate-600 pt-4 font-semibold text-white">SaaS financial review policy</h3>
   <p className="mt-2 text-sm text-slate-300">Review only. No actual refund, payment, access change or entitlement effect is available in this preview.</p>
   <ul className="mt-3 space-y-2 text-sm text-slate-300">
    <li>Cancellation: Admin review per request; no automatic cancellation.</li>
    <li>Refund: full original amount only after review; no partial refund.</li>
    <li>Late, duplicate, ambiguous or conflicting receipts: manual reconciliation hold; no automatic additional period or refund.</li>
   </ul>
  </section>
  <a href="/" className="mt-8 inline-flex min-h-11 items-center rounded-lg border border-cyan-300 px-4 py-2 font-semibold text-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">Back to Admin shell</a>
 </main>;
}
