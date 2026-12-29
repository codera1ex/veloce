import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { PROFILE, STATE_DIR, ORIGINS, BASE, BRANCH, assertFreshInvocation, assertFreshState, archiveContext, stopFreshSource } from './contract.mjs';
import { PROFILE as V4, STATE_DIR as V4_STATE, ORIGINS as V4_ORIGINS, archiveContext as v4Archive } from '../fresh-v4/contract.mjs';
const revision='a'.repeat(40), tree='b'.repeat(40), id='c'.repeat(32), backup='d'.repeat(32);
const cwd='/tmp/exgym-fresh-v5-ui.Ab12Cd34', home='/home/fictional-review', source='/home/fictional-review/new-v5-source';
const valid={action:'launch',revision,tree,root:home+'/'+STATE_DIR,cwd,home,source};
test('V5 exact source base, branch, root and origins are separate from V4 and old profile',()=>{
 assert.equal(BASE,'a7b69cd5d10f44bf7abb9eb38bad13e5f7687078');
 assert.equal(BRANCH,'refs/heads/website-private-staging-fresh-v5-ui-af-r2');
 assertFreshInvocation(valid);
 assert.notEqual(PROFILE,V4);assert.notEqual(STATE_DIR,V4_STATE);
 assert.deepEqual(ORIGINS,{gym:'https://127.0.0.1:19471',marketing:'https://127.0.0.2:19472',platform:'https://127.0.0.3:19473'});
 for(const origin of Object.values(ORIGINS))assert(!Object.values(V4_ORIGINS).includes(origin));
 assert.throws(()=>assertFreshInvocation({...valid,root:home+'/'+V4_STATE}));
 assert.throws(()=>assertFreshInvocation({...valid,root:home+'/.exgym-founder-v1'}));
 assert.throws(()=>assertFreshInvocation({...valid,root:cwd+'/disposable'}));
 assert.throws(()=>assertFreshInvocation({...valid,revision:BASE}));
});
test('native rehearsal must use the new temporary root; other actions cannot use it',()=>{
 assertFreshInvocation({...valid,action:'rehearse',root:cwd+'/disposable'});
 assert.throws(()=>assertFreshInvocation({...valid,action:'rehearse'}));
 assert.throws(()=>assertFreshInvocation({...valid,action:'rehearse',cwd:'/tmp/exgym-fresh-v4.Ab12Cd34',root:'/tmp/exgym-fresh-v4.Ab12Cd34/disposable'}));
 assert.throws(()=>assertFreshInvocation({...valid,cwd:'/tmp/exgym-founder.Ab12Cd34'}));
});
test('import, invalid source/identity and unknown actions are denied',()=>{
 assert.throws(()=>assertFreshInvocation({...valid,action:'import'}));
 assert.throws(()=>assertFreshInvocation({...valid,action:'upgrade'}));
 assert.throws(()=>assertFreshInvocation({...valid,tree:'invalid'}));
 assert.throws(()=>assertFreshInvocation({...valid,source:'relative'}));
});
test('state revision/profile/disposable mismatch fails closed',()=>{
 const state={profileKind:PROFILE,revision,disposable:false,id};assertFreshState(state,revision,false);
 for (const wrong of [{...state,profileKind:V4},{...state,profileKind:undefined},{...state,revision:BASE},{...state,revision:tree},{...state,disposable:true},{...state,id:'wrong'}])
  assert.throws(()=>assertFreshState(wrong,revision,false));
 assertFreshState({...state,disposable:true},revision,true);
});
test('archive AAD requires exact V5 marker + revision + instance + backup, no legacy context',()=>{
 const v5=archiveContext(true,revision,id,backup);assert.equal(v5,[PROFILE,revision,id,backup].join('/'));
 assert.notEqual(v5,v4Archive(true,revision,id,backup));
 assert.notEqual(v5,v4Archive(false,revision,id,backup));
 assert.notEqual(v5,archiveContext(true,tree,id,backup));
 assert.throws(()=>archiveContext(false,revision,id,backup));
 assert.throws(()=>archiveContext(true,revision,'invalid',backup));
});
test('persistent success stops its exact bound source; no persistent volume disposal',()=>{
 const seen=[];const pg={container:'owned fixture',stop(){seen.push('stop');},verifyReviewInactive(){seen.push('inactive');},dispose(){throw Error('not permitted');}};
 stopFreshSource(pg);pg.container=null;stopFreshSource(pg);stopFreshSource(undefined);assert.deepEqual(seen,['stop','inactive']);
 pg.container='owned fixture';pg.stop=()=>{throw Error('ordinary stop failure');};assert.throws(()=>stopFreshSource(pg),/stop failure/);
});
test('wrapper and dedicated controller cannot fall into an old profile',()=>{
 const controller=readFileSync(new URL('../control-v5-ui.mjs',import.meta.url),'utf8');
 const wrapper=readFileSync(new URL('./profile.sh',import.meta.url),'utf8');
 assert(controller.includes("EXGYM_FRESH_PRIVATE_V5_UI === '1'"));
 assert(controller.includes('EXGYM_FRESH_PRIVATE_V4 === undefined'));
 assert(controller.includes('EXGYM_REVIEW_V3_LIFECYCLE === undefined'));
 assert(controller.indexOf('Explicit V5 UI profile mode required')<controller.indexOf('async function manage()'));
 assert(controller.includes('const origins = ORIGINS;'));
 assert(!/\.exgym-founder-v1|19441|19442|19443|19451|19452|19453|19461|19462|19463/.test(controller));
 assert(controller.includes("resolve(process.env.EXGYM_SOURCE,FRESH_FOLDER,'guard.mjs')"));
 assert(controller.indexOf("resolve(process.env.EXGYM_SOURCE,FRESH_FOLDER,'guard.mjs')")<controller.indexOf('if (!existsSync(root))'));
 assert.equal((controller.match(/archiveContext\(true,revision,state.id,id\)/g)||[]).length,2);
 assert(wrapper.includes('19471|19472|19473'));
 assert(wrapper.includes('state="$HOME/.exgym-founder-fresh-v5-ui"'));
 assert(wrapper.includes('EXGYM_FRESH_PRIVATE_V5_UI=1'));
 assert(wrapper.includes('node infrastructure/website-private/control-v5-ui.mjs'));
 assert(!wrapper.includes('EXGYM_FRESH_PRIVATE_V4='));
 assert(!wrapper.includes('node infrastructure/website-private/control.mjs'));
 assert(wrapper.indexOf('verify\n[[ $action != verify ]]')<wrapper.indexOf('docker --context default'));
});

test('the inherited native owner-expense locator remains accessible in the styled summary',()=>{
 const finance=readFileSync(new URL('../../../apps/gym-web/src/app/login/finance.tsx',import.meta.url),'utf8');
 const journey=readFileSync(new URL('../rehearse.mjs',import.meta.url),'utf8');
 assert.match(finance,/<small>Restated expenses<\/small>\s*\{' '\}\s*<strong>/);
 assert(journey.includes('Restated expenses ₹12.50'));
});

test('previous V5 R2 state and archive identities are never reused for the new approved revision',()=>{
 const oldRevision='7dc2efc5fca307b3ae126cca53844983630071d2';
 const oldState={profileKind:PROFILE,revision:oldRevision,disposable:true,id};
 assert.throws(()=>assertFreshState(oldState,revision,true));
 assert.notEqual(archiveContext(true,oldRevision,id,backup),archiveContext(true,revision,id,backup));
});
