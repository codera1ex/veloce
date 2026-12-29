import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { lstatSync, readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { verifyRepository, verifyArchive } from '../review-v2/guard.mjs';
const BASE='687227f6b9ca55c104f543c5415dd01c9db9fd31';
const BRANCH='refs/heads/website-private-staging-review-v3';
const FOLDER='infrastructure/website-private/review-v3/';
const extra=['README.md','guard.mjs','rehearse.sh','reviewed-files.json'].map(x=>FOLDER+x);
try{
 const [action,commit,tree,archive,...rest]=process.argv.slice(2);
 assert(rest.length===0 && ((action==='check' && archive===undefined)||(action==='archive' && archive!==undefined)));
 assert(typeof process.getuid==='function'&&process.getuid()!==0);
 const repo=fileURLToPath(new URL('../../../',import.meta.url));
 const manifest=JSON.parse(readFileSync(new URL('./reviewed-files.json',import.meta.url),'utf8'));
 const files=verifyRepository({repo,base:BASE,branch:BRANCH,commit,tree,manifest,extra,count:4});
 if(action==='archive'){
  assert(/^\/tmp\/exgym-review-v3\.[A-Za-z0-9]{8}$/.test(archive));
  const st=lstatSync(archive);assert(st.uid===process.getuid()&&(st.mode&0o077)===0);
  verifyArchive(archive,files);console.log('PASS exact committed review-v3 archive contents, '+files.size+' files');
 }else console.log('PASS exact approved disposable review-v3 source, '+files.size+' files; no runtime opened');
}catch{console.error('Review v3 validation failed; stop and review exact source/approval.');process.exitCode=1;}
