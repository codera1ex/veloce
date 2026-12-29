import assert from 'node:assert/strict';
import test from 'node:test';
import {
  descriptionLengthMessage, descriptionMaxUnits, ordinaryDraftRetry
} from '../../apps/admin-web/src/app/text-length.ts';

test('description limits use code points, not UTF-16 units', () => {
  assert.equal(descriptionMaxUnits, 1000);
  assert.equal(descriptionLengthMessage(''), '');
  assert.equal(descriptionLengthMessage('a'.repeat(500)), '');
  assert.equal(descriptionLengthMessage('🌱'.repeat(500)), '');
  assert.notEqual(descriptionLengthMessage('a'.repeat(501)), '');
  assert.notEqual(descriptionLengthMessage('🌱'.repeat(501)), '');
  assert.notEqual(descriptionLengthMessage('🌱'.repeat(499) + 'ab'), '');
});

test('ordinary description text follows the existing text representation policy', () => {
  assert.equal(descriptionLengthMessage('Gym परिचय 🌱'), '');
  assert.notEqual(descriptionLengthMessage('\u0000'), '');
  assert.notEqual(descriptionLengthMessage('\uD800'), '');
});

const draft = { planId: 'ordinary-draft', displayName: 'Plan', description: 'Original', revision: 2, editable: true };
const edit = { description: 'Submitted description', revision: 2 };

test('ordinary validation rejection preserves the exact submitted editable description only', () => {
  const other = { ...draft, planId: 'other-draft' };
  assert.deepEqual(ordinaryDraftRetry([draft, other], 'describe', draft.planId, edit, 400), [
    { ...draft, description: edit.description }
  ]);
  assert.equal(draft.description, 'Original');
});

test('ordinary nonvalidation responses and unrelated operations do not retain previous editor state', () => {
  for (const status of [200, 401, 403, 409, 429, 503]) {
    assert.equal(ordinaryDraftRetry([draft], 'describe', draft.planId, edit, status), undefined);
  }
  assert.equal(ordinaryDraftRetry([draft], 'plans', draft.planId, edit, 400), undefined);
  assert.equal(ordinaryDraftRetry([draft], 'describe', draft.planId, { ...edit, revision: 3 }, 400), undefined);
  assert.equal(ordinaryDraftRetry([{ ...draft, editable: false }], 'describe', draft.planId, edit, 400), undefined);
  assert.equal(ordinaryDraftRetry(undefined, 'describe', draft.planId, edit, 400), undefined);
});
