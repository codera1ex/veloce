import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import * as db from '../../packages/database/dist/index.js';
import { registrationFingerprint } from '../../packages/server/dist/private-registration.js';
import {
  randomOpaqueToken,
  randomTotpSeed,
  hashPassword,
  encryptTotpSeed,
  checkNewPassword
} from '../../packages/server/dist/identity-crypto.js';
import { digest, random } from './database.mjs';
import { blocklist, pool } from './shared.mjs';

const steps = [
  db.runIsolatedMigrations,
  db.runIdentityMigrations,
  db.runPhase3Migrations,
  db.runPhase4Migrations,
  db.runPrivateGymMigrations,
  db.runPrivateGymMigrations
];
export async function journals(pg, keys, fresh) {
  const conn = pool(pg.port, keys, 'app_migrator');
  try {
    for (const [i, migrate] of steps.entries()) {
      const step = i ? 'phase' + (i + 1) : 'drizzle',
        folder = resolve('packages/database', step);
      const schema = i ? step + '_migrations' : step;
      if (fresh) {
        await migrate(conn, folder, i === 5 ? 'finance' : 'operations');
        if (i === 1) pg.finalize();
      }
      const entries = JSON.parse(readFileSync(folder + '/meta/_journal.json')).entries;
      assert(entries.length);
      const rows = (
        await conn.query(
          'SELECT hash,created_at FROM ' + schema + '.__drizzle_migrations ORDER BY id'
        )
      ).rows;
      assert.equal(rows.length, entries.length);
      for (const [n, e] of entries.entries()) {
        assert.equal(e.idx, n);
        assert.equal(Number(rows[n].created_at), e.when);
        assert.equal(rows[n].hash, digest(readFileSync(folder + '/' + e.tag + '.sql')));
      }
    }
    assert((await db.attestIdentityInventory(conn, 'PRIVATE_GYM')).ok);
  } finally {
    await conn.end();
  }
}
function base32(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join('');
  return bits
    .match(/.{5}/g)
    .map((v) => alphabet[parseInt(v, 2)])
    .join('');
}
// Same synthetic authority as registration-drill. All identifiers, password and
// seed are generated here, before listeners start. No session or grant is seeded.
export async function provision(pg, root) {
  const [
    ownerId,
    tenantId,
    requestRef,
    intentRef,
    version,
    plan,
    actor,
    selection,
    effect,
    id,
    requestKey,
    reviewKey
  ] = Array.from({ length: 12 }, () => randomUUID());
  const profile = {
    owner: 'Synthetic Owner',
    gym: 'Synthetic River Gym',
    phone: '+12025550123',
    address: 'Synthetic Branch One',
    email: ownerId + '@example.invalid',
    code: 'wf-' + digest(tenantId).slice(0, 21)
  };
  const fingerprint = registrationFingerprint(profile);
  const target = {
    tenantId,
    ownerId,
    requestRef,
    intentRef,
    displayName: profile.gym,
    fingerprint,
    kind: 'SELF_SIGNUP'
  };
  const mfa = random(),
    seed = randomTotpSeed(),
    password = randomOpaqueToken(),
    email = actor + '@example.invalid';
  assert.equal(checkNewPassword(password, blocklist()), 'OK');
  const encrypted = encryptTotpSeed(Buffer.from(mfa, 'hex'), actor, seed);
  const hash = await hashPassword(password);
  const rule = {
    policyVersion: 'p3-fixed-days-v1',
    durationDays: 30,
    graceDays: 3,
    timeZone: 'Asia/Kolkata',
    earlyRenewal: 'APPEND_AT_EXPIRY',
    lateRenewal: 'START_AT_SETTLEMENT'
  };
  // No operator-supplied strings. Keep values out of arguments, logs and reports.
  pg.sql(`BEGIN;
 INSERT INTO wf01_intents(intent_ref,request_ref,tenant_id,owner_id,display_name,kind,fingerprint)
 VALUES('${intentRef}','${requestRef}','${tenantId}','${ownerId}','${profile.gym}','SELF_SIGNUP','${fingerprint}');
 INSERT INTO saas_plans(id,code,tier,billing_option) VALUES('${plan}','synthetic-private','Starter','MONTHLY');
 INSERT INTO saas_plan_draft_edits VALUES('${plan}',1,'Private Starter','Synthetic planning only');
 INSERT INTO saas_plan_versions(id,plan_id,billing_option,version,price_paise,currency,cycle_rule,branch_limit,member_limit,staff_limit,feature_entitlements)
 VALUES('${version}','${plan}','MONTHLY',1,12300,'INR','${JSON.stringify(rule)}',1,10,2,ARRAY['fixture']);
 INSERT INTO platform_users(id,email,recovery_policy_ref,password_hash,mfa_secret_enc,recovery_code_hashes,enrollment_state,credential_version,is_active)
 VALUES('${actor}','${email}','synthetic-private','${hash}','${encrypted}',ARRAY['${random()}'],'ENROLLED',1,true);
 COMMIT;`);
  const handoff = (name, value) =>
    writeFileSync(root + '/' + name, value, { mode: 0o600, flag: 'wx', flush: true });
  handoff('roster.json', JSON.stringify({ profile, admin: email }, null, 2));
  handoff('admin.password', password);
  handoff('admin.totp', base32(seed));
  seed.fill(0);
  return {
    target,
    actor,
    version,
    plan,
    selection,
    effect,
    id,
    requestKey,
    reviewKey,
    mfa,
    platformKey: random(),
    gymKey: random()
  };
}
