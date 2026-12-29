import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import process from 'node:process';
import {Buffer} from 'node:buffer';
import {summarizeLifecycleEvidence} from './lifecycle-readiness-report.mjs';

const candidate='a'.repeat(40);
const receipt=()=>({candidateSha:candidate,stageReceiptRef:null,roles:{
  admin:{prerequisiteReceiptRef:null,operatorAttestationRef:null,observedAtUtc:null,
    outcomes:{enrollment:'NOT_REPORTED',signInMfa:'NOT_REPORTED',recovery:'NOT_REPORTED'}},
  owner:{prerequisiteReceiptRef:null,operatorAttestationRef:null,observedAtUtc:null,
    outcomes:{onboarding:'NOT_REPORTED',activation:'NOT_REPORTED',signIn:'NOT_REPORTED',onboardingState:'NOT_REPORTED'}}
}});
test('missing evidence and unsupported Owner service remain explicitly OPEN',()=>{
 const result=summarizeLifecycleEvidence(receipt(),candidate);
 assert.equal(result.roles.admin.followUp,'OPEN_MISSING_EVIDENCE_REFERENCES');
 assert.equal(result.roles.owner.followUp,'OPEN_INITIAL_LIFECYCLE_SERVICE_UNAVAILABLE');
 assert.equal(result.actualVerifiedCustody,'NOT_ESTABLISHED');
 assert.equal(result.runtimeEnablementAllowed,false);
 assert.equal(result.phaseLockAllowed,false);
});
test('reported references and positive outcomes do not establish authority or acceptance',()=>{
 const input=receipt();input.stageReceiptRef='STAGE-EXAMPLE';
 for(const role of ['admin','owner']){
  const row=input.roles[role];row.prerequisiteReceiptRef='PREREQUISITE-EXAMPLE';row.operatorAttestationRef='ATTESTATION-EXAMPLE';row.observedAtUtc='2026-12-25T00:00:00.000Z';
  for(const key of Object.keys(row.outcomes))row.outcomes[key]='REPORTED_PASS';
 }
 const result=summarizeLifecycleEvidence(input,candidate);
 assert.equal(result.roles.admin.followUp,'REPORTED_METADATA_COMPLETE_REQUIRES_INDEPENDENT_REVIEW');
 assert.equal(result.roles.admin.persistentTargetReadiness,'OPEN');
 assert.equal(result.roles.owner.followUp,'OPEN_INITIAL_LIFECYCLE_SERVICE_UNAVAILABLE');
 assert.equal(result.independentAcceptance,'OPEN');
 assert.equal(result.phaseLockAllowed,false);
 const output=JSON.stringify(result);assert.ok(!output.includes('ATTESTATION-EXAMPLE')&&!output.includes('STAGE-EXAMPLE'));
});
test('reported failure remains visible even with missing references and unreported steps',()=>{
 const input=receipt();input.roles.admin.outcomes.recovery='REPORTED_FAIL';
 const result=summarizeLifecycleEvidence(input,candidate);
 assert.equal(result.roles.admin.followUp,'OPEN_REPORTED_FAILURE');
 assert.equal(result.roles.admin.reportedOutcomes.recovery,'REPORTED_FAIL');
});
test('wrong candidate, unknown fields and noncanonical timestamp are not valid evidence metadata',()=>{
 assert.throws(()=>summarizeLifecycleEvidence(receipt(),'b'.repeat(40)),/candidate mismatch/);
 const input=receipt();input.roles.owner.note='not an approved field';
 assert.throws(()=>summarizeLifecycleEvidence(input,candidate),/Invalid redacted/);
 delete input.roles.owner.note;input.roles.owner.observedAtUtc='2026-02-31T00:00:00.000Z';
 assert.throws(()=>summarizeLifecycleEvidence(input,candidate),/Invalid redacted/);
});
test('ordinary offline stdin entry produces non-authorizing summary and rejects malformed input',()=>{
 const run=spawnSync(process.execPath,['scripts/lifecycle-readiness-report.mjs',candidate],{input:JSON.stringify(receipt()),encoding:'utf8'});
 assert.equal(run.status,0);assert.equal(JSON.parse(run.stdout).phaseLockAllowed,false);
 const malformed=spawnSync(process.execPath,['scripts/lifecycle-readiness-report.mjs',candidate],{input:'not json',encoding:'utf8'});
 assert.equal(malformed.status,2);assert.equal(malformed.stdout,'');
});
test('complete reference metadata with unreported Admin recovery remains OPEN',()=>{
 const input=receipt();input.stageReceiptRef='STAGE-EXAMPLE';
 const row=input.roles.admin;row.prerequisiteReceiptRef='PREREQUISITE-EXAMPLE';row.operatorAttestationRef='ATTESTATION-EXAMPLE';row.observedAtUtc='2026-12-25T00:00:00.000Z';
 row.outcomes.enrollment='REPORTED_PASS';row.outcomes.signInMfa='REPORTED_PASS';
 const result=summarizeLifecycleEvidence(input,candidate);
 assert.equal(result.roles.admin.followUp,'OPEN_WORKFLOW_NOT_FULLY_REPORTED');
 assert.equal(result.roles.admin.persistentTargetReadiness,'OPEN');
});

