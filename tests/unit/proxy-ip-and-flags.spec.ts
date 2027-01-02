import { resolveClientIp, readLiveGymOperationsConfig } from '@gym-erp/server/gym';
import { resolveMigrationPlan } from '../../apps/migration-tool/src/flags.js';

describe('resolveClientIp trusted proxy & X-Forwarded-For parsing', () => {
  const trusted = ['127.0.0.1', '10.0.0.2', '172.16.0.10'];

  it('returns single valid IP when peer is a trusted proxy', () => {
    expect(resolveClientIp('::ffff:127.0.0.1', '203.0.113.45', trusted)).toBe('203.0.113.45');
  });

  it('walks right-to-left across multi-hop Cloudflare -> Caddy comma-separated X-Forwarded-For', () => {
    expect(
      resolveClientIp('127.0.0.1', '198.51.100.7, 172.16.0.10, 10.0.0.2', trusted)
    ).toBe('198.51.100.7');
  });

  it('ignores spoofed X-Forwarded-For when peer is NOT a trusted proxy', () => {
    expect(resolveClientIp('::ffff:198.51.100.99', '1.2.3.4', trusted)).toBe('198.51.100.99');
  });

  it('fails closed (null) on missing, empty, or malformed X-Forwarded-For from trusted proxy', () => {
    expect(resolveClientIp('127.0.0.1', undefined, trusted)).toBeNull();
    expect(resolveClientIp('127.0.0.1', '   ', trusted)).toBeNull();
    expect(resolveClientIp('127.0.0.1', '203.0.113.45, not-an-ip', trusted)).toBeNull();
    expect(resolveClientIp('127.0.0.1', '203.0.113.45, ', trusted)).toBeNull();
    expect(resolveClientIp('127.0.0.1', '10.0.0.2, 172.16.0.10', trusted)).toBeNull();
  });
});

describe('PHASE* env flag alignment validation', () => {
  it('rejects PHASE56_GYM_OPERATIONS_ENABLED=true when P5 or P6 migrations are disabled', () => {
    expect(() =>
      readLiveGymOperationsConfig({
        PHASE2_AUTH_ENABLED: 'true',
        PHASE56_GYM_OPERATIONS_ENABLED: 'true',
        PHASE5_MIGRATIONS_ENABLED: 'false',
        PHASE6_MIGRATIONS_ENABLED: 'true'
      })
    ).toThrow('Phase 5 and Phase 6 migrations must be enabled');

    expect(() =>
      resolveMigrationPlan({
        PHASE2_MIGRATIONS_ENABLED: 'true',
        PHASE3_MIGRATIONS_ENABLED: 'true',
        PHASE4_MIGRATIONS_ENABLED: 'true',
        PHASE5_MIGRATIONS_ENABLED: 'true',
        PHASE6_MIGRATIONS_ENABLED: 'false',
        PHASE56_GYM_OPERATIONS_ENABLED: 'true'
      })
    ).toThrow('PHASE5_MIGRATIONS_ENABLED and PHASE6_MIGRATIONS_ENABLED must both be true');
  });
});
