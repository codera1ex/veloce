import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, '..');

type WorkspaceUnit = {
  name: string;
  dir: string;
  allowedWorkspaceImports: ReadonlyArray<string>;
  allowedServerSubpath?: string;
};

/**
 * Authoritative import boundary matrix from SYSTEM_ARCHITECTURE.md Section 3.
 */
const BOUNDARY_MATRIX: ReadonlyArray<WorkspaceUnit> = [
  { name: 'apps/marketing-web', dir: 'apps/marketing-web', allowedWorkspaceImports: ['@gym-erp/contracts', '@gym-erp/validation', '@gym-erp/config'] },
  { name: 'apps/admin-web', dir: 'apps/admin-web', allowedWorkspaceImports: ['@gym-erp/contracts', '@gym-erp/validation', '@gym-erp/config'] },
  { name: 'apps/gym-web', dir: 'apps/gym-web', allowedWorkspaceImports: ['@gym-erp/contracts', '@gym-erp/validation', '@gym-erp/config'] },
  { name: 'apps/member-mobile', dir: 'apps/member-mobile', allowedWorkspaceImports: ['@gym-erp/contracts', '@gym-erp/validation', '@gym-erp/config'] },
  { name: 'apps/admin-api', dir: 'apps/admin-api', allowedWorkspaceImports: ['@gym-erp/server', '@gym-erp/database', '@gym-erp/config'], allowedServerSubpath: '@gym-erp/server/platform' },
  { name: 'apps/api', dir: 'apps/api', allowedWorkspaceImports: ['@gym-erp/server', '@gym-erp/database', '@gym-erp/config'], allowedServerSubpath: '@gym-erp/server/gym' },
  { name: 'apps/worker', dir: 'apps/worker', allowedWorkspaceImports: ['@gym-erp/server', '@gym-erp/database', '@gym-erp/config'], allowedServerSubpath: '@gym-erp/server/worker' },
  { name: 'apps/migration-tool', dir: 'apps/migration-tool', allowedWorkspaceImports: ['@gym-erp/database'] },
  { name: 'packages/server', dir: 'packages/server', allowedWorkspaceImports: ['@gym-erp/contracts', '@gym-erp/validation'] },
  { name: 'packages/database', dir: 'packages/database', allowedWorkspaceImports: [] },
  { name: 'packages/contracts', dir: 'packages/contracts', allowedWorkspaceImports: [] },
  { name: 'packages/validation', dir: 'packages/validation', allowedWorkspaceImports: ['@gym-erp/contracts'] },
  { name: 'packages/config', dir: 'packages/config', allowedWorkspaceImports: [] },
  { name: 'packages/testing', dir: 'packages/testing', allowedWorkspaceImports: ['@gym-erp/contracts', '@gym-erp/validation'] }
];

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs']);


export interface BoundaryViolation {
  unit: string;
  file: string;
  specifier: string;
  reason: string;
}

function collectSourceFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'out' || (entry.name === 'fixtures' && dirPath === path.join(WORKSPACE_ROOT,'packages/testing'))) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

export function extractSpecifiers(content: string): string[] {
  const specs: string[] = [];
  const source=ts.createSourceFile('input.tsx',content,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  function record(node?: ts.Node) {
    specs.push(node && ts.isStringLiteralLike(node) ? node.text : '#computed');
  }
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if(node.moduleSpecifier) record(node.moduleSpecifier);
    } else if (ts.isExternalModuleReference(node)) record(node.expression);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) record(node.argument.literal);
    else if (ts.isCallExpression(node) && (node.expression.kind===ts.SyntaxKind.ImportKeyword ||
      ['require','require.resolve','module.require'].includes(node.expression.getText(source)))) record(node.arguments[0]);
    ts.forEachChild(node,visit);
  }
  visit(source);
  for(const ref of [...source.referencedFiles,...source.typeReferenceDirectives]) specs.push(ref.fileName);
  return specs;
}

