import type { MemberDiscoveryReceipt } from '@gym-erp/contracts';
import { memberDiscoveryRequest, memberLoginRequest } from './identity-contract.js';

export interface MemberTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface TokenStoragePort {
  getTokens(): Promise<MemberTokenPair | null>;
  setTokens(tokens: MemberTokenPair): Promise<void>;
  clearTokens(): Promise<void>;
}

export class InMemoryTokenStorage implements TokenStoragePort {
  private tokens: MemberTokenPair | null = null;

  public async getTokens(): Promise<MemberTokenPair | null> {
    return this.tokens;
  }

  public async setTokens(tokens: MemberTokenPair): Promise<void> {
    this.tokens = tokens;
  }

  public async clearTokens(): Promise<void> {
    this.tokens = null;
  }
}

export interface MemberSummaryResponse {
  member: { id: string; fullName: string; dob: string | null };
  membership: {
    planName: string;
    status: string;
    startDate: string;
    endDate: string;
    daysRemaining: number;
  } | null;
  dues: { pendingAmountPaise: string; totalPaidPaise: string };
  recentPayments: Array<{
    id: string;
    amountPaise: string;
    mode: string;
    paidAt: string;
    receiptRef: string;
  }>;
}

export type MemberLoginOutcome =
  | { kind: 'SESSION'; tokens: MemberTokenPair }
  | { kind: 'TEMPORARY'; temporaryChallenge: string };

export class MemberApiError extends Error {
  public constructor(
    public readonly status: number,
    public readonly code: string
  ) {
    super(code);
  }
}

export class MemberApiClient {
  private readonly baseUrl: string;

  public constructor(
    opts: {
      baseUrl: string;
      storage: TokenStoragePort;
      fetchImpl?: typeof fetch;
    },
    private readonly storage: TokenStoragePort = opts.storage,
    private readonly fetchImpl: typeof fetch = opts.fetchImpl ?? fetch
  ) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, '');
  }

  private async postJson<T>(
    path: string,
    payload: Record<string, unknown>,
    accessToken?: string
  ): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      throw new MemberApiError(res.status, String(data?.code ?? 'REQUEST_FAILED'));
    }
    return data as T;
  }

  public async resolveGym(gymSelector: string): Promise<MemberDiscoveryReceipt> {
    return this.postJson<MemberDiscoveryReceipt>(
      '/api/v1/auth/member/resolve-gym',
      memberDiscoveryRequest(gymSelector) as unknown as Record<string, unknown>
    );
  }

  public async login(
    receipt: MemberDiscoveryReceipt,
    whatsappNumber: string,
    password: string
  ): Promise<MemberLoginOutcome> {
    const payload = memberLoginRequest(receipt, whatsappNumber, password);
    const data = await this.postJson<Record<string, unknown>>(
      '/api/v1/auth/member/login',
      payload as unknown as Record<string, unknown>
    );
    if (typeof data.temporaryChallenge === 'string') {
      return { kind: 'TEMPORARY', temporaryChallenge: data.temporaryChallenge };
    }
    const tokens: MemberTokenPair = {
      accessToken: String(data.accessToken ?? ''),
      refreshToken: String(data.refreshToken ?? ''),
      expiresIn: Number(data.expiresIn ?? 900)
    };
    await this.storage.setTokens(tokens);
    return { kind: 'SESSION', tokens };
  }

  private async postVoid(
    path: string,
    payload: Record<string, unknown>,
    bearerToken?: string
  ): Promise<void> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      throw new MemberApiError(res.status, String(data?.code ?? 'REQUEST_FAILED'));
    }
  }

  public async changeTempPassword(challenge: string, newPassword: string): Promise<void> {
    await this.postVoid('/api/v1/auth/member/change-temp-password', {
      challenge,
      newPassword
    });
  }

  public async refresh(): Promise<MemberTokenPair> {
    const current = await this.storage.getTokens();
    if (!current?.refreshToken) {
      throw new MemberApiError(401, 'AUTHENTICATION_REQUIRED');
    }
    try {
      const next = await this.postJson<MemberTokenPair>(
        '/api/v1/auth/member/refresh',
        {},
        current.refreshToken
      );
      await this.storage.setTokens(next);
      return next;
    } catch (err) {
      if (err instanceof MemberApiError && err.status === 401) {
        await this.storage.clearTokens();
      }
      throw err;
    }
  }

  public async logout(): Promise<void> {
    const current = await this.storage.getTokens();
    try {
      if (current?.accessToken) {
        await this.postVoid('/api/v1/auth/member/logout', {}, current.accessToken);
      }
    } finally {
      await this.storage.clearTokens();
    }
  }

  public async getSummary(): Promise<MemberSummaryResponse> {
    let tokens = await this.storage.getTokens();
    if (!tokens?.accessToken) {
      throw new MemberApiError(401, 'AUTHENTICATION_REQUIRED');
    }

    const runFetch = (accessToken: string) =>
      this.fetchImpl(`${this.baseUrl}/api/v1/member/me/summary`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` }
      });

    let res = await runFetch(tokens.accessToken);
    if (res.status === 401 && tokens.refreshToken) {
      tokens = await this.refresh();
      res = await runFetch(tokens.accessToken);
    }

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      throw new MemberApiError(res.status, String(data?.code ?? 'REQUEST_FAILED'));
    }
    return data as unknown as MemberSummaryResponse;
  }
}
