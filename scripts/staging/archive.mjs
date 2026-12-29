// Uses the existing authenticated encrypted fixture-dump format; never writes plaintext.
import {readFileSync,realpathSync,lstatSync,statSync,existsSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import path from 'node:path';
import {URL} from 'node:url';
import {seal,openBackup} from '../fixture-backup.mjs';
const plaintextCap=128*1024*1024;
// Existing fixture format: 12-byte IV + 16-byte authentication tag.
const sealedCap=plaintextCap+12+16;
const root=realpathSync(new URL('../../',import.meta.url));
const file=process.env.EXGYM_STAGING_BACKUP_KEY_FILE;
try{
 const operation=process.argv[2];
 if(operation!=='seal'&&operation!=='open')throw Error('Expected seal/open');
 const inputCap=operation==='seal'?plaintextCap:sealedCap;
 if(!file||!path.isAbsolute(file)||lstatSync(file).isSymbolicLink())throw Error('External offline key file required');
 const resolved=realpathSync(file),st=statSync(resolved),state=realpathSync(process.env.EXGYM_STAGING_STATE_DIR??'.');
 if(resolved===root||resolved.startsWith(root+path.sep)||resolved===state||resolved.startsWith(state+path.sep)||!st.isFile()||(st.mode&0o777)!==0o600||st.uid!==process.getuid()||st.size>65)throw Error('Separate offline-custody key file required');
 for(let dir=path.dirname(resolved);dir!==path.dirname(dir);dir=path.dirname(dir))if(existsSync(path.join(dir,'.git')))throw Error('Key must be outside Git');
 const value=readFileSync(resolved,'utf8').trim();
 if(!/^[a-f0-9]{64}$/.test(value)||/^0+$/.test(value))throw Error('Invalid offline key');
 const chunks=[];let length=0;
 for await(const chunk of process.stdin){length+=chunk.length;if(length>inputCap)throw Error('Staging archive size cap exceeded');chunks.push(chunk);}
 const data=Buffer.concat(chunks),key=Buffer.from(value,'hex');
 let output;
 try{
  if(operation==='seal')output=seal(data,key);
  else{output=openBackup(data,key);if(output.subarray(0,5).toString()!=='PGDMP')throw Error('Invalid restored dump');}
  process.stdout.write(output);
 }finally{key.fill(0);}
}catch{process.stderr.write('Staging archive operation failed; no successful receipt produced.\n');process.exitCode=1;}
