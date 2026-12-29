'use client';

import {useState} from 'react';
import {emptyNotificationFixture,stageNotificationFixture,projectNotificationFixture,projectNotificationFixtureHistory,selectReviewedNotificationTemplateExample} from '@gym-erp/contracts';
import {QuotaWalkthrough} from './quota-walkthrough';
import {AttemptWalkthrough} from './attempt-walkthrough';
import type {NotificationChannel,NotificationFixtureEligibility,NotificationFixtureEvent,NotificationTemplateExample} from '@gym-erp/contracts';

const scheduled='2027-01-01T08:00:00.000Z',after='2027-01-01T09:00:00.000Z';
const eligible:NotificationFixtureEligibility={gym:'ACTIVE',member:'ACTIVE',preference:'OPTED_IN',evidence:'VERIFIED_SAMPLE',authority:'DOCUMENTED_SAMPLE',templateReady:true,routeReady:true,quotaReady:true};
const examples=[
 {label:'In-app published example',channel:'IN_APP',eligibility:eligible,at:after,outcome:null},
 {label:'Push before due time',channel:'PUSH',eligibility:eligible,at:'2027-01-01T07:00:00.000Z',outcome:null},
 {label:'SMS accepted example',channel:'SMS',eligibility:eligible,at:after,outcome:'ACCEPTED'},
 {label:'WhatsApp unknown example',channel:'WHATSAPP',eligibility:eligible,at:after,outcome:'UNKNOWN'},
 {label:'Withdrawn preference',channel:'SMS',eligibility:{...eligible,preference:'WITHDRAWN'},at:after,outcome:null},
 {label:'Expired gym subscription',channel:'PUSH',eligibility:{...eligible,gym:'EXPIRED'},at:after,outcome:null},
 {label:'Unconfirmed quota',channel:'WHATSAPP',eligibility:{...eligible,quotaReady:false},at:after,outcome:null}
] satisfies readonly {label:string;channel:NotificationChannel;eligibility:NotificationFixtureEligibility;at:string;outcome:'ACCEPTED'|'UNKNOWN'|null}[];
const labels:Record<string,string>={QUEUED:'Queued example',READY_SAMPLE:'Ready example only',PUBLISHED_SAMPLE:'Published in-app example',ACCEPTED_SAMPLE:'Accepted example · not delivered',DELIVERED_SAMPLE:'Delivered example only',UNKNOWN_HOLD:'Unknown · manual review',FAILED_SAMPLE:'Failed example',SUPPRESSED:'Suppressed example',REVIEW_HOLD:'Manual review hold'};
const channelLabels:Record<NotificationChannel,string>={IN_APP:'In-app',PUSH:'Android push (FCM)',SMS:'SMS',WHATSAPP:'Official WhatsApp'};
export function NotificationWalkthrough(){
 const [selected,setSelected]=useState(0),example=examples[selected]!;
 const reviewed:NotificationTemplateExample={templateRef:'sample-template-'+example.channel.toLowerCase().replaceAll('_','-'),version:1,channel:example.channel,classification:'OPTIONAL',body:'A fictional gym reminder is ready for review.',review:'REVIEWED_SAMPLE'};
 const selectedTemplate=selectReviewedNotificationTemplateExample([reviewed],{templateRef:reviewed.templateRef,version:1,channel:example.channel,classification:'OPTIONAL'});
 const entries:NotificationFixtureEvent[]=[{kind:'SCHEDULE',ref:'sample-delivery',at:'2027-01-01T06:00:00.000Z',message:{sourceKind:'RULE',sourceRef:'sample-rule',obligationRef:'sample-obligation',occurrenceSlot:scheduled+'#1',recipientRef:'sample-member',channel:example.channel,templateRef:selectedTemplate.templateRef,templateVersion:selectedTemplate.version,body:selectedTemplate.body,classification:'OPTIONAL',dueAt:scheduled}},{kind:'REVIEW',ref:'sample-review',at:example.at,deliveryRef:'sample-delivery',eligibility:example.eligibility}];
 if(example.outcome)entries.push({kind:'OUTCOME_SAMPLE',ref:'sample-outcome',at:after,deliveryRef:'sample-delivery',outcome:example.outcome});
 const state=entries.reduce(stageNotificationFixture,emptyNotificationFixture()),p=projectNotificationFixture(state,after),delivery=p.deliveries[0]!;
 const history=projectNotificationFixtureHistory(state,'sample-member',after,'EXPIRED');
 return <section className="mt-8" aria-labelledby="samples">
  <h2 id="samples" className="text-xl font-bold text-slate-950">Choose a fictional outcome</h2>
  <fieldset className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
   <legend className="mb-3 font-semibold">Example notification</legend>
   {examples.map((item,i)=><label key={item.label} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-teal-700 p-3 text-sm font-semibold"><input type="radio" name="notification-example" checked={selected===i} onChange={()=>setSelected(i)} className="h-5 w-5 shrink-0 accent-teal-700"/>{item.label}</label>)}
  </fieldset>
  <div role="status" className="mt-6 rounded-2xl border border-slate-300 bg-slate-50 p-5">
   <h3 className="text-lg font-bold">{labels[delivery.status]}</h3>
   <p className="mt-2 text-slate-700">{channelLabels[delivery.message.channel]} · fictional template v{delivery.message.templateVersion}</p>
   <p className="mt-2 text-sm">Due: <time dateTime={scheduled}>1 Jan 2027, 13:30 IST</time></p>
   <p className="mt-3 rounded-lg bg-white p-3">{delivery.message.body}</p>
   <p className="mt-3 text-sm font-semibold">{delivery.reviewRequired?'Manual reconciliation required; no retry.':'No real dispatch or provider effect.'}</p>
   <p className="mt-3 text-sm">Own in-app history example (expired read-only): {history.length?history[0]!.content:'No published example'}</p>
   <p className="mt-3 text-sm text-teal-950">No actual notification was queued, published, or sent. No real device registration or sender is connected.</p>
  </div>
  <QuotaWalkthrough/>
  <AttemptWalkthrough/>
 </section>;
}
