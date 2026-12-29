import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type SuppressionAction =
  | 'INVALIDATE_CREDENTIAL'
  | 'INVALIDATE_DEVICE'
  | 'DELETE_USER'
  | 'ARCHIVE_TENANT'
  | 'ARCHIVE_MEMBER'
  | 'REVOKE_SESSION'
  | 'WITHDRAW_CONSENT';

export interface SuppressionRecordPayload {
  action: SuppressionAction;
  subjectId: string;
  tenantId: string | null;
  occurredAtIso: string;
  watermark: number;
}

export interface EncryptedJournalEntry {
  seq: number;
  prevHash: string;
  entryHash: string;
  ivB64: string;
  authTagB64: string;
  ciphertextB64: string;
}

export interface DecryptedJournalEntry {
  seq: number;
  prevHash: string;
  entryHash: string;
  payload: SuppressionRecordPayload;
}

const GENESIS_HASH = '0'.repeat(64);

function computeEntryHash(seq: number, prevHash: string, payloadJson: string): string {
  return crypto
    .createHash('sha256')
    .update(`${seq}:${prevHash}:${payloadJson}`)
    .digest('hex');
}

export class EncryptedSuppressionJournal {
  private readonly key: Buffer;

  public constructor(
    private readonly filePath: string,
    keyHex: string
  ) {
    const buf = Buffer.from(keyHex, 'hex');
    if (!/^[a-f0-9]{64}$/i.test(keyHex) || buf.length !== 32) {
      throw new RangeError('SUPPRESSION_JOURNAL_KEY_HEX must be 64 hex chars (32 bytes)');
    }
    this.key = buf;
  }

  public append(payload: SuppressionRecordPayload): EncryptedJournalEntry {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    validateEvent(payload);
    const existing = fs.existsSync(this.filePath) ? this.readAndVerify() : [];
    if (existing.length && payload.watermark!==existing.at(-1)!.payload.watermark+1) throw new Error('Watermark gap');
    const last = existing.at(-1);
    const seq = last ? last.seq + 1 : 1;
    const prevHash = last ? last.entryHash : GENESIS_HASH;
    const payloadJson = JSON.stringify(payload);
    const entryHash = computeEntryHash(seq, prevHash, payloadJson);

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(`${seq}:${prevHash}`, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(payloadJson, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const entry: EncryptedJournalEntry = {
      seq,
      prevHash,
      entryHash,
      ivB64: iv.toString('base64'),
      authTagB64: authTag.toString('base64'),
      ciphertextB64: encrypted.toString('base64')
    };

    fs.appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, 'utf8');
    return entry;
  }

  public readAndVerify(): DecryptedJournalEntry[] {
    const entries = this.readRawEntries();
    if (!entries.length) throw new Error('Missing suppression history');
    let expectedSeq = 1;
    let expectedPrevHash = GENESIS_HASH;
    const decrypted: DecryptedJournalEntry[] = [];

    for (const entry of entries) {
      if (entry.seq !== expectedSeq) {
        throw new Error(`Suppression journal sequence gap at seq=${entry.seq}, expected=${expectedSeq}`);
      }
      if (entry.prevHash !== expectedPrevHash) {
        throw new Error(`Suppression journal hash chain broken at seq=${entry.seq}`);
      }

      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.key,
        Buffer.from(entry.ivB64, 'base64'), {authTagLength:16}
      );
      decipher.setAAD(Buffer.from(`${entry.seq}:${entry.prevHash}`, 'utf8'));
      decipher.setAuthTag(Buffer.from(entry.authTagB64, 'base64'));
      const plaintext = Buffer.concat([
        decipher.update(Buffer.from(entry.ciphertextB64, 'base64')),
        decipher.final()
      ]).toString('utf8');

      const computedHash = computeEntryHash(entry.seq, entry.prevHash, plaintext);
      if (computedHash !== entry.entryHash) {
        throw new Error(`Suppression journal payload digest mismatch at seq=${entry.seq}`);
      }

      const payload=JSON.parse(plaintext) as SuppressionRecordPayload;
      validateEvent(payload);
      if (decrypted.length && payload.watermark!==decrypted.at(-1)!.payload.watermark+1) throw new Error('Watermark gap');
      decrypted.push({
        seq: entry.seq,
        prevHash: entry.prevHash,
        entryHash: entry.entryHash,
        payload
      });

      expectedSeq += 1;
      expectedPrevHash = entry.entryHash;
    }

    return decrypted;
  }

