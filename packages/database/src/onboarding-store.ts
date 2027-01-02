import {createHash} from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { Phase3DomainRows } from './phase3-domain-rows.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLOTS = [
  'app.current_tenant_id',
  'app.current_actor_id',
  'app.current_member_id',
  'app.current_role',
  'app.current_purpose',
  'app.wf01_intent'
] as const;
export const WF01_ONBOARDING_PURPOSE = 'WF01_ONBOARDING_BOOTSTRAP' as const;

export type OnboardingBootstrapIntent = Readonly<{
  requestRef: string;
  fingerprint: string;
  kind: 'SELF_SIGNUP' | 'ADMIN_INVITE';
  intentRef: string;
  displayName: string;
  ownerEmail?: string;
}>;
export type OnboardingBootstrapReceipt = Readonly<{ requestRef: string; fingerprint: string }>;

export interface OnboardingBootstrapDelegates {
  authorizeBootstrap(client: PoolClient, intent: OnboardingBootstrapIntent): Promise<void>;
  createTenantAndAliases(client: PoolClient, intent: OnboardingBootstrapIntent): Promise<string>;
  createPendingOwner(
    client: PoolClient,
    tenantId: string,
    intentRef: string,
    ownerEmail?: string
  ): Promise<string>;
  stageActivation(
    client: PoolClient,
    tenantId: string,
    ownerId: string,
    intentRef: string
  ): Promise<void>;
  appendAudit(
    client: PoolClient,
    input: { tenantId: string; ownerId: string; event: 'EVT-004' | 'EVT-005'; requestRef: string }
  ): Promise<void>;
}

export interface OnboardingBootstrapTx {
  authorizeBootstrap(intent: OnboardingBootstrapIntent): Promise<void>;
  readReceipt(ref: string): Promise<OnboardingBootstrapReceipt | null>;
  createTenantAndAliases(intent: OnboardingBootstrapIntent): Promise<string>;
  createProfile(tenantId: string, displayName: string): Promise<void>;
  createPendingOwner(tenantId: string, intentRef: string, ownerEmail?: string): Promise<string>;
  stageActivation(tenantId: string, ownerId: string, intentRef: string): Promise<void>;
  saveReceipt(
    input: OnboardingBootstrapIntent & { tenantId: string; ownerId: string }
  ): Promise<void>;
  appendAudit(input: {
    tenantId: string;
    ownerId: string;
    event: 'EVT-004' | 'EVT-005';
    requestRef: string;
  }): Promise<void>;
}

async function assertContext(client: PoolClient): Promise<void> {
  const g = await client.query<{ clean: boolean }>(
    `SELECT current_user='app_onboarding_svc' AND session_user=current_user
      AND NOT EXISTS (SELECT FROM unnest($1::text[]) AS s(name) WHERE nullif(current_setting(name,true),'') IS NOT NULL)
      AND EXISTS (SELECT FROM pg_roles WHERE rolname=current_user AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)) AS clean`,
    [SLOTS]
  );
  if (g.rows[0]?.clean !== true) throw new Error('Rejected onboarding database context');
}

async function bindTenant(client: PoolClient, tenantId: string): Promise<void> {
  if (!UUID_RE.test(tenantId)) throw new Error('Invalid tenantId for WF01 onboarding scope');
  await client.query(
    `SELECT set_config('app.current_purpose',$1,true), set_config('app.current_tenant_id',$2,true)`,
    [WF01_ONBOARDING_PURPOSE, tenantId]
  );
}

