import {performance} from 'node:perf_hooks';
import {hashPassword,verifyPassword,withPasswordBudget} from '../../packages/server/src/identity-crypto.js';
import process from 'node:process';
// Local generated fixture only. Not a substitute for the frozen HTTP negative-cohort timing gate.
const count=Number(process.env.PH2_TIMING_FIXTURE_SAMPLES??10);
if(!Number.isInteger(count)||count<2||count>1000)throw Error('Invalid sample count');
const hash=await hashPassword('synthetic fixture password with no account');
const wrong='synthetic incorrect fixture password';
const known:number[]=[],dummy:number[]=[];
for(let i=0;i<count;i++){
 const order=i%2?[['dummy',null],['known',hash]] as const:[['known',hash],['dummy',null]] as const;
 for(const [kind,stored] of order){const began=performance.now();if(await withPasswordBudget(()=>verifyPassword(wrong,stored)))throw Error('Unexpected fixture credential acceptance');(kind==='known'?known:dummy).push(performance.now()-began)}
}
function summary(raw:number[]){const values=[...raw].sort((a,b)=>a-b);return {p50:Number(values[Math.ceil(values.length*.5)-1]!.toFixed(1)),p95:Number(values[Math.ceil(values.length*.95)-1]!.toFixed(1))}}
console.log(JSON.stringify({synthetic:true,samplesPerClass:count,knownWrong:summary(known),unknownDummy:summary(dummy),maxRSSKiB:process.resourceUsage().maxRSS}));
