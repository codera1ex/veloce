import type { createBoundedPool } from '../../packages/database/src/index.js';
type Pool = ReturnType<typeof createBoundedPool>;

/** Test-only scheduling hook: every statement still runs on the caller's real
 * disposable PG connection. Run the competing operation after the result has
 * been materialized but before the application receives that result. */
export function afterFirstQuery(pool: Pool, matches: (sql: string) => boolean,
  interleave: () => Promise<void>): Pool {
  let armed = true;
  return new Proxy(pool, {
    get(target, key) {
      if (key !== 'connect') return Reflect.get(target, key);
      return async () => {
        const client = await target.connect();
        return new Proxy(client, {
          get(connection, name) {
            const original = Reflect.get(connection, name);
            if (name !== 'query') return typeof original === 'function' ? original.bind(connection) : original;
            return async (...args: unknown[]) => {
              const result = await Reflect.apply(original, connection, args);
              if (armed && typeof args[0] === 'string' && matches(args[0])) {
                armed = false;
                await interleave();
              }
              return result;
            };
          }
        });
      };
    }
  });
}
