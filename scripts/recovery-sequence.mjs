import assert from 'node:assert/strict';

export async function verifyRecovery({identities,phase,control,stats}){
 const initial=identities();
 const first=await phase('ready',true);
 stats();
 control('stop','postgres');
 const stale=await phase('sustained outage',false);
 assert.deepEqual(identities(),initial);
 stats();
 control('start','postgres');
 const fresh=await phase('autonomous recovery',true,Math.max(first,stale));
 assert.ok(fresh>Math.max(first,stale),'No fresh heartbeat after recovery');
 assert.deepEqual(identities(),initial);
 stats();
 control('restart','worker');
 await phase('explicit worker restart',true,fresh);
 assert.notEqual(identities()[2],initial[2]);
}