function privateClientReference(content: string, filePath: string): boolean {
  const source=ts.createSourceFile(filePath,content,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let forbidden=false;
  function isDirectAccess(node: ts.Node | undefined, base: ts.Node, name?: string): node is ts.PropertyAccessExpression {
    return !!node && ts.isPropertyAccessExpression(node) && node.expression===base && !node.questionDotToken &&
      (name===undefined || node.name.text===name);
  }
  function visit(node: ts.Node) {
    if(ts.isIdentifier(node)){
      if(node.text==='process'){
        const first=node.parent;
        const second=first?.parent;
        const allowedEnv=isDirectAccess(first,node,'env') && isDirectAccess(second,first) &&
          ['NEXT_PUBLIC_GYM_ORIGIN','NEXT_OUTPUT_STANDALONE','NODE_ENV'].includes(second.name.text) &&
          (second.name.text!=='NEXT_OUTPUT_STANDALONE' || path.basename(filePath)==='next.config.ts');
        const allowedCwd=path.basename(filePath)==='next.config.ts' &&
          isDirectAccess(first,node,'cwd') && !!second && ts.isCallExpression(second) &&
          !second.questionDotToken && second.expression===first && second.arguments.length===0;
        if(!allowedEnv && !allowedCwd) forbidden=true;
      } else if(['require','module','createRequire','eval','Function','global','globalThis'].includes(node.text)) {
        // Client boundary is deliberately static: reject CJS, global aliases and
        // code evaluation rather than attempting to resolve arbitrary computed names.
        forbidden=true;
      }
    }
    ts.forEachChild(node,visit);
  }
  visit(source);
  return forbidden;
}

export function validateSourceFile(
  unit: WorkspaceUnit,
  filePath: string,
  content: string
): BoundaryViolation[] {
  const violations: BoundaryViolation[] = [];
  const specifiers = extractSpecifiers(content);
  const unitAbsDir = path.resolve(WORKSPACE_ROOT, unit.dir);

  const client = !unit.allowedServerSubpath && !['packages/database','packages/server','apps/migration-tool'].includes(unit.name);
  if (client && privateClientReference(content,filePath))
    violations.push({unit:unit.name,file:filePath,specifier:'env',reason:'Private configuration reference'});
  for (const spec of specifiers) {
    if (!spec.startsWith('.') && !spec.startsWith('@gym-erp/') &&
        (spec.startsWith('#') || path.isAbsolute(spec) || spec.startsWith('@/') ||
          (client && !/^(?:react|react-dom|next|zod|@tailwindcss\/postcss|lucide-react|recharts|framer-motion)(?:\/|$)/.test(spec)))) {
      violations.push({unit:unit.name,file:filePath,specifier:spec,reason:'Unknown alias or server-only dependency'});
      continue;
    }
    if (spec.startsWith('@gym-erp/')) {
      const parts = spec.split('/');
      const basePkg = `${parts[0]}/${parts[1]}`;

      if (!unit.allowedWorkspaceImports.includes(basePkg)) {
        violations.push({
          unit: unit.name,
          file: filePath,
          specifier: spec,
          reason: `Forbidden workspace import "${spec}" for ${unit.name}`
        });
        continue;
      }

      if (basePkg === '@gym-erp/server') {
        if (spec !== unit.allowedServerSubpath) {
          violations.push({
            unit: unit.name,
            file: filePath,
            specifier: spec,
            reason: `Only "${unit.allowedServerSubpath}" is allowed for ${unit.name}; got "${spec}"`
          });
        }
      } else if (parts.length > 2) {
        violations.push({
          unit: unit.name,
          file: filePath,
          specifier: spec,
          reason: `Deep package subpath import "${spec}" is forbidden`
        });
      }
    } else if (spec.startsWith('.')) {
      const resolved = path.resolve(path.dirname(filePath), spec);
      if (!resolved.startsWith(unitAbsDir + path.sep) && resolved !== unitAbsDir) {
        violations.push({
          unit: unit.name,
          file: filePath,
          specifier: spec,
          reason: `Relative import "${spec}" escapes ${unit.name} boundary`
        });
      }
    }
  }

  return violations;
}

export function runWorkspaceBoundaryCheck(): BoundaryViolation[] {
  const violations: BoundaryViolation[] = [];

  for (const unit of BOUNDARY_MATRIX) {
    const unitDir = path.join(WORKSPACE_ROOT, unit.dir);
    const pkgJsonPath = path.join(unitDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) throw new Error('Missing project '+unit.name);
    const config=ts.readConfigFile(path.join(unitDir,'tsconfig.json'),ts.sys.readFile);
    const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,unitDir);
    if (parsed.options.paths || parsed.options.baseUrl) throw new Error('Unreviewed alias in '+unit.name);
    {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const raw=JSON.parse(fs.readFileSync(pkgJsonPath,'utf8'));
      if (raw.imports || raw.name!=='@gym-erp/'+path.basename(unitDir)) throw new Error('Invalid package boundary '+unit.name);
      const allDeps = { ...raw.optionalDependencies,...raw.peerDependencies,...pkg.dependencies, ...pkg.devDependencies };
      for (const dep of Object.keys(allDeps)) {
        if ((dep.startsWith('@gym-erp/') && (!unit.allowedWorkspaceImports.includes(dep) || allDeps[dep]!=='workspace:*')) ||
            /^(file|link|npm):/.test(allDeps[dep]) || (!unit.allowedServerSubpath && !['packages/server','packages/database'].includes(unit.name) && /^(pg|drizzle-|@nestjs\/)/.test(dep))) {
          violations.push({
            unit: unit.name,
            file: pkgJsonPath,
            specifier: dep,
            reason: `Disallowed workspace dependency "${dep}" in package.json`
          });
        }
      }
    }

    const files = collectSourceFiles(unitDir);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      violations.push(...validateSourceFile(unit, file, content));
    }
  }

  return violations;
}

