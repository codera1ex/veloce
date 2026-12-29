export type HealthProbeType = 'live' | 'ready';

export interface HealthProbeQueryDto {
  probe: HealthProbeType;
}

export type RuntimeAudience = 'marketing' | 'platform_admin' | 'gym_workforce' | 'member_mobile' | 'worker';

export type MonetaryPaiseString = string & { readonly __brand: 'MonetaryPaiseString' };

export interface ApiErrorEnvelope {
  statusCode: number;
  code: string;
  message: string;
  correlationId?: string;
}

export interface FoundationJobLeaseSnapshot {
  jobId: string;
  jobType: string;
  leaseOwner: string;
  leaseFence: number;
  leaseExpiresAtIso: string;
  attempt: number;
}

/** Phase 2 wire shapes only. Routes remain unmounted in synthetic development. */
export type IdentityRealm = 'platform_admin' | 'gym_workforce' | 'member_mobile';
export type DiscoveryPurpose = 'login' | 'recovery';
export interface MemberDiscoveryRequest { gymSelector: string; purpose: DiscoveryPurpose }
export interface MemberDiscoveryReceipt { discoveryContext: string; expiresAt: string }
export interface MemberLoginRequest { discoveryContext: string; whatsappNumber: string; password: string }
export interface OwnerLoginRequest { email: string; password: string }
export interface StaffLoginRequest { gymSelector: string; username: string; password: string }
export interface PlatformLoginRequest { email: string; password: string }
export type IdentityAccessResult = {kind:'DISABLED'} | {kind:'INVALID_CREDENTIALS'};

export { getSyntheticSaasCatalog } from './saas-catalog.js';
export type { SyntheticSaasPlan, SyntheticSaasCatalog } from './saas-catalog.js';

export {getSyntheticOnboardingPreview} from './onboarding-preview.js';
export {fixtureScenarios,parseFixtureIntent,parseFixtureSelection,fixtureReceipt,fixtureSubscription} from './onboarding-workflow.js';
export type {FixtureScenario,FixtureIntent,FixtureReceipt,FixtureSelection,FixtureSubscription} from './onboarding-workflow.js';

export {SAAS_PLAN_TIERS,SAAS_BILLING_OPTIONS,buildSaasPlanStructureDraft} from './saas-plan-draft.js';
export type {SaasTier,SaasBillingOption,SaasDraftVersion,SaasPlanStructureDraft} from './saas-plan-draft.js';
export {SAAS_FIXED_CYCLE_POLICY,calculateSaasCycleExample} from './saas-cycle-policy.js';
export type {SaasCycleOption} from './saas-cycle-policy.js';
export {parseSaasPlanDraftEdit} from './saas-plan-edit.js';
export type {SaasPlanDraftEdit,SaasPlanDraftEditResult} from './saas-plan-edit.js';
export {projectSubscription,tenantAccessUpperBounds} from './saas-entitlement-projection.js';
export type {BillingState,AdministrativeState,EntitlementInterval,SubscriptionProjection} from './saas-entitlement-projection.js';
export {validPositivePaise} from './platform-command.js';
export type {OfflineReceiptIntent,ManualPeriodIntent,DeletionRequestIntent} from './platform-command.js';
export {PHASE4_APPROVED_POLICY,resolveProspectiveVersion,calculateManualPeriodPolicy} from './phase4-approved-policy.js';
export type {ManualPeriodPolicyBasis} from './phase4-approved-policy.js';
export {FINANCIAL_REVIEW_POLICY,validateFinancialReview} from './platform-financial-review.js';
export type {FinancialReviewIntent} from './platform-financial-review.js';

export {applyGymProductEvent,gymProductListItem} from './gym-product-projection.js';
export type {GymProductEvent,GymProductProjection,GymProductListItem,ProductReadAudit} from './gym-product-projection.js';

export {validateMembershipHistory,membershipEndDate,membershipPeriodsOverlap,parseMembershipPlanDraft,previewMembershipAssignment,parseStaffMemberNameEdit,stageSyntheticAssignment} from './membership-preview.js';
export type {MembershipDurationUnit,MembershipPlanDraft,MembershipInterval,MembershipAssignmentPreviewInput,SyntheticChargePreview,SyntheticMembershipChargePort,SyntheticAssignmentState} from './membership-preview.js';

export {MAX_GYM_AMOUNT_PAISE,MAX_GYM_AGGREGATE_PAISE,formatGymPaise,sumGymPaise,emptySyntheticGymFinance,stageSyntheticGymFinance,projectSyntheticGymFinance} from './gym-finance-preview.js';
export type {GymFinanceEvent,SyntheticGymFinanceState,GymFinanceReportWindow} from './gym-finance-preview.js';

export {SAAS_GATEWAY_PREVIEW_POLICY,createSaasGatewayFixture,stageSaasGatewayFixture,projectSaasGatewayFixture} from './saas-gateway-preview.js';
export type {SaasGatewayFixtureCycle,SaasGatewayFixtureEvent,SaasGatewayFixtureState} from './saas-gateway-preview.js';

export {formatKolkataDateOnly} from './business-date.js';

export {NOTIFICATION_PREVIEW_POLICY,NOTIFICATION_CHANNELS,emptyNotificationFixture,stageNotificationFixture,projectNotificationFixture,projectNotificationFixtureHistory,projectNotificationQuotaExample} from './notification-preview.js';
export type {NotificationChannel,NotificationFixtureEligibility,NotificationFixtureEvent,NotificationFixtureState} from './notification-preview.js';

export {selectReviewedNotificationTemplateExample,createNotificationQuotaExample,stageNotificationQuotaExample,projectNotificationQuotaLedgerExample} from './notification-quota-preview.js';
export type {NotificationTemplateExample,NotificationQuotaPeriodExample,NotificationQuotaExampleEvent,NotificationQuotaExampleState} from './notification-quota-preview.js';

export {createNotificationAttemptExample,stageNotificationAttemptExample,projectNotificationAttemptExample} from './notification-attempt-preview.js';
export type {NotificationAttemptExamplePolicy,NotificationAttemptExampleEvent,NotificationAttemptExampleState} from './notification-attempt-preview.js';

export {MEMBER_PREVIEW_SCENARIOS,memberMembershipStatusExample,memberMobilePreview,previewMemberDob} from './member-mobile-preview.js';
export type {MemberPreviewScenario,MemberMembershipExample,MemberMembershipStatus} from './member-mobile-preview.js';

export {projectMemberOwnReadFixture} from './member-own-read-fixture.js';
export type {MemberOwnFixtureScope,MemberOwnFixtureSnapshot,MemberOwnFixtureFinance,MemberOwnFixturePublication,MemberOwnReadFixtureDto} from './member-own-read-fixture.js';
