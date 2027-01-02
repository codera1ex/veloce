import type { RuntimeAudience } from '@gym-erp/contracts';
import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';
import { readPublicWebOrigins } from '@gym-erp/config';

/**
 * Phase 1 boundary fixture only. Full React Native / Expo dependencies
 * are deferred to Phase 9 per DEC-002 and IMPLEMENTATION_ROADMAP.md.
 */
export const MOBILE_RUNTIME_AUDIENCE: RuntimeAudience = 'member_mobile';

export function getMobileFoundationSummary(): {
  audience: RuntimeAudience;
  sampleFormattedAmount: string;
  originsConfigured: boolean;
} {
  const origins = readPublicWebOrigins({});
  return {
    audience: MOBILE_RUNTIME_AUDIENCE,
    sampleFormattedAmount: formatInrFromPaise(parsePaiseString('150000')),
    originsConfigured: Boolean(origins.gymWebOrigin)
  };
}

export * from './identity-contract.js';
export * from './api-client.js';
export * from './screens.js';

/** Phase 9 shared offline product view model; native runtime is not yet installed. */
export {MEMBER_PREVIEW_SCENARIOS,memberMobilePreview,previewMemberDob} from '@gym-erp/contracts';
export type {MemberPreviewScenario} from '@gym-erp/contracts';
