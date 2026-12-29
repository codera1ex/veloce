import {createHash} from 'node:crypto';
import {TextDecoder} from 'node:util';

const magic=Buffer.from('EXGYM-BLOCKLIST-SHA256-V1\n','utf8');
const digestFormat=/^[0-9a-f]{64}$/;
export const normalizeBlocklistValue=(value:string)=>value.normalize('NFKC').toLowerCase();
export const blocklistDigest=(value:string)=>createHash('sha256').update('exgym-blocklist-v1\0','utf8').update(normalizeBlocklistValue(value),'utf8').digest('hex');

/** The binary reviewed artifact contains only domain-separated membership digests.
 * Its digest must be explicitly configured. Existing reviewed newline files remain supported. */
export function parseReviewedBlocklist(bytes:Buffer,expectedSha256?:string):ReadonlySet<string>{
 if(expectedSha256!==undefined&&(!digestFormat.test(expectedSha256)||createHash('sha256').update(bytes).digest('hex')!==expectedSha256))throw Error('Reviewed password blocklist checksum mismatch');
 if(bytes.subarray(0,magic.length).equals(magic)){
  if(!expectedSha256)throw Error('Reviewed password blocklist checksum required');
  const payload=bytes.subarray(magic.length);
  if(!payload.length||payload.length%32!==0)throw Error('Invalid reviewed password blocklist artifact');
  const entries=new Set<string>();
  for(let i=0;i<payload.length;i+=32)entries.add('sha256:'+payload.subarray(i,i+32).toString('hex'));
  if(entries.size!==payload.length/32)throw Error('Invalid reviewed password blocklist artifact');
  return entries;
 }
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 if(text.startsWith('EXGYM-BLOCKLIST-')||text.includes('\0'))throw Error('Invalid reviewed password blocklist artifact');
 const entries=new Set(text.split(/\r?\n/).map(x=>normalizeBlocklistValue(x.trim())).filter(Boolean));
 if(!entries.size)throw Error('Reviewed password blocklist required');
 return entries;
}
