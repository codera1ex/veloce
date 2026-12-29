import path from 'node:path';
import {createBoundedPool,createDrizzleDb,checkDatabaseReadiness,runIsolatedMigrations,pingSchemaVersion,foundationJobFixtures} from '@gym-erp/database';
import {createPgWorkerLeasePort} from '../../apps/worker/src/main.js';

test('dedicated PostgreSQL fixture only',async()=>{
  const {PH1_DB_ID:id,PH1_DB_PORT:port}=process.env;
  if(!id || !/^[a-f0-9]{64}$/.test(id) || !port || !/^[0-9]{4,5}$/.test(port) || Number(port)===5432 ||
      process.env.DATABASE_URL || process.env.MIGRATION_DATABASE_URL) throw Error('Use pnpm verify:integration only');
  function connect(role:string,max=2){
    const pwd=process.env[role.toUpperCase()+'_PASSWORD'];
    if(!pwd || !/^[a-f0-9]{48}$/.test(pwd))throw Error('Missing disposable role');
    return createBoundedPool({connectionString:'postgresql://'+role+':'+pwd+'@127.0.0.1:'+port+'/ph1_disposable',max,connectionTimeoutMillis:1000});
  }
  const owner=connect('app_migrator'),worker=connect('app_worker',4),api=connect('app_runtime',1),admin=connect('app_admin');
  const db=createDrizzleDb(owner);
  const folder=path.resolve('packages/database/drizzle');
  try{
    const guard=await owner.query('SELECT id FROM public.ph1_disposable_guard');
    if(guard.rowCount!==1 || guard.rows[0].id!==id)throw Error('Incorrect target');
    const migrate=()=>runIsolatedMigrations(owner,folder);
    await migrate();await migrate();
    expect(await pingSchemaVersion(db)).toBe(1);
    // Reversible within this new guarded database, before any non-fixture writes.
    await owner.query('BEGIN; DROP TABLE public.foundation_job_fixtures, public.foundation_schema_checks; DROP SCHEMA drizzle CASCADE; COMMIT');
    await expect(pingSchemaVersion(db)).rejects.toThrow();
    await migrate();
    for(const [pool,role] of [[api,'app_runtime'],[worker,'app_worker'],[admin,'app_admin']] as const){
      expect(await checkDatabaseReadiness(pool,role)).toBe(true);
      expect(await pingSchemaVersion(createDrizzleDb(pool))).toBe(1);
      await expect(pool.query('CREATE TABLE public.forbidden(id integer)')).rejects.toMatchObject({code:'42501'});
      await expect(pool.query('ALTER TABLE public.foundation_job_fixtures ADD COLUMN blocked integer')).rejects.toMatchObject({code:'42501'});
      await expect(runIsolatedMigrations(pool,folder)).rejects.toThrow();
    }
    const client=await api.connect();
    try{expect(await checkDatabaseReadiness(api,'app_runtime')).toBe(false)}finally{client.release(true)}
    expect(await checkDatabaseReadiness(api,'app_runtime')).toBe(true);
    await owner.query("UPDATE foundation_schema_checks SET schema_version='2' WHERE component='jobs'");
    expect(await pingSchemaVersion(db)).toBe(0);
    await owner.query("UPDATE foundation_schema_checks SET schema_version='1'");
    const fixture={jobKey:'only-job',jobType:'foundation.synthetic.noop'};
    await expect(db.transaction(async tx=>{await tx.insert(foundationJobFixtures).values(fixture);throw Error('rollback')})).rejects.toThrow('rollback');
    await db.insert(foundationJobFixtures).values(fixture);
    await expect(db.insert(foundationJobFixtures).values(fixture)).rejects.toThrow();
    const jobs=createPgWorkerLeasePort(worker);
    await jobs.recordHeartbeat('test');
    const claims=(await Promise.all(['a','b','c'].map(name=>jobs.claimNextJob(name,10000)))).filter(x=>x!==null);
    expect(claims).toHaveLength(1);
    const first=claims[0]!;
    expect(first.leaseFence).toBe(1);
    await owner.query("UPDATE foundation_job_fixtures SET lease_expires_at=now()-interval '1 second'");
    expect(await jobs.completeJob(first.jobId,first.leaseOwner,1)).toBe(false);
    expect(await jobs.renewLease(first.jobId,first.leaseOwner,1,5000)).toBe(false);
    const second=await jobs.claimNextJob('replacement',10000);
    expect(second?.leaseFence).toBe(2);
    expect(await jobs.completeJob(first.jobId,first.leaseOwner,1)).toBe(false);
    expect(await jobs.completeJob(first.jobId,'replacement',2)).toBe(true);
    expect(await jobs.completeJob(first.jobId,'replacement',2)).toBe(false);

    // A lock-only transaction deliberately makes UPDATE wait across an expiry.
    // The original WHERE check could run before the wait and permit stale writes.
    // Require proof that each mutation was blocked while the lease was still live.
    for (const operation of ['renew','complete','retry'] as const) {
      await db.insert(foundationJobFixtures).values({jobKey:'contention-'+operation,jobType:'foundation.synthetic.noop'});
      const held = await jobs.claimNextJob('contention',2500);
      if(!held) throw Error('Missing contention fixture');
      const locker=await owner.connect();
      let mutation: Promise<boolean> | undefined;
      try {
        await locker.query('BEGIN');
        await locker.query('SELECT id FROM foundation_job_fixtures WHERE id=$1 FOR UPDATE',[held.jobId]);
        mutation = operation==='renew'
          ? jobs.renewLease(held.jobId,held.leaseOwner,held.leaseFence,10000)
          : operation==='complete'
            ? jobs.completeJob(held.jobId,held.leaseOwner,held.leaseFence)
            : jobs.failJobForRetry(held.jobId,held.leaseOwner,held.leaseFence,'synthetic');
        // Attach rejection immediately even if a fixture assertion fails.
        void mutation.catch(()=>undefined);
        let waiting=false;
        for(let i=0;i<30;i++){
          const result=await worker.query(`SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE usename=current_user AND pid<>pg_backend_pid() AND state='active' AND wait_event_type='Lock'`);
          if(result.rows[0].n>0){waiting=true;break}
          await new Promise(resolve=>setTimeout(resolve,25));
        }
        expect(waiting).toBe(true);
        const live=await locker.query('SELECT lease_expires_at>clock_timestamp() AS live FROM foundation_job_fixtures WHERE id=$1',[held.jobId]);
        expect(live.rows[0].live).toBe(true);
        await locker.query(`SELECT pg_sleep(GREATEST(EXTRACT(EPOCH FROM (lease_expires_at-clock_timestamp())),0)+0.15)
          FROM foundation_job_fixtures WHERE id=$1`,[held.jobId]);
        await locker.query('COMMIT');
        expect(await mutation).toBe(false);
        const row=await owner.query(`SELECT status,lease_owner,lease_fence,lease_expires_at<=clock_timestamp() AS expired
          FROM foundation_job_fixtures WHERE id=$1`,[held.jobId]);
        expect(row.rows[0]).toMatchObject({status:'LEASED',lease_owner:held.leaseOwner,lease_fence:String(held.leaseFence),expired:true});
      } finally {
        await locker.query('ROLLBACK').catch(()=>undefined);
        locker.release();
        await mutation?.catch(()=>undefined);
        await owner.query('DELETE FROM foundation_job_fixtures WHERE id=$1',[held.jobId]);
      }
    }
  }finally{await Promise.all([owner.end(),worker.end(),api.end(),admin.end()])}
},60000);
