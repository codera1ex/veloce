/** Platform commands remain unmounted until reviewed trusted MFA Admin, audit,
 * plan publication/terms, ledger transaction and lifecycle ports exist. */
export function assertPhase4RuntimeDisabled(env: Record<string, string | undefined>) {
  const value = env.PHASE4_PLATFORM_ENABLED;
  if (value !== undefined && value !== 'true' && value !== 'false')
    throw Error('Invalid Phase4 runtime switch');
  if (value === 'true') throw Error('Phase4 platform runtime unavailable');
}

export function readPhase4PlatformConfig(env: Record<string, string | undefined>): {
  enabled: boolean;
} {
  const value = env.PHASE4_PLATFORM_ENABLED;
  if (value !== undefined && value !== 'true' && value !== 'false') {
    throw new Error('Invalid Phase4 runtime switch');
  }
  const enabled = value === 'true';
  if (enabled && env.PHASE2_AUTH_ENABLED !== 'true') {
    throw new Error('Phase 2 auth prerequisite required for Phase 4 platform');
  }
  return { enabled };
}