export function createOnboardingPostgresTransactions(
  pool: Pool,
  delegates: OnboardingBootstrapDelegates,
  contact?: Readonly<{phone:string;address:string}>
) {
  return {
    async bootstrap<T>(fn: (tx: OnboardingBootstrapTx) => Promise<T>): Promise<T> {
      return scoped(pool, async (client) => {
        const rows = new Phase3DomainRows(client);
        let bound: string | null = null;
        const tx: OnboardingBootstrapTx = {
          authorizeBootstrap: (i) => delegates.authorizeBootstrap(client, i),
          async readReceipt(ref) {
            const r = await rows.readBootstrapReceipt(ref);
            return r ? { requestRef: r.request_ref, fingerprint: r.request_fingerprint } : null;
          },
          async createTenantAndAliases(i) {
            const id = await delegates.createTenantAndAliases(client, i);
            await bindTenant(client, id);
            bound = id;
            return id;
          },
          async createProfile(tenantId, displayName) {
            if (bound !== tenantId) {
              await bindTenant(client, tenantId);
              bound = tenantId;
            }
            await rows.createProfile({ tenantId, displayName, phone: contact?.phone ?? null, address: contact?.address ?? null });
          },
          createPendingOwner: (t, ref, ownerEmail) =>
            delegates.createPendingOwner(client, t, ref, ownerEmail),
          stageActivation: (t, o, ref) => delegates.stageActivation(client, t, o, ref),
          async saveReceipt(i) {
            if (bound !== i.tenantId) {
              await bindTenant(client, i.tenantId);
              bound = i.tenantId;
            }
            await rows.saveBootstrapReceipt(i);
          },
          appendAudit: (i) => delegates.appendAudit(client, i)
        };
        return fn(tx);
      });
    },
    async selection<T>(): Promise<T> {
      throw new Error('Plan selection unavailable; commercial catalog not enabled');
    }
  };
}
async function scoped<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let discard = true;
  try {
    await client.query('BEGIN');
    await assertContext(client);
    await client.query(`SELECT set_config('app.current_purpose',$1,true)`, [
      WF01_ONBOARDING_PURPOSE
    ]);
    const out = await fn(client);
    await client.query('COMMIT');
    discard = false;
    return out;
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* Best-effort rollback; preserve the original error. */
    }
    throw e;
  } finally {
    client.release(discard);
  }
}

type Activation = {
  tenantId: string;
  ownerId: string;
  intentRef: string;
  purpose: 'OWNER_INITIAL_ACTIVATION';
  tokenDigest: string;
};
type Issue = (
  input: Pick<Activation, 'tenantId' | 'ownerId' | 'intentRef'>,
  stage: (record: Activation) => Promise<void>
) => Promise<void>;

