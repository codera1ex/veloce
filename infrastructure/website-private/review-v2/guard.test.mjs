import assert from 'node:assert/strict';
import process from 'node:process';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyRepository, verifyArchive } from './guard.mjs';

const sha = (x) => createHash('sha256').update(x).digest('hex');
function setup(t){
 const root=mkdtempSync(join(tmpdir(),'exgym-review-guard-test-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const repo=join(root,'repo');mkdirSync(repo);
 const git=(...args)=>execFileSync('git',['-C',repo,...args],{stdio:['ignore','pipe','pipe'],env:{PATH:process.env.PATH,HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});
 const digest=(...args)=>git(...args).toString().trim();
 const commit=()=>{git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','ordinary fixture record');return digest('rev-parse','HEAD');};
 const write=(name,data)=>writeFileSync(join(repo,name),data);
 git('init','-q','-b','review-fixture');write('keep.txt','unchanged\n');write('edit.txt','old\n');const base=commit();
 write('edit.txt','new\n');write('add.txt','fixture\n');write('contract.txt','review-only\n');const revision=commit(),tree=digest('rev-parse','HEAD^{tree}');
 const options={repo,base,branch:'refs/heads/review-fixture',commit:revision,tree,manifest:{version:1,base,files:[{path:'edit.txt',change:'M',sha256:sha('new\n')},{path:'add.txt',change:'A',sha256:sha('fixture\n')}]},extra:['contract.txt'],count:2};
 return {root,repo,git,write,commit,options};
}
test('approved source and exact exported archive match every file',t=>{
 const f=setup(t), files=verifyRepository(f.options);
 assert.equal(files.size,4);
 const archive=join(f.root,'archive');mkdirSync(archive);
 execFileSync('tar',['-xf','-','-C',archive],{input:f.git('archive',f.options.commit)});
 verifyArchive(archive,files);
});
test('incorrect supplied revision or tree is not accepted',t=>{
 const f=setup(t); assert.throws(()=>verifyRepository({...f.options,commit:'1'.repeat(40)}));
 assert.throws(()=>verifyRepository({...f.options,tree:'2'.repeat(40)}));
});
test('ordinary dirty or wrong-branch checkout cannot be reused',t=>{
 const f=setup(t);f.write('edit.txt','uncommitted\n');assert.throws(()=>verifyRepository(f.options),/clean/);
 f.git('restore','edit.txt');f.git('switch','-c','other-branch');assert.throws(()=>verifyRepository(f.options),/branch/);
});
test('reviewed path inventory and after-image must exactly match',t=>{
 const f=setup(t);assert.throws(()=>verifyRepository({...f.options,manifest:{...f.options.manifest,files:f.options.manifest.files.map(x=>({...x,sha256:'0'.repeat(64)}))}}),/hash/);
 f.write('another.txt','new ordinary file');const revision=f.commit(),tree=f.git('rev-parse','HEAD^{tree}').toString().trim();
 assert.throws(()=>verifyRepository({...f.options,commit:revision,tree}),/path count/);
});
test('incomplete or different exported files are not accepted as the approved archive',t=>{
 const f=setup(t),files=verifyRepository(f.options);const archive=join(f.root,'archive');mkdirSync(archive);
 execFileSync('tar',['-xf','-','-C',archive],{input:f.git('archive',f.options.commit)});
 writeFileSync(join(archive,'edit.txt'),'different ordinary content\n');assert.throws(()=>verifyArchive(archive,files),/differs/);
 writeFileSync(join(archive,'edit.txt'),'new\n');writeFileSync(join(archive,'extra.txt'),'extra\n');assert.throws(()=>verifyArchive(archive,files),/unexpected/);
 rmSync(join(archive,'extra.txt'));rmSync(join(archive,'add.txt'));assert.throws(()=>verifyArchive(archive,files),/incomplete/);
});
