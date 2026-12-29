import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {blocklistDigest,parseReviewedBlocklist} from '../../packages/server/src/password-blocklist.js';
import {readIdentityConfig} from '../../packages/server/src/identity-config.js';
import {checkNewPassword} from '../../packages/server/src/identity-crypto.js';

describe('reviewed password policy resource',()=>{
 const resource=resolve('infrastructure/password-policy/django-5.2.20.exgym-sha256');
 const expected='5905c05f8ce65ac4edd885b7f52035968dd2689ec24d3c2ca72408b51c2ed4af';
 it('loads the pinned reviewed membership resource through normal identity configuration',()=>{
  const bytes=readFileSync(resource);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(expected);
  const result=readIdentityConfig({PHASE2_AUTH_ENABLED:'true',PHASE2_PLATFORM_KEY:'1'.repeat(64),PHASE2_MFA_KEY:'2'.repeat(64),
   PHASE2_PASSWORD_BLOCKLIST_FILE:resource,PHASE2_PASSWORD_BLOCKLIST_SHA256:expected},'platform','https://admin.example.invalid');
  expect(result?.config.commonPasswords.size).toBe(19640);
  expect(checkNewPassword('Synthetic policy exercise 🧪 2026',result!.config.commonPasswords)).toBe('OK');
 });
 it('uses normalized digest membership for ordinary synthetic password validation',()=>{
  const synthetic='Fixture only synthetic example';
  const artifact=Buffer.concat([Buffer.from('EXGYM-BLOCKLIST-SHA256-V1\n'),Buffer.from(blocklistDigest(synthetic),'hex')]);
  const checksum=createHash('sha256').update(artifact).digest('hex');
  const entries=parseReviewedBlocklist(artifact,checksum);
  expect(checkNewPassword(synthetic.toUpperCase(),entries)).toBe('COMMON_PASSWORD');
  expect(checkNewPassword('Separate synthetic strong phrase',entries)).toBe('OK');
  expect(()=>parseReviewedBlocklist(artifact)).toThrow('checksum required');
  expect(()=>parseReviewedBlocklist(Buffer.alloc(0))).toThrow('blocklist required');
  expect(parseReviewedBlocklist(Buffer.from(' Reviewed synthetic entry \n')).size).toBe(1);
 });
});
