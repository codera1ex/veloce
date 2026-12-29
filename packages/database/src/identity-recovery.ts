import type { Pool, PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
export type RecoveryRealm='member'|'workforce';
type Target={tenantId:string; actorId:string};
export interface VerifiedAssistance { verify(input:{realm:RecoveryRealm;requestRef:string;targetActorId:string;proofRef:string;issuerAccessDigest:string}):Promise<string|null> }
const digest=/^[0-9a-f]{64}$/;
function validRealm(realm:RecoveryRealm){if(realm!=='member'&&realm!=='workforce')throw Error('Invalid recovery realm');return realm;}
export class RecoveryStore {
 constructor(private readonly pool:Pool,private readonly evidence?:VerifiedAssistance){}
 async request(realm:RecoveryRealm,target:Target|null){const id=randomUUID();await this.pool.query(`SELECT public.phase2_${validRealm(realm)}_recovery_request($1,$2,$3)`,[id,target?.tenantId??null,target?.actorId??null]);return {requestRef:id};}
 async issue(realm:RecoveryRealm,issuerAccessDigest:string,targetActorId:string,requestRef:string,proofRef:string,codeDigest:string){
  if(!digest.test(issuerAccessDigest)||!digest.test(codeDigest)||!this.evidence)return false;
  const verified=await this.evidence.verify({realm,requestRef,targetActorId,proofRef,issuerAccessDigest});
  if(!verified)return false;
  return this.call(realm,'issue_assisted',[issuerAccessDigest,requestRef,verified,codeDigest,targetActorId]);
 }
 async verify(realm:RecoveryRealm,requestRef:string,codeDigest:string,challengeDigest:string,purpose?:'STAFF_SETUP_CODE'|'STAFF_RESET_CODE'){
  if(!digest.test(codeDigest)||!digest.test(challengeDigest))return false;return realm==='workforce'&&purpose?this.call(realm,'verify_assisted_typed',[requestRef,codeDigest,challengeDigest,purpose]):this.call(realm,'verify_assisted',[requestRef,codeDigest,challengeDigest]);
 }
 async complete(realm:RecoveryRealm,challengeDigest:string,passwordHash:string,purpose?:'STAFF_SETUP_CHALLENGE'|'STAFF_RESET_CHALLENGE'){
  if(!digest.test(challengeDigest))return false;return realm==='workforce'&&purpose?this.call(realm,'complete_assisted_typed',[challengeDigest,passwordHash,purpose]):this.call(realm,'complete_assisted',[challengeDigest,passwordHash]);
 }
 private async call(realm:RecoveryRealm,operation:'issue_assisted'|'verify_assisted'|'complete_assisted'|'verify_assisted_typed'|'complete_assisted_typed',params:string[]){
  const args=params.map((_,i)=>'$'+(i+1)).join(',');return (await this.pool.query(`SELECT public.phase2_${validRealm(realm)}_${operation}(${args}) AS accepted`,params)).rows[0]?.accepted===true;
 }
}
export async function issueMemberTemp(client:PoolClient,tenantId:string,actorId:string,credentialVersion:number,challengeDigest:string){
 if(!digest.test(challengeDigest))return false;
 return (await client.query('SELECT public.phase2_issue_member_temp_candidate($1,$2,$3,$4) AS accepted',[tenantId,actorId,credentialVersion,challengeDigest])).rows[0]?.accepted===true;
}
export async function completeMemberTemp(pool:Pool,challengeDigest:string,passwordHash:string){
 if(!digest.test(challengeDigest))return false;
 return (await pool.query('SELECT public.phase2_complete_member_temp_candidate($1,$2) AS accepted',[challengeDigest,passwordHash])).rows[0]?.accepted===true;
}

export interface MailboxDelivery { deliverReset(recipient:string,opaqueLink:string,requestRef:string):Promise<void> }
export class OwnerRecoveryStore {
 constructor(private readonly pool:Pool,private readonly delivery?:MailboxDelivery){}
 async request(normalizedEmail:string){const requestRef=randomUUID();await this.pool.query('SELECT public.phase2_owner_recovery_request($1,$2)',[requestRef,normalizedEmail]);return {requestRef};}
 async issue(requestRef:string,linkDigest:string,opaqueLink:string){
  if(!this.delivery||!digest.test(linkDigest))return false;
  const row=(await this.pool.query('SELECT public.phase2_owner_issue_reset($1,$2) AS recipient',[requestRef,linkDigest])).rows[0];
  if(!row?.recipient)return false;
  // Provider must use the pinned, configured gym origin, not a request-supplied return URL.
  await this.delivery.deliverReset(row.recipient,opaqueLink,requestRef);return true;
 }
 async complete(linkDigest:string,passwordHash:string){
  if(!digest.test(linkDigest))return false;
  return (await this.pool.query('SELECT public.phase2_owner_complete_reset($1,$2) AS accepted',[linkDigest,passwordHash])).rows[0]?.accepted===true;
 }
}
