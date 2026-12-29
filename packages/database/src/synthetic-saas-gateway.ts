/** Storage boundary for preprovisioned fictional subscriptions only.
 * No application credential, subscription table or migration chain is used. */
export type FixtureQuery = <R extends Record<string, unknown> = Record<string, unknown>>(
  statement: string,
  values?: unknown[]
) => Promise<{ rows: R[] }>;
export interface FixtureClient { query: FixtureQuery; release(discard?: boolean): void }
export interface FixturePool { connect(): Promise<FixtureClient> }

const fixtureRef = /^fixture-[a-z0-9-]{1,48}$/;
type FixtureScope = Readonly<{tenantRef: string; subscriptionRef: string}>;

export function syntheticGatewayTransactions<Cycle, Event>(pool: FixturePool, scope: FixtureScope) {
  const {tenantRef, subscriptionRef} = scope;
  if (!fixtureRef.test(tenantRef) || !fixtureRef.test(subscriptionRef))
    throw Error('Dedicated synthetic fixture references required');
  const key = [tenantRef, subscriptionRef];
  return {
    async run<T>(work: (rows: {
      load(): Promise<{cycles: Cycle[]; events: Event[]}>;
      append(event: Event): Promise<void>;
    }) => Promise<T>): Promise<T> {
      const connection = await pool.connect();
      let active = true;
      let discard = false;
      try {
        await connection.query('BEGIN ISOLATION LEVEL READ COMMITTED');
        const gate = await connection.query<{ok: boolean}>(`
          SELECT current_database()='exgym_phase7_fixture'
            AND current_user='exgym_phase7_fixture_writer'
            AND NOT(rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolcanlogin) AS ok
          FROM pg_roles WHERE rolname=current_user
        `);
        if (gate.rows.length !== 1 || gate.rows[0]?.ok !== true)
          throw Error('Dedicated fixture writer required');
        await connection.query(`SELECT set_config('exgym.phase7_fixture_tenant',$1,true),
          set_config('exgym.phase7_fixture_subscription',$2,true)`,key);
        const lock = await connection.query(`SELECT lock_marker FROM phase7_fixture.subscriptions
          WHERE tenant_ref=$1 AND subscription_ref=$2 FOR UPDATE`,key);
        if (lock.rows.length !== 1) throw Error('Fixture scope unavailable');
        const catalog = (await connection.query<{ordinal:number; terms:Cycle}>(`
          SELECT ordinal,terms FROM phase7_fixture.cycles
          WHERE tenant_ref=$1 AND subscription_ref=$2 ORDER BY ordinal`,key)).rows;
        const history = (await connection.query<{ordinal:number; payload:Event}>(`
          SELECT ordinal,payload FROM phase7_fixture.events
          WHERE tenant_ref=$1 AND subscription_ref=$2 ORDER BY ordinal`,key)).rows;
        if (!catalog.length || catalog.length>64 || history.length>4096 ||
          catalog.some((r,i)=>r.ordinal!==i) || history.some((r,i)=>r.ordinal!==i))
          throw Error('Invalid or oversized fixture history');
        let appended = false;
        const result = await work({
          async load() {
            if (!active) throw Error('Fixture transaction closed');
            return {
              cycles: structuredClone(catalog.map(r=>r.terms)),
              events: structuredClone(history.map(r=>r.payload))
            };
          },
          async append(event) {
            if (!active || appended || history.length===4096)
              throw Error('Fixture event limit or transaction closed');
            appended = true;
            await connection.query(`INSERT INTO phase7_fixture.events
              (tenant_ref,subscription_ref,ordinal,payload) VALUES($1,$2,$3,$4::jsonb)`,
              [...key,history.length,JSON.stringify(event)]);
          }
        });
        active = false;
        await connection.query('COMMIT');
        return result;
      } catch (error) {
        active = false;
        // A failed rollback leaves the connection in an unknown state.
        try {await connection.query('ROLLBACK');} catch {discard = true;}
        throw error;
      } finally {
        active = false;
        connection.release(discard);
      }
    }
  };
}
