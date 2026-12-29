import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAudit } from './dependency-audit.mjs';

const now = Date.parse('2026-12-25');
const opts = {production:false,status:1,now};
const finding = {
  github_advisory_id:'GHSA-67mh-4wv8-2f99',
  module_name:'esbuild',severity:'moderate',
  findings:[{version:'0.18.20',dev:true,
    paths:['packages__database>drizzle-kit>@esbuild-kit/esm-loader>@esbuild-kit/core-utils>esbuild']}]
};
function report(...entries) {
  return {
    advisories:Object.fromEntries(entries.map((e,i)=>[String(i),e])),
    metadata:{vulnerabilities:Object.fromEntries(['info','low','moderate','high','critical']
      .map(level=>[level,entries.filter(x=>x.severity===level).length]))}
  };
}
test('accepts only known dev-only finding with exact path and version',()=>{
  assert.deepEqual(evaluateAudit(report(finding),opts),
    [{id:finding.github_advisory_id,module:'esbuild',versions:['0.18.20']}]);
});
test('clean reports require a successful audit exit',()=>{
  assert.deepEqual(evaluateAudit(report(),{...opts,status:0,production:true}),[]);
  assert.throws(()=>evaluateAudit(report(),opts));
  assert.throws(()=>evaluateAudit(report(finding),{...opts,status:0}));
});
test('production exposure always blocks, including same advisory ID',()=>{
  assert.throws(()=>evaluateAudit(report(finding),{...opts,production:true}));
  assert.throws(()=>evaluateAudit(report({...finding,findings:[{...finding.findings[0],dev:false}]}),opts));
});
test('unknown IDs, severities, versions, and paths block',()=>{
  for(const replace of [
    {...finding,github_advisory_id:'GHSA-unreviewed'},
    {...finding,severity:'high'},
    {...finding,findings:[{...finding.findings[0],version:'0.18.21'}]},
    {...finding,findings:[{...finding.findings[0],paths:['packages__database>esbuild']}]},
    {...finding,findings:[{...finding.findings[0],paths:[]}]},
    {...finding,findings:[]}
  ]) assert.throws(()=>evaluateAudit(report(replace),opts));
});
test('Jest tree dispositions still require corresponding module and dev ancestry',()=>{
  const glob={github_advisory_id:'GHSA-qxr8-q827-836c',module_name:'glob',severity:'moderate',
    findings:[{version:'13.0.7',dev:true,paths:['.>jest>@jest/core>@jest/reporters>glob']}]};
  assert.equal(evaluateAudit(report(glob),opts).length,1);
  assert.throws(()=>evaluateAudit(report({...glob,findings:[{...glob.findings[0],paths:['.>next>glob']}]}),opts));
});
test('expired and incomplete reports block',()=>{
  assert.throws(()=>evaluateAudit(report(finding),{...opts,now:Date.parse('2027-01-25')}));
  assert.throws(()=>evaluateAudit({},opts));
  const bad=report(finding);bad.metadata.vulnerabilities.moderate=0;
  assert.throws(()=>evaluateAudit(bad,opts));
});
