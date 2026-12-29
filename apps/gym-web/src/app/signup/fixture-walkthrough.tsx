'use client';

import {useEffect,useRef,useState} from 'react';
import {fixtureScenarios,parseFixtureIntent,fixtureReceipt,fixtureSubscription,getSyntheticSaasCatalog,type FixtureReceipt,type FixtureScenario,type FixtureSubscription} from '@gym-erp/contracts';

/** Local walkthrough; never submits data, verifies identity or calls an API. */
export function FixtureWalkthrough(){
 const [scenario,setScenario]=useState<FixtureScenario>('SELF_SIGNUP');
 const [receipt,setReceipt]=useState<FixtureReceipt|null>(null);
 const [projection,setProjection]=useState<FixtureSubscription>(fixtureSubscription());
 const startButton=useRef<HTMLButtonElement>(null);
 const firstExampleButton=useRef<HTMLButtonElement>(null);
 const resetButton=useRef<HTMLButtonElement>(null);
 const nextFocus=useRef<'start'|'example'|'reset'|null>(null);
 const catalog=getSyntheticSaasCatalog();
 const selected=projection.subscription?catalog.plans.find(plan=>plan.planVersionId===projection.subscription?.planVersionId):undefined;
 const button='min-h-11 rounded-lg border border-teal-800 px-4 py-2 font-semibold text-teal-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800';
 // Actions replace or disable controls. Move focus only after a user action
 // and the corresponding render, not on initial page load.
 useEffect(()=>{
  const target=nextFocus.current;
  if(target===null)return;
  nextFocus.current=null;
  const element=target==='start'?startButton.current:target==='example'?firstExampleButton.current:resetButton.current;
  element?.focus();
 },[receipt,projection]);
 function start(){
  const example=fixtureScenarios.find(s=>s.scenario===scenario);
  if(!example)return;
  const intent=parseFixtureIntent({scenario,requestRef:example.requestRef});
  if(intent){nextFocus.current='example';setReceipt(fixtureReceipt(intent));setProjection(fixtureSubscription());}
 }
 function select(planVersionId:string){
  nextFocus.current='reset';setProjection(fixtureSubscription(planVersionId));
 }
 function reset(){nextFocus.current='start';setReceipt(null);setProjection(fixtureSubscription());}
 return <section className="mt-8 rounded-2xl border border-slate-300 bg-white p-5 sm:p-7" aria-labelledby="fixture-walkthrough-title">
  <h2 id="fixture-walkthrough-title" className="text-xl font-bold text-slate-950">Try an illustrative onboarding walkthrough</h2>
  <p className="mt-2 text-slate-700">Choose a fictional scenario and inspect its example states. This is local to this page; no account, request, verification or plan choice is transmitted or saved.</p>
  <fieldset disabled={receipt!==null} className="mt-5 space-y-3">
   <legend className="font-semibold text-slate-950">Fictional scenario</legend>
   {fixtureScenarios.map(s=><label key={s.scenario} className="flex min-h-11 items-center gap-3 text-slate-800"><input type="radio" name="fixture-scenario" value={s.scenario} checked={scenario===s.scenario} onChange={()=>setScenario(s.scenario)}/>{s.label}</label>)}
  </fieldset>
  {!receipt&&<button ref={startButton} className={button} type="button" onClick={start}>Show sample receipt</button>}
  <div role="status" aria-live="polite" aria-atomic="true" className="mt-5 rounded-lg bg-teal-50 p-4 text-teal-950">
   {receipt?<>
    <p className="font-semibold">Example receipt · {receipt.outcome}</p>
    <p className="mt-1 text-sm">Receipt snapshot: Owner PENDING_SETUP, mailbox unverified; tenant NO_PLAN. The fictional reference cannot be redeemed.</p>
    <div className="mt-3 border-t border-teal-200 pt-3">
     <p className="font-semibold">Separate hypothetical selection example</p>
     <p className="mt-1 text-sm">Illustrative subscription: {projection.state}. This example does not change the receipt snapshot or represent identity verification.</p>
     {selected&&<p className="mt-1 text-sm">Selected example: {selected.name} v{selected.version}. Reset the walkthrough to inspect a different example.</p>}
     {projection.subscription&&<p className="mt-1 text-sm">No service dates or trial; no operational access.</p>}
    </div>
   </>:<p className="text-sm">No example receipt shown. Choose a scenario and show its sample receipt.</p>}
  </div>
  {receipt&&<>
   <p className="mt-5 text-sm text-slate-700">Inspect a separate hypothetical verified-Owner plan example. Actual plan selection is unavailable.</p>
   <div className="mt-3 flex flex-wrap gap-3">
    {catalog.plans.map((p,index)=><button ref={index===0?firstExampleButton:undefined} type="button" className={button+' disabled:cursor-not-allowed disabled:opacity-60'} key={p.planVersionId} disabled={projection.subscription!==null} onClick={()=>select(p.planVersionId)}>Show {p.name} example</button>)}
    <button ref={resetButton} type="button" className={button} onClick={reset}>Reset walkthrough</button>
   </div>
  </>}
 </section>;
}
