import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  createAdminReadPort,
  createRestrictionPort,
  createDeletionStore,
  type RestrictionOwner,
  type createBoundedPool
} from '../../packages/database/src/index.js';
import { PlatformAdminReads } from '../../packages/server/src/platform-admin-product.js';
import {
  PlatformLifecycle,
  type PlatformRestrictionIntent
} from '../../packages/server/src/platform-lifecycle.js';
import { PlatformDeletionReview } from '../../packages/server/src/platform-deletion-review.js';
type Pool = ReturnType<typeof createBoundedPool>;
export async function adminDrill(
  boot: Pool,
  admin: Pool,
  svc: Pool,
  tenantId: string,
  ref: string,
  actor: string
) {
  const reviewer = randomUUID(),
    second = randomBytes(32).toString('hex'),
    family = randomUUID();
  await boot.query(
    `INSERT INTO platform_users(id,email,recovery_policy_ref,password_hash,mfa_secret_enc,recovery_code_hashes,enrollment_state,credential_version,is_active)
 VALUES($1,'reviewer45@example.invalid','fixture','fixture','fixture',ARRAY['fixture'],'ENROLLED',1,true)`,
    [reviewer]
  );
  await boot.query(
    "INSERT INTO platform_families(id,actor_type,actor_id) VALUES($1,'SUPER_ADMIN',$2)",
    [family, reviewer]
  );
  await boot.query(
    `INSERT INTO platform_sessions(actor_type,actor_id,token_hash,purpose,credential_version,mfa_verified_at,family_id,generation,issued_at,expires_at)
 VALUES('SUPER_ADMIN',$1,$2,'ACCESS',1,now(),$3,1,now(),now()+interval '1 hour')`,
    [reviewer, second, family]
  );
  const reads = new PlatformAdminReads(createAdminReadPort(admin, ref));
  await assert.rejects(
    new PlatformAdminReads(createAdminReadPort(svc, ref)).listGyms(null, 2, randomUUID()),
    /login/
  );
  await assert.rejects(
    new PlatformAdminReads(createAdminReadPort(admin, 'invalid')).listAudit(null, 1, randomUUID()),
    /MFA/
  );
  const priorReadAudits=(await boot.query(
    "SELECT id FROM platform_audit_logs WHERE actor_id=$1 AND action='EVT-014'",[actor]
  )).rowCount ?? 0;
  const page = await reads.listGyms(null, 2, randomUUID());
  assert.equal(page.items.length, 2);
  assert(page.nextCursor);
  const snapshot = await reads.readGym(tenantId, randomUUID());
  assert.equal(snapshot.cacheConsistent, true);
  const events = await reads.listAudit(null, 5, randomUUID());
  assert(events.items.length > 0);
  assert(events.items.every((e) => !Object.hasOwn(e, 'metadata')));
  await assert.rejects(admin.query('SELECT metadata FROM platform_audit_logs'), { code: '42501' });
  await assert.rejects(admin.query('UPDATE tenants SET admin_status=admin_status'), {
    code: '42501'
  });
  await assert.rejects(
    createAdminReadPort(admin, ref).run((tx) => tx.listGyms(null, 1)),
    /Missing read audit/
  );
  assert.equal(
    (
      await boot.query(
        "SELECT id FROM platform_audit_logs WHERE actor_id=$1 AND action='EVT-014'",
        [actor]
      )
    ).rowCount,
    priorReadAudits + 3
  );
  console.log(
    'PASS 4.5 isolated admin pool, audited minimal projections, cache consistency and denied raw metadata'
  );
  // Fixture setup only. Neither the read port nor a lifecycle writer performs this edit.
  const first = page.items[0]!;
  const displayName = 'व्यायाम 💪 Cafe\u0301';
  assert.equal(
    (await boot.query('UPDATE public.tenants SET name=$2 WHERE id=$1', [first.id, displayName]))
      .rowCount,
    1
  );
  const refreshed = await reads.listGyms(null, 2, randomUUID());
  assert.deepEqual(refreshed, { ...page, items: [{ ...first, name: displayName }, page.items[1]] });
  const detail = await reads.readGym(first.id, randomUUID());
  assert.equal(detail.id, first.id);
  assert.equal(detail.name, displayName);
  assert.equal(detail.administrativeState, first.administrativeState);
  console.log('PASS 4.6 synthetic Unicode fixture reflected in audited list and detail projections');
  const request = { tenantId, requestKey: randomUUID(), fingerprint: 'a'.repeat(64) };
  const store = createDeletionStore(svc, ref);
  await assert.rejects(store.requestArchiveReview(request), /Archived/);
  const intent = (operation: PlatformRestrictionIntent['operation']) => ({
    ...request,
    operation,
    requestKey: randomUUID()
  });
  const start = intent('UNLOCK');
  await assert.rejects(
    new PlatformLifecycle(createRestrictionPort(admin, ref)).transition(start),
    /owner/
  );
  // Synthetic owner-controlled work queue. Its writes must share the restriction transaction.
  await boot.query(`CREATE SCHEMA fixture45;
  CREATE TABLE fixture45.work(tenant_id uuid PRIMARY KEY, pending boolean NOT NULL);
  GRANT USAGE ON SCHEMA fixture45 TO app_platform_admin;
  GRANT SELECT,UPDATE(pending) ON fixture45.work TO app_platform_admin`);
  await boot.query('INSERT INTO fixture45.work VALUES($1,true)', [tenantId]);
  let permit = true;
  const owner: RestrictionOwner = {
    reasonDigest: 'd'.repeat(64),
    async fence(c, i, state, id) {
      assert.equal(id, actor);
      if (state !== 'NONE')
        await c.query('UPDATE fixture45.work SET pending=false WHERE tenant_id=$1', [i.tenantId]);
      return permit;
    }
  };
  const lifecycle = new PlatformLifecycle(createRestrictionPort(admin, ref, owner));
  assert.deepEqual(await lifecycle.transition(start), { state: 'NONE' });
  const person = randomUUID(),
    wf = randomUUID();
  await boot.query(
    `INSERT INTO gym_users(id,tenant_id,role,normalized_email,email_verified_at,permission_version,status,password_hash,credential_version)
 VALUES($1,$2,'OWNER','owner45@example.invalid',now(),1,'ACTIVE','fixture',1)`,
    [person, tenantId]
  );
  await boot.query(
    "INSERT INTO workforce_families(id,tenant_id,actor_type,actor_id) VALUES($1,$2,'OWNER',$3)",
    [wf, tenantId, person]
  );
  const state = async () =>
    (
      await boot.query(
        `SELECT admin_status,billing_status,pending,revoked_at IS NOT NULL AS revoked FROM tenants t
 JOIN workforce_families f ON f.tenant_id=t.id JOIN fixture45.work w ON w.tenant_id=t.id WHERE f.id=$1`,
        [wf]
      )
    ).rows[0];
  const lock = intent('LOCK');
  permit = false;
  await assert.rejects(lifecycle.transition(lock), /fence/);
  assert.deepEqual(await state(), {
    admin_status: 'NONE',
    billing_status: 'ACTIVE',
    pending: true,
    revoked: false
  });
  permit = true;
  assert.deepEqual(await Promise.all([lifecycle.transition(lock), lifecycle.transition(lock)]), [
    { state: 'LOCKED' },
    { state: 'LOCKED' }
  ]);
  await assert.rejects(lifecycle.transition({ ...lock, operation: 'ARCHIVE' }), /conflict/);
  await assert.rejects(lifecycle.transition(intent('SUSPEND')), /conflict/);
  assert.deepEqual(await state(), {
    admin_status: 'LOCKED',
    billing_status: 'ACTIVE',
    pending: false,
    revoked: true
  });
  await lifecycle.transition(intent('UNLOCK'));
  assert.equal((await state()).revoked, true);
  assert.deepEqual(await lifecycle.transition(intent('SUSPEND')), { state: 'SUSPENDED' });
  await lifecycle.transition(intent('UNSUSPEND'));
  const archive = intent('ARCHIVE');
  assert.deepEqual(await lifecycle.transition(archive), { state: 'ARCHIVED' });
  assert.deepEqual(await lifecycle.transition(archive), { state: 'ARCHIVED' });
  await assert.rejects(lifecycle.transition(intent('LOCK')), /Archived/);
  assert.equal(
    (
      await boot.query('SELECT request_key FROM platform_restriction_receipts WHERE actor_id=$1', [
        actor
      ])
    ).rowCount,
    6
  );
  for (const action of ['TENANT_RESTRICTION_CHANGED', 'EVT-005']) {
    assert.equal(
      (
        await boot.query(
          "SELECT id FROM platform_audit_logs WHERE actor_id=$1 AND target_tenant_id=$2 AND action=$3 AND (action='TENANT_RESTRICTION_CHANGED' OR EXISTS (SELECT FROM platform_restriction_receipts r WHERE r.actor_id=$1 AND r.tenant_id=$2 AND r.request_key::text=metadata->>'key' AND r.operation=metadata->>'operation' AND r.state=metadata->>'state'))",
          [actor, tenantId, action]
        )
      ).rowCount,
      6
    );
  }
  await boot.query('DROP TABLE fixture45.work; DROP SCHEMA fixture45');
  console.log(
    'PASS 4.5 all restriction transitions, archive terminal, exact replay, Phase 2 revocation, synthetic work fence and atomic rollback'
  );
  const receipt = await store.requestArchiveReview(request);
  assert.deepEqual(await store.requestArchiveReview(request), receipt);
  const decision = {
    tenantId,
    requestId: receipt.id,
    outcome: 'APPROVED' as const,
    reviewKey: randomUUID(),
    fingerprint: 'c'.repeat(64),
    evidenceRef: randomUUID()
  };
  await assert.rejects(new PlatformDeletionReview(store).review(decision), /Separate/);
  await assert.rejects(
    new PlatformDeletionReview(createDeletionStore(svc, second)).review(decision),
    /eligibility/
  );
  const reviews = new PlatformDeletionReview(
    createDeletionStore(
      svc,
      second,
      async (_c, i, id) => id === reviewer && i.evidenceRef === decision.evidenceRef
    )
  );
  await boot.query("UPDATE deletion_requests SET hold_reason='fixture' WHERE id=$1", [receipt.id]);
  await assert.rejects(reviews.review(decision), /held/);
  await boot.query('UPDATE deletion_requests SET hold_reason=NULL WHERE id=$1', [receipt.id]);
  await boot.query('REVOKE INSERT ON platform_audit_logs FROM app_platform_writer');
  try {
    await assert.rejects(reviews.review(decision), { code: '42501' });
    assert.equal(
      (
        await boot.query("SELECT id FROM deletion_requests WHERE id=$1 AND status='PENDING'", [
          receipt.id
        ])
      ).rowCount,
      1
    );
    assert.equal(
      (
        await boot.query('SELECT request_id FROM deletion_request_reviews WHERE request_id=$1', [
          receipt.id
        ])
      ).rowCount,
      0
    );
  } finally {
    await boot.query('GRANT INSERT ON platform_audit_logs TO app_platform_writer');
  }
  const approved = await reviews.review(decision);
  assert.equal(approved.executionAllowed, false);
  assert.deepEqual(await reviews.review(decision), approved);
  await assert.rejects(reviews.review({ ...decision, evidenceRef: randomUUID() }), /conflict/);
  await assert.rejects(reviews.review({ ...decision, reviewKey: randomUUID() }), /decided/);
  assert.equal(
    (
      await boot.query(
        "SELECT id FROM deletion_requests WHERE id=$1 AND status='APPROVED' AND approved_by=$2 AND executed_at IS NULL AND execution_ref IS NULL",
        [receipt.id, reviewer]
      )
    ).rowCount,
    1
  );
  assert.equal(
    (
      await boot.query(
        'SELECT id FROM tenants WHERE id=$1 AND deleted_at IS NULL AND archived_at IS NOT NULL',
        [tenantId]
      )
    ).rowCount,
    1
  );
  const deniedRequest = await store.requestArchiveReview({ ...request, requestKey: randomUUID() });
  const rejection = {
    ...decision,
    requestId: deniedRequest.id,
    reviewKey: randomUUID(),
    outcome: 'REJECTED' as const,
    fingerprint: 'e'.repeat(64),
    evidenceRef: randomUUID()
  };
  const rejector = new PlatformDeletionReview(
    createDeletionStore(
      svc,
      second,
      async (_c, i, id) =>
        id === reviewer &&
        i.requestId === deniedRequest.id &&
        i.evidenceRef === rejection.evidenceRef
    )
  );
  const rejected = await rejector.review(rejection);
  assert.deepEqual(rejected, {
    requestId: deniedRequest.id,
    outcome: 'REJECTED',
    executionAllowed: false
  });
  assert.deepEqual(await rejector.review(rejection), rejected);
  await assert.rejects(rejector.review({ ...rejection, outcome: 'APPROVED' }), /conflict/);
  await assert.rejects(rejector.review({ ...rejection, reviewKey: randomUUID() }), /decided/);
  assert.equal(
    (
      await boot.query(
        `
    SELECT r.id FROM deletion_requests r JOIN deletion_request_reviews d ON d.request_id=r.id
    JOIN tenants t ON t.id=r.tenant_id
    WHERE r.id=$1 AND r.tenant_id=$2 AND r.status='REJECTED' AND r.approved_by IS NULL
      AND r.executed_at IS NULL AND r.execution_ref IS NULL AND d.outcome='REJECTED'
      AND d.reviewer_id=$3 AND d.requester_id=$4 AND d.evidence_ref=$5 AND d.review_key=$6
      AND t.admin_status='ARCHIVED' AND t.deleted_at IS NULL AND t.archived_at IS NOT NULL`,
        [rejection.requestId, tenantId, reviewer, actor, rejection.evidenceRef, rejection.reviewKey]
      )
    ).rowCount,
    1
  );
  const rejectionAudit = await boot.query(
    `SELECT metadata FROM platform_audit_logs
    WHERE actor_id=$1 AND target_tenant_id=$2 AND action='EVT-005' AND metadata->>'effect'=$3`,
    [reviewer, tenantId, rejection.requestId]
  );
  assert.deepEqual(rejectionAudit.rows, [
    {
      metadata: {
        operation: 'DELETION_REVIEW',
        effect: rejection.requestId,
        key: rejection.reviewKey,
        outcome: 'REJECTED'
      }
    }
  ]);
  console.log(
    'PASS 4.5 rejection, exact replay, conflicting reversal denied, one decision audit, archived tenant retained without execution'
  );
  console.log(
    'PASS 4.5 separate archived deletion review, held and missing evidence denied, receipt replay, no execution'
  );
}
