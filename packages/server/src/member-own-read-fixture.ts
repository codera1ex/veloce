import { projectMemberOwnReadFixture, type MemberOwnFixtureScope, type MemberOwnFixtureSnapshot,
  type MemberOwnReadFixtureDto } from '@gym-erp/contracts';

/** The fixture operator prepares one fictional gym/member pair and cutoff.
 * No runtime identity provider, network, data store, request-selected actor,
 * mutation or Change Gym authority is supplied to this service. */
export function prepareMemberOwnReadFixture(
  snapshot:MemberOwnFixtureSnapshot, scope:MemberOwnFixtureScope
):Readonly<{read():MemberOwnReadFixtureDto}> {
  const prepared=projectMemberOwnReadFixture(snapshot,scope);
  return Object.freeze({read:()=>prepared});
}
