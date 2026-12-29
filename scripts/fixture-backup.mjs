import {Buffer} from 'node:buffer';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
export function seal(dump,key){
  if(dump.length<16 || dump.subarray(0,5).toString()!=='PGDMP')throw Error('Invalid dump');
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  const body=Buffer.concat([cipher.update(dump),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),body]);
}
export function openBackup(blob,key){
  if(blob.length<44)throw Error('Incomplete archive');
  const decipher=createDecipheriv('aes-256-gcm',key,blob.subarray(0,12),{authTagLength:16});
  decipher.setAuthTag(blob.subarray(12,28));
  return Buffer.concat([decipher.update(blob.subarray(28)),decipher.final()]);
}
