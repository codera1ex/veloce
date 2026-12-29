/* global URL, Response */
import { approvedV6 } from './approved-v6.mjs';

// This adapter is deliberately confined to two separate loopback hosts. Cookies
// are host scoped, not port scoped. Never accept destinations from the request.
function endpoint(value, host) {
  if (!value) return;
  try {
    const u = new URL(value);
    if (u.protocol === 'https:' && u.hostname === host && u.port && u.origin === value) return u;
  } catch { /* fail closed */ }
}
function once(text, old, replacement) {
  if (text.split(old).length !== 2) throw Error('Approved V6 navigation landmark changed');
  return text.replace(old, () => replacement);
}

export function privateMarketingResponse(request, config) {
  const headers = {
    'Cache-Control':'private, no-store, max-age=0',
    'X-Robots-Tag':'noindex, nofollow, noarchive',
    'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff',
    'X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'"
  };
  const marketing = endpoint(config.marketing, '127.0.0.2');
  const gym = endpoint(config.gym, '127.0.0.1');
  if (config.mode !== 'loopback-synthetic' || !marketing || !gym || request.method !== 'GET' ||
      request.headers.get('host') !== marketing.host || new URL(request.url).pathname !== '/private-website') {
    return new Response(null, {status:404, headers});
  }
  let html = approvedV6;
  const link = (cls='') => '<a '+(cls ? 'class="'+cls+'" ' : '')+'href="'+gym.origin+'/login">Log in</a>';
  html = once(html,'<button class="pill nav-contact" data-login>Log in</button>',link('pill nav-contact'));
  html = once(html,'<button data-login>Log in</button>',link());
  html = once(html,'<a href="#product">Product</a><a href="#membership">Memberships</a>',
    link()+'<a href="#product">Product</a><a href="#membership">Memberships</a>');
  const obsolete = html.split('\n').filter(line => line.startsWith("document.querySelectorAll('[data-login]')"));
  if (obsolete.length !== 1) throw Error('Approved V6 login binding changed');
  html = once(html,obsolete[0]+'\n','');
  html = once(html,'<a href="#onboarding">', config.registration===true?'<a href="'+gym.origin+'/register">Register your gym</a><a href="#onboarding">':'<a href="'+gym.origin+'/signup" aria-label="View the signup walkthrough; registration unavailable">Signup walkthrough</a><a href="#onboarding">');
  // Additional pressed feedback only: keep the V6 color palette, focus
  // outlines and all resting layouts exactly as approved.
  html = once(html,'</head>',`<style id="private-press-feedback">
.pill:not(#menu):active {
  transform: translateY(0) scale(.985);
  filter: brightness(.94);
}
#menu-dialog .menu-links a[href$="/login"]:active,
.fallback-nav a[href$="/login"]:active,
a[href$="/signup"]:active {
  background: color-mix(in srgb, currentColor 8%, transparent);
  text-decoration: underline;
  text-underline-offset: .18em;
}
@media (prefers-reduced-motion: reduce) {
  .pill:not(#menu):active { transform:none !important; transition:none !important; }
}
</style></head>`);
  return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
