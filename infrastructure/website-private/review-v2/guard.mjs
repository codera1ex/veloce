import assert from 'node:assert/strict';
import process from 'node:process';
import console from 'node:console';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';

// New disposable review contract only. The accepted profile and controller are untouched.
const BASE = '4322d0d156a626679a8f67a758824a5c7b6fedc5';
const BRANCH = 'refs/heads/website-private-staging-review-v2';
const FOLDER = 'infrastructure/website-private/review-v2/';
const CONTRACT = ['README.md', 'guard.mjs', 'guard.test.mjs', 'rehearse.sh', 'reviewed-files.json'].map(p => FOLDER+p);
const hex40 = /^[a-f0-9]{40}$/;
const hex64 = /^[a-f0-9]{64}$/;
const safePath = (p) => typeof p === 'string' && /^[a-zA-Z0-9._/-]+$/.test(p) && p.split('/').every(x=>x && x!=='.' && x!=='..');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const blob = (bytes) => createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const git = (repo,args) => execFileSync('git',['--no-replace-objects','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-C',repo,...args],{
  env:{PATH:process.env.PATH, HOME:process.env.HOME, GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:'/dev/null', GIT_NO_REPLACE_OBJECTS:'1'},
  stdio:['ignore','pipe','pipe'], maxBuffer:16*1024*1024, timeout:30_000
});
const str = (repo,args) => git(repo,args).toString('utf8');
const trimmed = (repo,args) => str(repo,args).trim();

function expectedChanges(manifest, extra, base, count){
  assert(manifest?.version===1 && manifest.base===base && Array.isArray(manifest.files) && manifest.files.length===count,'review manifest shape');
  const m = new Map();
  for (const {path,change,sha256} of manifest.files) {
    assert(safePath(path) && ['A','M'].includes(change) && hex64.test(sha256) && !m.has(path),'review manifest entry');
    m.set(path,{change,sha256});
  }
  for (const path of extra) {
    assert(safePath(path) && !m.has(path),'review contract entry');
    m.set(path,{change:'A'});
  }
  return m;
}

// Exported to verify ordinary clean-checkout and archive behavior with local test repositories.
// The executable entry point below fixes the real base, branch and exact path inventory.
export function verifyRepository({repo,base,branch,commit,tree,manifest,extra,count}){
  assert(hex40.test(base) && hex40.test(commit) && hex40.test(tree) && commit!==base,'exact separately approved commit and tree required');
  assert.equal(realpathSync(repo),realpathSync(trimmed(repo,['rev-parse','--show-toplevel'])),'repository root required');
  assert.equal(trimmed(repo,['symbolic-ref','--quiet','HEAD']),branch,'review branch required');
  assert.equal(trimmed(repo,['rev-parse','--verify','HEAD']),commit,'approved revision mismatch');
  assert.equal(trimmed(repo,['rev-parse','--verify','HEAD^{tree}']),tree,'approved tree mismatch');
  git(repo,['merge-base','--is-ancestor',base,commit]);
  assert.equal(str(repo,['status','--porcelain','--untracked-files=all','--ignore-submodules=none']),'','clean reviewed checkout required');
  const expected=expectedChanges(manifest,extra,base,count);
  const parts=str(repo,['diff','--name-status','-z','--no-renames','--no-ext-diff','--no-textconv',base,commit,'--']).split('\0');
  assert.equal(parts.pop(),''); assert.equal(parts.length,expected.size*2,'reviewed path count mismatch');
  for(let i=0;i<parts.length;i+=2){
    const status=parts[i],path=parts[i+1],entry=expected.get(path);
    assert(entry && entry.change===status,'reviewed path inventory mismatch');
    expected.delete(path);
    if(entry.sha256) assert.equal(hash(git(repo,['show','--no-textconv',commit+':'+path])),entry.sha256,'reviewed file hash mismatch');
  }
  assert.equal(expected.size,0,'missing reviewed path');
  const files = new Map();
  const entries=str(repo,['ls-tree','-r','-z',commit]).split('\0');
  assert.equal(entries.pop(),'');
  for(const line of entries){
    const entry=/^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/.exec(line);
    assert(entry && safePath(entry[3]) && !files.has(entry[3]),'ordinary committed files only');
    files.set(entry[3],{mode:entry[1],blob:entry[2]});
  }
  assert(files.size>0,'empty candidate');
  return files;
}

export function verifyArchive(root, files){
  const st=lstatSync(root);
  assert(st.isDirectory() && !st.isSymbolicLink(),'ordinary archive directory required');
  const todo = new Map(files);
  const directories=new Set();
  for(const path of files.keys()){
    const parts=path.split('/');for(let i=1;i<parts.length;i++)directories.add(parts.slice(0,i).join('/'));
  }
  function walk(dir,prefix=''){
    for(const item of readdirSync(dir,{withFileTypes:true})){
      const path=prefix+item.name, physical=join(dir,item.name);
      assert(safePath(path),'invalid archived path');
      if(item.isDirectory()){assert(directories.has(path),'unexpected archived directory');walk(physical,path+'/');}
      else {
        assert(item.isFile() && todo.has(path),'unexpected archived file');
        const expected=todo.get(path);
        assert.equal(blob(readFileSync(physical)),expected.blob,'archived file differs from approved tree');
        assert.equal(Boolean(lstatSync(physical).mode&0o100),expected.mode==='100755','archived executable mode differs');
        todo.delete(path);
      }
    }
  }
  walk(root);
  assert.equal(todo.size,0,'approved archive incomplete');
}

function cli(){
  const [action,commit,tree,archive,...rest]=process.argv.slice(2);
  assert(rest.length===0 && ((action==='check' && archive===undefined)||(action==='archive' && archive!==undefined)),'check or archive verification only');
  assert(typeof process.getuid==='function' && process.getuid()!==0,'non-root review required');
  const repo=fileURLToPath(new URL('../../../',import.meta.url));
  const manifest=JSON.parse(readFileSync(new URL('./reviewed-files.json',import.meta.url),'utf8'));
  const files=verifyRepository({repo,base:BASE,branch:BRANCH,commit,tree,manifest,extra:CONTRACT,count:31});
  if(action==='archive'){
    assert(/^\/tmp\/exgym-review-v2\.[A-Za-z0-9]{8}$/.test(archive),'private review archive path required');
    const st=lstatSync(archive);assert(st.uid===process.getuid() && (st.mode&0o077)===0,'private review archive required');
    verifyArchive(archive,files);
    console.log('PASS exact committed archive contents, '+files.size+' files');
  }else console.log('PASS exact approved disposable review source, '+files.size+' files; no runtime opened');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{cli();}catch{console.error('Review v2 validation failed; stop and review exact source/approval.');process.exitCode=1;}
}