const runReport=(input,args=[candidate])=>spawnSync(process.execPath,['scripts/lifecycle-readiness-report.mjs',...args],{input,encoding:'utf8'});
test('CLI rejects duplicate top-level and nested decoded properties without echoing metadata',()=>{
 const input=receipt();input.stageReceiptRef='STAGE-FIXTURE';
 input.roles.admin.prerequisiteReceiptRef='PREREQUISITE-FIXTURE';
 const raw=JSON.stringify(input);
 const duplicateTop=raw.replace('"stageReceiptRef":"STAGE-FIXTURE"','"stageReceiptRef":"STAGE-FIXTURE","stageReceiptRef":"STAGE-FIXTURE"');
 const duplicateNested=raw.replace('"recovery":"NOT_REPORTED"','"recovery":"REPORTED_FAIL","recovery":"NOT_REPORTED"');
 const duplicateEscaped=raw.replace('"recovery":"NOT_REPORTED"','"recovery":"REPORTED_FAIL","rec\\u006fvery":"NOT_REPORTED"');
 for(const duplicate of [duplicateTop,duplicateNested,duplicateEscaped]){
  const result=runReport(duplicate);
  assert.equal(result.status,2);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/^Invalid redacted lifecycle evidence JSON\s*$/);
  assert.ok(!result.stderr.includes('STAGE-FIXTURE')&&!result.stderr.includes('PREREQUISITE-FIXTURE'));
 }
});
test('CLI preserves legitimate formatted JSON and decoded escape spellings across distinct objects',()=>{
 const input=JSON.stringify(receipt(),null,2).replace('"admin"','"\\u0061dmin"').replace('"candidateSha"','"candidate\\u0053ha"');
 const result=runReport(input);
 assert.equal(result.status,0);
 assert.deepEqual(JSON.parse(result.stdout),summarizeLifecycleEvidence(receipt(),candidate));
 assert.equal(result.stderr,'');
});
test('CLI enforces the exact 8192-byte input cap and requires one valid SHA argument',()=>{
 const json=JSON.stringify(receipt());
 const boundary=json+' '.repeat(8192-Buffer.byteLength(json));
 assert.equal(Buffer.byteLength(boundary),8192);
 assert.equal(runReport(boundary).status,0);
 const oversized=runReport(boundary+' ');
 assert.equal(oversized.status,2);assert.equal(oversized.stdout,'');
 assert.match(oversized.stderr,/exceeds 8 KiB/);
 for(const args of [[],['INVALID-CANDIDATE-FIXTURE'],[candidate,candidate]]){
  const result=runReport(json,args);
  assert.equal(result.status,2);assert.equal(result.stdout,'');
  assert.match(result.stderr,/Expected the exact candidate SHA/);
  assert.ok(!result.stderr.includes('INVALID-CANDIDATE-FIXTURE'));
 }
});
test('CLI incomplete reported role outcomes stay OPEN and never echo synthetic references',()=>{
 const input=receipt();input.stageReceiptRef='STAGE-FIXTURE';
 const row=input.roles.admin;row.prerequisiteReceiptRef='PREREQUISITE-FIXTURE';row.operatorAttestationRef='ATTESTATION-FIXTURE';row.observedAtUtc='2026-12-25T00:00:00.000Z';
 row.outcomes.enrollment='REPORTED_PASS';row.outcomes.signInMfa='REPORTED_PASS';
 const json=JSON.stringify(input);
 const result=runReport(json);
 assert.equal(result.status,0);
 const data=JSON.parse(result.stdout);
 assert.equal(data.roles.admin.followUp,'OPEN_WORKFLOW_NOT_FULLY_REPORTED');
 assert.equal(data.roles.admin.persistentTargetReadiness,'OPEN');
 assert.equal(data.phaseLockAllowed,false);
 const failed=runReport(json,['b'.repeat(40)]);
 assert.equal(failed.status,2);assert.equal(failed.stdout,'');
 assert.match(failed.stderr,/Evidence candidate mismatch/);
 for(const ref of ['STAGE-FIXTURE','PREREQUISITE-FIXTURE','ATTESTATION-FIXTURE']){
  assert.ok(!result.stdout.includes(ref)&&!result.stderr.includes(ref)&&!failed.stderr.includes(ref));
 }
});
