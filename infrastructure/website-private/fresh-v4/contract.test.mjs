import test from 'node:test';
import assert from 'node:assert/strict';
import {PROFILE,STATE_DIR,ORIGINS,assertFreshInvocation,assertFreshState,archiveContext,stopFreshSource} from './contract.mjs';
const revision='a'.repeat(40), tree='b'.repeat(40), id='c'.repeat(32), backup='d'.repeat(32);
const cwd='/tmp/exgym-fresh-v4.Ab12Cd34', home='/home/fixture', source='/home/fixture/review';
const valid={action:'launch',revision,tree,root:home+'/'+STATE_DIR,cwd,home,source};
test('fresh profile has its own exact root and separate loopback origins',()=>{
 assertFreshInvocation(valid);
 assert.deepEqual(ORIGINS,{gym:'https://127.0.0.1:19461',marketing:'https://127.0.0.2:19462',platform:'https://127.0.0.3:19463'});
 assert.throws(()=>assertFreshInvocation({...valid,root:home+'/.exgym-founder-v1'}));
 assert.throws(()=>assertFreshInvocation({...valid,root:cwd+'/disposable'}));
});
test('disposable rehearsal authenticates its separate temporary root only',()=>{
 assertFreshInvocation({...valid,action:'rehearse',root:cwd+'/disposable'});
 assert.throws(()=>assertFreshInvocation({...valid,action:'rehearse'}));
 assert.throws(()=>assertFreshInvocation({...valid,cwd:'/tmp/exgym-founder.Ab12Cd34'}));
});
test('source and supported operation remain explicitly version scoped',()=>{
 assert.throws(()=>assertFreshInvocation({...valid,action:'import'}));
 assert.throws(()=>assertFreshInvocation({...valid,tree:'invalid'}));
 assert.throws(()=>assertFreshInvocation({...valid,source:'relative'}));
});
test('fresh state cannot be substituted with legacy or a different review revision',()=>{
 const state={profileKind:PROFILE,revision,disposable:false,id};assertFreshState(state,revision,false);
 assert.throws(()=>assertFreshState({...state,profileKind:undefined},revision,false));
 assert.throws(()=>assertFreshState({...state,revision:tree},revision,false));
 assert.throws(()=>assertFreshState({...state,disposable:true},revision,false));
});
test('legacy archive domain remains exactly unchanged and fresh domain is separate',()=>{
 const legacy=archiveContext(false,revision,id,backup);assert.equal(legacy,[revision,id,backup].join('/'));
 assert.equal(archiveContext(true,revision,id,backup),[PROFILE,revision,id,backup].join('/'));
 assert.notEqual(archiveContext(true,revision,id,backup),legacy);
 assert.notEqual(archiveContext(true,tree,id,backup),archiveContext(true,revision,id,backup));
});

test('persistent success controlled-stops an active source or verifies inactivity, never disposes its volume',()=>{
 const seen=[];const pg={container:'owned fixture',stop(){seen.push('stop');},verifyReviewInactive(){seen.push('inactive');},dispose(){throw Error('not permitted');}};
 stopFreshSource(pg);pg.container=null;stopFreshSource(pg);stopFreshSource(undefined);assert.deepEqual(seen,['stop','inactive']);
 pg.container='owned fixture';pg.stop=()=>{throw Error('ordinary stop failure');};assert.throws(()=>stopFreshSource(pg),/stop failure/);
});
