import { applyGymProductEvent, gymProductListItem, type GymProductEvent } from '@gym-erp/contracts';

test('minimized gym projection accepts canonical 120-code-point display names and preserves replay', () => {
  const sample = 'Gym'.repeat(40);
  const unicodeName = '🏋'.repeat(120);
  const initial: GymProductEvent = {
    tenantId: 'fictional-gym', eventVersion: 1, name: unicodeName,
    billingState: 'NO_PLAN', administrativeState: 'NONE', subscriptionId: null
  };
  expect([...unicodeName]).toHaveLength(120);
  const projected = applyGymProductEvent(null, initial);
  expect(gymProductListItem(projected)?.name).toBe(unicodeName);
  expect(Object.isFrozen(projected)).toBe(true);
  expect(applyGymProductEvent(projected, initial)).toBe(projected);
  expect(applyGymProductEvent(null, { ...initial, name: sample }).name).toBe(sample);
  expect(() => applyGymProductEvent(null, { ...initial, name: unicodeName + 'a' })).toThrow('Invalid product projection');
  expect(() => applyGymProductEvent(null, { ...initial, name: 'a'.repeat(121) })).toThrow('Invalid product projection');
});
