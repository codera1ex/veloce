import { spawnSync } from 'node:child_process';
import console from 'node:console';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';

function runOrThrow(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    timeout: 180_000,
    maxBuffer: 16 * 1024 * 1024,
    ...opts
  });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args[0] ?? ''} failed: ${res.stderr || res.stdout || 'unknown'}`);
  }
  return res.stdout ?? '';
}

async function runDisposablePg17Drill(journalMod) {
  const { EncryptedSuppressionJournal, replaySuppressionJournal } = journalMod;
  const rootPass = crypto.randomBytes(16).toString('hex');
  const sourceDb = 'fitmantra_backup_src';
  const targetDb = 'fitmantra_backup_dst';

  const containerId = runOrThrow('docker', [
    'run',
    '-d',
    '--rm',
    '-e',
    `POSTGRES_USER=postgres`,
    '-e',
    `POSTGRES_PASSWORD=${rootPass}`,
    '-e',
    `POSTGRES_DB=${sourceDb}`,
    'postgres:17-alpine'
  ]).trim();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-erp-pg17-drill-'));
  const dumpPath = path.join(tmpDir, 'backup.dump');
  const journalPath = path.join(tmpDir, 'suppression-journal.jsonl');
  const keyHex = crypto.randomBytes(32).toString('hex');

  try {
    for (let i = 0; i < 60; i++) {
      const ready = spawnSync(
        'docker',
        ['exec', containerId, 'pg_isready', '-U', 'postgres', '-d', sourceDb],
        { encoding: 'utf8' }
      );
      if (ready.status === 0) break;
      if (i === 59) throw new Error('PostgreSQL 17 container startup timeout');
      await wait(1000);
    }

    const psql = (db, sql) =>
      runOrThrow(
        'docker',
        ['exec', '-i', containerId, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db],
        { input: sql }
      ).trim();

    psql(
      sourceDb,
      `CREATE TABLE public.drill_members (
         id text PRIMARY KEY,
         tenant_id text NOT NULL,
         status text NOT NULL
       );
       INSERT INTO public.drill_members (id, tenant_id, status) VALUES
         ('member-1', 'tenant-a', 'ACTIVE'),
         ('member-2', 'tenant-a', 'ACTIVE');
       CREATE DATABASE ${targetDb};`
    );

    const dumpRes = spawnSync(
      'docker',
      ['exec', containerId, 'pg_dump', '-Fc', '-U', 'postgres', '-d', sourceDb],
      { maxBuffer: 32 * 1024 * 1024 }
    );
    if (dumpRes.status !== 0) {
      throw new Error(`pg_dump failed: ${dumpRes.stderr?.toString()}`);
    }
    fs.writeFileSync(dumpPath, dumpRes.stdout);

    const restoreRes = spawnSync(
      'docker',
      ['exec', '-i', containerId, 'pg_restore', '--no-owner', '--no-privileges', '-U', 'postgres', '-d', targetDb],
      { input: fs.readFileSync(dumpPath), maxBuffer: 32 * 1024 * 1024 }
    );
    if (restoreRes.status !== 0) {
      throw new Error(`pg_restore failed: ${restoreRes.stderr?.toString()}`);
    }

    const restoredRows = psql(
      targetDb,
      `SELECT id || '|' || tenant_id || '|' || status FROM public.drill_members ORDER BY id;`
    )
      .split(/\r?\n/)
      .filter(Boolean);

    if (restoredRows.length !== 2) {
      throw new Error(`Expected 2 restored rows, got ${restoredRows.length}`);
    }

    const journal = new EncryptedSuppressionJournal(journalPath, keyHex);
    journal.append({
      action: 'DELETE_USER',
      subjectId: 'member-1',
      tenantId: 'tenant-a',
      occurredAtIso: new Date().toISOString(),
      watermark: 101
    });
    const receipt = journal.append({
      action: 'REVOKE_SESSION',
      subjectId: 'session-9',
      tenantId: 'tenant-a',
      occurredAtIso: new Date().toISOString(),
      watermark: 102
    });

    const entries = journal.readAndVerify();
    const restoredState = {
      tenantId: 'tenant-a',
      activeDeviceIds: new Set(),
      activeCredentialIds: new Set(),
      activeUserIds: new Set(restoredRows.map((r) => r.split('|')[0])),
      activeSessionIds: new Set(['session-9', 'session-10']),
      consentedUserIds: new Set(restoredRows.map((r) => r.split('|')[0]))
    };

    const replay = replaySuppressionJournal(restoredState, entries, 100, {
      ...receipt,
      watermark: 102
    });

    if (restoredState.activeUserIds.has('member-1') || !restoredState.activeUserIds.has('member-2')) {
      throw new Error('Suppression replay failed on restored PostgreSQL 17 state');
    }

    psql(
      targetDb,
      `DELETE FROM public.drill_members WHERE id = 'member-1' AND tenant_id = 'tenant-a';`
    );
    const finalCount = psql(targetDb, `SELECT count(*) FROM public.drill_members;`);
    if (finalCount !== '1') {
      throw new Error(`Expected 1 active member after suppression replay, got ${finalCount}`);
    }

    console.log(
      JSON.stringify({
        event: 'pg17_backup_restore_drill_passed',
        restoredCount: restoredRows.length,
        appliedSuppressions: replay.appliedCount,
        finalActiveMembers: Number(finalCount)
      })
    );
  } finally {
    spawnSync('docker', ['rm', '-f', containerId], { encoding: 'utf8' });
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const journalMod = await import('./suppression-journal.ts');
  await runDisposablePg17Drill(journalMod);
}

main().catch((err) => {
  console.error(JSON.stringify({ event: 'pg17_backup_restore_drill_failed', error: String(err?.message ?? err) }));
  process.exit(1);
});
