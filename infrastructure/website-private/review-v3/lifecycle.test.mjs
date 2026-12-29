import test from 'node:test';
import assert from 'node:assert/strict';
import { ReviewResources, ReviewFailure, failure, finishReview, assignRestart } from './lifecycle.mjs';
const id='1'.repeat(32), cid='2'.repeat(64), nid='3'.repeat(64), image='sha256:'+'4'.repeat(64);
const name='exgym-founder-'+id,volume=name+'-data', label='exgym.founder.instance',tag=label+'='+id;
function fixture(mode='normal'){
 const state={volume:{Name:volume,Labels:{[label]:id},Driver:'local',Scope:'local',Options:null},
  network:{Id:nid,Name:name,Labels:{[label]:id},Driver:'bridge',Scope:'local',Options:{'com.docker.network.bridge.enable_icc':'false'},Containers:{[cid]:{}}},
  container:{Id:cid,Name:'/'+name,Image:image,Config:{Labels:{[label]:id}},HostConfig:{AutoRemove:false,Privileged:false,NetworkMode:name,PortBindings:{'5432/tcp':[{HostIp:'127.0.0.1',HostPort:''}]}},Mounts:[{Type:'volume',Name:volume,Destination:'/var/lib/postgresql/data',RW:true}],State:{Running:true,Status:'running',ExitCode:0,OOMKilled:false}}};
 const owner={id,container:cid,network:nid,created:true};const actions=[],notes=[];
 const removeContainer=()=>{state.container=null;if(state.network)state.network.Containers={};};
 const bad=()=>Object.assign(Error('unreported subprocess data'),{status:17});
 function docker(...a){
  if(a[0]==='ps'){
   const c=state.container;if(!c)return '';
   const filter=a[a.indexOf('--filter')+1];
   if(filter==='label='+tag)return c.Config.Labels[label]===id?c.Id:'';
   if(filter==='volume='+volume)return c.Mounts.some(x=>x.Name===volume)?c.Id:'';
   if(filter==='name='+name)return c.Id+' '+c.Name.slice(1);
  }
  if(a[0]==='network'&&a[1]==='ls'){
   const n=state.network;if(!n)return '';
   const filter=a[a.indexOf('--filter')+1];
   return filter==='label='+tag?(n.Labels[label]===id?n.Id:''):n.Id+' '+n.Name;
  }
  if(a[0]==='volume'&&a[1]==='ls'){
   const v=state.volume;if(!v)return '';
   const filter=a[a.indexOf('--filter')+1];return filter==='label='+tag?(v.Labels[label]===id?v.Name:''):v.Name;
  }
  if(a[1]==='inspect')return JSON.stringify([state[a[0]]]);
  if(a[0]==='stop'){
   actions.push('stop:'+a[3]);assert.equal(a[3],cid);
   if(mode==='stop-vanishes'){removeContainer();throw bad();}
   if(mode==='stop-still-present')throw bad();
   if(mode==='stop-foreign-replacement'){state.container.Image='sha256:'+'5'.repeat(64);throw bad();}
   state.container.State={Running:false,Status:'exited',ExitCode:mode==='unclean'?1:0,OOMKilled:false};return cid;
  }
  if(a[0]==='container'&&a[1]==='rm'){
   actions.push('container-rm:'+a[2]);assert.equal(a[2],cid);assert.equal(state.container.State.Running,false);removeContainer();if(mode==='rm-vanishes')throw bad();return cid;
  }
  if(a[0]==='network'&&a[1]==='rm'){
   actions.push('network-rm:'+a[2]);assert.equal(a[2],nid);assert.deepEqual(state.network.Containers,{});if(mode==='network-still-present')throw bad();state.network=null;return nid;
  }
  if(a[0]==='volume'&&a[1]==='rm'){
   actions.push('volume-rm:'+a[2]);assert.equal(a[2],volume);assert.equal(state.container,null);assert.equal(state.network,null);state.volume=null;return volume;
  }
  throw Error('unexpected fictional command');
 }
 const r=new ReviewResources({id,image,docker,notice:(step,error)=>notes.push([step,error.diagnostic()])});
 return {r,state,owner,actions,notes};
}
test('controlled clean exit then exact container/network removal preserves volume until successful disposal',()=>{
 const f=fixture();f.r.stop(f.owner);assert.equal(f.state.container,null);assert.equal(f.state.network,null);assert(f.state.volume);assert.equal(f.owner.container,null);
 f.r.dispose(f.owner);assert.equal(f.state.volume,null);assert.deepEqual(f.actions,['stop:'+cid,'container-rm:'+cid,'network-rm:'+nid,'volume-rm:'+volume]);
});
test('nonzero stop with confirmed disappearance is cleanup-only, not a successful controlled restart',()=>{
 const f=fixture('stop-vanishes');assert.throws(()=>f.r.stop(f.owner),e=>e instanceof ReviewFailure&&e.stage==='container-stop'&&e.status===17);
 f.r.retain(f.owner);assert.equal(f.state.container,null);assert.equal(f.state.network,null);assert(f.state.volume);assert.equal(f.notes[0][0],'container-stop-absence-confirmed');
 assert.deepEqual(f.actions,['stop:'+cid,'network-rm:'+nid]);
 const cleanup=fixture('stop-vanishes');cleanup.r.retain(cleanup.owner);assert(cleanup.state.volume);assert.equal(cleanup.state.network,null);
});
test('failed stop with same container still present is not retried blindly',()=>{
 const f=fixture('stop-still-present');assert.throws(()=>f.r.stop(f.owner));assert.throws(()=>f.r.retain(f.owner));assert.deepEqual(f.actions,['stop:'+cid]);assert(f.state.volume);assert(f.state.container);
});
test('foreign or unexpected identity and attachment are not mutated',()=>{
 for(const mutate of [s=>{s.container.Config.Labels[label]='wrong';},s=>{s.container.Image='sha256:'+'5'.repeat(64);},s=>{s.network.Containers['9'.repeat(64)]={};}]){
  const f=fixture();mutate(f.state);assert.throws(()=>f.r.retain(f.owner));assert.deepEqual(f.actions,[]);assert(f.state.volume);
 }
});
test('failed stop followed by foreign replacement preserves original status and refuses cleanup',()=>{
 const f=fixture('stop-foreign-replacement');assert.throws(()=>f.r.stop(f.owner),e=>e.stage==='container-stop'&&e.status===17);
 assert.equal(f.notes[0][0],'container-stop-observation-failed');assert.throws(()=>f.r.retain(f.owner));assert.deepEqual(f.actions,['stop:'+cid]);
});
test('unclean exit is never counted as graceful restart; failure cleanup preserves volume',()=>{
 const f=fixture('unclean');assert.throws(()=>f.r.stop(f.owner),e=>e.stage==='container-graceful-exit');f.r.retain(f.owner);assert(f.state.volume);assert.equal(f.state.container,null);
});
test('container remove nonzero after confirmed graceful exit reconciles only exact absence',()=>{
 const f=fixture('rm-vanishes');f.r.stop(f.owner);assert.equal(f.state.container,null);assert.equal(f.state.network,null);assert.equal(f.notes[0][0],'container-remove-absence-confirmed');assert(f.state.volume);
});
test('unconfirmed network removal leaves resources and refuses blind retry',()=>{
 const f=fixture('network-still-present');assert.throws(()=>f.r.stop(f.owner));assert.throws(()=>f.r.retain(f.owner));assert.deepEqual(f.actions,['stop:'+cid,'container-rm:'+cid,'network-rm:'+nid]);assert(f.state.volume);
});
test('restart object becomes the disposal owner before any new start runs',()=>{
 const old={id,created:true};let owned=old;const next=assignRestart(x=>{owned=x;},old,x=>({id:x,start(){throw Error('fictional startup failure');}}));
 assert.equal(owned,next);assert(next.created);assert.throws(()=>next.start());assert.equal(owned,next);
});
test('primary and cleanup errors remain independent; failed review retains coordination lock',()=>{
 const first=failure('first-stop',Object.assign(Error('private data'),{status:1}));const notices=[];let unlocked=false;
 assert.throws(()=>finishReview({primary:first,stage:'source-cleanup',cleanup:failed=>{assert(failed);throw Object.assign(Error('other data'),{status:2});},removeLock:()=>{unlocked=true;},report:e=>notices.push(e.diagnostic())}),e=>e===first);
 assert.equal(notices[0].status,2);assert.equal(first.status,1);assert(!unlocked);assert(!JSON.stringify(notices).includes('other data'));
 assert.throws(()=>finishReview({primary:first,stage:'source-cleanup',cleanup:failed=>assert(failed),removeLock:()=>{unlocked=true;},report:()=>{}}),e=>e===first);assert(!unlocked);
 finishReview({stage:'source-cleanup',cleanup:failed=>assert(!failed),removeLock:()=>{unlocked=true;},report:()=>{}});assert(unlocked);
});

test('fresh restart resource preflight and exact ownership discovery during partial start cleanup',()=>{
 const f=fixture();assert.throws(()=>f.r.beforeStart(f.owner));f.r.afterStart(f.owner,false);f.r.stop(f.owner);f.r.beforeStart(f.owner);
 const partial=fixture();partial.owner.container=undefined;partial.owner.network=undefined;partial.r.retain(partial.owner);assert.equal(partial.state.container,null);assert.equal(partial.state.network,null);assert(partial.state.volume);
});
test('a broken diagnostic sink cannot replace the original lifecycle error',()=>{
 const primary=failure('original',Object.assign(Error('hidden'),{status:9}));
 assert.throws(()=>finishReview({primary,stage:'cleanup',cleanup:()=>{throw Error('other');},removeLock:()=>{throw Error('unexpected unlock');},report:()=>{throw Error('sink');}}),e=>e===primary);
});
