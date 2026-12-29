import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { lstatSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { URL, fileURLToPath } from 'node:url';
import { verifyRepository, verifyArchive } from '../review-v2/guard.mjs';
import { BASE, BRANCH, FOLDER } from './contract.mjs';

// A–F successor approval retains the exact V4 cumulative guard, and additionally
// requires the exact archived V5 R2 parent and the verbatim reviewed 28-file remediation.
const PARENT='7dc2efc5fca307b3ae126cca53844983630071d2';
const PARENT_TREE='5d55fe98da238b4f098ba22156bed57b0352d63a';
const BASE_TREE='39679e0f6b87c18d6ec3d408c8fffbcd92bc3f0a';
const REMEDIATION_HASH='2fdd8161fac58ae97cc6a7a819a1d407dfae5ee14613516a52c9953bf0d18fd2';
const EXTRA=['README.md','guard.mjs','profile.sh','reviewed-files.json'].map(x=>FOLDER+x);
const GUARD_SCOPE=new Map([
 ['README.md','M'],['guard.mjs','M'],['contract.mjs','M'],['contract.test.mjs','M'],
 ['reviewed-files.json','M'],['remediation-r2-reviewed.json','A']
].map(([path,status])=>[FOLDER+path,status]));
const safePath=(p)=>typeof p==='string'&&/^[a-zA-Z0-9._/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const hash=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const git=(repo,args)=>execFileSync('git',['--no-replace-objects','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',repo,...args],{
 env:{PATH:process.env.PATH,HOME:process.env.HOME,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_NO_REPLACE_OBJECTS:'1'},
 stdio:['ignore','pipe','pipe'],maxBuffer:16*1024*1024,timeout:30_000
});
const trim=(repo,args)=>git(repo,args).toString('utf8').trim();

function verifyReviewedRemediation(repo,commit){
 // Require exactly one direct parent, the immutable V5 R2 source. The
 // pre-existing cumulative V4 check remains in force, including its full file inventory.
 const headers=git(repo,['cat-file','-p',commit]).toString('utf8').split('\n\n',1)[0].split('\n');
 assert.deepEqual(headers.filter(line=>line.startsWith('parent ')),['parent '+PARENT],'exact reviewed V5 R2 parent required');
 assert.equal(trim(repo,['rev-parse','--verify',PARENT+'^{tree}']),PARENT_TREE,'reviewed V5 R2 parent tree mismatch');
 assert.equal(trim(repo,['rev-parse','--verify',BASE+'^{tree}']),BASE_TREE,'exact V4 base tree mismatch');
 const bytes=readFileSync(new URL('./remediation-r2-reviewed.json',import.meta.url));
 assert.equal(hash(bytes),REMEDIATION_HASH,'reviewed remediation manifest mismatch');
 const entries=JSON.parse(bytes);
 assert(Array.isArray(entries)&&entries.length===28,'reviewed remediation count');
 const expected=new Map(GUARD_SCOPE);
 for(const {path,status,preimage_git_blob,postimage_git_blob,postimage_sha256} of entries){
  assert(safePath(path)&&!expected.has(path)&&['A','M'].includes(status),'reviewed remediation path');
  assert(/^[a-f0-9]{40}$/.test(postimage_git_blob)&&/^[a-f0-9]{64}$/.test(postimage_sha256),'reviewed remediation digest');
  if(status==='M'){
   assert(/^[a-f0-9]{40}$/.test(preimage_git_blob),'reviewed preimage required');
   assert.equal(trim(repo,['rev-parse','--verify',PARENT+':'+path]),preimage_git_blob,'reviewed preimage mismatch');
  }else assert.equal(preimage_git_blob,null,'addition must not have preimage');
  assert.equal(trim(repo,['rev-parse','--verify',commit+':'+path]),postimage_git_blob,'reviewed postimage blob mismatch');
  assert.equal(hash(git(repo,['show','--no-textconv',commit+':'+path])),postimage_sha256,'reviewed postimage hash mismatch');
  expected.set(path,status);
 }
 const parts=git(repo,['diff','--name-status','-z','--no-renames','--no-ext-diff','--no-textconv',PARENT,commit,'--']).toString('utf8').split('\0');
 assert.equal(parts.pop(),'');assert.equal(parts.length,expected.size*2,'reviewed successor path count mismatch');
 for(let i=0;i<parts.length;i+=2){assert.equal(expected.get(parts[i+1]),parts[i],'reviewed successor path/status mismatch');expected.delete(parts[i+1]);}
 assert.equal(expected.size,0,'missing reviewed successor path');
}

try{
 const [action,commit,tree,archive,...rest]=process.argv.slice(2);
 assert(rest.length===0&&((action==='check'&&archive===undefined)||(action==='archive'&&archive!==undefined)));
 assert(typeof process.getuid==='function'&&process.getuid()!==0);
 const repo=fileURLToPath(new URL('../../../',import.meta.url));
 const manifest=JSON.parse(readFileSync(new URL('./reviewed-files.json',import.meta.url),'utf8'));
 const files=verifyRepository({repo,base:BASE,branch:BRANCH,commit,tree,manifest,extra:EXTRA,count:40});
 verifyReviewedRemediation(repo,commit);
 if(action==='archive'){
  assert(/^\/tmp\/exgym-fresh-v5-ui\.[A-Za-z0-9]{8}$/.test(archive));
  const st=lstatSync(archive);assert(st.uid===process.getuid()&&(st.mode&0o077)===0);
  verifyArchive(archive,files);console.log('PASS exact committed reviewed A–F fresh-v5-ui archive contents, '+files.size+' files');
 }else console.log('PASS exact approved reviewed A–F fresh-v5-ui source, '+files.size+' files; no runtime opened');
}catch{console.error('Fresh V5 A–F source validation failed; stop and review exact source/approval.');process.exitCode=1;}
