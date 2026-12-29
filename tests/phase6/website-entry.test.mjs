import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { approvedV6 } from '../../apps/marketing-web/src/private-integration/approved-v6.mjs';
import { privateMarketingResponse } from '../../apps/marketing-web/src/private-integration/landing.mjs';
const m='https://127.0.0.2:3443', g='https://127.0.0.1:4443';
const cfg={mode:'loopback-synthetic',marketing:m,gym:g};
const req=(host='127.0.0.2:3443',path='/private-website',method='GET')=>new globalThis.Request(m+path,{method,headers:{host}});
test('approved design bytes, live sign-in links, and fixture-only onboarding',async()=>{
 assert.equal(createHash('sha256').update(approvedV6).digest('hex'),'a3d5b7b2abe23c6159e7d7c9d1a3dcbaf50ba95a477c5d4cfd867d2d5c0af370');
 const response=privateMarketingResponse(req(),cfg); assert.equal(response.status,200);
 assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 const h=await response.text();
 assert.equal(h.split('href="'+g+'/login"').length-1,3);
 assert.equal(h.split('href="'+g+'/signup"').length-1,1);
 assert(!h.includes('[data-login]')); assert(!h.includes('data-login>'));
 assert.deepEqual([...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(x=>x[1]).filter(css=>!css.includes('.pill:not(#menu):active')),[...approvedV6.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(x=>x[1]));
 const styles=[...h.matchAll(/<style id="private-press-feedback">([\s\S]*?)<\/style>/gi)];
 assert.equal(styles.length,1);
 assert.match(styles[0][1],/filter: brightness\(\.94\)/);
 assert.match(styles[0][1],/prefers-reduced-motion: reduce[\s\S]+transform:none !important/);
 assert(!h.includes('type="password"'));
});
test('fail closed for unset mode/config, non-local origins, shared cookie hosts, unexpected hosts and methods',()=>{
 for (const c of [{},{...cfg,mode:'production'},{...cfg,gym:m},{...cfg,gym:'https://gym.example:443'},{...cfg,gym:g+'/wrong'},{...cfg,marketing:g},{...cfg,gym:'http://127.0.0.1:8443'}])assert.equal(privateMarketingResponse(req(),c).status,404);
 for(const r of [req('wrong.example'),req('127.0.0.1:4443'),req(undefined,'/wrong'),req(undefined,undefined,'POST')])assert.equal(privateMarketingResponse(r,cfg).status,404);
});