/** Each bootstrap gets its own intent binding and post-commit delivery closure. */
export function createOnboardingPersistence(pool: Pool, contact?: Readonly<{phone:string;address:string}>, gymSuffix?: string) {
  return {
    async deliveryComplete(ref: string) {
      return scoped(pool, async (client) => {
        await client.query("SELECT set_config('app.wf01_intent',$1,true)", [ref]);
        return (
          (await client.query('SELECT wf01.delivery_complete($1) AS ok', [ref])).rows[0]?.ok ===
          true
        );
      });
    },
    async reissue(email: string, digest: string) {
      return scoped(pool, async (client) => {
        const r = await client.query<{ tenant: string; intent: string }>(
          'SELECT * FROM wf01.reissue($1,$2)',
          [email, digest]
        );
        return r.rows[0];
      });
    },
    async attemptActivationDelivery(
      tenantId: string,
      intentRef: string,
      digest: string,
      deliver: () => Promise<void>
    ): Promise<'DELIVERED' | 'FAILED' | 'SKIPPED'> {
      return scoped(pool, async (client) => {
        await bindTenant(client, tenantId);
        await client.query("SELECT set_config('app.wf01_intent',$1,true)", [intentRef]);
        const transition = async (success: boolean | null) => {
          const result = await client.query('SELECT wf01.activation_delivery($1,$2,$3) AS ok', [
            intentRef,
            digest,
            success
          ]);
          return result.rows[0]?.ok === true;
        };
        // Serialize delivery with retries and consumption, after the bootstrap commit.
        if (!(await transition(null))) return 'SKIPPED';
        let success = false;
        try {
          await deliver();
          success = true;
        } catch {
          // The callback exception may contain the proof. Only persist a fixed code.
        }
        if (!(await transition(success))) throw Error('Activation delivery state conflict');
        return success ? 'DELIVERED' : 'FAILED';
      });
    },
    async consumeInitialActivation(
      input: Pick<Activation, 'purpose' | 'tokenDigest'> & { passwordHash: string }
    ) {
      if (input.purpose !== 'OWNER_INITIAL_ACTIVATION') return false;
      return scoped(pool, async (client) => {
        const result = await client.query('SELECT wf01.complete_activation($1,$2) AS accepted', [
          input.tokenDigest,
          input.passwordHash
        ]);
        return result.rows[0]?.accepted === true;
      });
    },
    bootstrap<T>(fn: (tx: OnboardingBootstrapTx) => Promise<T>, issue: Issue) {
      let intent: { tenant_id: string; owner_id: string; kind: string };
      return createOnboardingPostgresTransactions(pool, {
        async authorizeBootstrap(client, i) {
          await client.query("SELECT set_config('app.wf01_intent',$1,true)", [i.intentRef]);
          // Lock in a separate statement so a waiting READ COMMITTED retry
          // gets a fresh snapshot before reading the receipt.
          await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
            i.requestRef
          ]);
          const result = await client.query<{
            tenant_id: string;
            owner_id: string;
            kind: string;
            fingerprint: string;
          }>(
            'SELECT tenant_id,owner_id,kind,fingerprint FROM public.wf01_intents WHERE intent_ref=$1 AND request_ref=$2 AND kind=$3 AND display_name=$4',
            [i.intentRef, i.requestRef, i.kind, i.displayName]
          );
          let row = result.rows[0];
          if (!row && i.kind === 'SELF_SIGNUP' && i.ownerEmail) {
            const staged = await client.query<{
              tenant_id: string;
              owner_id: string;
              kind: string;
              fingerprint: string;
            }>(
              'SELECT tenant_id,owner_id,kind,fingerprint FROM wf01.stage_self_signup_intent($1,$2,$3,$4)',
              [i.intentRef, i.requestRef, i.fingerprint, i.displayName]
            );
            row = staged.rows[0];
          }
          if (!row) throw Error('Unauthorized onboarding intent');
          if (row.fingerprint !== i.fingerprint || row.kind !== i.kind)
            throw Error('Request conflict');
          intent = row;
          await bindTenant(client, intent.tenant_id);
        },
        async createTenantAndAliases(client, i) {
          const id = intent.tenant_id;
          const privateSchema = await client.query("SELECT to_regnamespace('gym_private') IS NOT NULL AS enabled");
          const publicSuffix = i.kind === 'SELF_SIGNUP' && i.ownerEmail ? gymSuffix : undefined;
          const code = 'wf-' + (publicSuffix || privateSchema.rows[0]?.enabled
            ? createHash('sha256').update(id).digest('hex').slice(0,21)
            : id.replaceAll('-', ''));
          await client.query(
            "INSERT INTO public.tenants(id,alias_version,name,billing_status,admin_status) VALUES($1,1,$2,'NO_PLAN','NONE')",
            [id, i.displayName]
          );
          await client.query(
            `
            INSERT INTO public.tenant_login_aliases(tenant_id,alias_type,display_alias,canonical_alias,status,generation)
            VALUES($1,'CODE',$2,$2,'CURRENT',1),($1,'DOMAIN',$3,$3,'CURRENT',1)`,
            [id, code, code + '.' + (publicSuffix ?? 'example.invalid')]
          );
          return id;
        },
        async createPendingOwner(client, id, _intentRef, ownerEmail) {
          if (ownerEmail) {
            await client.query('SELECT wf01.create_self_signup_owner($1,$2,$3)', [
              intent.owner_id,
              id,
              ownerEmail
            ]);
          } else {
            await client.query(
              `
              INSERT INTO public.gym_users(id,tenant_id,role,normalized_email,status,password_hash,credential_version,permission_version,onboarding_kind)
              VALUES($1,$2,'OWNER',$3,'PENDING_SETUP','!pending',1,1,$4)`,
              [intent.owner_id, id, intent.owner_id + '@example.invalid', intent.kind]
            );
          }
          return intent.owner_id;
        },
        stageActivation(client, tenantId, ownerId, intentRef) {
          return issue({ tenantId, ownerId, intentRef }, async (record) => {
            await client.query(
              `
              INSERT INTO public.wf01_activations(intent_ref,tenant_id,owner_id,purpose,token_digest)
              VALUES($1,$2,$3,$4,$5)`,
              [intentRef, tenantId, ownerId, record.purpose, record.tokenDigest]
            );
          });
        },
        async appendAudit(client, i) {
          await client.query(
            `
            INSERT INTO public.tenant_audit_logs(tenant_id,actor_kind,actor_id,action,entity_type,entity_id,metadata)
            VALUES($1,'WORKFORCE',$2,$3,'TENANT',$1,$4)`,
            [i.tenantId, i.ownerId, i.event, { requestRef: i.requestRef }]
          );
        }
      }, contact).bootstrap(fn);
    }
  };
}
