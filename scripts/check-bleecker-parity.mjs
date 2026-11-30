import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';
import { fileURLToPath } from 'node:url';
import { applyPending, normalizeModulePath, validatePending } from './bleecker-parity-pending.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const siblingBleeckerRoot = path.resolve(root, '../bleecker');
const installedBleeckerRoot = path.resolve(root, 'node_modules/@gaulatti/bleecker');
const usesSibling = fs.existsSync(path.join(siblingBleeckerRoot, 'src/index.ts'));
const bleeckerRoot = usesSibling ? siblingBleeckerRoot : installedBleeckerRoot;
const bleeckerSourceDirectory = usesSibling ? 'src' : 'dist';
const bleeckerIndexPath = path.join(
  bleeckerRoot,
  bleeckerSourceDirectory,
  usesSibling ? 'index.ts' : 'index.d.ts'
);

if (!fs.existsSync(bleeckerIndexPath)) {
  throw new Error(
    'Bleecker parity requires either an adjacent Bleecker checkout or the pinned registry package'
  );
}

const bleeckerIndex = fs.readFileSync(bleeckerIndexPath, 'utf8');

const exclusions = new Set(['core', 'tokens', 'utils/cn', 'utils/hooks', 'theme/theme-script']);
const publicModules = [...bleeckerIndex.matchAll(/from '\.\/([^']+)'/g)]
  .map((match) => match[1])
  .filter((value) => !exclusions.has(normalizeModulePath(value)));

const pendingPath = path.join(root, 'contracts/bleecker-parity-pending.json');
const pending = JSON.parse(fs.readFileSync(pendingPath, 'utf8'));
const pendingProblems = validatePending(pending);
if (pendingProblems.length) {
  for (const problem of pendingProblems) console.error(`[check-bleecker-parity] ${pendingPath}: ${problem}`);
  process.exit(1);
}

function sourceFor(repositoryRoot, sourceDirectory, modulePath) {
  return ['tsx', 'ts', 'd.ts']
    .map((extension) => path.join(repositoryRoot, sourceDirectory, `${modulePath}.${extension}`))
    .find((candidate) => fs.existsSync(candidate));
}

function publicSymbols(sourcePath) {
  if (!sourcePath) return new Set();
  const source = ts.createSourceFile(
    sourcePath,
    fs.readFileSync(sourcePath, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
  const symbols = new Set();

  for (const statement of source.statements) {
    const exported = statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
    if (exported && statement.name?.text) symbols.add(statement.name.text);
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) symbols.add(element.name.text);
    }
  }
  return symbols;
}

const missingModules = [];
const symbolMismatches = [];

for (const modulePath of publicModules) {
  const bleeckerSource = sourceFor(bleeckerRoot, bleeckerSourceDirectory, modulePath);
  const thompsonSource = sourceFor(root, 'src', modulePath);
  if (!thompsonSource) {
    missingModules.push(modulePath);
    continue;
  }

  const bleeckerSymbols = publicSymbols(bleeckerSource);
  const thompsonSymbols = publicSymbols(thompsonSource);
  const missing = [...bleeckerSymbols].filter((symbol) => !thompsonSymbols.has(symbol));
  const extra = [...thompsonSymbols].filter((symbol) => !bleeckerSymbols.has(symbol));
  if (missing.length) symbolMismatches.push({ modulePath, missing, extra });
}

const pathCoverage = publicModules.length - missingModules.length;
const symbolCoverage = publicModules.length - missingModules.length - symbolMismatches.length;
console.log(`[check-bleecker-parity] Paths: ${pathCoverage}/${publicModules.length}. Public symbol sets: ${symbolCoverage}/${publicModules.length}.`);
console.log(
  `[check-bleecker-parity] Contract source: ${usesSibling ? 'adjacent checkout' : 'pinned registry package'}.`
);

if (missingModules.length) console.log(`[check-bleecker-parity] Missing modules: ${missingModules.join(', ')}`);
for (const mismatch of symbolMismatches) {
  console.log(
    `[check-bleecker-parity] ${mismatch.modulePath}: missing [${mismatch.missing.join(', ')}]` +
    `${mismatch.extra.length ? `; native additions [${mismatch.extra.join(', ')}]` : ''}`
  );
}

const { unexpectedModules, unexpectedSymbols, stale } = applyPending({ missingModules, symbolMismatches }, pending);
console.log(
  `[check-bleecker-parity] Listed as pending in contracts/bleecker-parity-pending.json: ` +
  `${missingModules.length - unexpectedModules.length} modules, ` +
  `${symbolMismatches.length - unexpectedSymbols.length} symbol sets.`
);
if (unexpectedModules.length) console.log(`[check-bleecker-parity] Unlisted missing modules: ${unexpectedModules.join(', ')}`);
for (const mismatch of unexpectedSymbols) {
  console.log(`[check-bleecker-parity] Unlisted ${mismatch.modulePath}: missing [${mismatch.missing.join(', ')}]`);
}
if (stale.length) console.log(`[check-bleecker-parity] Stale pending entries, remove them: ${stale.join(', ')}`);

if (process.argv.includes('--strict') && (unexpectedModules.length || unexpectedSymbols.length || stale.length)) {
  process.exitCode = 1;
}
if (pathCoverage < 30) {
  console.error('[check-bleecker-parity] Coverage regressed below the established native baseline.');
  process.exitCode = 1;
}
