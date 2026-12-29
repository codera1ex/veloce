import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { createBoundedPool } from '../../packages/database/src/index.js';

type Pool = ReturnType<typeof createBoundedPool>;
type Call = (cmd: Record<string, unknown>) => Promise<unknown>;
type Report = {
  asOf: string;
  collectionsPaise: string;
  outstandingPaise: string;
  dueNowPaise: string;
  expensesPaise: string;
  surplusPaise: string;
  balances: { charge: string; member: string; outstandingPaise: string }[];
  history: { request: string }[];
};

export async function verifyFinance(
  boot: Pool,
  runtime: Pool,
  owner: Call,
  staff: Call,
  member: string,
  foreign: string
) {
  const date = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const report = async () => (await owner({ op: 'report' })) as Report;
  const before = await report();
  assert.equal(before.dueNowPaise, '10000');
  assert(BigInt(before.outstandingPaise) > 9223372036854775807n);
  const charge = before.balances.find((b) => b.member === member)!.charge;
  const other = before.balances.find((b) => b.member !== member)!.charge;
  const pay = (amountPaise: string) => ({
    op: 'pay',
    request: randomUUID(),
    member,
    amountPaise,
    date,
    replaces: null,
    allocations: [{ charge, amountPaise }]
  });
  const dues = { op: 'dues', member };
  await assert.rejects(staff({ op: 'report' }), { status: 403 });
  await assert.rejects(staff({ ...dues, member: foreign }), { status: 403 });
  assert.deepEqual(await staff(dues), {
    balances: [{ charge, dueDate: date, outstandingPaise: '10000' }]
  });
  await assert.rejects(runtime.query('UPDATE gym_private.charges SET amount=1'), { code: '42501' });
  await assert.rejects(
    owner({
      ...pay('2'),
      allocations: [
        { charge, amountPaise: '1' },
        { charge: other, amountPaise: '1' }
      ]
    }),
    { status: 400 }
  );
  await assert.rejects(owner({ ...pay('1'), member: foreign }), { status: 403 });
  const first = pay('4000');
  await boot.query(
    "CREATE POLICY fail_finance ON public.tenant_audit_logs AS RESTRICTIVE FOR INSERT WITH CHECK(action<>'GYM_pay')"
  );
  try {
    await assert.rejects(owner(first), { status: 403 });
    assert.equal((await boot.query('SELECT FROM gym_private.payments')).rowCount, 0);
    assert.equal((await boot.query('SELECT FROM gym_private.allocations')).rowCount, 0);
    assert.deepEqual((await report()).history, []);
  } finally {
    await boot.query('DROP POLICY fail_finance ON public.tenant_audit_logs');
  }
  const [one, two] = await Promise.all([staff(first), staff(first)]);
  assert.deepEqual(one, two);
  const original = async () =>
    (await boot.query('SELECT * FROM gym_private.events WHERE request=$1', [first.request])).rows;
  const stored = await original();
  assert.equal(stored.length, 1);
  assert.deepEqual(stored[0].result, one);
  await assert.rejects(
    runtime.query("UPDATE gym_private.events SET result='{}' WHERE request=$1", [first.request]),
    { code: '42501' }
  );
  await assert.rejects(owner(first), { status: 409 });
  await assert.rejects(staff({ ...pay('1'), request: first.request }), { status: 409 });
  await assert.rejects(owner(pay('6001')), { status: 400 });
  const expense = {
    op: 'expense',
    request: randomUUID(),
    category: 'Supplies',
    date,
    amountPaise: '1000'
  };
  await assert.rejects(staff(expense), { status: 403 });
  assert.deepEqual(await owner(expense), await owner(expense));
  const snapshot = await report();
  assert.equal(snapshot.surplusPaise, '3000');
  assert.equal(snapshot.dueNowPaise, '6000');
  assert.equal(BigInt(snapshot.outstandingPaise), BigInt(before.outstandingPaise) - 4000n);
  const reverse = {
    op: 'reverse',
    payment: first.request,
    request: randomUUID(),
    reason: 'Synthetic correction'
  };
  const replacement = { ...pay('7000'), replaces: first.request };
  await assert.rejects(owner(replacement), { status: 400 });
  await assert.rejects(staff(reverse), { status: 403 });
  assert.deepEqual(await owner(reverse), await owner(reverse));
  await assert.rejects(owner({ ...reverse, request: randomUUID() }), { status: 409 });
  assert.equal((await report()).outstandingPaise, before.outstandingPaise);
  await owner(replacement);
  assert.deepEqual(await staff(first), one);
  assert.deepEqual(await original(), stored);
  console.log('PASS original Staff receipt and retry unchanged after reversal and replacement');
  await assert.rejects(owner({ ...pay('1'), replaces: first.request }), { status: 409 });
  const after = await report();
  assert.equal(after.collectionsPaise, '7000');
  assert.equal(after.surplusPaise, '6000');
  assert.equal(after.balances.find((b) => b.member === member)!.outstandingPaise, '3000');
  const correction = {
    op: 'correct',
    expense: expense.request,
    category: 'Repairs',
    reason: 'Amend fixture',
    amountPaise: '1200',
    request: randomUUID()
  };
  await assert.rejects(staff(correction), { status: 403 });
  await boot.query(
    "CREATE POLICY fail_correction ON public.security_events AS RESTRICTIVE FOR INSERT WITH CHECK(operation IS DISTINCT FROM 'correct')"
  );
  try {
    const prior = await report();
    await assert.rejects(owner(correction), { status: 403 });
    const rolledBack = await report();
    assert.equal(rolledBack.expensesPaise, '1000');
    assert.deepEqual(rolledBack.history, prior.history);
    assert.equal(
      (await boot.query("SELECT FROM public.tenant_audit_logs WHERE action='GYM_correct'"))
        .rowCount,
      0
    );
  } finally {
    await boot.query('DROP POLICY fail_correction ON public.security_events');
  }
  assert.deepEqual(await owner(correction), await owner(correction));
  assert.equal((await report()).expensesPaise, '1200');
  await assert.rejects(owner({ ...correction, request: randomUUID() }), { status: 409 });
  await owner({
    op: 'void',
    expense: correction.request,
    reason: 'Duplicate fixture',
    request: randomUUID()
  });
  assert.equal((await report()).expensesPaise, '0');
  assert.deepEqual(
    await owner({
      op: 'report',
      from: date.slice(0, 7) + '-01',
      to: new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10),
      asOf: snapshot.asOf
    }),
    snapshot
  );
  await owner({ ...reverse, payment: replacement.request, request: randomUUID() });
  const race = await Promise.allSettled([owner(pay('6000')), staff(pay('6000'))]);
  assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(
    (await report()).balances.find((b) => b.member === member)!.outstandingPaise,
    '4000'
  );
  const finalPayment = pay('4000');
  const receipt = await owner(finalPayment);
  assert.deepEqual(await staff(dues), { balances: [] });
  const settled = await report();
  assert.equal(settled.collectionsPaise, '10000');
  assert.equal(settled.dueNowPaise, '0');
  const view = (await owner({ op: 'read' })) as {
    members: { id: string; terms: { status: string }[] }[];
  };
  assert.deepEqual(
    view.members.find((m) => m.id === member)?.terms.map((t) => t.status),
    ['PENDING_ACTIVATION']
  );
  assert.equal(
    (await boot.query("SELECT FROM public.tenant_audit_logs WHERE action='GYM_reverse'")).rowCount,
    2
  );
  assert.equal(
    (await boot.query('SELECT FROM gym_private.terms WHERE member=$1 AND prior_fixture', [member]))
      .rowCount,
    0
  );
  console.log(
    'PASS PG17 finance allocation, replay, cross-member rejection, audit and correction rollback, correction cutoff, 6000 race and full payment without activation'
  );
  return { finalPayment, receipt };
}

