import type { MemberDiscoveryRequest, MemberDiscoveryReceipt, MemberLoginRequest } from '@gym-erp/contracts';

/** Phase 2 Member request boundary; no Expo runtime or token persistence until Phase 9. */
export const MEMBER_DISCOVERY_PATH='/api/v1/auth/member/resolve-gym' as const;
export const MEMBER_LOGIN_PATH='/api/v1/auth/member/login' as const;

export function memberDiscoveryRequest(gymSelector:string):MemberDiscoveryRequest{
  return {gymSelector,purpose:'login'};
}
export function memberLoginRequest(receipt:MemberDiscoveryReceipt,whatsappNumber:string,password:string):MemberLoginRequest{
  if(!receipt.discoveryContext||!Number.isFinite(Date.parse(receipt.expiresAt))||Date.parse(receipt.expiresAt)<=Date.now())throw new Error('Resolve gym again');
  return {discoveryContext:receipt.discoveryContext,whatsappNumber,password};
}