  private readRawEntries(): EncryptedJournalEntry[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }
    const raw = fs.readFileSync(this.filePath, 'utf8').trim();
    if (!raw) return [];
    return raw.split(/\r?\n/).map((line) => JSON.parse(line) as EncryptedJournalEntry);
  }
}


function validateEvent(p:SuppressionRecordPayload) {
  if (!Number.isSafeInteger(p.watermark) || p.watermark<1 || !p.tenantId || !p.subjectId ||
      !Number.isFinite(Date.parse(p.occurredAtIso)) ||
      !['DELETE_USER','ARCHIVE_MEMBER','ARCHIVE_TENANT','REVOKE_SESSION','WITHDRAW_CONSENT','INVALIDATE_CREDENTIAL','INVALIDATE_DEVICE'].includes(p.action)) throw new Error('Invalid suppression event');
}

export interface SyntheticRestoreState {
  tenantId:string;
  activeUserIds:Set<string>;
  activeSessionIds:Set<string>;
  consentedUserIds:Set<string>;
  activeDeviceIds:Set<string>;
  activeCredentialIds:Set<string>;
  disabled?:boolean;
}

// The caller supplies the independently retained latest checkpoint, never the restored copy.
export function replaySuppressionJournal(state:SyntheticRestoreState,
  entries:ReadonlyArray<DecryptedJournalEntry>, restoredWatermark:number,
  head:{seq:number;entryHash:string;watermark:number}) {
  const last=entries.at(-1);
  if(!last || !head || !Number.isSafeInteger(restoredWatermark) || restoredWatermark<0 ||
    restoredWatermark>head.watermark || head.seq!==entries.length || head.entryHash!==last.entryHash ||
    last.payload.watermark!==head.watermark || entries[0]!.payload.watermark>restoredWatermark+1)
    throw new Error('Incomplete suppression history');
  let prev=GENESIS_HASH;
  for(const [i,e] of entries.entries()){
    validateEvent(e.payload);
    if(e.seq!==i+1 || e.prevHash!==prev || e.payload.watermark!==head.watermark-entries.length+i+1 ||
      computeEntryHash(e.seq,prev,JSON.stringify(e.payload))!==e.entryHash) throw new Error('Invalid suppression chain');
    prev=e.entryHash;
  }
  let appliedCount=0;
  for(const {payload:p} of entries){
    if(p.tenantId!==state.tenantId || p.watermark<=restoredWatermark) continue;
    switch(p.action){
      case 'ARCHIVE_TENANT':
        state.disabled=true;
        for(const set of [state.activeUserIds,state.activeSessionIds,state.consentedUserIds,state.activeCredentialIds,state.activeDeviceIds]) set.clear();
        break;
      case 'ARCHIVE_MEMBER': case 'DELETE_USER':
        state.activeUserIds.delete(p.subjectId);state.consentedUserIds.delete(p.subjectId);break;
      case 'REVOKE_SESSION':state.activeSessionIds.delete(p.subjectId);break;
      case 'WITHDRAW_CONSENT':state.consentedUserIds.delete(p.subjectId);break;
      case 'INVALIDATE_CREDENTIAL':state.activeCredentialIds.delete(p.subjectId);break;
      case 'INVALIDATE_DEVICE':state.activeDeviceIds.delete(p.subjectId);break;
    }
    appliedCount++;
  }
  return {appliedCount,highestWatermark:head.watermark};
}
