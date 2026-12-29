import { createCipheriv,createDecipheriv,randomBytes,randomUUID,timingSafeEqual } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { Pool } from 'pg';
export interface OwnerMailboxDelivery {deliverReset(recipient:string,opaqueToken:string,receipt:string):Promise<void>}
const receiptPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
function aad(receipt:string){if(!receiptPattern.test(receipt))throw Error('Invalid mailbox receipt');return Buffer.from(JSON.stringify(['exgym-owner-reset-delivery-v1',receipt]));}
function verifyKey(key:Buffer){if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Mailbox delivery key required');}
export function sealOwnerDelivery(key:Buffer,receipt:string,opaqueToken:string):string {
 verifyKey(key);if(!tokenPattern.test(opaqueToken))throw Error('Invalid mailbox token');
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16});
 cipher.setAAD(aad(receipt));const encrypted=Buffer.concat([cipher.update(opaqueToken,'ascii'),cipher.final()]);
 return 'v1.'+Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString('base64url');
}
export function openOwnerDelivery(key:Buffer,receipt:string,protectedToken:string):string{
 verifyKey(key);if(!/^v1\.[A-Za-z0-9_-]{95}$/.test(protectedToken))throw Error('Invalid sealed mailbox token');
 const bytes=Buffer.from(protectedToken.slice(3),'base64url');
 if(bytes.length!==71||bytes.toString('base64url')!==protectedToken.slice(3))throw Error('Invalid sealed mailbox token');
 const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12),{authTagLength:16});
 decipher.setAAD(aad(receipt));decipher.setAuthTag(bytes.subarray(12,28));
 const opaque=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('ascii');
 if(!tokenPattern.test(opaque))throw Error('Invalid sealed mailbox token');
 return opaque;
}
export function readOwnerMailKey(env:Record<string,string|undefined>,otherKeys:Buffer[]):Buffer{
 const raw=env.PHASE2_OWNER_MAIL_QUEUE_KEY;
 if(!raw||! /^[0-9a-f]{64}$/.test(raw)||/^0+$/.test(raw))throw Error('Mailbox queue encryption key required');
 const key=Buffer.from(raw,'hex');
 if(otherKeys.some(other=>other.length===32&&timingSafeEqual(other,key)))throw Error('Mailbox queue encryption key must be separate');
 return key;
}
type Claim={receipt:string;lease_id:string};
type Prepared={recipient:string;sealed_token:string};
export class OwnerMailDispatcher{
 private readonly key:Buffer;
 constructor(private readonly pool:Pool,private readonly delivery:OwnerMailboxDelivery,key:Buffer,private readonly hashLink:(opaqueToken:string)=>string){
  verifyKey(key);this.key=Buffer.from(key);
 }
 /** Returns false when no eligible receipt; true on handled/retried receipt. All exceptions
  * deliberately collapse to queue retry or lease expiry; never log recipient, token or error. */
 async dispatchOnce():Promise<boolean>{
  const lease=randomUUID();
  const claim=(await this.pool.query<Claim>('SELECT * FROM public.phase2_claim_owner_delivery($1)',[lease])).rows[0];
  if(!claim)return false;
  if(claim.lease_id!==lease||!receiptPattern.test(claim.receipt))throw Error('Invalid mailbox lease');
  let delivered=false;
  try{
   const token=randomBytes(32).toString('base64url');
   const prepared=(await this.pool.query<Prepared>('SELECT * FROM public.phase2_prepare_owner_delivery($1,$2,$3,$4)',
    [claim.receipt,lease,this.hashLink(token),sealOwnerDelivery(this.key,claim.receipt,token)])).rows[0];
   if(prepared){
    const opened=openOwnerDelivery(this.key,claim.receipt,prepared.sealed_token);
    await this.delivery.deliverReset(prepared.recipient,opened,claim.receipt);
   }
   // Dummy/expired/already-issued receipts complete silently.
   delivered=true;
  }catch{/* Fenced retry; provider error is redacted. */}
  await this.pool.query('SELECT public.phase2_finish_owner_delivery($1,$2,$3)',[claim.receipt,lease,delivered]);
  return true;
 }
 start():{stop:()=>Promise<void>}{
  const abort=new AbortController();
  const running=(async()=>{
   while(!abort.signal.aborted){
    let result=false;
    try{result=await this.dispatchOnce();}catch{/* No secrets or raw database/provider errors get logged. */}
    // Delay even with outstanding work to bound background dispatch pressure.
    if(abort.signal.aborted)break;
    try{await wait(result?100:1000,undefined,{signal:abort.signal});}catch{break;}
   }
  })();
  return {stop:async()=>{abort.abort();await running;}};
 }
}
