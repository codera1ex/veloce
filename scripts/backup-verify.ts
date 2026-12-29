import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  EncryptedSuppressionJournal,
  replaySuppressionJournal,
  type SyntheticRestoreState
} from './suppression-journal.js';

function main(): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-erp-t047-'));
  const journalPath = path.join(tmpDir, 'suppression-journal.jsonl');
  const keyHex = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  try {
    const journal = new EncryptedSuppressionJournal(journalPath, keyHex);
    journal.append({
      action: 'DELETE_USER',
      subjectId: 'synthetic-member-1',
      tenantId: 'synthetic-tenant-a',
      occurredAtIso: new Date().toISOString(),
      watermark: 105
    });
    const receipt = journal.append({
      action: 'REVOKE_SESSION',
      subjectId: 'synthetic-session-9',
      tenantId: 'synthetic-tenant-a',
      occurredAtIso: new Date().toISOString(),
      watermark: 106
    });

    const verifiedEntries = journal.readAndVerify();
    const restoredState: SyntheticRestoreState = {
      tenantId:'synthetic-tenant-a',activeDeviceIds:new Set(),activeCredentialIds:new Set(),
      activeUserIds: new Set(['synthetic-member-1', 'synthetic-member-2']),
      activeSessionIds: new Set(['synthetic-session-9', 'synthetic-session-10']),
      consentedUserIds: new Set(['synthetic-member-1', 'synthetic-member-2'])
    };

    const result = replaySuppressionJournal(restoredState, verifiedEntries, 104, {...receipt,watermark:106});
    if (restoredState.activeUserIds.has('synthetic-member-1')) {
      throw new Error('T-047 failure: deleted synthetic user resurrected after replay');
    }
    if (restoredState.activeSessionIds.has('synthetic-session-9')) {
      throw new Error('T-047 failure: revoked synthetic session resurrected after replay');
    }

    console.log(
      JSON.stringify({
        event: 'synthetic_backup_suppression_verified',
        appliedCount: result.appliedCount,
        highestWatermark: result.highestWatermark
      })
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
