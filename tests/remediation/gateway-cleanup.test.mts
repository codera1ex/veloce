import assert from 'node:assert/strict';
import test from 'node:test';
import {syntheticGatewayTransactions, type FixtureClient} from '../../packages/database/src/synthetic-saas-gateway.js';
for (const broken of [true,false]) test('gateway rollback '+(broken?'discards':'returns')+' the connection exactly once',async()=>{
  const original=Error('synthetic query failure'),releases:boolean[]=[],sql:string[]=[];
  const c={query:async(s:string)=>{sql.push(s);if(s.startsWith('BEGIN'))return {rows:[]};if(s==='ROLLBACK'){
    if(broken)throw Error('synthetic rollback failure');return {rows:[]};}throw original;},
    release:(d=false)=>{releases.push(d);}} as FixtureClient;
  const work=syntheticGatewayTransactions({connect:async()=>c},{tenantRef:'fixture-gym',subscriptionRef:'fixture-sub'});
  await assert.rejects(work.run(async()=>{}),e=>e===original);
  assert.equal(sql.at(-1),'ROLLBACK');assert.deepEqual(releases,[broken]);
});