// Only the disposable bootstrap role can supply historical terms while DEC-040
// is held. All receipts, allocations and reversals go through the owning service.
export async function verifyHistoricalSplit(boot: Pool, owner: Call, member: string) {
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const previousYear = String(Number(today.slice(0, 4)) - 1);
  const from = previousYear + '-01-01',
    to = today.slice(0, 4) + '-01-01';
  const charges = [randomUUID(), randomUUID()].sort().reverse();
  for (const [i, id] of charges.entries()) {
    const start = previousYear + '-0' + (i + 1) + '-01';
    await boot.query(
      `WITH source AS (
    SELECT c.tenant_id,c.member,t.plan,t.revision,c.amount,e.actor
    FROM gym_private.charges c JOIN gym_private.terms t USING(tenant_id,member,starts)
    JOIN gym_private.events e ON e.tenant_id=c.tenant_id AND e.request=c.membership
    WHERE c.member=$1 AND NOT t.prior_fixture
   ), term AS (
    INSERT INTO gym_private.terms(tenant_id,member,plan,revision,starts,ends,anchor,price,kind,prior_fixture)
    SELECT tenant_id,member,plan,revision,$2::date,$2::date+interval '1 month',1,amount,'INITIAL',true FROM source
    RETURNING *
   ), receipt AS (
    INSERT INTO gym_private.events
    SELECT tenant_id,actor,gen_random_uuid(),'historical_fixture',repeat('0',64),'{}',$2::date FROM source RETURNING *
   )
   INSERT INTO gym_private.charges
   SELECT tenant_id,$3,member,request,starts,price,starts,starts,recorded_at FROM term JOIN receipt USING(tenant_id)`,
      [member, start, id]
    );
  }
  const window = { op: 'report', from, to, asOf: null };
  const payment = {
    op: 'pay',
    member,
    date: previousYear + '-02-15',
    amountPaise: '7000',
    request: randomUUID(),
    replaces: null,
    allocations: charges.map((charge, i) => ({ charge, amountPaise: i ? '3000' : '4000' }))
  };
  const current = async () => (await owner({ op: 'report' })) as Report;
  const before = await current();
  const receipt = (await owner(payment)) as { allocations: typeof payment.allocations };
  const ordered = payment.allocations.slice().reverse();
  assert.deepEqual(receipt.allocations, ordered);
  const persisted = await boot.query(
    `SELECT result FROM gym_private.events WHERE request=$1
       AND fingerprint=encode(sha256(convert_to($2::jsonb::text,'UTF8')),'hex')`,
    [payment.request, { ...payment, allocations: ordered }]
  );
  assert.deepEqual(persisted.rows, [{ result: receipt }]);
  const replaySplit = async (call: Call) => {
    assert.deepEqual(await call({ ...payment, allocations: ordered }), receipt);
    assert.deepEqual(await call(payment), receipt);
    const changed = ordered.map((a, i) => ({ ...a, amountPaise: i ? '3000' : '4000' }));
    await assert.rejects(call({ ...payment, allocations: changed }), { status: 409 });
    await assert.rejects(call({ ...payment, date: previousYear + '-02-16' }), { status: 409 });
  };
  await replaySplit(owner);
  assert.deepEqual(
    (
      await boot.query(
        `SELECT (SELECT count(*)::int FROM gym_private.payments WHERE id=$1) payments,
              (SELECT count(*)::int FROM gym_private.allocations WHERE payment=$1) allocations,
              (SELECT count(*)::int FROM gym_private.events WHERE request=$1) receipts,
              (SELECT count(*)::int FROM public.tenant_audit_logs WHERE entity_id=$1) audits,
              (SELECT count(*)::int FROM public.security_events WHERE correlation_id=$1) evidence`,
        [payment.request]
      )
    ).rows,
    [{ payments: 1, allocations: 2, receipts: 1, audits: 1, evidence: 1 }]
  );
  const prior = (await owner(window)) as Report;
  assert.equal(prior.collectionsPaise, '7000');
  assert.equal((await current()).collectionsPaise, before.collectionsPaise);
  assert.deepEqual(
    charges.map((id) => prior.balances.find((b) => b.charge === id)?.outstandingPaise),
    ['6000', '7000']
  );
  const reversal = {
    op: 'reverse',
    request: randomUUID(),
    payment: payment.request,
    reason: 'WRONG_AMOUNT'
  };
  const competing = await Promise.allSettled([
    owner(reversal),
    owner({ ...reversal, request: randomUUID() })
  ]);
  assert.equal(competing.filter((x) => x.status === 'fulfilled').length, 1);
  assert.equal(((await owner(window)) as Report).collectionsPaise, '7000');
  const after = await current();
  assert.equal(BigInt(after.collectionsPaise), BigInt(before.collectionsPaise) - 7000n);
  assert.equal(after.outstandingPaise, before.outstandingPaise);
  assert.equal(
    (await boot.query("SELECT FROM public.security_events WHERE event_type='GYM_FINANCE'"))
      .rowCount,
    after.history.length
  );
  assert.equal(
    (
      await boot.query(
        "SELECT FROM public.tenant_audit_logs WHERE entity_type='GYM_FINANCE' AND (metadata ? 'reason' OR metadata ? 'category')"
      )
    ).rowCount,
    0
  );
  console.log(
    'PASS PG17 canonical split, reordered replay, changed split conflict, single posting, reversal-date windows, concurrent reversal, matching security events and redacted audit'
  );
  const mismatch = await boot.query(`
    SELECT p.id FROM gym_private.payments p LEFT JOIN gym_private.allocations a
      ON (p.tenant_id,p.id)=(a.tenant_id,a.payment)
    GROUP BY p.tenant_id,p.id HAVING sum(a.amount) IS DISTINCT FROM p.amount
    UNION ALL
    SELECT c.id FROM gym_private.charges c JOIN gym_private.allocations a
      ON (c.tenant_id,c.id)=(a.tenant_id,a.charge)
    LEFT JOIN gym_private.reversals r ON (a.tenant_id,a.payment)=(r.tenant_id,r.payment)
    WHERE r.id IS NULL GROUP BY c.tenant_id,c.id HAVING sum(a.amount)>c.amount`);
  assert.equal(mismatch.rowCount, 0);
  console.log('PASS all payment allocations reconcile and net allocations respect charge amounts');
  return replaySplit;
}
