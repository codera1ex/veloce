import {readFileSync} from 'node:fs';
import {isIP} from 'node:net';
import {parseReviewedBlocklist} from './password-blocklist.js';
import type {IdentityConfig,Realm} from './identity-auth.js';
export function readIdentityConfig(env:Record<string,string|undefined>,runtime:'gym'|'platform',origin:string):{config:IdentityConfig;trustedProxies:string[]}|null{
 const enabled=env.PHASE2_AUTH_ENABLED;
 if(enabled!==undefined&&enabled!=='true'&&enabled!=='false')throw Error('Invalid identity enablement flag');
 if(enabled!=='true')return null;
 if(new URL(origin).protocol!=='https:')throw Error('Identity requires HTTPS origin');
 const key=(name:string)=>{const s=env[name];if(!s||! /^[0-9a-f]{64}$/.test(s)||/^0+$/.test(s))throw Error('Missing identity key');return Buffer.from(s,'hex')};
 const keys:Partial<Record<Realm,Buffer>>=runtime==='gym'?{WORKFORCE:key('PHASE2_WORKFORCE_KEY'),MEMBER:key('PHASE2_MEMBER_KEY')}:{PLATFORM:key('PHASE2_PLATFORM_KEY')};
 const selectorKey=runtime==='gym'?key('PHASE2_SELECTOR_KEY'):undefined,mfaKey=runtime==='platform'?key('PHASE2_MFA_KEY'):undefined;
 const all=[...Object.values(keys),selectorKey,mfaKey].filter((x):x is Buffer=>!!x).map(x=>x.toString('hex'));
 if(new Set(all).size!==all.length)throw Error('Identity keys must be separate');
 const suffix=runtime==='gym'?env.PHASE2_GYM_SUFFIX:undefined;
 if(runtime==='gym'&&(!suffix||! /^[a-z0-9]+([.-][a-z0-9]+)+$/.test(suffix)))throw Error('Configured gym suffix required');
 const path=env.PHASE2_PASSWORD_BLOCKLIST_FILE;if(!path)throw Error('Reviewed password blocklist required');
 const commonPasswords=parseReviewedBlocklist(readFileSync(path),env.PHASE2_PASSWORD_BLOCKLIST_SHA256);
 const trustedProxies=(env.PHASE2_TRUSTED_PROXY_IPS??'').split(',').filter(Boolean);
 if(trustedProxies.some(x=>!isIP(x)))throw Error('Proxy IP must be explicit');
 return {config:{keys,selectorKey,mfaKey,suffix,commonPasswords},trustedProxies};
}
