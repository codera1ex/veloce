import {jest} from '@jest/globals';
import {WorkerRuntime} from '@gym-erp/server/worker';
import {makeSyntheticLeaseFixture} from '@gym-erp/testing';

function deferred<T>() {
 let resolve!: (v:T)=>void, reject!: (e:Error)=>void;
 const promise=new Promise<T>((a,b)=>{resolve=a;reject=b});
 return {resolve,reject,promise};
}
function fixture(){
 const job=deferred<void>(), renewal=deferred<boolean>();
 const complete=jest.fn(async()=>true), retry=jest.fn(async()=>true), close=jest.fn(async()=>{});
 const renew=jest.fn(()=>renewal.promise);
 const worker=new WorkerRuntime({workerId:'w',pollIntervalMs:500,leaseTtlMs:60,drainTimeoutMs:10,
   closeResources:close,onJob:()=>job.promise,port:{
    recordHeartbeat:async()=>{},claimNextJob:async()=>makeSyntheticLeaseFixture({leaseExpiresAtIso:new Date(Date.now()+60).toISOString()}),
    renewLease:renew,completeJob:complete,failJobForRetry:retry}});
 return {worker,job,renewal,renew,complete,retry,close};
}
beforeEach(()=>{jest.useFakeTimers()});
afterEach(()=>{jest.useRealTimers()});
test.each(['success','failed work','false','error','hang','stale'])('renewal in flight %s',async mode=>{
 const f=fixture();
 const run=f.worker.start();
 await jest.advanceTimersByTimeAsync(20);
 expect(f.renew).toHaveBeenCalledTimes(1);
 if(mode==='failed work')f.job.reject(Error('fixture'));else f.job.resolve();
 await jest.advanceTimersByTimeAsync(5);
 expect(f.complete).not.toHaveBeenCalled();
 expect(f.retry).not.toHaveBeenCalled();
 if(mode==='stale')f.complete.mockResolvedValue(false);
 if(mode==='error')f.renewal.reject(Error('offline'));
 else if(mode!=='hang')f.renewal.resolve(mode!=='false');
 await jest.advanceTimersByTimeAsync(50);
 await run;
 expect(f.complete).toHaveBeenCalledTimes(['success','stale'].includes(mode)?1:0);
 expect(f.retry).toHaveBeenCalledTimes(mode==='failed work'?1:0);
 if(mode==='stale')expect(f.worker.isHealthy()).toBe(false);
 await f.worker.shutdown();
 expect(jest.getTimerCount()).toBe(0);
});
test('deadline rejects and fences late job',async()=>{
 const f=fixture();const run=f.worker.start();await jest.advanceTimersByTimeAsync(1);
 const stop=f.worker.shutdown();
 const result=stop.then(()=> 'clean',()=> 'forced');
 await jest.advanceTimersByTimeAsync(10);
 expect(await result).toBe('forced');
 f.job.resolve();await run;
 expect(f.complete).not.toHaveBeenCalled();expect(f.close).toHaveBeenCalledTimes(1);
 expect(jest.getTimerCount()).toBe(0);
});
test('shared clean drain',async()=>{
 const f=fixture();const run=f.worker.start();await jest.advanceTimersByTimeAsync(1);
 const stop=f.worker.shutdown();expect(f.worker.shutdown()).toBe(stop);
 f.job.resolve();await run;await stop;
 expect(f.complete).toHaveBeenCalledTimes(1);expect(f.close).toHaveBeenCalledTimes(1);
});
test('close errors propagate',async()=>{
 const f=fixture();f.close.mockRejectedValue(Error('close'));await expect(f.worker.shutdown()).rejects.toThrow();
});

