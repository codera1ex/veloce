export interface MigrationPlan {
  phase2: boolean;
  phase3: boolean;
  phase4: boolean;
  phase5: boolean;
  phase6: boolean;
}

function parseMigrationFlag(
  env: Record<string, string | undefined>,
  name: string,
  errorMessage: string
): boolean {
  const value = env[name];
  if (value !== undefined && value !== 'true' && value !== 'false') {
    throw new Error(errorMessage);
  }
  return value === 'true';
}

/**
 * Parses explicit opt-in migration flags and enforces strict phase ordering:
 * Phase 2 -> Phase 3 -> Phase 4 -> Phase 5 -> Phase 6.
 */
export function resolveMigrationPlan(env: Record<string, string | undefined>): MigrationPlan {
  const phase2 = parseMigrationFlag(
    env,
    'PHASE2_MIGRATIONS_ENABLED',
    'Invalid identity migration switch'
  );
  const phase3 = parseMigrationFlag(
    env,
    'PHASE3_MIGRATIONS_ENABLED',
    'Invalid Phase3 migration switch'
  );
  if (phase3 && !phase2) throw new Error('Identity migration prerequisite');

  const phase4 = parseMigrationFlag(
    env,
    'PHASE4_MIGRATIONS_ENABLED',
    'Invalid Phase4 migration switch'
  );
  if (phase4 && !phase3) throw new Error('Phase3 migration prerequisite');

  const phase5 = parseMigrationFlag(
    env,
    'PHASE5_MIGRATIONS_ENABLED',
    'Invalid Phase5 migration switch'
  );
  if (phase5 && !phase4) throw new Error('Phase4 migration prerequisite');

  const phase6 = parseMigrationFlag(
    env,
    'PHASE6_MIGRATIONS_ENABLED',
    'Invalid Phase6 migration switch'
  );
  if (phase6 && !phase5) throw new Error('Phase5 migration prerequisite');

  if (env.PHASE3_ONBOARDING_ENABLED === 'true' && !phase3) {
    throw new Error('PHASE3_MIGRATIONS_ENABLED must be true when PHASE3_ONBOARDING_ENABLED is true');
  }
  if (env.PHASE4_PLATFORM_ENABLED === 'true' && !phase4) {
    throw new Error('PHASE4_MIGRATIONS_ENABLED must be true when PHASE4_PLATFORM_ENABLED is true');
  }
  if (env.PHASE56_GYM_OPERATIONS_ENABLED === 'true' && (!phase5 || !phase6)) {
    throw new Error(
      'PHASE5_MIGRATIONS_ENABLED and PHASE6_MIGRATIONS_ENABLED must both be true when PHASE56_GYM_OPERATIONS_ENABLED is true'
    );
  }

  return { phase2, phase3, phase4, phase5, phase6 };
}
