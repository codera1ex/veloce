import { checkNewPassword, hashPassword, verifyPassword, randomTemporaryPassword, randomOpaqueToken, digestOpaque, safeEqualDigest, randomAssistedCode, totpAt, matchTotpCounter, randomTotpSeed, encryptTotpSeed, decryptTotpSeed, randomRecoveryCodes } from '../../packages/server/src/identity-crypto.js';
describe('identity crypto',()=>{
  const key=Buffer.alloc(32,1);
  it('allows length, spaces and Unicode, rejects common or malformed passwords',()=>{
    const list = new Set(['example common phrase']);
    expect(checkNewPassword('example common phrase',list)).toBe('COMMON_PASSWORD');
    expect(checkNewPassword('PasswordPassword',list)).toBe('COMMON_PASSWORD');
    expect(checkNewPassword('a'.repeat(14),list)).toBe('INVALID_LENGTH');
    expect(checkNewPassword('🧪'.repeat(15),list)).toBe('OK');
    expect(checkNewPassword('abc'.repeat(44),list)).toBe('INVALID_LENGTH');
    expect(checkNewPassword('  example strong phrase  ',list)).toBe('OK');
    expect(checkNewPassword('test password str\ud800',list)).toBe('INVALID_LENGTH');
    expect(()=>checkNewPassword('a valid password phrase',new Set())).toThrow();
  });
  it('fixed Argon2id PHC, random salts, exact password, absent/invalid hash deny',async()=>{
    const pw='  example strong phrase 🧪  ';
    const a=await hashPassword(pw), b=await hashPassword(pw);
    expect(a).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword(pw,a)).toBe(true);
    expect(await verifyPassword(pw.trim(),a)).toBe(false);
    expect(await verifyPassword(pw,null)).toBe(false);
    expect(await verifyPassword(pw,a.replace('m=65536','m=999999999'))).toBe(false);
  },20000);
  it('generates strong opaque material and binds digests to realm and purpose',()=>{
    expect(randomTemporaryPassword()).toMatch(/^[\w-]{32}$/);
    expect(randomOpaqueToken()).toMatch(/^[\w-]{43}$/);
    expect(randomAssistedCode()).toMatch(/^\d{8}$/);
    const a=digestOpaque(key,'gym_workforce','refresh','fixture');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(safeEqualDigest(a,digestOpaque(key,'gym_workforce','refresh','fixture'))).toBe(true);
    expect(safeEqualDigest(a,digestOpaque(key,'platform_admin','refresh','fixture'))).toBe(false);
    expect(safeEqualDigest(a,digestOpaque(key,'gym_workforce','access','fixture'))).toBe(false);
    expect(safeEqualDigest(a,'invalid')).toBe(false);
    expect(()=>digestOpaque(Buffer.alloc(31),'gym_workforce','x','fixture')).toThrow();
    const codes=randomRecoveryCodes(8);
    expect(new Set(codes).size).toBe(8);
    expect(codes.every(x=>/^[\w-]{22}$/.test(x))).toBe(true);
  });
  it('RFC6238 SHA1 vectors truncated to 6 digits; admits only ±1 counter',()=>{
    const seed=Buffer.from('12345678901234567890');
    expect(totpAt(seed,1)).toBe('287082');
    expect(matchTotpCounter(seed,'287082',59_000)).toBe(1);
    expect(matchTotpCounter(seed,'287082',60_000)).toBe(1);
    expect(matchTotpCounter(seed,'287082',90_000)).toBe(null);
    expect(matchTotpCounter(seed,'nope',59_000)).toBe(null);
  });
  it('authenticates encrypted seed, actor context and nonce',()=>{
    const seed=randomTotpSeed(), token=encryptTotpSeed(key,'actor-a',seed);
    expect(decryptTotpSeed(key,'actor-a',token)).toEqual(seed);
    expect(encryptTotpSeed(key,'actor-a',seed)).not.toBe(token);
    expect(()=>decryptTotpSeed(key,'actor-b',token)).toThrow();
    expect(()=>decryptTotpSeed(Buffer.alloc(32,2),'actor-a',token)).toThrow();
    const changed=token.slice(0,-1)+(token.endsWith('A')?'B':'A');
    expect(()=>decryptTotpSeed(key,'actor-a',changed)).toThrow();
  });
});
