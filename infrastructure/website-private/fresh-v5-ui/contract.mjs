import assert from 'node:assert/strict';
import { resolve } from 'node:path';
// Independent synthetic-only profile; never an import or migration contract.
export const PROFILE='fresh-private-v5-ui';
export const STATE_DIR='.exgym-founder-fresh-v5-ui';
export const BASE='a7b69cd5d10f44bf7abb9eb38bad13e5f7687078';
export const BRANCH='refs/heads/website-private-staging-fresh-v5-ui-af-r2';
export const FOLDER='infrastructure/website-private/fresh-v5-ui/';
const ACTIONS=new Set(['check','launch','stop','deliver','backup','restore-check','rehearse']);
const SHA=/^[a-f0-9]{40}$/;
const ID=/^[a-f0-9]{32}$/;
const WORK=/^\/tmp\/exgym-fresh-v5-ui\.[A-Za-z0-9]{8}$/;
export const ORIGINS=Object.freeze({gym:'https://127.0.0.1:19471',marketing:'https://127.0.0.2:19472',platform:'https://127.0.0.3:19473'});
export function assertFreshInvocation({action,revision,tree,root,cwd,home,source}){
 assert(ACTIONS.has(action)&&SHA.test(revision)&&SHA.test(tree)&&revision!==BASE,'exact fresh source approval required');
 assert(typeof home==='string'&&home.startsWith('/')&&home!=='/'&&typeof source==='string'&&source.startsWith('/')&&WORK.test(cwd),'isolated fresh profile only');
 const expected=action==='rehearse'?resolve(cwd,'disposable'):resolve(home,STATE_DIR);
 assert.equal(root,expected,'fresh profile state root mismatch');
}
export function assertFreshState(state,revision,disposable){
 assert(state && state.profileKind===PROFILE && state.revision===revision && state.disposable===disposable && ID.test(state.id),'fresh-profile state mismatch');
}
export function archiveContext(fresh,revision,instance,backup){
 assert(fresh===true && SHA.test(revision)&&ID.test(instance)&&ID.test(backup),'V5 archive identity required');
 return [PROFILE,revision,instance,backup].join('/');
}

// Successful persistent actions stop only their bound synthetic source. No
// source-volume disposal is available on this path.
export function stopFreshSource(pg){
 if(!pg)return;
 if(pg.container) pg.stop();
 else pg.verifyReviewInactive();
}
