import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import process from 'node:process';

const root = resolve(process.argv[2] ?? '');
if (!process.argv[2] || !statSync(root).isDirectory()) throw Error('Runtime package path required');
const affected = new Map([
  ['esbuild', new Set(['0.18.20'])],
  ['glob', new Set(['10.5.0', '13.0.7'])],
  ['minimatch', new Set(['9.0.9', '10.2.6'])]
]);
const seen = [];
function scan(path) {
  for (const entry of readdirSync(path, {withFileTypes:true})) {
    const child = join(path,entry.name);
    // Follow actual packaged directories, not symlinks. PNPM virtual-store package
    // contents are physical descendants and will be visited independently.
    if (entry.isDirectory()) scan(child);
    if (!entry.isFile() || entry.name !== 'package.json') continue;
    const {name,version} = JSON.parse(readFileSync(child,'utf8'));
    if (typeof name !== 'string') continue;
    seen.push(name);
    if (['jest','ts-jest','drizzle-kit'].includes(name) ||
        name.startsWith('@jest/') || name.startsWith('@esbuild-kit/') ||
        affected.get(name)?.has(version)) {
      throw Error('Development or affected package shipped in runtime: '+name+'@'+version);
    }
  }
}
scan(root);
if (seen.length < 2) throw Error('Runtime scan did not inspect a real packaged dependency tree');
process.stdout.write('Runtime package scan PASS ('+seen.length+' manifests): '+root+'\n');
