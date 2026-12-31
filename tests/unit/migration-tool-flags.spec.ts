import { resolveMigrationPlan } from '../../apps/migration-tool/src/flags.js';
import { runPhase5Migrations, runPhase6Migrations } from '@gym-erp/database';

describe('migration-tool opt-in flag gating and order enforcement', () => {
  it('defaults all phase flags to false when unset or explicitly false', () => {
    expect(resolveMigrationPlan({})).toEqual({
      phase2: false,
      phase3: false,
      phase4: false,
      phase5: false,
      phase6: false
    });

    expect(
      resolveMigrationPlan({
        PHASE2_MIGRATIONS_ENABLED: 'false',
        PHASE3_MIGRATIONS_ENABLED: 'false',
        PHASE4_MIGRATIONS_ENABLED: 'false',
        PHASE5_MIGRATIONS_ENABLED: 'false',
        PHASE6_MIGRATIONS_ENABLED: 'false'
      })
    ).toEqual({
      phase2: false,
      phase3: false,
      phase4: false,
      phase5: false,
      phase6: false
    });
  });

  it('allows sequential opt-in from Phase 2 through Phase 6', () => {
    expect(
      resolveMigrationPlan({
        PHASE2_MIGRATIONS_ENABLED: 'true',
        PHASE3_MIGRATIONS_ENABLED: 'true',
        PHASE4_MIGRATIONS_ENABLED: 'true',
        PHASE5_MIGRATIONS_ENABLED: 'true',
        PHASE6_MIGRATIONS_ENABLED: 'true'
      })
    ).toEqual({
      phase2: true,
      phase3: true,
      phase4: true,
      phase5: true,
      phase6: true
    });
  });

  it('enforces strict prerequisite order P2 -> P3 -> P4 -> P5 -> P6', () => {
    expect(() => resolveMigrationPlan({ PHASE3_MIGRATIONS_ENABLED: 'true' })).toThrow(
      'Identity migration prerequisite'
    );
    expect(() =>
      resolveMigrationPlan({
        PHASE2_MIGRATIONS_ENABLED: 'true',
        PHASE4_MIGRATIONS_ENABLED: 'true'
      })
    ).toThrow('Phase3 migration prerequisite');
    expect(() =>
      resolveMigrationPlan({
        PHASE2_MIGRATIONS_ENABLED: 'true',
        PHASE3_MIGRATIONS_ENABLED: 'true',
        PHASE5_MIGRATIONS_ENABLED: 'true'
      })
    ).toThrow('Phase4 migration prerequisite');
    expect(() =>
      resolveMigrationPlan({
        PHASE2_MIGRATIONS_ENABLED: 'true',
        PHASE3_MIGRATIONS_ENABLED: 'true',
        PHASE4_MIGRATIONS_ENABLED: 'true',
        PHASE6_MIGRATIONS_ENABLED: 'true'
      })
    ).toThrow('Phase5 migration prerequisite');
  });

  it('rejects invalid non-boolean flag values', () => {
    expect(() => resolveMigrationPlan({ PHASE2_MIGRATIONS_ENABLED: '1' })).toThrow(
      'Invalid identity migration switch'
    );
    expect(() => resolveMigrationPlan({ PHASE5_MIGRATIONS_ENABLED: 'yes' })).toThrow(
      'Invalid Phase5 migration switch'
    );
    expect(() => resolveMigrationPlan({ PHASE6_MIGRATIONS_ENABLED: '' })).toThrow(
      'Invalid Phase6 migration switch'
    );
  });

  it('enforces app_migrator authority in runPhase5Migrations and runPhase6Migrations', async () => {
    const mockPool = {
      query: async () => ({ rowCount: 0, rows: [] })
    } as unknown as Parameters<typeof runPhase5Migrations>[0];

    await expect(runPhase5Migrations(mockPool, 'packages/database/phase5')).rejects.toThrow(
      'Invalid migration authority'
    );
    await expect(runPhase6Migrations(mockPool, 'packages/database/phase6')).rejects.toThrow(
      'Invalid migration authority'
    );
  });
});
