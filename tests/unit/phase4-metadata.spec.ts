import {
  PlatformAdminProduct,
  type AdminProductTransaction,
  type MetadataRevision
} from '@gym-erp/server/platform';

const original = {
  tenantId: 'gym-a',
  name: '健身 💪',
  requestKey: 'edit-a',
  fingerprint: 'fixture-a'
};

// Copy-on-commit fixture. Only the existing trusted port could provide durable atomicity.
function fixture() {
  let name = 'Original',
    history: MetadataRevision[] = [],
    audits: unknown[] = [];
  const controls = { authorized: true, fail: '', actorId: 'operator' };
  const product = new PlatformAdminProduct({
    async run<T>(fn: (tx: AdminProductTransaction) => Promise<T>) {
      let next = name;
      const entries = history.slice(),
        events = audits.slice();
      const methods: Partial<AdminProductTransaction> = {
        async authorizeAndLockMetadata() {
          if (!controls.authorized) throw Error('Denied');
          return {
            actorId: controls.actorId,
            name: controls.fail === 'drift' ? 'Unexpected' : name,
            revision: history.length
          };
        },
        async readMetadataReceipt(actorId, key) {
          return entries.find((e) => e.actorId === actorId && e.intent.requestKey === key) ?? null;
        },
        async updateDisplayName(tenantId, value) {
          expect(tenantId).toBe(original.tenantId);
          next = value;
        },
        async saveMetadataReceipt(entry) {
          if (controls.fail === 'receipt') throw Error('receipt');
          entries.push(entry);
        },
        async appendMetadataAudit(event) {
          if (controls.fail === 'audit') throw Error('audit');
          events.push(event);
        }
      };
      const result = await fn(methods as AdminProductTransaction);
      name = next;
      history = entries;
      audits = events;
      return result;
    }
  });
  return { product, controls, state: () => ({ name, history, audits }) };
}

describe('Internal gym display metadata', () => {
  test('immutable ordered history, exact Unicode and replay after a subsequent edit', async () => {
    const { product, state } = fixture();
    const second = {
      ...original,
      name: 'Cafe\u0301',
      requestKey: 'edit-b',
      fingerprint: 'fixture-b'
    };
    const receipt = await product.updateMetadata(original, 0);
    await product.updateMetadata(second, 1);
    await expect(product.updateMetadata(original, 0)).resolves.toEqual(receipt);
    expect(state()).toEqual({
      name: second.name,
      history: [
        { actorId: 'operator', intent: original, previousName: 'Original', revision: 1 },
        { actorId: 'operator', intent: second, previousName: original.name, revision: 2 }
      ],
      audits: [original, second].map(({ tenantId, requestKey }) => ({
        tenantId,
        requestKey,
        actorId: 'operator',
        event: 'EVT-005'
      }))
    });
    for (const entry of state().history) {
      expect(Object.isFrozen(entry)).toBe(true);
      expect(Object.isFrozen(entry.intent)).toBe(true);
    }
    await expect(product.updateMetadata({ ...second, name: 'Café' }, 1)).rejects.toThrow(
      'request conflict'
    );
  });
  test('rejects an inconsistent locked name at the receipt revision', async () => {
    const { product, controls, state } = fixture();
    await product.updateMetadata(original, 0);
    controls.fail = 'drift';
    await expect(product.updateMetadata(original, 0)).rejects.toThrow('request conflict');
    expect(state().history).toHaveLength(1);
  });
  test('conflicts never append a revision or repeat audit', async () => {
    const { product, state } = fixture();
    await product.updateMetadata(original, 0);
    const saved = state();
    for (const change of [
      { tenantId: 'gym-b' },
      { name: 'Changed' },
      { fingerprint: 'fixture-b' }
    ]) {
      await expect(product.updateMetadata({ ...original, ...change }, 0)).rejects.toThrow(
        'request conflict'
      );
    }
    await expect(product.updateMetadata(original, 1)).rejects.toThrow('request conflict');
    await expect(
      product.updateMetadata({ ...original, requestKey: 'different' }, 0)
    ).rejects.toThrow('revision conflict');
    expect(state()).toEqual(saved);
  });
  test('re-authorizes on retry and scopes keys by actor', async () => {
    const { product, controls, state } = fixture();
    await product.updateMetadata(original, 0);
    controls.authorized = false;
    await expect(product.updateMetadata(original, 0)).rejects.toThrow('Denied');
    controls.authorized = true;
    controls.actorId = 'second';
    await product.updateMetadata({ ...original, name: 'Second' }, 1);
    expect(state().history.map((e) => e.actorId)).toEqual(['operator', 'second']);
  });
  test.each(['receipt', 'audit'])(
    'discard pending edit on %s failure and allow clean retry',
    async (fail) => {
      const { product, controls, state } = fixture();
      controls.fail = fail;
      await expect(product.updateMetadata(original, 0)).rejects.toThrow(fail);
      expect(state()).toEqual({ name: 'Original', history: [], audits: [] });
      controls.fail = '';
      await product.updateMetadata(original, 0);
      expect(state().history).toHaveLength(1);
    }
  );
  test('rejects out-of-scope fields, malformed Unicode and invalid preconditions before port access', async () => {
    const product = new PlatformAdminProduct();
    for (const extra of [
      { billingStatus: 'ACTIVE' },
      { owner: 'other' },
      { name: '\uDC00' },
      { name: '\u3000' },
      { requestKey: '' },
      { fingerprint: ' ' },
      { tenantId: '' }
    ]) {
      await expect(product.updateMetadata({ ...original, ...extra }, 0)).rejects.toThrow(
        'Invalid display name'
      );
    }
    for (const revision of [-1, 1.5, NaN, Number.MAX_SAFE_INTEGER]) {
      await expect(product.updateMetadata(original, revision)).rejects.toThrow(
        'Invalid metadata revision'
      );
    }
    await expect(product.updateMetadata(original, 0)).rejects.toThrow('unavailable');
  });
  test('evaluates a display name once before checking and saving it', async () => {
    const { product, state } = fixture();
    let calls = 0;
    await product.updateMetadata(
      {
        ...original,
        get name() {
          return ++calls === 1 ? 'First' : '';
        }
      },
      0
    );
    expect(state().name).toBe('First');
    expect(calls).toBe(1);
  });
});
