import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, get } from 'node:http';
import { setImmediate as turn } from 'node:timers/promises';
import test from 'node:test';
import { privateLifetime, runPrivateMaintenance, endPrivatePools } from './lifetime.mjs';

const deferred = () => Promise.withResolvers();

test('active socket and in-flight sweep both drain before pools are released', async () => {
  const entered = deferred(), response = deferred(), sweep = deferred(), order = [];
  const server = createServer(async (_req, res) => {
    entered.resolve();
    await response.promise;
    res.end('done');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const received = new Promise((ok, fail) =>
    get({ hostname: '127.0.0.1', port: server.address().port, agent: false }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => ok(body));
    }).on('error', fail)
  );
  let ticks = 0;
  const life = privateLifetime({
    async maintenance() { ticks++; await sweep.promise; order.push('swept'); },
    async drain() {
      await new Promise((ok, fail) => server.close((error) => error ? fail(error) : ok()));
      order.push('http');
    },
    async release() { order.push('pools'); },
    finish(code) { order.push(code); }
  });
  await entered.promise;
  life.tick(); life.tick();
  const stop = life.stop();
  assert.equal(life.stop(), stop);
  life.tick();
  await turn();
  assert.equal(ticks, 1);
  assert.equal(server.listening, false);
  assert.deepEqual(order, []);
  response.resolve();
  assert.equal(await received, 'done');
  await turn();
  assert(!order.includes('pools'));
  sweep.resolve();
  await stop;
  assert.equal(order.at(-2), 'pools');
  assert.equal(order.at(-1), 0);
  assert(order.includes('http') && order.includes('swept'));
});

test('maintenance failure sets nonzero status and still closes resources once', async () => {
  const done = deferred(), calls = [];
  const life = privateLifetime({
    async maintenance() { throw Error(); },
    async drain() { calls.push('http'); },
    async release() { calls.push('pools'); },
    finish(code) { calls.push(code); done.resolve(); }
  });
  life.tick();
  await done.promise;
  await life.stop();
  assert.deepEqual(calls, ['http', 'pools', 1]);
});

test('a drain that exceeds the controller budget never reports success', async () => {
  const gate = deferred(), done = deferred(), results = [];
  const life = privateLifetime({
    async maintenance() {},
    drain: () => gate.promise,
    async release() {},
    finish(code) { results.push(code); done.resolve(); }
  }, 30);
  const stopped = life.stop();
  await done.promise;
  assert.deepEqual(results, [1]);
  gate.resolve();
  await stopped;
  assert.deepEqual(results, [1]);
});

test('gym maintenance uses GYM, platform uses PLATFORM, with failures propagated', async () => {
  const calls = [];
  const auth = { maintenance: async (realm) => { calls.push(realm); } };
  await runPrivateMaintenance(auth, true);
  await runPrivateMaintenance(auth, false);
  assert.deepEqual(calls, ['GYM', 'PLATFORM']);
  await assert.rejects(() => runPrivateMaintenance({maintenance: async () => { throw Error('unavailable'); }}, true), /unavailable/);
});

test('one failing pool still waits for the other pool before failure is reported', async () => {
  const gate = deferred(), failure = Error('fixture close failure');
  let ended = false;
  const both = endPrivatePools({end: () => { throw failure; }}, {end: () => gate.promise})
    .finally(() => { ended = true; });
  await turn(); assert.equal(ended, false);
  gate.resolve(); await assert.rejects(both, e => e === failure);
});
