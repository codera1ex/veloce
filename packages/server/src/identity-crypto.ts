import {blocklistDigest,normalizeBlocklistValue} from './password-blocklist.js';
import { argon2, createCipheriv, createDecipheriv, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const ARGON2_POLICY = Object.freeze({ memory: 65536, passes: 3, parallelism: 1, tagLength: 32 });
export const PASSWORD_MIN = 15;
export const PASSWORD_MAX = 128;
const dummySalt = Buffer.alloc(16);
const dummyTag = Buffer.alloc(32);
const hashPrefix = '$argon2id$v=19$m=65536,t=3,p=1$';
const hexDigest = /^[0-9a-f]{64}$/;
const embeddedCommon = new Set(['password','passwordpassword','password123456789','123456789012345','1234567890123456','12345678901234567890','qwertyuiopasdfgh','letmeinletmeinletmein','adminadminadmin','iloveyouiloveyou','abcdefghijklmnop','111111111111111','changemechangeme','welcome12345678']);
function boundedPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length <= PASSWORD_MAX * 2 &&
    Array.from(password).length <= PASSWORD_MAX && Buffer.byteLength(password, 'utf8') <= PASSWORD_MAX * 4 &&
    !/[\uD800-\uDFFF]/u.test(password.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''));
}
export type PasswordPolicyResult = 'OK' | 'INVALID_LENGTH' | 'COMMON_PASSWORD';
/** Normalize only for the blocklist, never the actual password. Require an externally reviewed
 * nonempty normalized blocklist for enrollment; the embedded list is intentionally incomplete. */
