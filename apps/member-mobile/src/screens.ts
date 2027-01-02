import type { MemberDiscoveryReceipt } from '@gym-erp/contracts';
import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';
import { MemberApiClient, type MemberSummaryResponse } from './api-client.js';

export type MemberScreen =
  | 'GYM_DISCOVERY'
  | 'MEMBER_LOGIN'
  | 'TEMP_PASSWORD_ROTATION'
  | 'MEMBER_DASHBOARD';

export interface MemberDashboardViewModel {
  memberName: string;
  planName: string;
  planStatus: string;
  expiryLabel: string;
  daysRemainingLabel: string;
  pendingDuesFormatted: string;
  totalPaidFormatted: string;
  payments: Array<{
    id: string;
    amountFormatted: string;
    paidAt: string;
    receiptRef: string;
  }>;
}

export function renderMemberDashboardModel(
  summary: MemberSummaryResponse
): MemberDashboardViewModel {
  return {
    memberName: summary.member.fullName,
    planName: summary.membership?.planName ?? 'No active plan',
    planStatus: summary.membership?.status ?? 'NONE',
    expiryLabel: summary.membership ? summary.membership.endDate : '—',
    daysRemainingLabel: summary.membership
      ? `${summary.membership.daysRemaining} days remaining`
      : 'Contact gym desk to assign a plan',
    pendingDuesFormatted: formatInrFromPaise(parsePaiseString(summary.dues.pendingAmountPaise)),
    totalPaidFormatted: formatInrFromPaise(parsePaiseString(summary.dues.totalPaidPaise)),
    payments: summary.recentPayments.slice(0, 10).map((p) => ({
      id: p.id,
      amountFormatted: formatInrFromPaise(parsePaiseString(p.amountPaise)),
      paidAt: p.paidAt,
      receiptRef: p.receiptRef
    }))
  };
}

export class MemberAppController {
  public screen: MemberScreen = 'GYM_DISCOVERY';
  public discovery: MemberDiscoveryReceipt | null = null;
  public temporaryChallenge: string | null = null;
  public dashboard: MemberDashboardViewModel | null = null;

  public constructor(private readonly client: MemberApiClient) {}

  public async submitGymSelector(gymSelector: string): Promise<MemberScreen> {
    this.discovery = await this.client.resolveGym(gymSelector);
    this.screen = 'MEMBER_LOGIN';
    return this.screen;
  }

  public async submitLogin(whatsappNumber: string, password: string): Promise<MemberScreen> {
    if (!this.discovery) {
      throw new Error('Gym discovery required');
    }
    const outcome = await this.client.login(this.discovery, whatsappNumber, password);
    if (outcome.kind === 'TEMPORARY') {
      this.temporaryChallenge = outcome.temporaryChallenge;
      this.screen = 'TEMP_PASSWORD_ROTATION';
      return this.screen;
    }
    await this.loadDashboard();
    return this.screen;
  }

  public async submitTempPasswordChange(newPassword: string): Promise<MemberScreen> {
    if (!this.temporaryChallenge) {
      throw new Error('Temporary challenge required');
    }
    await this.client.changeTempPassword(this.temporaryChallenge, newPassword);
    this.temporaryChallenge = null;
    this.screen = 'MEMBER_LOGIN';
    return this.screen;
  }

  public async loadDashboard(): Promise<MemberDashboardViewModel> {
    const summary = await this.client.getSummary();
    this.dashboard = renderMemberDashboardModel(summary);
    this.screen = 'MEMBER_DASHBOARD';
    return this.dashboard;
  }

  public async signOut(): Promise<MemberScreen> {
    await this.client.logout();
    this.discovery = null;
    this.temporaryChallenge = null;
    this.dashboard = null;
    this.screen = 'GYM_DISCOVERY';
    return this.screen;
  }
}
