import { SyntheticGym, type FixtureScope } from '../../packages/server/src/synthetic-gym.js';
import { dashboardSample } from '../../apps/gym-web/src/app/operations-preview/dashboard-sample.js';
import { plans } from '../../apps/gym-web/src/app/operations-preview/fixtures.js';

test('the two dashboard examples reflect the actual role-specific synthetic projections', () => {
  const owner: FixtureScope = {gym: 'demo-gym', actor: 'owner', role: 'OWNER', billing: 'ACTIVE', admin: 'NONE', grants: []};
  const staff: FixtureScope = {...owner, role: 'STAFF', actor: 'staff-b', grants: ['members.view','plans.view']};
  const gym = new SyntheticGym(owner.gym, '2027-01-31', [], [
    {gym: owner.gym, id:'staff-a', role:'STAFF', username:'sample-a', status:'PENDING_SETUP', revision:1},
    {gym: owner.gym, id:'staff-b', role:'STAFF', username:'sample-b', status:'ACTIVE', revision:1}
  ]);
  for (const [index,letter] of ['a','b','c'].entries()) {
    gym.register(owner,'member-'+letter,{fullName:'Sample member '+letter.toUpperCase(),whatsapp:'+1202555010'+index});
  }
  for (const plan of plans) gym.savePlan(owner, 0, plan);
  gym.review(owner, {kind:'ARCHIVE_MEMBER',target:'member-c',expectedRevision:1,requestRef:'archive-c'});
  expect(gym.summary(owner)).toEqual(dashboardSample.owner);
  expect(gym.listMembers(staff)).toEqual(dashboardSample.staff.members);
  expect(gym.listPlans(staff).map(p=>p.terms.name)).toEqual(dashboardSample.staff.activePlans);
  expect(()=>gym.summary(staff)).toThrow();
  expect(()=>gym.listMembers({...staff,grants:[]})).toThrow();
});