export function checkNewPassword(password: unknown, commonPasswords: ReadonlySet<string>): PasswordPolicyResult {
  if (!boundedPassword(password) || Array.from(password).length < PASSWORD_MIN) return 'INVALID_LENGTH';
  if (!commonPasswords.size) throw new Error('Password blocklist required');
  const normalized = normalizeBlocklistValue(password);
  return embeddedCommon.has(normalized) || commonPasswords.has(normalized) || commonPasswords.has('sha256:'+blocklistDigest(password)) ? 'COMMON_PASSWORD' : 'OK';
}
function derive(password: string, nonce: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2('argon2id', { ...ARGON2_POLICY, nonce, message: Buffer.from(password, 'utf8') },
      (error, tag) => error ? reject(error) : resolve(tag));
  });
}
function unpadded(data: Buffer): string { return data.toString('base64').replace(/=+$/, ''); }
function parseHash(hash: unknown): {salt: Buffer; tag: Buffer} | null {
  if (typeof hash !== 'string' || !hash.startsWith(hashPrefix)) return null;
  const match = /^([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/.exec(hash.slice(hashPrefix.length));
  if (!match) return null;
  const a = match[1]!, b = match[2]!;
  const salt = Buffer.from(a, 'base64'), tag = Buffer.from(b, 'base64');
  return salt.length === 16 && tag.length === 32 && unpadded(salt) === a && unpadded(tag) === b ? {salt, tag} : null;
}
/** Credential persistence only. Enrollment callers must first validate checkNewPassword. */
export async function hashPassword(password: string): Promise<string> {
  if (!boundedPassword(password) || Array.from(password).length < PASSWORD_MIN) throw new Error('Invalid password length');
  const salt = randomBytes(16);
  return hashPrefix + unpadded(salt) + '$' + unpadded(await derive(password, salt));
}
/** Runs exactly one fixed-cost derivation for absent account, malformed hash, or unsupported profile. */
export async function verifyPassword(password: unknown, storedHash: string | null): Promise<boolean> {
  const parsed = parseHash(storedHash);
  const validInput = boundedPassword(password);
  const candidate = validInput ? password : 'invalid-input-placeholder';
  const actual = await derive(candidate, parsed?.salt ?? dummySalt);
  const matches = timingSafeEqual(actual, parsed?.tag ?? dummyTag);
  return Boolean(parsed) && validInput && matches;
}
export function randomTemporaryPassword(): string { return randomBytes(24).toString('base64url'); }
export function randomOpaqueToken(): string { return randomBytes(32).toString('base64url'); }
export type IdentityRealm = 'platform_admin' | 'gym_workforce' | 'member_mobile' | 'discovery';
function requireKey(key: Buffer): void {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('Explicit 32-byte identity key required');
}
/** Domain separation is unambiguous even for identifiers with delimiters. Keys supplied from
 * deployment config; distinct realm keys and distinct encryption/digest keys still required. */
export function digestOpaque(key: Buffer, realm: IdentityRealm, purpose: string, value: string): string {
  requireKey(key);
  if (!['platform_admin','gym_workforce','member_mobile','discovery'].includes(realm) || !purpose || purpose.length > 128 ||
      typeof value !== 'string' || value.length > 8192) throw new Error('Invalid digest input');
  return createHmac('sha256', key).update(JSON.stringify(['exgym-identity-v1', realm, purpose, value]), 'utf8').digest('hex');
}
export function safeEqualDigest(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !hexDigest.test(a) || !hexDigest.test(b)) return false;
  return timingSafeEqual(Buffer.from(a,'hex'), Buffer.from(b,'hex'));
}
export function randomAssistedCode(): string { return randomInt(100_000_000).toString().padStart(8,'0'); }
export function randomTotpSeed(): Buffer { return randomBytes(20); }
export function totpAt(seed: Buffer, counter: number): string {
  if (!Buffer.isBuffer(seed) || seed.length !== 20 || !Number.isSafeInteger(counter) || counter < 0) throw new Error('Invalid TOTP parameters');
  const input = Buffer.alloc(8); input.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac('sha1', seed).update(input).digest();
  const offset = mac[19]! & 15;
  return ((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6,'0');
}
/** Caller atomically enforces monotonically increasing last accepted counter in the DB. */
export function matchTotpCounter(seed: Buffer, code: unknown, nowMs: number = Date.now()): number | null {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new Error('Invalid TOTP time');
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(nowMs / 30_000);
  let accepted: number | null = null;
  for (let counter = Math.max(0,current-1); counter <= current+1; counter++) {
    if (timingSafeEqual(Buffer.from(totpAt(seed,counter)), Buffer.from(code))) accepted = counter;
  }
  return accepted;
}
function seedAad(actorRef: string): Buffer {
  if (!actorRef || actorRef.length > 128) throw new Error('Invalid actor reference');
  return Buffer.from(JSON.stringify(['exgym-identity-v1','platform_admin','totp-seed',actorRef]));
}
/** Format v1: IV(12) || tag(16) || encrypted seed(20), URL-safe base64. */
export function encryptTotpSeed(key: Buffer, actorRef: string, seed: Buffer): string {
  requireKey(key);
  if (!Buffer.isBuffer(seed) || seed.length !== 20) throw new Error('Invalid TOTP seed');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,iv,{authTagLength:16});
  cipher.setAAD(seedAad(actorRef));
  const encrypted = Buffer.concat([cipher.update(seed),cipher.final()]);
  return 'v1.' + Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
}
export function decryptTotpSeed(key: Buffer, actorRef: string, ciphertext: string): Buffer {
  requireKey(key);
  if (!/^v1\.[A-Za-z0-9_-]{64}$/.test(ciphertext)) throw new Error('Invalid protected seed');
  const data=Buffer.from(ciphertext.slice(3),'base64url');
  if (data.length!==48)throw new Error('Invalid protected seed');
  const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12),{authTagLength:16});
  decipher.setAAD(seedAad(actorRef));
  decipher.setAuthTag(data.subarray(12,28));
  return Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]);
}
/** Plain codes may be displayed once; caller persists only purpose-specific protected digests. */
export function randomRecoveryCodes(count: number): string[] {
  if (!Number.isSafeInteger(count)||count<1||count>32) throw new Error('Invalid recovery code count');
  const codes = new Set<string>();
  while(codes.size<count) codes.add(randomBytes(16).toString('base64url'));
  return [...codes];
}

let currentPasswordWork=0;
export async function withPasswordBudget<T>(operation:()=>Promise<T>):Promise<T>{
 if(currentPasswordWork>=2)throw Error('AUTH_BUSY');
 currentPasswordWork++;try{return await operation()}finally{currentPasswordWork--}
}
