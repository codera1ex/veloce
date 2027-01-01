import type { Pool } from 'pg';

export function privateGymStore(pool: Pool, live = false) {
  return {
    async offer(ref: string) {
      const result = await pool.query('SELECT gym_private.live_offer($1) AS data', [ref]);
      return result.rows[0]?.data;
    },
    async operate(ref: string, command: Record<string, unknown>) {
      const result = await pool.query<{ data: unknown }>(
        live
          ? 'SELECT gym_private.live_operate($1,$2) AS data'
          : 'SELECT gym_private.operate($1,$2) AS data',
        [ref, command]
      );
      return result.rows[0]!.data;
    },
    async transaction<T>(run: (rows: PrivateSelectionRows) => Promise<T>) {
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query('BEGIN');
        const result = await run({
          async lock(ref) {
            return (
              await client.query(
                live
                  ? 'SELECT gym_private.live_context($1) AS data'
                  : 'SELECT gym_private.context($1) AS data',
                [ref]
              )
            ).rows[0].data;
          },
          async receipt(ref, request) {
            return (
              await client.query('SELECT gym_private.selection($1,$2,NULL,NULL,NULL) AS data', [
                ref,
                request
              ])
            ).rows[0].data;
          },
          async append(ref, request, version, digest, subscription) {
            await client.query('SELECT gym_private.selection($1,$2,$3,$4,$5)', [
              ref,
              request,
              version,
              digest,
              subscription
            ]);
          }
        });
        if ((await client.query('COMMIT')).command !== 'COMMIT') throw Error('Selection aborted');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          discard = true;
        }
        throw error;
      } finally {
        client.release(discard);
      }
    }
  };
}
interface PrivateSelectionRows {
  lock(ref: string): Promise<{
    tenantId: string;
    ownerId: string;
    role: string;
    state: 'NO_PLAN' | 'PENDING_ACTIVATION' | 'ACTIVE' | 'GRACE_PERIOD' | 'EXPIRED';
    version: string;
  }>;
  receipt(
    ref: string,
    request: string
  ): Promise<{ fingerprint: string; subscriptionId: string } | null>;
  append(
    ref: string,
    request: string,
    version: string,
    digest: string,
    subscription: string
  ): Promise<void>;
}
