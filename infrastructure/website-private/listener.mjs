import { URL } from 'node:url';
import { Worker } from 'node:worker_threads';
import process from 'node:process';
import { once } from 'node:events';
import { get } from 'node:http';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { privateLifetime } from './lifetime.mjs';
import { createIdentityRouter } from '../../packages/server/dist/identity-http.js';
import { privateMarketingHandler } from '../phase6/private-marketing.mjs';
import { services } from './services.mjs';
import { hosts, tls, fingerprint } from './tls.mjs';

let server, worker, service, boot;
const stopStartup = new globalThis.AbortController();
const lifetime = privateLifetime({
  maintenance: () => service.maintenance(),
  async drain() {
    // IPC disconnect can arrive while pools or the render worker are starting.
    stopStartup.abort();
    await boot;
    if (server?.listening)
      await new Promise((ok, fail) => server.close((error) => (error ? fail(error) : ok())));
  },
  async release() {
    try {
      await worker?.terminate();
    } finally {
      await service?.close();
    }
  },
  finish: (code) => process.exit(code)
});
process.once('disconnect', () => void lifetime.stop());
process.on('SIGTERM', () => void lifetime.stop());
process.on('SIGINT', () => void lifetime.stop());

async function listen(config) {
  const { realm, root, origins } = config;
  const origin = origins[realm],
    addr = new URL(origin);
  if (
    addr.hostname !== hosts[realm] ||
    addr.protocol !== 'https:' ||
    !addr.port ||
    addr.origin !== origin
  )
    throw Error();
  const probe = fingerprint(root, 'probe'),
    founder = fingerprint(root, 'founder');
  const express = createRequire(resolve('packages/server/package.json'))('express');
  const app = express();
  app.disable('x-powered-by');
  let ready = async () => {};
  app.use((req, res, next) => {
    const client = req.socket.getPeerCertificate().fingerprint256;
    res.set({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY'
    });
    if (
      !req.socket.authorized ||
      req.headers.host !== addr.host ||
      req.socket.localAddress !== addr.hostname
    )
      return res.sendStatus(403);
    if (req.method === 'GET' && req.url === '/ready' && client === probe) {
      return ready().then(
        () => res.sendStatus(200),
        () => res.sendStatus(503)
      );
    }
    if (client !== founder) return res.sendStatus(403);
    if (lifetime.stopping) return res.sendStatus(503);
    next();
  });
  if (realm === 'marketing') {
    app.use(
      privateMarketingHandler({
        mode: 'loopback-synthetic',
        gym: origins.gym,
        marketing: origin,
        registration: true
      })
    );
  } else {
    service = services(config);
    await service.ready();
    if (lifetime.stopping) return;
    const socketPath = resolve(realm + '.sock');
    rmSync(socketPath, { force: true });
    worker = new Worker(resolve('infrastructure/website-private/render.mjs'), {
      workerData: { realm, socketPath },
      env: { NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', PATH: process.env.PATH }
    });
    worker.once('exit', () => {
      if (!lifetime.stopping) void lifetime.stop(1);
    });
    worker.on('error', () => void lifetime.stop(1));
    try {
      await once(worker, 'message', { signal: stopStartup.signal });
    } catch (error) {
      if (stopStartup.signal.aborted && error.name === 'AbortError') return;
      throw error;
    }
    if (lifetime.stopping) return;
    const render = (path, callback) =>
      get({ socketPath, path, timeout: 8000 }, callback).on('timeout', function () {
        this.destroy(Error());
      });
    ready = async () => {
      await service.ready();
      await new Promise((ok, fail) =>
        render('/login', (response) => {
          response.resume();
          if (response.statusCode === 200) ok();
          else fail();
        }).on('error', fail)
      );
    };

    app.use((req, res, next) => {
      if (!req.url.startsWith('/api/'))
        return req.method === 'GET' &&
          /^\/(?:$|(?:login|recover|register)$|_next\/static\/|favicon\.ico$)/.test(req.url)
          ? next()
          : res.sendStatus(404);
      const allowed =
        realm === 'gym'
          ? /^\/api\/v1\/(gym\/(private|operations|staff(?:\/[a-f0-9-]+(?:\/(?:permissions|deactivate))?)?)|onboarding\/(private|owner\/(signup|activate))|auth\/(owner\/login|staff\/login|logout|session|refresh|recovery\/complete))$/
          : /^\/api\/v1\/(platform\/private|auth\/platform\/(login|mfa\/verify|session|logout|refresh))$/;
      if (!allowed.test(req.url)) return res.sendStatus(404);
      next();
    });
    if (realm === 'gym')
      app.post(
        '/api/v1/auth/recovery/complete',
        express.json({ limit: '16kb', strict: true }),
        (req, res, next) => {
          if (
            ![
              'STAFF_SETUP_CODE',
              'STAFF_SETUP_CHALLENGE',
              'STAFF_RESET_CODE',
              'STAFF_RESET_CHALLENGE'
            ].includes(req.body?.purpose)
          )
            return res.sendStatus(404);
          next();
        }
      );
    app.use(createIdentityRouter(realm, { ...service.options, origin }));
    app.use((req, res) => {
      if (
        req.method !== 'GET' ||
        !/^\/(?:$|(?:login|recover|register|reset-password)$|_next\/static\/|favicon.ico$)/.test(
          req.url
        )
      )
        return res.sendStatus(404);
      render(req.url, (response) => {
        res.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(res);
      }).on('error', () => res.sendStatus(502));
    });
  }
  server = createServer(
    { ...tls(root, realm), requestCert: true, rejectUnauthorized: true },
    app
  );
  server.listen(Number(addr.port), addr.hostname);
  await once(server, 'listening');
  if (lifetime.stopping) return;
  if (service) lifetime.start();
  process.send('ready');
}
process.once('message', (config) => {
  boot = listen(config).catch(() => void lifetime.stop(1));
});
