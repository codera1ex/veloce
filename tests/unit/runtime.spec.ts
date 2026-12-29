import {bootstrapPlatformServer,createStructuredLogger,resolveCorrelationId} from '@gym-erp/server/platform';
import {bootstrapGymServer} from '@gym-erp/server/gym';
import { WorkerRuntime } from '@gym-erp/server/worker';
import { makeSyntheticLeaseFixture } from '@gym-erp/testing';
import {readMaintenance,readPositiveInt,readPublicWebOrigins} from '@gym-erp/config';
import {parsePaiseString,parseIndividualPaise,formatKolkataDateIso} from '@gym-erp/validation';
import {createBoundedPool} from '@gym-erp/database';

for(const bootstrap of [bootstrapPlatformServer,bootstrapGymServer]){
  test(bootstrap.name+' HTTP contract, failure recovery and shutdown',async()=>{
    let up=false, schema=false, closed=0, calls=0;
    const server=await bootstrap({port:0,probePort:{
      async isDatabaseReady(){calls++; if(!up)throw new Error('PH1_PRIVATE');return true;},
      async isSchemaCompatible(){return schema}
    },closeResources:async()=>{closed++}});
    const base=await server.app.getUrl()+'/api/v1/health';
    async function probe(query:string,status:number){
      const res=await fetch(base+query,{headers:{'x-correlation-id':'not valid'}});
      expect(res.status).toBe(status);
      expect(res.headers.get('cache-control')).toContain('no-store');
      expect(res.headers.get('x-correlation-id')).not.toBe('not valid');
      expect(await res.text()).toBe('');
    }
    try {
      for(const q of ['','?probe=','?probe=invalid','?probe=ready&probe=live','?probe[]=live','?probe=live&x=1','?probe=%ZZ'])await probe(q,503);
      await probe('?probe=live',200);expect(calls).toBe(0);
      await probe('?probe=ready',503);up=true;await probe('?probe=ready',503);
      schema=true;await probe('?probe=ready',200);
      up=false;await probe('?probe=ready',503);await probe('?probe=live',200);
      up=true;await probe('?probe=ready',200);
      server.readinessState.beginDrain();await probe('?probe=ready',503);
    }finally{await server.shutdown();await server.shutdown()}
    expect(closed).toBe(1);
  },20000);
}

test('config and exact wire bounds',()=>{
  expect(readPositiveInt(undefined,42)).toBe(42);
  for(const s of ['','1e3','2ms','-1','0','2147483648']) expect(()=>readPositiveInt(s,1)).toThrow();
  expect(()=>readMaintenance('1')).toThrow();
  expect(()=>readPublicWebOrigins({ADMIN_WEB_ORIGIN:'http://127.0.0.1:3002'})).toThrow();
  expect(()=>readPublicWebOrigins({GYM_WEB_ORIGIN:'https://example.test/path'})).toThrow();
  expect(()=>createBoundedPool({connectionString:'not-a-url'})).toThrow();
  for(const s of ['+1','01','-0','1e2','1.1',' 1','1\n','9'.repeat(39),1 as unknown as string])expect(()=>parsePaiseString(s)).toThrow();
  expect(parseIndividualPaise('9007199254740993')).toBe(9007199254740993n);
  expect(()=>parseIndividualPaise('9223372036854775808')).toThrow();
  expect(formatKolkataDateIso(new Date('2024-02-29T18:30:00Z'))).toBe('2024-03-01');
  expect(()=>formatKolkataDateIso(new Date(NaN))).toThrow();
});

test('no secrets in nested structured logs',()=>{
  let output='';
  const logger=createStructuredLogger({service:'test',audience:'worker',destination:{write(data:string){output+=data}}});
  const s='PH1_SECRET_MARKER';
  logger.error({err:new Error(s),cause:{tokens:[s]},request:{headers:{cookie:s,authorization:s}},DATABASE_URL:s,tempPassword:s,recoverySecret:s,url:'?token='+s},'test_failure');
  expect(output).toContain('test_failure');expect(output).not.toContain(s);
  expect(resolveCorrelationId('test_1')).toBe('test_1');
  expect(resolveCorrelationId(['test_1'])).not.toBe('test_1');
});

test('dependency loss, recovery, lost lease, bounded shutdown',async()=>{
  let up=false,done=0,renewed=0,closed=false;
  const worker=new WorkerRuntime({workerId:'a',pollIntervalMs:5000,drainTimeoutMs:500,leaseTtlMs:60,
    closeResources:async()=>{closed=true},
    onJob:async()=>{await new Promise(r=>setTimeout(r,80))},
    port:{async recordHeartbeat(){if(!up)throw Error()},async claimNextJob(){return makeSyntheticLeaseFixture()},
      async renewLease(){renewed++;return false},async completeJob(){done++;return true},async failJobForRetry(){return false}}});
  await worker.start();expect(worker.isHealthy()).toBe(false);
  up=true;const work=worker.tick();await new Promise(r=>setTimeout(r,40));
  await worker.shutdown();await work;
  expect(renewed).toBe(1);expect(done).toBe(0);expect(closed).toBe(true);
});
