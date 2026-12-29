import { readFileSync } from 'node:fs';
import { createBoundedPool } from '../../packages/database/dist/index.js';
import { parseReviewedBlocklist } from '../../packages/server/dist/password-blocklist.js';
export function blocklist() {
  return parseReviewedBlocklist(
    readFileSync('infrastructure/password-policy/django-5.2.20.exgym-sha256'),
    '5905c05f8ce65ac4edd885b7f52035968dd2689ec24d3c2ca72408b51c2ed4af'
  );
}
export function pool(port, keys, role) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^[a-f0-9]{48}$/.test(keys[role]))
    throw Error('Invalid private connection');
  return createBoundedPool({
    connectionString:
      'postgresql://' + role + ':' + keys[role] + '@127.0.0.1:' + port + '/exgym_founder',
    max: 3,
    statementTimeoutMs: 30000
  });
}
