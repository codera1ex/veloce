'use client';

import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';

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

export function formatInr(paise: string | null | undefined): string {
  if (!paise) return '₹0.00';
  try {
    return formatInrFromPaise(parsePaiseString(paise));
  } catch {
    return '₹0.00';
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
  const response = await fetch('/api/v1/platform/' + path, {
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
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  return (response.status === 204 ? {} : await response.json()) as T;
}
