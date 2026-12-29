import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import process from 'node:process';
import console from 'node:console';

const reviewBy = Date.parse('2027-01-24T23:59:59Z');
const jestRoots = ['.>jest>', '.>ts-jest>'];
const esbuildPath = 'packages__database>drizzle-kit>@esbuild-kit/esm-loader>@esbuild-kit/core-utils>esbuild';

// Temporary author-proposed dispositions; see PH1_REMAINING_GATES.md for risks and review triggers.
// This is not a general suppression: production findings, new IDs, changed versions/paths/severity,
// incomplete registry output, or an expired disposition all fail verification.
const known = {
  'GHSA-67mh-4wv8-2f99': {module: 'esbuild', versions: ['0.18.20'], path: p => p === esbuildPath},
  'GHSA-g3hv-75wg-m249': {module: 'minimatch', versions: ['9.0.9', '10.2.6'], roots: jestRoots},
  'GHSA-c859-jr93-m5j4': {module: 'minimatch', versions: ['9.0.9', '10.2.6'], roots: jestRoots},
  'GHSA-3g3m-2fjr-6pw4': {module: 'glob', versions: ['10.5.0'], roots: jestRoots},
  'GHSA-qxr8-q827-836c': {module: 'glob', versions: ['13.0.7'], roots: jestRoots}
};

export function evaluateAudit(report, {production, status, now = Date.now()}) {
  if (!report || typeof report !== 'object' || !report.advisories ||
      typeof report.advisories !== 'object' || Array.isArray(report.advisories) ||
      !report.metadata?.vulnerabilities) throw Error('Incomplete audit report');
  const entries = Object.values(report.advisories);
  const counts = report.metadata.vulnerabilities;
  for (const level of ['info','low','moderate','high','critical']) {
    if (!Number.isInteger(counts[level]) || counts[level] !== entries.filter(x=>x?.severity===level).length) {
      throw Error('Audit severity counts do not match reported findings');
    }
  }
  if ((entries.length === 0 && status !== 0) || (entries.length > 0 && status !== 1)) {
    throw Error('Audit process did not complete normally');
  }
  if (production && entries.length !== 0) throw Error('Production dependency advisory found');
  const disposition = [];
  for (const advisory of entries) {
    const rule = known[advisory?.github_advisory_id];
    if (!rule || advisory.severity !== 'moderate' || advisory.module_name !== rule.module ||
        !Array.isArray(advisory.findings) || advisory.findings.length === 0 || now > reviewBy) {
      throw Error('Unreviewed or expired dependency advisory');
    }
    for (const finding of advisory.findings) {
      const paths = finding?.paths;
      if (finding.dev !== true || !rule.versions.includes(finding.version) ||
          !Array.isArray(paths) || paths.length === 0 ||
          paths.some(p=>typeof p!=='string' || !(rule.path
            ? rule.path(p)
            : rule.roots.some(r=>p.startsWith(r)) && p.endsWith('>'+rule.module)))) {
        throw Error('Dependency advisory exposure differs from documented scope');
      }
    }
    disposition.push({id: advisory.github_advisory_id, module: rule.module,
      versions: [...new Set(advisory.findings.map(f=>f.version))].sort()});
  }
  return disposition;
}

function audit(production) {
  const result = spawnSync('pnpm', ['audit', ...(production ? ['--prod'] : []), '--json'], {
    encoding: 'utf8', timeout: 120000, maxBuffer: 16*1024*1024,
    shell: process.platform === 'win32'
  });
  if (result.error || result.signal) throw Error('Unable to complete registry audit');
  let report;
  try { report = JSON.parse(result.stdout); }
  catch { throw Error('Registry did not return a valid JSON audit'); }
  return evaluateAudit(report, {production, status: result.status});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    audit(true);
    console.log('Production dependency audit: zero findings');
    const disposed = audit(false);
    console.log(JSON.stringify({temporaryDevOnlyDispositions:disposed,reviewBy:new Date(reviewBy).toISOString()}));
    console.log('Dependency audit gate passed; listed temporary DEV-only findings are NOT fixed.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Dependency audit failed');
    process.exitCode = 1;
  }
}
