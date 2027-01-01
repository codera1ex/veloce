'use client';

import { formatInrFromPaise, parsePaiseString } from '@gym-erp/validation';
import { refreshSession } from '../login/use-auth-session';

export type PlanTerm = {
  id: string;
  revision: number;
  name: string;
  durationValue: number;
  durationUnit: string;
  pricePaise: string;
  active: boolean;
  history?: Omit<PlanTerm, 'history' | 'id'>[];
};

export type MemberTerm = {
  name: string;
  start: string;
  end: string;
  status: string;
  pricePaise: string;
  kind?: string;
  membershipId?: string;
};

export type MemberRecord = {
  id: string;
  revision: number;
  name: string;
  whatsapp?: string;
  phone?: string;
  dob?: string;
  archived: boolean;
  terms: MemberTerm[];
};

export type StaffRecord = {
  id: string;
  username: string;
  status: string;
  keys: string[];
  permission_version: string;
};

export type FinanceBalance = {
  planName?: string;
  charge: string;
  member: string;
  amountPaise: string;
  outstandingPaise: string;
  dueDate: string | null;
  date: string;
};

export type MemberDueItem = {
  charge: string;
  dueDate: string;
  outstandingPaise: number;
};

export type FinanceEntry = {
  method?: 'UPI' | 'Cash' | 'Card';
  reference?: string;
  allocations?: { charge: string; amountPaise: string }[];
  op: string;
  request: string;
  date: string;
  recordedAt: string;
  member?: string;
  payment?: string;
  amountPaise: string | null;
  expense?: string;
  category?: string;
  reason?: string;
  replaces?: string;
};

export type FinanceReport = {
  from: string;
  to: string;
  asOf: string;
  history: FinanceEntry[];
  balances: FinanceBalance[];
  grossCollectionsPaise: string;
  reversedPaise: string;
  collectionsPaise: string;
  expensesPaise: string;
  surplusPaise: string;
  outstandingPaise: string;
  dueNowPaise: string;
};

export type OperationsView = {
  live?: boolean;
  today: string;
  state: string;
  role: string;
  readOnly: boolean;
  keys: string[];
  members?: MemberRecord[];
  plans?: PlanTerm[];
  staff?: StaffRecord[];
};

export const STAFF_PERMISSION_KEYS = [
  'members.view',
  'members.register',
  'members.edit',
  'plans.view',
  'membership.renew',
  'payments.record',
  'recovery.issue'
] as const;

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

export function getCsrfToken(): string {
  return (
    document.cookie
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('__Host-gym-csrf='))
      ?.slice('__Host-gym-csrf='.length) ?? ''
  );
}

export async function gymApi<T = Record<string, unknown>>(
  path: string,
  body?: Record<string, unknown>,
  method = body ? 'POST' : 'GET'
): Promise<T> {
  const send = () =>
    fetch('/api/v1/gym/' + path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
      headers: body
        ? {
            'content-type': 'application/json',
            'x-exgym-request': '1',
            'x-csrf-token': getCsrfToken()
          }
        : {},
      body: body ? JSON.stringify(body) : undefined
    });
  let response = await send();
  if (response.status === 401 && (await refreshSession())) {
    response = await send();
  }
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  return (response.status === 204 ? {} : await response.json()) as T;
}

export function hasPermission(view: OperationsView, key: string): boolean {
  return view.role === 'OWNER' || view.keys.includes(key);
}
