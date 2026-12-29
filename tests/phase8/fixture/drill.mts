import assert from 'node:assert/strict';
import {applySample,inspectSample,publishedSample,type FixtureStore} from './ledger.mjs';

const a='fixture-gym-a',b='fixture-gym-b',ada='fixture-ada',bea='fixture-bea',cai='fixture-cai';
const jan='2030-01-02T04:00:00.000Z',early='2030-01-02T03:59:59.999Z',dawn='2030-01-02T02:29:59.999Z';
const quiet='2030-01-01T15:30:00.000Z',open='2030-01-02T02:30:00.000Z',feb='2030-02-01T04:00:00.000Z';
export async function exercise(store:FixtureStore,concurrent:boolean,raceStore:FixtureStore=store){
  const send=(c:unknown)=>applySample(store,a,c);
  const schedule=(id:string,member:string,channel:string,slot:number,due=jan,version=1,at=quiet)=>({id,at,op:'SCHEDULE',member,channel,slot,due,version});
  const review=(id:string,delivery:string,member:string,at=jan)=>({id,at,op:'REVIEW',delivery,member});
  const first=schedule('fx-in',ada,'IN_APP',1);
  assert.equal((await send(first)).sequence,1);
  assert.equal((await send({...first,version:1})).replayed,true);
  await assert.rejects(send({...first,version:2}),/Changed sample/);
  await assert.rejects(send({...first,id:'fx-different'}),/Occurrence/);
  await assert.rejects(send({...first,id:'fx-resched',due:feb}),/immutable/);
  await assert.rejects(send({...first,id:'fx-unapproved',channel:'EMAIL'}),/Unsupported/);
  await assert.rejects(send({...first,id:'fx-destination',address:'not-a-destination'}),/Unexpected/);
  await send(schedule('fx-sms',ada,'SMS',1));await send(schedule('fx-rival',bea,'SMS',1));
  await send(schedule('fx-unknown-pref',cai,'PUSH',1));await send(schedule('fx-hidden',bea,'IN_APP',1,jan,2));
  await send(schedule('fx-push',ada,'PUSH',1));await send(schedule('fx-quiet',bea,'IN_APP',2,quiet,2));
  await assert.rejects(send(review('fx-before','fx-in',ada,early)),/not yet due/);
  await assert.rejects(send(review('fx-night','fx-quiet',bea,quiet)),/quiet hours/);
  await assert.rejects(send(review('fx-dawn','fx-quiet',bea,dawn)),/quiet hours/);
  await send(review('fx-open','fx-quiet',bea,open));
  await assert.rejects(send(review('fx-other','fx-in',bea)),/mismatch/);
  await assert.rejects(applySample(store,b,review('fx-other','fx-in',ada)),/mismatch/);
  await send(review('fx-publish','fx-in',ada));await send(review('fx-ready','fx-sms',ada));
  await assert.rejects(send(review('fx-rival-ready','fx-rival',bea)),/cap exceeded/);
  await send(review('fx-unknown-review','fx-unknown-pref',cai));await send(review('fx-inflight','fx-push',ada));
  await send({op:'WITHDRAW',id:'fx-withdraw',at:jan,member:ada,channel:'PUSH'});
  const u={op:'UNKNOWN',id:'fx-unsure',at:jan,member:ada,delivery:'fx-sms'};await send(u);await send(u);
  const held=await inspectSample(store,a,jan);
  assert.equal(held.notices.find(x=>x.ref==='fx-unknown-pref')?.status,'REVIEW_HOLD');
  assert.equal(held.notices.find(x=>x.ref==='fx-rival')?.status,'QUEUED'); // failed reservation rolls every stream back
  assert.equal(held.notices.find(x=>x.ref==='fx-push')?.status,'UNKNOWN_HOLD');
  assert.equal(held.quota.reservations.filter(x=>x.unknown&&x.outstandingUnits==='1').length,2);
  assert.equal(held.attempts.filter(x=>x.nextRetryAt!==null).length,0);
  await send(schedule('fx-after-withdraw',ada,'PUSH',2,jan,1,jan));
  await assert.rejects(send(review('fx-no-reopen','fx-after-withdraw',ada)),/not pending/);
  assert.deepEqual((await publishedSample(store,a,ada,early)),[]);
  assert.deepEqual((await publishedSample(store,a,ada,jan)).map(x=>[x.ref,x.content]),[['fx-in','Sample membership reminder.']]);
  assert.deepEqual((await publishedSample(store,a,bea,jan)).map(x=>[x.ref,x.content]),[['fx-quiet','Sample membership reminder, revised.']]);
  assert.deepEqual(await publishedSample(store,b,ada,jan),[]);
  await send({op:'RESTRICT',id:'fx-lock',at:jan});
  assert.deepEqual(await publishedSample(store,a,ada,jan),[]);assert.deepEqual(await publishedSample(store,a,bea,open),[]);
  assert.equal((await inspectSample(store,a,jan)).notices.find(d=>d.ref==='fx-in')?.status,'PUBLISHED_SAMPLE');
  const settle={op:'RECONCILE_UNUSED',id:'fx-reviewed',at:feb,member:ada,delivery:'fx-sms'};await send(settle);await send(settle);
  await assert.rejects(send({...settle,id:'fx-twice'}),/unknown required/);
  await send({...settle,op:'RECONCILE_BILLABLE',id:'fx-reviewed-push',delivery:'fx-push'});
  const z=await inspectSample(store,a,feb),sms=z.quota.periods.filter(v=>v.channel==='SMS');
  assert.equal(sms[0]?.releasedUnits,'1');assert.equal(sms[1]?.releasedUnits,'0');assert.equal(sms[1]?.availableUnits,'1');
  assert.equal(z.quota.periods.find(v=>v.periodRef==='period-PUSH-1')?.consumedUnits,'1');
  assert.equal(z.notices.find(x=>x.ref==='fx-hidden')?.status,'SUPPRESSED');assert.equal(z.notices.find(x=>x.ref==='fx-sms')?.status,'UNKNOWN_HOLD');
  assert.equal(z.deliveryEnabled,false);
  // A storage failure AFTER the actual INSERT must roll back the journal too.
  const failure:FixtureStore={transaction(g,work){return store.transaction(g,t=>work({...t,async append(...args){await t.append(...args);throw Error('injected after insert');}}));}};
  const s=schedule('fx-fault',ada,'SMS',4,feb,2,feb);
  await assert.rejects(applySample(failure,a,s),/injected after insert/);
  assert.equal((await applySample(store,a,s)).replayed,false);
  // A native pool races two separate connections; the WASM path only claims serialized verification.
  for(const [id,member] of [['fx-b1',ada],['fx-b2',bea]] as const)await applySample(store,b,schedule(id,member,'SMS',1));
  const work=[()=>applySample(raceStore,b,review('fx-br1','fx-b1',ada)),()=>applySample(raceStore,b,review('fx-br2','fx-b2',bea))];
  const results=concurrent?await Promise.allSettled(work.map(f=>f())):
    [...await Promise.allSettled([work[0]!()]),...await Promise.allSettled([work[1]!()])];
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.match(String(results.find(r=>r.status==='rejected')?.reason),/cap exceeded/);
  const race=await inspectSample(store,b,jan);assert.equal(race.quota.reservations.length,1);assert.equal(race.attempts.length,1);
  assert.equal(race.notices.filter(r=>r.status==='QUEUED').length,1);
}
export async function verifyReopen(store:FixtureStore){
  assert.equal((await inspectSample(store,'fixture-gym-a',feb)).quota.periods.find(p=>p.periodRef==='period-PUSH-1')?.consumedUnits,'1');
  assert.equal((await inspectSample(store,'fixture-gym-b',feb)).quota.reservations.length,1);
  assert.deepEqual(await publishedSample(store,'fixture-gym-a',ada,feb),[]);
  assert.equal((await inspectSample(store,'fixture-gym-a',feb)).notices.find(d=>d.ref==='fx-in')?.status,'PUBLISHED_SAMPLE');
}
