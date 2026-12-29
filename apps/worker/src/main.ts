import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hostname } from 'node:os';
import { DEFAULT_TIMING_CONFIG, readMaintenance, readPositiveInt } from '@gym-erp/config';
import { createBoundedPool, checkDatabaseReadiness, createDrizzleDb, pingSchemaVersion } from '@gym-erp/database';
import {
  WorkerRuntime, bindWorkerSignals,
  createStructuredLogger,
  type WorkerJobLeasePort
} from '@gym-erp/server/worker';

export function createPgWorkerLeasePort(
  pool: ReturnType<typeof createBoundedPool>
): WorkerJobLeasePort {
  // An UPDATE's WHERE clause can be evaluated before waiting on an existing row
  // lock. Take that lock first, then evaluate the wall-clock expiry in a separate
  // statement in the same transaction. Owner/fence and fixture guards remain.
  async function mutateLease(jobId: string, sql: string, values: unknown[]): Promise<boolean> {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query('BEGIN');
      const locked = await client.query(
        "SELECT id FROM foundation_job_fixtures WHERE id=$1 AND job_type='foundation.synthetic.noop' FOR UPDATE",
        [jobId]
      );
      const changed = locked.rowCount === 1 ? await client.query(sql, values) : null;
      await client.query('COMMIT');
      return changed?.rowCount === 1;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { discard = true; }
      throw error;
    } finally {
      client.release(discard);
    }
  }
  return {
    async recordHeartbeat(): Promise<void> {
      if (readMaintenance(process.env.MAINTENANCE_MODE) || !await checkDatabaseReadiness(pool,'app_worker') ||
          await pingSchemaVersion(createDrizzleDb(pool)) !== 1) throw new Error('Worker unavailable');
    },
    async claimNextJob(workerId: string, leaseTtlMs: number) {
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query('BEGIN');
        await client.query(`UPDATE foundation_job_fixtures SET status='DEAD_LETTER',lease_owner=NULL,lease_expires_at=NULL
          WHERE job_type='foundation.synthetic.noop' AND attempts>=max_attempts AND
          (status='PENDING' OR (status='LEASED' AND lease_expires_at<=clock_timestamp()))`);
        const res = await client.query<{
          id: string;
          job_type: string;
          lease_fence: string | number;
          lease_expires_at: Date;
          attempts: number;
        }>(
          `WITH candidate AS (
             SELECT id
             FROM foundation_job_fixtures
             WHERE job_type='foundation.synthetic.noop' AND attempts < max_attempts AND ((
               status = 'PENDING' AND run_at <= clock_timestamp()
             ) OR (
               status = 'LEASED' AND lease_expires_at <= clock_timestamp()
             )
             ) ORDER BY run_at ASC
             FOR UPDATE SKIP LOCKED
             LIMIT 1
           )
           UPDATE foundation_job_fixtures j
           SET status = 'LEASED',
               lease_owner = $1,
               lease_fence = j.lease_fence + 1,
               lease_expires_at = clock_timestamp() + ($2 || ' milliseconds')::interval,
               attempts = j.attempts + 1,
               updated_at = clock_timestamp()
           FROM candidate
           WHERE j.id = candidate.id
           RETURNING j.id, j.job_type, j.lease_fence, j.lease_expires_at, j.attempts`,
          [workerId, String(leaseTtlMs)]
        );
        await client.query('COMMIT');
        const row = res.rows[0];
        if (!row) return null;
        if (!Number.isSafeInteger(Number(row.lease_fence))) throw new Error('Unsupported fixture fence');
        return {
          jobId: row.id,
          jobType: row.job_type,
          leaseOwner: workerId,
          leaseFence: Number(row.lease_fence),
          leaseExpiresAtIso: new Date(row.lease_expires_at).toISOString(),
          attempt: row.attempts
        };
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch { discard = true; }
        throw err;
      } finally {
        client.release(discard);
      }
    },
    async renewLease(jobId: string, workerId: string, leaseFence: number, leaseTtlMs: number) {
      return mutateLease(jobId,
        `UPDATE foundation_job_fixtures
         SET lease_expires_at = clock_timestamp() + ($4 || ' milliseconds')::interval,
             updated_at = clock_timestamp()
         WHERE id = $1 AND job_type='foundation.synthetic.noop' AND status = 'LEASED' AND lease_owner = $2 AND lease_fence = $3 AND lease_expires_at > clock_timestamp()`,
        [jobId, workerId, leaseFence, String(leaseTtlMs)]
      );
    },
    async completeJob(jobId: string, workerId: string, leaseFence: number) {
      return mutateLease(jobId,
        `UPDATE foundation_job_fixtures
         SET status = 'COMPLETED',
             lease_owner = NULL,
             lease_expires_at = NULL,
             updated_at = clock_timestamp()
         WHERE id = $1 AND job_type='foundation.synthetic.noop' AND status = 'LEASED' AND lease_owner = $2 AND lease_fence = $3 AND lease_expires_at > clock_timestamp()`,
        [jobId, workerId, leaseFence]
      );
    },
    async failJobForRetry(jobId: string, workerId: string, leaseFence: number, _errorMessage: string) {
      return mutateLease(jobId,
        `UPDATE foundation_job_fixtures
         SET status = CASE WHEN attempts >= max_attempts THEN 'DEAD_LETTER' ELSE 'PENDING' END,
             lease_owner = NULL,
             lease_expires_at = NULL,
             last_error = $4,
             run_at = clock_timestamp() + interval '5 seconds',
             updated_at = clock_timestamp()
         WHERE id = $1 AND job_type='foundation.synthetic.noop' AND status = 'LEASED' AND lease_owner = $2 AND lease_fence = $3 AND lease_expires_at > clock_timestamp()`,
        [jobId, workerId, leaseFence, 'synthetic_job_failure']
      );
    }
  };
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required for worker');
  }

  const maintenance=readMaintenance(process.env.MAINTENANCE_MODE);
  const identitySweep=process.env.PHASE2_AUTH_MAINTENANCE_ENABLED;
  if(identitySweep!==undefined&&identitySweep!=='true'&&identitySweep!=='false')throw Error('Invalid identity sweep flag');
  const pool = createBoundedPool({ connectionString: databaseUrl, max: 5 });
  let sweep:NodeJS.Timeout|undefined,sweepWork:Promise<void>|undefined;
  if(identitySweep==='true'&&!maintenance){
    await pool.query('SELECT public.phase2_cleanup_member_recovery(),public.phase2_cleanup_workforce_recovery()');
    sweep=setInterval(()=>{if(sweepWork)return;sweepWork=pool.query('SELECT public.phase2_cleanup_member_recovery(),public.phase2_cleanup_workforce_recovery()').then(()=>undefined).catch(()=>console.error('identity_recovery_cleanup_failed')).finally(()=>{sweepWork=undefined})},60_000);sweep.unref();
  }
  const workerId = `${hostname()}-${process.pid}`;
  const runtime = new WorkerRuntime({
    workerId,
    pollIntervalMs: readPositiveInt(
      process.env.WORKER_POLL_INTERVAL_MS,
      DEFAULT_TIMING_CONFIG.workerPollIntervalMs
    ),
    leaseTtlMs: readPositiveInt(
      process.env.WORKER_LEASE_TTL_MS,
      DEFAULT_TIMING_CONFIG.workerLeaseTtlMs
    ),
    drainTimeoutMs: readPositiveInt(
      process.env.SHUTDOWN_DRAIN_TIMEOUT_MS,
      DEFAULT_TIMING_CONFIG.shutdownDrainTimeoutMs
    ),
    port: createPgWorkerLeasePort(pool),
    onHealthy: () => writeFileSync(join(tmpdir(),'ph1-heartbeat'),String(Date.now())),
    closeResources: async () => {
      if(sweep)clearInterval(sweep);
      await sweepWork;
      await pool.end();
    }
  });

  bindWorkerSignals(runtime);
  await runtime.start();
}

const isEntrypoint = process.argv[1]?.endsWith('main.js') || process.argv[1]?.endsWith('main.ts');
if (isEntrypoint) {
  main().catch((err: unknown) => {
    const logger = createStructuredLogger({ service: 'worker', audience: 'worker' });
    logger.fatal({ err }, 'worker_boot_failed');
    process.exit(1);
  });
}
