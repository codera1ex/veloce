import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {Buffer} from 'node:buffer';

const shaPattern=/^[a-f0-9]{40}$/;
const refPattern=/^[A-Z][A-Z0-9-]{2,63}$/;
const outcomes=['NOT_REPORTED','REPORTED_PASS','REPORTED_FAIL'];
const roleOutcomes=Object.freeze({
  admin:['enrollment','signInMfa','recovery'],
  owner:['onboarding','activation','signIn','onboardingState']
});
const exactKeys=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const refOrNull=value=>value===null||(typeof value==='string'&&refPattern.test(value));
const utcOrNull=value=>value===null||(typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value);
function requireFormat(accepted){if(!accepted)throw Error('Invalid redacted lifecycle evidence format');}

/** Offline administrative summary of *reported* references and outcomes only.
 * It does not verify proof, identity, custody, producer availability, or authority;
 * never import it into an application or use it to authorize an operation. */
export function summarizeLifecycleEvidence(value,expectedCandidate){
  requireFormat(typeof expectedCandidate==='string'&&shaPattern.test(expectedCandidate));
  requireFormat(exactKeys(value,['candidateSha','stageReceiptRef','roles']));
  if(value.candidateSha!==expectedCandidate)throw Error('Evidence candidate mismatch');
  requireFormat(refOrNull(value.stageReceiptRef)&&exactKeys(value.roles,['admin','owner']));
  const roles={};
  for(const [role,steps] of Object.entries(roleOutcomes)){
    const row=value.roles[role];
    requireFormat(exactKeys(row,['prerequisiteReceiptRef','operatorAttestationRef','observedAtUtc','outcomes']));
    requireFormat(refOrNull(row.prerequisiteReceiptRef)&&refOrNull(row.operatorAttestationRef)&&utcOrNull(row.observedAtUtc));
    requireFormat(exactKeys(row.outcomes,steps)&&steps.every(key=>outcomes.includes(row.outcomes[key])));
    const reported=Object.fromEntries(steps.map(key=>[key,row.outcomes[key]]));
    const allReportedPass=steps.every(key=>reported[key]==='REPORTED_PASS');
    const reportedFailure=steps.some(key=>reported[key]==='REPORTED_FAIL');
    const referencesPresent=value.stageReceiptRef!==null&&row.prerequisiteReceiptRef!==null&&row.operatorAttestationRef!==null&&row.observedAtUtc!==null;
    const followUp=role==='owner'?'OPEN_INITIAL_LIFECYCLE_SERVICE_UNAVAILABLE':
      reportedFailure?'OPEN_REPORTED_FAILURE':
      !referencesPresent?'OPEN_MISSING_EVIDENCE_REFERENCES':
      !allReportedPass?'OPEN_WORKFLOW_NOT_FULLY_REPORTED':
      'REPORTED_METADATA_COMPLETE_REQUIRES_INDEPENDENT_REVIEW';
    roles[role]={
      service:role==='admin'?'EXISTING_ADAPTER_EXTERNAL_CUSTODY_NOT_ESTABLISHED':'INITIAL_ONBOARDING_ISSUER_AND_SCOPED_WRITER_UNAVAILABLE',
      reportedOutcomes:reported,referencesPresent,followUp,persistentTargetReadiness:'OPEN'
    };
  }
  return {scope:'redacted operator-reported metadata only',candidateSha:expectedCandidate,roles,
    independentAcceptance:'OPEN',actualVerifiedCustody:'NOT_ESTABLISHED',runtimeEnablementAllowed:false,phaseLockAllowed:false};
}


// JSON.parse establishes valid grammar. Scan its original text iteratively,
// retaining a Set only for each open object; compare decoded property names,
// not their textual escape spellings. Never echo input on a parsing failure.
function parseUniqueJson(source){
  try{
    const value=JSON.parse(source);
    const stack=[];
    for(let i=0;i<source.length;i++){
      const ch=source[i];
      if(ch==='"'){
        const start=i;
        for(i++;source[i]!=='"';i++)if(source[i]==='\\')i++;
        const frame=stack.at(-1);
        if(frame?.keys&&frame.expectKey){
          const key=JSON.parse(source.slice(start,i+1));
          if(frame.keys.has(key))throw Error('Duplicate property');
          frame.keys.add(key);
          frame.expectKey=false;
        }
      }else if(ch==='{')stack.push({keys:new Set(),expectKey:true});
      else if(ch==='[')stack.push({});
      else if(ch==='}'||ch===']')stack.pop();
      else if(ch===','){
        const frame=stack.at(-1);
        if(frame?.keys)frame.expectKey=true;
      }
    }
    return value;
  }catch{throw Error('Invalid redacted lifecycle evidence JSON')}
}

async function main(){
  const expected=process.argv[2];
  if(process.argv.length!==3||!shaPattern.test(expected??''))throw Error('Expected the exact candidate SHA as the only argument');
  const chunks=[];let size=0;
  for await(const chunk of process.stdin){
    size+=chunk.length;
    if(size>8192)throw Error('Redacted evidence exceeds 8 KiB');
    chunks.push(chunk);
  }
  const parsed=parseUniqueJson(Buffer.concat(chunks).toString('utf8'));
  console.log(JSON.stringify(summarizeLifecycleEvidence(parsed,expected),null,2));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(error=>{console.error(error instanceof Error?error.message:'Evidence summary unavailable');process.exitCode=2});
}
