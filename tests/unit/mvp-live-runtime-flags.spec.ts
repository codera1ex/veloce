import { createRequire } from 'node:module';
import path from 'node:path';
import {
  readPhase3OnboardingConfig,
  readLiveGymOperationsConfig,
  createOnboardingRouter
} from '@gym-erp/server/gym';
import { readPhase4PlatformConfig, createPlatformRouter } from '@gym-erp/server/platform';

const requireFromServer = createRequire(path.resolve(process.cwd(), 'packages/server/package.json'));
const express = requireFromServer('express') as typeof import('express');

describe('MVP live runtime opt-in flags and routers', () => {
  it('defaults PHASE3_ONBOARDING_ENABLED, PHASE4_PLATFORM_ENABLED, and PHASE56_GYM_OPERATIONS_ENABLED to false', () => {
    expect(readPhase3OnboardingConfig({})).toEqual({ enabled: false });
    expect(readPhase4PlatformConfig({})).toEqual({ enabled: false });
    expect(readLiveGymOperationsConfig({})).toEqual({ enabled: false });

    expect(readPhase3OnboardingConfig({ PHASE3_ONBOARDING_ENABLED: 'false' })).toEqual({
      enabled: false
    });
    expect(readPhase4PlatformConfig({ PHASE4_PLATFORM_ENABLED: 'false' })).toEqual({
      enabled: false
    });
    expect(readLiveGymOperationsConfig({ PHASE56_GYM_OPERATIONS_ENABLED: 'false' })).toEqual({
      enabled: false
    });
  });

  it('requires PHASE2_AUTH_ENABLED=true when enabling Phase 3, 4, or 5/6 live flags', () => {
    expect(() => readPhase3OnboardingConfig({ PHASE3_ONBOARDING_ENABLED: 'true' })).toThrow(
      'Phase 2 auth prerequisite'
    );
    expect(() => readPhase4PlatformConfig({ PHASE4_PLATFORM_ENABLED: 'true' })).toThrow(
      'Phase 2 auth prerequisite'
    );
    expect(() => readLiveGymOperationsConfig({ PHASE56_GYM_OPERATIONS_ENABLED: 'true' })).toThrow(
      'Phase 2 auth prerequisite'
    );

    expect(
      readPhase3OnboardingConfig({
        PHASE2_AUTH_ENABLED: 'true',
        PHASE3_ONBOARDING_ENABLED: 'true'
      })
    ).toEqual({ enabled: true });
    expect(
      readPhase4PlatformConfig({
        PHASE2_AUTH_ENABLED: 'true',
        PHASE4_PLATFORM_ENABLED: 'true'
      })
    ).toEqual({ enabled: true });
    expect(
      readLiveGymOperationsConfig({
        PHASE2_AUTH_ENABLED: 'true',
        PHASE56_GYM_OPERATIONS_ENABLED: 'true'
      })
    ).toEqual({ enabled: true });
  });

  it('rejects invalid non-boolean values for live flags', () => {
    expect(() => readPhase3OnboardingConfig({ PHASE3_ONBOARDING_ENABLED: '1' })).toThrow(
      'Invalid Phase3 onboarding switch'
    );
    expect(() => readPhase4PlatformConfig({ PHASE4_PLATFORM_ENABLED: 'yes' })).toThrow(
      'Invalid Phase4 runtime switch'
    );
    expect(() => readLiveGymOperationsConfig({ PHASE56_GYM_OPERATIONS_ENABLED: '' })).toThrow(
      'Invalid Phase56 gym operations switch'
    );
  });

  it('mounts onboarding and platform routers with expected routes and auth/origin guards', async () => {
    const fakeIdentity = {
      who: async () => null,
      verifyCsrf: () => false,
      digest: () => '0'.repeat(64)
    } as unknown as Parameters<typeof createOnboardingRouter>[0]['identity'];

    const app = express();
    app.use(
      createOnboardingRouter({
        origin: 'https://app.example.com',
        identity: fakeIdentity,
        register: async () => ({ requestRef: 'req-1' }),
        activate: async () => undefined,
        listPlans: async () => ({ plans: [{ id: 'starter' }] }),
        selectPlan: async () => ({ state: 'PENDING_ACTIVATION' })
      })
    );
    app.use(
      createPlatformRouter({
        origin: 'https://admin.example.com',
        identity: fakeIdentity,
        listGyms: async () => ({ items: [], nextCursor: null }),
        readGym: async () => ({}),
        appendPeriod: async () => ({}),
        recordOfflinePayment: async () => ({}),
        transitionLifecycle: async () => ({}),
        listPlans: async () => ({}),
        createPlanVersion: async () => ({}),
        listAudit: async () => ({ items: [], nextCursor: null }),
        requestDeletion: async () => ({}),
        reviewDeletion: async () => ({})
      })
    );

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Expected port');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const plansRes = await fetch(`${baseUrl}/api/v1/onboarding/plans`);
      expect(plansRes.status).toBe(200);
      expect(await plansRes.json()).toEqual({ plans: [{ id: 'starter' }] });

      const regRes = await fetch(`${baseUrl}/api/v1/onboarding/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ displayName: 'Test Gym', email: 'owner@example.com' })
      });
      expect(regRes.status).toBe(403);

      const gymsRes = await fetch(`${baseUrl}/api/v1/platform/gyms`);
      expect(gymsRes.status).toBe(401);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
  });
});
