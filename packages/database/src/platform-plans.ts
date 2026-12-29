import type { Pool, PoolClient } from 'pg';
import { authorized } from './platform-store.js';
import { Phase3DraftRows, type DraftEditRow } from './phase3-draft-rows.js';
import { Phase4LedgerRows } from './phase4-ledger-rows.js';

type Version = Omit<Parameters<Phase4LedgerRows['appendUnpublishedVersion']>[0], 'id'> & {
  tier: DraftEditRow['tier'];
  planVersionId: string;
  currency: 'INR';
  cyclePolicyVersion: 'p3-fixed-days-v1';
  currentDraft: boolean;
};
type Draft = Pick<
  DraftEditRow,
  'planId' | 'displayName' | 'description' | 'code' | 'tier' | 'billingOption'
> & { revision: number };
const versionRows = `SELECT p.tier,v.billing_option AS "billingOption",p.id AS "planId",
 v.id AS "planVersionId",v.version,v.price_paise::text AS "pricePaise",v.currency,
 v.cycle_rule->>'policyVersion' AS "cyclePolicyVersion", v.branch_limit AS "branchLimit",
 v.member_limit AS "memberLimit",v.staff_limit AS "staffLimit",v.feature_entitlements AS "featureEntitlements",
 v.version=max(v.version) OVER(PARTITION BY p.id) AS "currentDraft"
 FROM public.saas_plans p JOIN public.saas_plan_versions v ON v.plan_id=p.id
 WHERE NOT p.is_active AND NOT v.is_active AND ($1::uuid IS NULL OR p.id=$1)`;
async function history(c: PoolClient, planId: string) {
  return (await c.query<Version>(versionRows + ' ORDER BY p.id,v.version', [planId])).rows;
}
export async function audit(
  c: PoolClient,
  actor: string,
  tenant: string | null,
  event: string,
  metadata: object
) {
  const result = await c.query(
    'INSERT INTO public.platform_audit_logs(actor_id,target_tenant_id,action,metadata) VALUES($1,$2,$3,$4)',
    [actor, tenant, event, metadata]
  );
  if (result.rowCount !== 1) throw Error('Audit required');
}
export function createPlanStore(pool: Pool) {
  return {
    edit(ref: string, input: DraftEditRow) {
      return authorized(pool, ref, async (c, actor) => {
        const result = await new Phase3DraftRows(c).editDraft(input);
        await audit(c, actor, null, 'EVT-006', {
          operation: 'DRAFT_EDIT',
          planId: input.planId,
          revision: result.revision
        });
        return result;
      });
    },
    append(ref: string, v: Version, key: string, fingerprint: string) {
      return authorized(pool, ref, async (c, actor) => {
        const rows = new Phase4LedgerRows(c);
        await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,44))', [key]);
        const prior = await rows.readPlanVersionReceipt(actor, key);
        if (prior) {
          const saved = (await history(c, v.planId)).find((x) => x.planVersionId === prior.id);
          if (
            !saved ||
            prior.fingerprint !== fingerprint ||
            Object.keys(saved).some((k) => {
              const field = k as keyof Version;
              return (
                field !== 'currentDraft' &&
                JSON.stringify(saved[field]) !== JSON.stringify(v[field])
              );
            })
          )
            throw Error('Plan version request conflict');
          return prior.id;
        }
        if (
          (
            await c.query(
              'SELECT 1 FROM public.saas_plans WHERE id=$1 AND tier=$2 AND billing_option=$3 AND NOT is_active',
              [v.planId, v.tier, v.billingOption]
            )
          ).rowCount !== 1
        )
          throw Error('Plan identity mismatch');
        const id = await rows.appendUnpublishedVersion({ ...v, id: v.planVersionId });
        await rows.savePlanVersionReceipt(actor, key, fingerprint, id);
        await audit(c, actor, null, 'EVT-006', {
          operation: 'PLAN_VERSION',
          planId: v.planId,
          version: v.version,
          effect: id,
          key
        });
        return id;
      });
    },
    catalog<T>(ref: string, project: (versions: Version[]) => T) {
      return authorized(pool, ref, async (c, actor) => {
        // READ COMMITTED gives each statement a snapshot. Read both histories in
        // one statement without changing isolation for MFA or the audit write.
        const result = await c.query<{ versions: Version[]; drafts: Draft[] }>(
          `
          WITH versions AS (${versionRows}),
          drafts AS (
            SELECT DISTINCT ON(p.id) p.id AS "planId",p.code,p.tier,p.billing_option AS "billingOption",
              d.revision,d.display_name AS "displayName",d.description
            FROM public.saas_plans p JOIN public.saas_plan_draft_edits d ON d.plan_id=p.id
            WHERE NOT p.is_active ORDER BY p.id,d.revision DESC
          )
          SELECT
            COALESCE((SELECT json_agg(v ORDER BY v."planId",v.version) FROM versions v),'[]'::json) AS versions,
            COALESCE((SELECT json_agg(d ORDER BY d."planId") FROM drafts d),'[]'::json) AS drafts`,
          [null]
        );
        const { versions, drafts } = result.rows[0]!;
        const structure = project(versions);
        await audit(c, actor, null, 'EVT-006', { operation: 'DRAFT_CATALOG_READ' });
        return { structure, drafts, versions };
      });
    }
  };
}
