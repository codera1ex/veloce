import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPlanStore, type createBoundedPool } from '../../packages/database/src/index.js';
import { PlatformPlans } from '../../packages/server/src/platform-plans.js';
type Pool = ReturnType<typeof createBoundedPool>;
export async function plansDrill(boot: Pool, svc: Pool, ref: string, actor: string) {
  const plans = new PlatformPlans(createPlanStore(svc));
  const planId = randomUUID(),
    key = randomUUID(),
    fp = 'a'.repeat(64);
  const draft = {
    planId,
    code: 'synthetic-annual',
    tier: 'Starter' as const,
    billingOption: 'ANNUAL' as const,
    expectedRevision: 0,
    displayName: 'Synthetic annual',
    description: 'Fixture only'
  };
  await assert.rejects(plans.edit('invalid', draft), /MFA/);
  assert.equal((await plans.edit(ref, draft)).revision, 1);
  const outcomes = await Promise.allSettled(
    ['A', 'B'].map((description) => plans.edit(ref, { ...draft, description, expectedRevision: 1 }))
  );
  assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1);
  await assert.rejects(plans.edit(ref, draft), /revision conflict/);
  const v = {
    planId,
    tier: draft.tier,
    billingOption: draft.billingOption,
    planVersionId: randomUUID(),
    pricePaise: '9007199254740993',
    currency: 'INR' as const,
    cyclePolicyVersion: 'p3-fixed-days-v1' as const,
    version: 1,
    branchLimit: 1,
    memberLimit: 8,
    staffLimit: 2,
    featureEntitlements: ['fixture'],
    currentDraft: true
  };
  const result = { id: v.planVersionId, publicationAllowed: false };
  assert.deepEqual(await plans.append(ref, v, key, fp), result);
  await assert.rejects(plans.append(ref, { ...v, pricePaise: '1' }, key, fp), /conflict/);
  await assert.rejects(plans.append(ref, { ...v, tier: 'Growth' }, randomUUID(), fp), /identity/);
  const next = { ...v, version: 2, planVersionId: randomUUID(), pricePaise: '9900' };
  await plans.append(ref, next, randomUUID(), fp);
  assert.deepEqual(await plans.append(ref, v, key, fp), result);
  await assert.rejects(plans.append(ref, next, randomUUID(), fp), /version conflict/);
  const catalog = await plans.catalog(ref);
  assert.equal(catalog.structure.options.length, 6);
  assert.equal(catalog.structure.selectionAllowed, false);
  assert.equal(catalog.structure.activationAllowed, false);
  assert.equal(catalog.drafts.find((d) => d.planId === planId)?.revision, 2);
  assert.deepEqual(
    catalog.versions.filter((row) => row.planId === planId),
    [{ ...v, currentDraft: false }, next]
  );
  await assert.rejects(
    boot.query('UPDATE saas_plan_versions SET price_paise=1 WHERE id=$1', [v.planVersionId]),
    /Immutable/
  );
  await boot.query('REVOKE INSERT ON platform_audit_logs FROM app_platform_writer');
  try {
    await assert.rejects(
      plans.append(ref, { ...next, version: 3, planVersionId: randomUUID() }, randomUUID(), fp),
      { code: '42501' }
    );
  } finally {
    await boot.query('GRANT INSERT ON platform_audit_logs TO app_platform_writer');
  }
  assert.equal(
    (await boot.query('SELECT id FROM saas_plan_versions WHERE plan_id=$1', [planId])).rowCount,
    2
  );
  assert.equal(
    (
      await boot.query(
        'SELECT id FROM platform_audit_logs WHERE actor_id=$1 AND target_tenant_id IS NULL',
        [actor]
      )
    ).rowCount,
    5
  );
  // Pause the real reader after its version SELECT. A second service connection
  // commits version 3 *before* revision 3. Version 2 with revision 3 never existed.
  let interleaved = false;
  const third = { ...next, version: 3, planVersionId: randomUUID(), pricePaise: '10100' };
  const reader = new Proxy(svc, {
    get(pool, prop) {
      if (prop !== 'connect') return Reflect.get(pool, prop);
      return async () => {
        const client = await pool.connect();
        return new Proxy(client, {
          get(c, field) {
            if (field !== 'query') return Reflect.get(c, field);
            return async (sql: string, params?: unknown[]) => {
              const result = await c.query(sql, params);
              if (!interleaved && sql.includes('public.saas_plan_versions')) {
                interleaved = true;
                await plans.append(ref, third, randomUUID(), fp);
                await plans.edit(ref, {
                  ...draft,
                  expectedRevision: 2,
                  description: 'Third revision'
                });
              }
              return result;
            };
          }
        });
      };
    }
  });
  const during = await new PlatformPlans(createPlanStore(reader)).catalog(ref);
  assert(interleaved);
  const pair = (view: typeof during) => [
    view.structure.options.find((o) => o.currentDraft?.planId === planId)?.currentDraft?.version,
    view.drafts.find((d) => d.planId === planId)?.revision
  ];
  assert.deepEqual(pair(during), [2, 2]);
  assert.deepEqual(during.versions, catalog.versions);
  const after = await plans.catalog(ref);
  assert.deepEqual(pair(after), [3, 3]);
  assert.equal(
    after.versions.find((row) => row.planVersionId === third.planVersionId)?.pricePaise,
    third.pricePaise
  );
  assert.equal(
    (
      await boot.query(
        'SELECT id FROM platform_audit_logs WHERE actor_id=$1 AND target_tenant_id IS NULL',
        [actor]
      )
    ).rowCount,
    9
  );
  console.log(
    'PASS catalog single snapshot during committed version and draft changes, subsequent read sees both'
  );
  console.log(
    'PASS 4.3 inactive drafts, concurrent revision, immutable versions, exact retry, catalog and audit rollback'
  );
}
