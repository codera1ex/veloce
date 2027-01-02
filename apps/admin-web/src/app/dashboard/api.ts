'use client';

import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';
import { refreshAdminSession } from '../login/use-auth-session';

export type GymListItem = {
  id: string;
  name: string;
  cachedBillingState: string;
  administrativeState: string;
  subscriptionId: string | null;
};

export type GymDetail = {
  id: string;
  name: string;
  administrativeState: string;
  subscriptionId?: string | null;
  version?: string | null;
  projection: {
    state: string;
    currentPeriodEnd: string | null;
    graceEndsAt: string | null;
  };
  cacheConsistent: boolean;
};

export type AuditItem = {
  id: string;
  actorId: string;
  action: string;
  targetTenantId: string | null;
  createdAt: string;
};

export type PlanDraftVersion = {
  tier: string;
  billingOption: string;
  version: number;
  pricePaise: string | null;
  branchLimit: number | null;
  memberLimit: number | null;
  staffLimit: number | null;
};

export type OnboardingLeadItem = {
  id: string;
  leadId: string;
  gymName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string | null;
  city: string;
  message: string | null;
  gymCodeSuggestion: string | null;
  domainSuggestion: string | null;
  status: 'pending_verification' | 'provisioned' | 'rejected';
  provisionedTenantId: string | null;
  createdAt: string;
};

export function parseInrToPaise(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return NaN;
  const [rupeesPart = '0', paisePart = ''] = trimmed.split('.');
  const rupees = Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, '0'));
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) return NaN;
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) ? total : NaN;
}

export function formatInr(paise: string | null | undefined): string {
  if (paise === null || paise === undefined || paise === '') return '—';
  try {
    return formatInrFromPaise(parsePaiseString(paise));
  } catch {
    return '—';
  }
}

export function getAdminCsrfToken(): string {
  return (
    document.cookie
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('__Host-admin-csrf='))
      ?.slice('__Host-admin-csrf='.length) ?? ''
  );
}

export async function platformApi<T = Record<string, unknown>>(
  path: string,
  body?: Record<string, unknown>,
  method = body ? 'POST' : 'GET'
): Promise<T> {
  const send = () =>
    fetch('/api/v1/platform/' + path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
      headers: body
        ? {
            'content-type': 'application/json',
            'x-exgym-request': '1',
            'x-csrf-token': getAdminCsrfToken()
          }
        : {},
      body: body ? JSON.stringify(body) : undefined
    });
  let response = await send();
  if (response.status === 401 && (await refreshAdminSession())) {
    response = await send();
  }
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  return (response.status === 204 ? {} : await response.json()) as T;
}
