import {Buffer} from 'node:buffer';
import console from 'node:console';
import {seal,openBackup} from './fixture-backup.mjs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const key=randomBytes(32), sample=Buffer.from('PGDMP synthetic format test only');
const good=seal(sample,key);
assert.throws(()=>openBackup(good,randomBytes(32)));
assert.throws(()=>openBackup(good.subarray(0,-1),key));
assert.deepEqual(openBackup(good,key),sample);
let count=0;
for(const root of ['apps/admin-web/.next/static','apps/marketing-web/.next/static','apps/gym-web/.next/static','apps/member-mobile/dist']){
 const files=fs.readdirSync(root,{recursive:true}).filter(n=>/\.(js|mjs|map|ts)$/.test(n));
 assert.ok(files.length);
 for(const file of files){
 assert.doesNotMatch(fs.readFileSync(path.join(root,file),'utf8'),/PH1_ONLY_SERVER_7420|@gym-erp\/(server|database)|foundation_job_fixtures|drizzle-orm\/node-postgres/);
 count++;
 }
}
console.log('Checked client artifacts',count);
