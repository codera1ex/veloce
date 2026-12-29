import { Worker } from 'node:worker_threads';
import { startPrivateLanding } from './website-drill.mjs';
import { get, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer } from 'node:https';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import {
  createIdentityRouter,
  type IdentityHttpOptions
} from '../../packages/server/src/identity-http.js';

export async function visitPortal(
  realm: 'gym' | 'platform',
  options: Omit<IdentityHttpOptions, 'origin'>,
  visit: (page: Page) => Promise<void>
) {
  const env = process.env.NODE_ENV;
  if (env === 'production' || process.env.PRIVATE_GYM_OPERATIONS !== 'synthetic-only')
    throw Error('Private drill only');
  const gym = realm === 'gym',
    host = gym ? '127.0.0.1' : '127.0.0.3';
  const cleanup = new AsyncDisposableStack();
  try {
    const renderer = new Worker(resolve('tests/phase6/portal-renderer.mjs'), {
      workerData: realm,
      execArgv: [],
      env: { NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', PATH: process.env.PATH }
    });
    cleanup.defer(async () => {
      await renderer.terminate();
    });
    // Observe startup errors immediately, including exit without a ready message.
    const port = await new Promise<number>((resolve, reject) => {
      renderer.once('error', reject);
      renderer.once('exit', () => reject(Error('Renderer exited before readiness')));
      renderer.once('message', resolve);
    });
    const app = createRequire(resolve('packages/server/package.json'))('express')();
    const browser = await chromium.launch();
    cleanup.defer(() => browser.close());
    const tmp = mkdtempSync(resolve(tmpdir(), 'private-portals-'));
    cleanup.defer(() => rmSync(tmp, { recursive: true, force: true }));
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-keyout',
        tmp + '/key',
        '-out',
        tmp + '/crt'
      ],
      { stdio: 'ignore' }
    );
    const server = createServer(
      { key: readFileSync(tmp + '/key'), cert: readFileSync(tmp + '/crt') },
      app
    );
    try {
      server.listen(0, host);
      await once(server, 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw Error('Listener unavailable');
      const origin = 'https://' + host + ':' + address.port;
      app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (
          req.headers.host !== address.address + ':' + address.port ||
          req.socket.localAddress !== host
        ) {
          res.writeHead(404);
          res.end();
          return;
        }
        next();
      });
      app.use(createIdentityRouter(realm, { ...options, origin }));
      app.use((req: IncomingMessage, res: ServerResponse) => {
        if (req.method !== 'GET' || req.url?.startsWith('/api/')) {
          res.writeHead(404);
          res.end();
          return;
        }
        get({ hostname: '127.0.0.1', port, path: req.url }, (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers);
          r.pipe(res);
        }).on('error', () => {
          res.writeHead(502);
          res.end();
        });
      });
      const landing = gym
        ? await startPrivateLanding(
            origin,
            readFileSync(tmp + '/key'),
            readFileSync(tmp + '/crt'),
            true
          )
        : undefined;
      if (landing) cleanup.defer(() => landing.close());
      const page = await browser.newPage({ ignoreHTTPSErrors: true, serviceWorkers: 'block' });
      page.setDefaultTimeout(10000);
      await page.route('**/*', (route) =>
        [origin, landing?.origin].includes(new URL(route.request().url()).origin)
          ? route.continue()
          : route.abort()
      );
      page.on('response', (r) => {
        if (r.status() >= 400) console.log(realm, new URL(r.url()).pathname, r.status());
      });
      if (landing) {
        await page.goto(landing.origin + '/');
        await page.getByRole('link', { name: 'Register your gym' }).click();
        await page.waitForURL(origin + '/register');
        await page.getByRole('link', { name: /Sign in/ }).click();
      } else await page.goto(origin + '/login');
      await visit(page);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  } finally {
    await cleanup.disposeAsync();
  }
}