function runFailingFixtureSelfTest(): void {
  const fixturesDir = path.join(WORKSPACE_ROOT, 'packages/testing/fixtures/invalid-boundaries');
  const checks: Array<{ file: string; unit: WorkspaceUnit }> = [
    { file: 'web-imports-database.ts', unit: BOUNDARY_MATRIX[2]! },
    { file: 'mobile-deep-import-server.ts', unit: BOUNDARY_MATRIX[3]! },
    { file: 'api-imports-platform.ts', unit: BOUNDARY_MATRIX[5]! },
    { file: 'validation-imports-database.ts', unit: BOUNDARY_MATRIX[11]! }
  ];

  for (const [i,code] of [
    [0,"export * from 'pg'"],[1,"import('drizzle-orm')"],[2,"import(name)"],
    [3,"require('@/server')"],[10,"type X = import('@gym-erp/database').X"],
    [11,"import 'pg'"],[12,"export const x=process.env.DATABASE_URL"],
    [5,"import '@gym-erp/server/worker'"],[4,"export * from '../../api/src/main'"],
    [2,"export const x=process['env']['DATABASE_URL']"],
    [2,"export const x=process.env?.DATABASE_URL"],
    [2,"const {env}=process; export const secret=env.DATABASE_URL"],
    [2,"module['require']('pg')"],
    [2,"const p=process; export const x=p.env.DATABASE_URL"],
    [2,"export const x=process.env.NEXT_PUBLIC_GYM_ORIGIN_EXTRA"],
    [2,"globalThis['process']['env']['DATABASE_URL']"]
  ] as const) {
    const unit=BOUNDARY_MATRIX[i]!;
    if (!validateSourceFile(unit,path.resolve(unit.dir,'fixture.ts'),code).length) throw new Error('Missed negative case '+i);
  }
  const clientUnit=BOUNDARY_MATRIX[0]!;
  for(const [file,code] of [
    ['src/app/page.tsx','export const href=process.env.NEXT_PUBLIC_GYM_ORIGIN'],
    ['next.config.ts','export const root=process.cwd(); export const standalone=process.env.NEXT_OUTPUT_STANDALONE']
  ] as const){
    if(validateSourceFile(clientUnit,path.resolve(clientUnit.dir,file),code).length) throw Error('Approved configuration reference blocked: '+file);
  }
  for (const check of checks) {
    const full = path.join(fixturesDir, check.file);
    const content = fs.readFileSync(full, 'utf8');
    const found = validateSourceFile(check.unit, full, content);
    if (found.length === 0) {
      throw new Error(`Expected failing boundary fixture "${check.file}" to be rejected, but 0 violations were found!`);
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) {
  runFailingFixtureSelfTest();
  const violations = runWorkspaceBoundaryCheck();
  if (violations.length > 0) {
    console.error('Boundary violations detected:');
    for (const v of violations) {
      console.error(`- [${v.unit}] ${v.file}: ${v.reason}`);
    }
    process.exit(1);
  }
  console.log('Boundary check passed: 0 workspace violations, 20/20 failing fixtures rejected; 2/2 approved configuration fixtures accepted.');
}
