import assert from 'node:assert/strict';
import test from 'node:test';
import { OrdinaryIntents, activeMembershipCount } from '../../apps/gym-web/src/app/login/ordinary-intent.ts';
test('C-004 unresolved ordinary receipt survives unrelated work and exact retry', () => {
  const i = new OrdinaryIntents();
  let n = 0; const make = () => String(++n);
  assert.equal(i.begin('receipt A', make), '1');
  i.reject('receipt A');
  assert.equal(i.begin('expense B', make), '2');
  i.acknowledge('expense B');
  assert.equal(i.unresolved,1);
  assert.equal(i.begin('receipt A',make),'1');
  i.reject('receipt A','409');
  assert.equal(i.begin('receipt A',make),'1');
  i.acknowledge('receipt A'); assert.equal(i.unresolved,0);
});
test('C-004 ordinary definitive first rejection releases identity and mounted clear empties', () => {
  const i = new OrdinaryIntents();
  assert.equal(i.begin('A',()=> 'first'),'first'); i.reject('A','400');
  assert.equal(i.begin('A',()=> 'second'),'second');
  i.clear(); assert.equal(i.unresolved,0);
});
test('C-004 storage is bounded without eviction of unresolved work', () => {
  const i = new OrdinaryIntents();
  for(let n=0;n<32;n++){assert.equal(i.begin(String(n),()=>String(n)),String(n));i.reject(String(n));}
  assert.equal(i.begin('new',()=> 'new'),undefined); assert.equal(i.begin('0',()=> 'new'),'0');
});
test('C-003 unavailable terms differ from true zero and active count', () => {
  assert.equal(activeMembershipCount(false,[{terms:[]}]),null);
  assert.equal(activeMembershipCount(true,[{terms:[]}]),0);
  assert.equal(activeMembershipCount(true,[{terms:[{status:'ACTIVE'}]},{terms:[{status:'ENDED'}]}]),1);
});
