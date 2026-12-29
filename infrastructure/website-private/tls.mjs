import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { get } from 'node:https';
import { X509Certificate } from 'node:crypto';
import { run, random } from './database.mjs';
import assert from 'node:assert/strict';
export const hosts = { gym: '127.0.0.1', marketing: '127.0.0.2', platform: '127.0.0.3' };
export function certificates(dir) {
  const ssl = (args, input) => run('openssl', args, input);
  const ca = dir + '/issuer';
  const generate = (name, profile) => {
    const base = dir + '/' + name;
    ssl([
      'req',
      '-new',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:P-256',
      '-nodes',
      '-subj',
      '/CN=ExGYM private ' + name,
      '-keyout',
      base + '.key',
      '-out',
      base + '.csr'
    ]);
    writeFileSync(
      base + '.ext',
      'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n' + profile
    );
    ssl([
      'x509',
      '-req',
      '-in',
      base + '.csr',
      '-CA',
      ca + '.crt',
      '-CAkey',
      ca + '.key',
      '-set_serial',
      '0x' + random(16),
      '-days',
      '30',
      '-sha256',
      '-extfile',
      base + '.ext',
      '-out',
      base + '.crt'
    ]);
    rmSync(base + '.csr');
    rmSync(base + '.ext');
  };
  try {
    ssl([
      'req',
      '-new',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:P-256',
      '-nodes',
      '-subj',
      '/CN=ExGYM private ' + random(8),
      '-days',
      '31',
      '-addext',
      'basicConstraints=critical,CA:TRUE,pathlen:0',
      '-addext',
      'keyUsage=critical,keyCertSign,cRLSign',
      '-keyout',
      ca + '.key',
      '-out',
      ca + '.crt'
    ]);
    for (const [name, ip] of Object.entries(hosts))
      generate(name, 'extendedKeyUsage=serverAuth\nsubjectAltName=IP:' + ip);
    for (const name of ['founder', 'probe']) generate(name, 'extendedKeyUsage=clientAuth');
    const pass = random(24);
    ssl(
      [
        'pkcs12',
        '-export',
        '-inkey',
        dir + '/founder.key',
        '-in',
        dir + '/founder.crt',
        '-out',
        dir + '/founder.p12',
        '-passout',
        'stdin'
      ],
      pass + '\n'
    );
    writeFileSync(dir + '/client.pass', pass, { flag: 'wx', mode: 0o600 });
  } finally {
    for (const f of ['issuer.key', 'founder.key']) rmSync(dir + '/' + f, { force: true });
  }
}
export function fingerprint(dir, who) {
  return new X509Certificate(readFileSync(dir + '/' + who + '.crt')).fingerprint256;
}
export function tls(dir, who) {
  return {
    key: readFileSync(dir + '/' + who + '.key'),
    cert: readFileSync(dir + '/' + who + '.crt'),
    ca: readFileSync(dir + '/issuer.crt'),
    minVersion: 'TLSv1.2'
  };
}
export function probe(dir, origin, anonymous = false, path = '/ready') {
  return new Promise((resolve, reject) => {
    const request = get(
      origin + path,
      {
        ...(anonymous ? { ca: readFileSync(dir + '/issuer.crt') } : tls(dir, 'probe')),
        agent: false,
        timeout: 12000
      },
      (r) => {
        r.resume();
        r.on('end', () => resolve(r.statusCode));
      }
    );
    request.once('timeout', () => request.destroy(Error('probe timeout')));
    request.once('error', reject);
  });
}
export async function health(dir, origins) {
  for (const origin of Object.values(origins)) {
    assert.equal(await probe(dir, origin), 200);
    assert.equal(await probe(dir, origin, false, '/login'), 403);
    await assert.rejects(probe(dir, origin, true));
  }
}
