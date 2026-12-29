import {hashPassword,encryptTotpSeed} from '../../packages/server/src/identity-crypto.js';
import process from 'node:process';
const password=process.env.PH2_FIXTURE_PASSWORD, temp=process.env.PH2_FIXTURE_TEMP, key=process.env.PH2_FIXTURE_MFA_KEY,seed=process.env.PH2_FIXTURE_TOTP_SEED;
if(!password||!temp||!key||!seed||! /^[0-9a-f]{64}$/.test(key)||! /^[0-9a-f]{40}$/.test(seed))throw Error('Missing disposable auth fixture');
const hash=await hashPassword(password),tempHash=await hashPassword(temp);
const secret=encryptTotpSeed(Buffer.from(key,'hex'),'00000000-0000-4000-a000-000000000ad1',Buffer.from(seed,'hex'));
// Only synthetic PHC values and authenticated ciphertext. Output is consumed by disposable bootstrap, never printed.
const q=(x:string)=>"'"+x.replaceAll("'","''")+"'";
process.stdout.write(`UPDATE public.gym_users SET password_hash=${q(hash)};
UPDATE public.member_credentials SET password_hash=${q(hash)};
UPDATE public.platform_users SET password_hash=${q(hash)},mfa_secret_enc=${q(secret)};
INSERT INTO public.platform_users(id,email,recovery_policy_ref,password_hash,enrollment_state,credential_version,is_active) VALUES('00000000-0000-4000-a000-000000000ad2','pending@example.invalid','synthetic',${q(hash)},'PENDING',1,true);
UPDATE public.members SET whatsapp_e164='+12025550123' WHERE id IN ('00000000-0000-4000-a000-0000000000a1','00000000-0000-4000-a000-0000000000b1');
UPDATE public.members SET whatsapp_e164='+12025550124' WHERE id='00000000-0000-4000-a000-0000000000a2';
INSERT INTO public.members(id,tenant_id,whatsapp_e164,full_name) VALUES('00000000-0000-4000-a000-0000000000a3','00000000-0000-4000-a000-00000000000a','+12025550125','Synthetic Temporary');
INSERT INTO public.member_credentials(tenant_id,member_id,password_hash,credential_version,must_change_password,temporary_expires_at) VALUES('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-0000000000a3',${q(tempHash)},1,true,now()+interval '1 day');`);
