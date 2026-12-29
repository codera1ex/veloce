import { clearInterval, clearTimeout, setInterval, setTimeout } from 'node:timers';

// Controller escalates after 5 seconds. A drain deadline must never look successful.
export function privateLifetime({ maintenance, drain, release, finish }, deadlineMs = 4500) {
  let timer, sweep, stopping, finished = false, status = 0;
  function end(code) {
    if (finished) return;
    finished = true;
    finish(code);
  }
  function tick() {
    if (stopping || sweep) return;
    sweep = Promise.resolve().then(maintenance).catch(() => {
      void stop(1);
    }).finally(() => {
      sweep = undefined;
    });
  }
  function stop(code = 0) {
    if (code !== 0) status = 1;
    if (stopping) return stopping;
    clearInterval(timer);
    const deadline = setTimeout(() => end(1), deadlineMs);
    stopping = Promise.resolve().then(async () => {
      try {
        // Stop accepting HTTP and allow requests plus the last sweep to finish
        // before terminating the renderer and closing both role-bound pools.
        try {
          await Promise.all([drain(), sweep]);
        } finally {
          await sweep;
          await release();
        }
      } catch {
        status = 1;
      } finally {
        clearTimeout(deadline);
        end(status);
      }
    });
    return stopping;
  }
  return {
    get stopping() { return Boolean(stopping); },
    start() {
      if (!stopping && !timer) timer = setInterval(tick, 60000).unref();
    },
    tick,
    stop
  };
}

// The auth-store maintenance contract uses GYM, unlike the login token realm WORKFORCE.
export const runPrivateMaintenance = (auth, gym) => auth.maintenance(gym ? 'GYM' : 'PLATFORM');

// Do not finish a failed shutdown while the other pool is still closing.
export async function endPrivatePools(...pools) {
  const results = await Promise.allSettled(pools.map(pool => Promise.resolve().then(() => pool.end())));
  const failed = results.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
}
