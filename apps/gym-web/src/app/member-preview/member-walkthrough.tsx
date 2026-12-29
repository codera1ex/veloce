'use client';
import {useState} from 'react';
import {MEMBER_PREVIEW_SCENARIOS,memberMobilePreview,previewMemberDob,formatGymPaise,type MemberPreviewScenario} from '@gym-erp/contracts';

const tabs=['Membership','Payments & dues','Notifications','Profile'] as const;
type Tab=(typeof tabs)[number];
const labels:Record<MemberPreviewScenario,string>={ACTIVE:'Active gym',GRACE:'Gym in grace',EXPIRED:'Expired gym',UNAVAILABLE:'Unavailable gym'};
const statusLabel={PENDING_ACTIVATION:'Pending activation',LAPSED_UNACTIVATED:'Lapsed — not activated',SCHEDULED:'Scheduled',ACTIVE:'Active',EXPIRED:'Expired'};
export function MemberWalkthrough(){
 const [scenario,setScenario]=useState<MemberPreviewScenario>('ACTIVE');
 const [tab,setTab]=useState<Tab>('Membership');
 const [dob,setDob]=useState('2000-01-01');
 const [message,setMessage]=useState('');
 const [dobError,setDobError]=useState(false);
 const view=memberMobilePreview(scenario),detail=view.details;
 const choose=(s:MemberPreviewScenario)=>{setScenario(s);setTab('Membership');setDob('2000-01-01');setMessage('');setDobError(false);};
 const current=detail?.memberships.find(m=>m.status==='ACTIVE');
 const otherTerms=detail?.memberships.filter(m=>m.status!=='ACTIVE').sort((a,b)=>a.status==='EXPIRED'&&b.status!=='EXPIRED'?1:b.status==='EXPIRED'&&a.status!=='EXPIRED'?-1:a.startDate.localeCompare(b.startDate));
 return <div className="space-y-5">
  <fieldset className="rounded-xl border border-slate-300 bg-white p-3">
   <legend className="px-1 text-sm font-semibold">Fictional gym state</legend>
   <div className="grid grid-cols-2 gap-2">{MEMBER_PREVIEW_SCENARIOS.map(s=><label key={s} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-2 py-2 text-sm font-medium"><input type="radio" name="member-scenario" checked={scenario===s} onChange={()=>choose(s)}/>{labels[s]}</label>)}</div>
  </fieldset>
  <p role="status" className={'rounded-xl border p-3 text-sm font-semibold leading-6 '+(scenario==='GRACE'?'border-amber-300 bg-amber-50 text-amber-950':scenario==='EXPIRED'?'border-blue-200 bg-blue-50 text-blue-950':scenario==='UNAVAILABLE'?'border-slate-300 bg-slate-100 text-slate-900':'border-teal-200 bg-teal-50 text-teal-950')}>{scenario==='ACTIVE'?'Active gym example.':scenario==='GRACE'?'Grace warning: gym subscription needs renewal.':scenario==='EXPIRED'?'Read-only example: own information remains visible; DOB edits unavailable.':'Unavailable example. No sample personal tabs shown.'}</p>
  {!detail&&<section aria-label="Unavailable sample" className="rounded-2xl border border-slate-300 bg-white p-5 text-center shadow-sm"><h2 className="text-xl font-bold text-slate-950">Information unavailable</h2><p className="mt-2 text-sm leading-6 text-slate-700">This example hides personal information. A real member would need to contact their gym for help; no support request is sent here.</p></section>}
  {detail&&<section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm" aria-label="Fictional Member app">
   <div className="bg-linear-to-br from-teal-950 to-teal-800 px-4 py-6 text-white"><p className="text-sm text-teal-100">Welcome,</p><p className="mt-1 text-2xl font-bold">{detail.profile.name}</p><p className="mt-1 font-medium text-teal-100">{detail.profile.gymName}</p><p className="mt-3 text-xs text-teal-50">Example business date: <time dateTime={view.businessDate}>{view.businessDate}</time> (IST)</p></div>
   <nav aria-label="Member preview screens" className="grid grid-cols-2 gap-1 border-b border-slate-300 p-2">{tabs.map(t=><button key={t} type="button" aria-pressed={t===tab} aria-controls="member-preview-panel" onClick={()=>{setTab(t);setMessage('');setDobError(false);}} className={'min-h-12 min-w-0 rounded-lg px-2 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 '+(t===tab?'bg-teal-100 text-teal-950':'text-slate-700 hover:bg-slate-100')}>{t}</button>)}</nav>
   <div id="member-preview-panel" className="space-y-4 p-4">
    <h2 className="text-xl font-bold">{tab}</h2>
    {tab==='Membership'&&<>
     <section aria-label="Current membership" className="rounded-2xl border border-teal-200 bg-teal-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-teal-900">Current membership</p>
      {current?<><h3 className="mt-2 text-lg font-bold text-teal-950">{current.planName}</h3><span className="mt-2 inline-block rounded-full bg-teal-900 px-3 py-1 text-xs font-bold text-white">Active</span><dl className="mt-4 grid grid-cols-2 gap-2 text-sm"><div><dt className="text-teal-800">Starts</dt><dd className="font-semibold"><time dateTime={current.startDate}>{current.startDate}</time></dd></div><div><dt className="text-teal-800">Expires (exclusive)</dt><dd className="font-semibold"><time dateTime={current.endDate}>{current.endDate}</time></dd></div></dl><p className="mt-3 text-xs leading-5 text-teal-900">The end date is not an active day. All dates use IST.</p></>:<p className="mt-2 text-sm">No active example period.</p>}
     </section>
     <h3 className="text-sm font-bold text-slate-800">Upcoming and previous periods</h3>
     {otherTerms?.map(m=><article key={m.startDate} className="rounded-xl border border-slate-300 p-3"><p className="font-semibold">{m.planName}</p><p className={(m.status==='EXPIRED'||m.status==='LAPSED_UNACTIVATED')?'text-sm font-medium text-slate-600':'text-sm font-medium text-teal-800'}>{statusLabel[m.status]}</p><p className="mt-2 text-sm text-slate-700">Starts <time dateTime={m.startDate}>{m.startDate}</time><br/>Expires at start of <time dateTime={m.endDate}>{m.endDate}</time> (IST)</p></article>)}
    </>}
    {tab==='Payments & dues'&&<>
     <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-950">Outstanding balance</p><p className="mt-1 text-3xl font-bold tabular-nums text-amber-950">{formatGymPaise(detail.dues.outstandingPaise)}</p><p className="mt-2 text-sm font-medium text-amber-900">Due now: {formatGymPaise(detail.dues.dueNowPaise)}</p></div>
     {detail.dues.balances.map(b=><p className="text-sm" key={b.chargeRef}>Agreed due date: <time dateTime={b.dueDate}>{b.dueDate}</time></p>)}
     <h3 className="font-semibold">Payment history</h3>{detail.receipts.map(r=><article key={r.ref} className="rounded-lg border border-slate-300 p-3"><p className="font-semibold">{formatGymPaise(r.amountPaise)}</p><p className="text-sm"><time dateTime={r.date}>{r.date}</time> · {r.reversed?'Reversed example':'Recorded example'}</p></article>)}<p className="text-xs text-slate-600">No payment or membership activation occurs.</p>
    </>}
    {tab==='Notifications'&&detail.notifications.map(n=><article key={n.title} className="rounded-xl border border-slate-300 p-3"><h3 className="font-semibold">{n.title}</h3><time className="text-xs text-slate-600" dateTime={n.publishedDate}>{n.publishedDate}</time><p className="mt-2 text-sm">{n.message}</p></article>)}
    {tab==='Profile'&&<>
     <dl className="space-y-3 divide-y divide-slate-200 rounded-xl border border-slate-300 p-3 text-sm"><div><dt className="font-semibold">Name</dt><dd>{detail.profile.name}</dd></div><div><dt className="font-semibold">Member code</dt><dd>{detail.profile.memberCode}</dd></div><div><dt className="font-semibold">Original sample DOB</dt><dd><time dateTime={detail.profile.dob}>{detail.profile.dob}</time></dd></div></dl>
     {view.canEditSampleDob?<form className="space-y-2" noValidate onSubmit={e=>{e.preventDefault();try{setMessage('Sample DOB preview: '+previewMemberDob(scenario,dob).sampleDob+'. Nothing saved.');setDobError(false);}catch{setMessage('Use a valid fictional birth date no later than the example business date.');setDobError(true);}}}>
      <label className="block text-sm font-semibold" htmlFor="sample-dob">Fictional date of birth only</label><input id="sample-dob" type="date" value={dob} max={view.businessDate} onChange={e=>{setDob(e.target.value);setMessage('');setDobError(false);}} aria-invalid={dobError} aria-describedby="sample-dob-feedback" className="block min-h-11 w-full min-w-0 rounded-lg border border-slate-400 p-2 focus-visible:outline-2 focus-visible:outline-offset-2" required/>
      <button type="submit" className="min-h-11 rounded-lg bg-teal-900 px-4 py-2 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2">Preview DOB change</button>
     </form>:<p className="text-sm font-semibold">DOB editing disabled in read-only mode.</p>}
     <p id="sample-dob-feedback" aria-live="polite" className={'text-sm leading-5 '+(dobError?'font-semibold text-red-800':'text-slate-700')}>{message}</p>
    </>}
   </div>
  </section>}
  <p className="text-xs leading-5 text-slate-600">No account, gym switch, login, device registration, payment, notification send or profile update is performed.</p>
 </div>;
}
