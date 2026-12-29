import { timingSafeEqual } from 'node:crypto';
import { checkNewPassword, decryptTotpSeed, digestOpaque, encryptTotpSeed, hashPassword, matchTotpCounter,
  randomOpaqueToken, randomRecoveryCodes, randomTotpSeed, withPasswordBudget } from './identity-crypto.js';

export type IndependentPlatformAction = 'BOOTSTRAP'|'REENROLLMENT'|'RECOVERY_CODE'|'EMERGENCY_RECOVERY';
export type IndependentPlatformAttestation = Readonly<{ actorId:string; proofId:string; action:IndependentPlatformAction; expiresAt:Date }>;
/** Infrastructure boundary: implement against an independently supervised registered custody
 * authority. Never assume a valid email or a request-supplied actor ID is custody evidence.
 * No default implementation; attestation IDs must be globally unique and immutable. */
export interface IndependentPlatformProofPort {
  verify(proof:string, action:IndependentPlatformAction):Promise<IndependentPlatformAttestation|null>;
}
export interface PlatformEnrollmentQueryPort {
  query<T extends Record<string, unknown>>(text:string,values:unknown[]):Promise<{rows:T[]}>;
}
type BeginEnrollmentResult = Readonly<{challenge:string;seedBase32:string}>;
type EnrollmentResult = Readonly<{recoveryCodes:string[]}>;
type BeginRecoveryResult = Readonly<{challenge:string}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=/^[A-Za-z0-9_-]{43}$/;
const recoveryCode=/^[A-Za-z0-9_-]{22}$/;
const base32Alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(seed:Buffer):string {
  let value=0,bits=0,result='';
  for(const byte of seed){value=(value<<8)|byte;bits+=8;while(bits>=5){result+=base32Alphabet[(value>>>(bits-5))&31];bits-=5;}value&=(1<<bits)-1;}
  if(bits)result+=base32Alphabet[(value<<(5-bits))&31];
  return result;
}
/** Invoke only inside the isolated Admin API with its current throttle and CSRF middleware.
 * Never mount this provider interface as an endpoint. No sessions/cookies are issued here. */
export class PlatformEnrollmentService {
  private readonly digestKey:Buffer;
  private readonly seedKey:Buffer;
  constructor(private readonly db:PlatformEnrollmentQueryPort,private readonly proofPort:IndependentPlatformProofPort,
    digestKey:Buffer,seedKey:Buffer,private readonly commonPasswords:ReadonlySet<string>){
    if(!proofPort||typeof proofPort.verify!=='function'||!Buffer.isBuffer(digestKey)||digestKey.length!==32||
      !Buffer.isBuffer(seedKey)||seedKey.length!==32||timingSafeEqual(digestKey,seedKey)||!commonPasswords.size)
      throw Error('Independent platform proof, distinct keys and approved blocklist required');
    this.digestKey=Buffer.from(digestKey);this.seedKey=Buffer.from(seedKey);
  }
  private digest(purpose:string, value:string):string{return digestOpaque(this.digestKey,'platform_admin',purpose,value);}
  private async proof(input:string,action:IndependentPlatformAction):Promise<IndependentPlatformAttestation|null>{
    if(typeof input!=='string'||!input||input.length>8192)return null;
    const a=await this.proofPort.verify(input,action);
    if(!a||a.action!==action||typeof a.actorId!=='string'||!uuid.test(a.actorId)||typeof a.proofId!=='string'||!a.proofId||a.proofId.length>128||
       !(a.expiresAt instanceof Date)||!Number.isFinite(a.expiresAt.getTime())||a.expiresAt.getTime()<=Date.now())return null;
    return a;
  }
  async beginEnrollment(independentProof:string,action:'BOOTSTRAP'|'REENROLLMENT'):Promise<BeginEnrollmentResult|null>{
    if(action!=='BOOTSTRAP'&&action!=='REENROLLMENT')return null;
    const a=await this.proof(independentProof,action);if(!a)return null;
    const seed=randomTotpSeed(), challenge=randomOpaqueToken();
    try{
      const {rows}=await this.db.query<{ok:boolean}>('SELECT public.phase2_admin_begin_enrollment($1,$2,$3,$4,$5,$6) AS ok',
      [a.actorId,this.digest('independent-proof',a.proofId),a.action,a.expiresAt,this.digest('enrollment-challenge',challenge),encryptTotpSeed(this.seedKey,a.actorId,seed)]);
      return rows[0]?.ok===true?{challenge,seedBase32:base32(seed)}:null;
    }finally{seed.fill(0);}
  }
  async completeEnrollment(challenge:string,code:string):Promise<EnrollmentResult|null>{
    if(typeof challenge!=='string'||!token.test(challenge))return null;
    const digest=this.digest('enrollment-challenge',challenge);
    const row=(await this.db.query<{actor_id:string;seed_enc:string}>('SELECT * FROM public.phase2_admin_enrollment_seed($1)',[digest])).rows[0];
    if(!row)return null;
    const seed=decryptTotpSeed(this.seedKey,row.actor_id,row.seed_enc);
    let counter:number|null;
    try{counter=matchTotpCounter(seed,code);}finally{seed.fill(0);}
    const codes=counter===null?[]:randomRecoveryCodes(8);
    const {rows}=await this.db.query<{ok:boolean}>('SELECT public.phase2_admin_complete_enrollment($1,$2,$3) AS ok',
      [digest,counter,codes.map(x=>this.digest('recovery-code',x))]);
    return rows[0]?.ok===true&&counter!==null?{recoveryCodes:codes}:null;
  }
  async beginRecovery(independentProof:string,action:'RECOVERY_CODE'|'EMERGENCY_RECOVERY',code?:string):Promise<BeginRecoveryResult|null>{
    if(action!=='RECOVERY_CODE'&&action!=='EMERGENCY_RECOVERY')return null;
    if(action==='RECOVERY_CODE'&&(typeof code!=='string'||!recoveryCode.test(code)))return null;
    if(action==='EMERGENCY_RECOVERY'&&code!==undefined)return null;
    const a=await this.proof(independentProof,action);if(!a)return null;
    const challenge=randomOpaqueToken();
    const {rows}=await this.db.query<{ok:boolean}>('SELECT public.phase2_admin_begin_recovery($1,$2,$3,$4,$5,$6) AS ok',
    [a.actorId,this.digest('independent-proof',a.proofId),a.action,a.expiresAt,code===undefined?null:this.digest('recovery-code',code),
    this.digest('recovery-reset-challenge',challenge)]);
    return rows[0]?.ok===true?{challenge}:null;
  }
  async completeRecovery(challenge:string,newPassword:string):Promise<boolean>{
    if(typeof challenge!=='string'||!token.test(challenge)||checkNewPassword(newPassword,this.commonPasswords)!=='OK')return false;
    const passwordHash=await withPasswordBudget(()=>hashPassword(newPassword));
    const {rows}=await this.db.query<{ok:boolean}>('SELECT public.phase2_admin_complete_recovery($1,$2) AS ok',
    [this.digest('recovery-reset-challenge',challenge),passwordHash]);
    return rows[0]?.ok===true;
  }
}
