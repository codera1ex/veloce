import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { lstatSync, readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { verifyRepository, verifyArchive } from '../review-v2/guard.mjs';
import { BASE, BRANCH, FOLDER } from './contract.mjs';
const extra=['README.md','guard.mjs','profile.sh','reviewed-files.json'].map(x=>FOLDER+x);
try{
 const [action,commit,tree,archive,...rest]=process.argv.slice(2);
 assert(rest.length===0 && ((action==='check' && archive===undefined)||(action==='archive' && archive!==undefined)));
 assert(typeof process.getuid==='function'&&process.getuid()!==0);
 const repo=fileURLToPath(new URL('../../../',import.meta.url));
 const manifest=JSON.parse(readFileSync(new URL('./reviewed-files.json',import.meta.url),'utf8'));
 const files=verifyRepository({repo,base:BASE,branch:BRANCH,commit,tree,manifest,extra,count:4});
 if(action==='archive'){
  assert(/^\/tmp\/exgym-fresh-v4\.[A-Za-z0-9]{8}$/.test(archive));
  const st=lstatSync(archive);assert(st.uid===process.getuid()&&(st.mode&0o077)===0);
  verifyArchive(archive,files);console.log('PASS exact committed fresh-v4 archive contents, '+files.size+' files');
 }else console.log('PASS exact approved fresh-v4 source, '+files.size+' files; no runtime opened');
}catch{console.error('Fresh v4 source validation failed; stop and review exact source/approval.');process.exitCode=1;}
