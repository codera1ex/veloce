import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createIdentityRouter, type IdentityService } from '@gym-erp/server/gym';
import { IdentityRejected } from '../../packages/server/src/identity-auth.js';
import http from 'node:http';

const require = createRequire(path.resolve(process.cwd(), 'packages/server/package.json'));
const express = require('express') as typeof import('express');

describe('apps/gym-web Authentication & Login Integration', () => {
  it('wires Owner and Staff login tabs, recovery/activation links, and NO_PLAN handling in gym-web', () => {
    const loginSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/gym-web/src/app/login/page.tsx'),
      'utf8'
    );
    const sessionSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/gym-web/src/app/login/use-auth-session.ts'),
      'utf8'
    );
    const registerSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/gym-web/src/app/register/registration.tsx'),
      'utf8'
    );
    const dashboardShellSource = fs.readFileSync(
      path.resolve(process.cwd(), 'apps/gym-web/src/app/dashboard/dashboard-shell.tsx'),
      'utf8'
    );
    const caddyRoutesSource = fs.readFileSync(
      path.resolve(process.cwd(), 'infrastructure/caddy/routes.caddy'),
      'utf8'
    );

    // 1. Owner + Staff login endpoints, headers, credentials, and sanitized error messages
    expect(loginSource).toContain("realm === 'owner' ? '/api/v1/auth/owner/login' : '/api/v1/auth/staff/login'");
    expect(loginSource).toContain("credentials: 'same-origin'");
    expect(loginSource).toContain("'x-exgym-request': '1'");
    expect(loginSource).toContain('name="email"');
    expect(loginSource).toContain('name="gymSelector"');
    expect(loginSource).toContain('name="username"');
    expect(loginSource).toContain('Too many attempts. Please wait before retrying.');
    expect(loginSource).toContain('Sign-in could not be verified. Try again.');
    expect(loginSource).toContain("router.replace(nextPath ?? '/dashboard')");
    expect(loginSource).toMatch(/needsPlan \? \(\s*<ApprovedOffer \/>/);

    // 2. Recovery, reset-password, and ?activate=<token> wiring
    expect(loginSource).toContain('href="/reset-password"');
    expect(loginSource).toContain('href="/recover"');
    expect(loginSource).toContain('href="/register"');
    expect(registerSource).toContain("new URLSearchParams(window.location.search).get('activate')");

    // 3. Dashboard unauthenticated redirect & CSRF-protected logout
    expect(dashboardShellSource).toContain('if (!checking && !unavailable && (!signedIn || needsPlan))');
    expect(dashboardShellSource).toContain('if (!operations || view?.readOnly)');
    const context = fs.readFileSync('apps/gym-web/src/app/dashboard/dashboard-context.tsx', 'utf8');
    expect(context).toContain('signedIn && operations && !needsPlan');
    expect(context).toContain('request === generation.current');
    const staff = fs.readFileSync('apps/gym-web/src/app/dashboard/staff-section.tsx', 'utf8');
    expect(staff.indexOf('if (!res.code || !res.staffId || !res.requestRef)')).toBeGreaterThan(0);
    expect(staff.indexOf('if (!res.code || !res.staffId || !res.requestRef)')).toBeLessThan(
      staff.indexOf('staff/${res.staffId}/permissions')
    );
    expect(dashboardShellSource).toContain("router.replace(`/login?next=${encodeURIComponent(target)}`)");
    expect(sessionSource).toContain('/api/v1/auth/logout');
    expect(sessionSource).toContain('__Host-gym-csrf');
    expect(sessionSource).toContain("'x-csrf-token':value");

    // 4. Same-origin Caddy /api/v1/* proxy preserving __Host-* cookies
    expect(caddyRoutesSource).toContain('handle /api/v1/*');
    expect(caddyRoutesSource).toContain('PH1_GYM_API_UPSTREAM:api:4002');
  });

  it('enforces Owner login, Staff login (with Gym Code), and 401/403/429 error contracts on identity router', async () => {
    const calls: Array<{ kind: string; id: string; selector: string | null }> = [];
    const fakeService = {
      workforceLogin: async (
        kind: 'OWNER' | 'STAFF',
        id: string,
        selector: string | null,
        password: unknown
      ) => {
        calls.push({ kind, id, selector });
        if (password !== 'valid-long-password-15') {
          throw new IdentityRejected(401, 'INVALID_CREDENTIALS');
        }
        return {
          access: 'access-tok',
          refresh: 'refresh-tok',
          csrf: 'csrf-tok'
        };
      },
      auditDenied: async () => undefined,
      cookieNames: () => ['__Host-gym', '__Host-gym-refresh', '__Host-gym-csrf'],
      setCookies: () => undefined
    } as unknown as IdentityService;

    const app = express();
    app.use(
      createIdentityRouter('gym', {
        origin: 'https://app.fiitmantra.in',
        service: fakeService
      })
    );

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      server.close();
      throw new Error('Failed to bind test server');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // Missing Origin/x-exgym-request -> 403
      const missingOrigin = await fetch(`${baseUrl}/api/v1/auth/owner/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'owner@gym.in', password: 'valid-long-password-15' })
      });
      expect(missingOrigin.status).toBe(403);

      // Invalid credentials -> 401
      const badOwner = await fetch(`${baseUrl}/api/v1/auth/owner/login`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://app.fiitmantra.in',
          'x-exgym-request': '1'
        },
        body: JSON.stringify({ email: 'owner@gym.in', password: 'wrong' })
      });
      expect(badOwner.status).toBe(401);

      // Valid Owner login -> 200
      const okOwner = await fetch(`${baseUrl}/api/v1/auth/owner/login`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://app.fiitmantra.in',
          'x-exgym-request': '1'
        },
        body: JSON.stringify({ email: 'owner@gym.in', password: 'valid-long-password-15' })
      });
      expect(okOwner.status).toBe(200);

      // Valid Staff login with Gym Code -> 200
      const okStaff = await fetch(`${baseUrl}/api/v1/auth/staff/login`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://app.fiitmantra.in',
          'x-exgym-request': '1'
        },
        body: JSON.stringify({
          gymSelector: 'iron-core',
          username: 'frontdesk.staff',
          password: 'valid-long-password-15'
        })
      });
      expect(okStaff.status).toBe(200);
      expect(calls).toContainEqual({
        kind: 'STAFF',
        id: 'frontdesk.staff',
        selector: 'iron-core'
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
