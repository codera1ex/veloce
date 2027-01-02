import { randomUUID } from 'node:crypto';

export type NotificationChannel = 'WHATSAPP' | 'EMAIL';

export type NotificationSendInput = Readonly<{
  channel: NotificationChannel;
  recipient: string;
  templateKey: string;
  params: Record<string, string>;
  idempotencyKey: string;
}>;

export type NotificationSendResult = Readonly<{
  providerMessageId: string;
  dryRun?: boolean;
}>;

export interface NotificationDispatcherPort {
  send(input: NotificationSendInput): Promise<NotificationSendResult>;
}

export interface OutboxJobRecord {
  id: string;
  tenantId: string;
  memberId: string;
  membershipId: string;
  channel: NotificationChannel;
  templateKey: string;
  dedupeKey: string;
  recipient: string;
  params: Record<string, string>;
  optedOut?: boolean;
  leaseFence: number;
  leaseExpiresAtIso: string;
  attempts: number;
  maxAttempts: number;
}

export interface OutboxEligibilityPort {
  check(tenantId: string, memberId: string): Promise<{ eligible: boolean; reason: string }>;
}

export interface OutboxLeaseControlPort {
  suppressJob(jobId: string, workerId: string, leaseFence: number, reason: string): Promise<boolean>;
  completeJob(jobId: string, workerId: string, leaseFence: number): Promise<boolean>;
  failJobForRetry(
    jobId: string,
    workerId: string,
    leaseFence: number,
    errorMessage: string,
    backoffSeconds: number
  ): Promise<boolean>;
}

export function readPhase8NotificationsConfig(env: Record<string, string | undefined>): {
  enabled: boolean;
} {
  const raw = env.PHASE8_NOTIFICATIONS_ENABLED;
  if (raw !== undefined && raw !== 'true' && raw !== 'false') {
    throw new Error('Invalid Phase8 notifications switch');
  }
  return { enabled: raw === 'true' };
}

export function buildNotificationDedupeKey(
  templateKey: string,
  membershipId: string,
  windowDate: string
): string {
  return `${templateKey}:${membershipId}:${windowDate}`;
}

export function computeRetryBackoffSeconds(attempt: number): number {
  const safeAttempt = Math.max(1, Math.min(10, Math.floor(attempt)));
  return Math.min(3600, 15 * Math.pow(2, safeAttempt - 1));
}

export class DryRunNotificationAdapter implements NotificationDispatcherPort {
  public async send(input: NotificationSendInput): Promise<NotificationSendResult> {
    if (!input.recipient.trim()) {
      throw new Error('Missing notification recipient');
    }
    return {
      providerMessageId: `dryrun:${input.channel.toLowerCase()}:${randomUUID()}`,
      dryRun: true
    };
  }
}

export class WhatsAppCloudAdapter implements NotificationDispatcherPort {
  public constructor(
    private readonly config: {
      phoneNumberId: string;
      accessToken: string;
      apiBaseUrl?: string;
    }
  ) {}

  public async send(input: NotificationSendInput): Promise<NotificationSendResult> {
    if (input.channel !== 'WHATSAPP') {
      throw new Error('Unsupported channel for WhatsAppCloudAdapter');
    }
    const base = (this.config.apiBaseUrl ?? 'https://graph.facebook.com/v20.0').replace(/\/$/, '');
    const res = await fetch(`${base}/${encodeURIComponent(this.config.phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': input.idempotencyKey
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: input.recipient,
        type: 'template',
        template: {
          name: input.templateKey,
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: Object.values(input.params).map((text) => ({ type: 'text', text }))
            }
          ]
        }
      })
    });
    if (!res.ok) {
      throw new Error(`WhatsApp provider error (${res.status})`);
    }
    const json = (await res.json().catch(() => null)) as {
      messages?: Array<{ id?: string }>;
    } | null;
    return {
      providerMessageId: json?.messages?.[0]?.id ?? `wa:${randomUUID()}`
    };
  }
}

export class SmtpMailAdapter implements NotificationDispatcherPort {
  public constructor(
    private readonly config: {
      endpointUrl: string;
      bearerToken: string;
    }
  ) {}

  public async send(input: NotificationSendInput): Promise<NotificationSendResult> {
    if (input.channel !== 'EMAIL') {
      throw new Error('Unsupported channel for SmtpMailAdapter');
    }
    const res = await fetch(this.config.endpointUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.bearerToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': input.idempotencyKey
      },
      body: JSON.stringify({
        to: input.recipient,
        templateKey: input.templateKey,
        params: input.params
      })
    });
    if (!res.ok) {
      throw new Error(`Mail provider error (${res.status})`);
    }
    const json = (await res.json().catch(() => null)) as { messageId?: string } | null;
    return {
      providerMessageId: json?.messageId ?? `mail:${randomUUID()}`
    };
  }
}

export function createNotificationDispatcherFromEnv(
  env: Record<string, string | undefined>
): NotificationDispatcherPort {
  const waPhoneId = env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  const waToken = env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim();
  const mailUrl = env.SMTP_RELAY_URL?.trim();
  const mailToken = env.SMTP_RELAY_BEARER?.trim();

  const waAdapter =
    waPhoneId && waToken
      ? new WhatsAppCloudAdapter({ phoneNumberId: waPhoneId, accessToken: waToken })
      : new DryRunNotificationAdapter();
  const mailAdapter =
    mailUrl && mailToken
      ? new SmtpMailAdapter({ endpointUrl: mailUrl, bearerToken: mailToken })
      : new DryRunNotificationAdapter();

  return {
    send(input) {
      return input.channel === 'WHATSAPP' ? waAdapter.send(input) : mailAdapter.send(input);
    }
  };
}

export async function processOutboxNotification(opts: {
  workerId: string;
  job: OutboxJobRecord;
  eligibility: OutboxEligibilityPort;
  dispatcher: NotificationDispatcherPort;
  leaseControl: OutboxLeaseControlPort;
}): Promise<'SENT' | 'SUPPRESSED' | 'RETRY_OR_DEAD_LETTER'> {
  const { workerId, job, eligibility, dispatcher, leaseControl } = opts;

  if (job.optedOut) {
    await leaseControl.suppressJob(job.id, workerId, job.leaseFence, 'MEMBER_OPTED_OUT');
    return 'SUPPRESSED';
  }

  const check = await eligibility.check(job.tenantId, job.memberId);
  if (!check.eligible) {
    await leaseControl.suppressJob(job.id, workerId, job.leaseFence, check.reason);
    return 'SUPPRESSED';
  }

  try {
    await dispatcher.send({
      channel: job.channel,
      recipient: job.recipient,
      templateKey: job.templateKey,
      params: job.params,
      idempotencyKey: job.dedupeKey
    });
    await leaseControl.completeJob(job.id, workerId, job.leaseFence);
    return 'SENT';
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'dispatch_failed';
    const backoffSeconds = computeRetryBackoffSeconds(job.attempts);
    await leaseControl.failJobForRetry(
      job.id,
      workerId,
      job.leaseFence,
      message.slice(0, 300),
      backoffSeconds
    );
    return 'RETRY_OR_DEAD_LETTER';
  }
}
