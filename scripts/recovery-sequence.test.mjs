import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verifyRecovery} from './recovery-sequence.mjs';

for(const mode of ['healthy','stale','restart','outage missed','unready']){
  test('recovery gate '+mode,async()=>{
    const actions=[];
    let worker='original';
    const exercise=verifyRecovery({
      identities:()=>['admin','api',worker],
      stats:()=>{},
      control:(action,service)=>{
        actions.push(action+' '+service);
        if(action==='restart')worker='explicit';
      },
      phase:async(label,healthy,after)=>{
        if(label==='ready')return 10;
        if(label==='sustained outage'){
          assert.equal(healthy,false);
          if(mode==='outage missed')throw Error('never stale');
          return 12;
        }
        if(label==='autonomous recovery'){
          assert.equal(after,12);
          assert.equal(healthy,true);
          if(mode==='restart')worker='unexpected';
          if(mode==='unready')throw Error('dependency not ready');
          return mode==='stale'?12:14;
        }
        assert.equal(after,14);
        return 16;
      }
    });
    if(mode==='healthy'){
      await exercise;
      assert.deepEqual(actions,['stop postgres','start postgres','restart worker']);
    }else{
      await assert.rejects(exercise);
      assert.ok(!actions.includes('restart worker'));
    }
  });
}
