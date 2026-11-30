// gaulatti/bleecker#550: the Bleecker exports Thompson has knowingly not ported yet.
// Strict parity accepts exactly the listed gaps: an unlisted gap fails, and so does a
// listed gap that has been closed, so the list can only shrink when ports land.

/** `./core/index` and `./core` name the same module. */
export function normalizeModulePath(modulePath) {
  return modulePath.replace(/\/index$/, '');
}

/** Checks the file's shape; every entry needs a reason. */
export function validatePending(pending) {
  const problems = [];
  if (!pending || typeof pending !== 'object') return ['pending list is not an object'];
  const modules = pending.modules ?? {};
  const symbols = pending.symbols ?? {};
  if (typeof modules !== 'object' || Array.isArray(modules)) problems.push('modules must be an object');
  if (typeof symbols !== 'object' || Array.isArray(symbols)) problems.push('symbols must be an object');
  if (problems.length) return problems;
  for (const [modulePath, reason] of Object.entries(modules)) {
    if (typeof reason !== 'string' || !reason.trim()) problems.push(`${modulePath}: a reason is required`);
  }
  for (const [modulePath, entry] of Object.entries(symbols)) {
    if (!entry || !Array.isArray(entry.symbols) || !entry.symbols.length) {
      problems.push(`${modulePath}: symbols must be a non-empty list`);
    } else if (typeof entry.reason !== 'string' || !entry.reason.trim()) {
      problems.push(`${modulePath}: a reason is required`);
    }
  }
  return problems;
}

/**
 * Splits the parity gaps into accepted (listed) and unexpected (unlisted), and reports
 * listed gaps that no longer exist.
 */
export function applyPending({ missingModules, symbolMismatches }, pending) {
  const listedModules = pending.modules ?? {};
  const listedSymbols = pending.symbols ?? {};

  const unexpectedModules = missingModules.filter((modulePath) => !(modulePath in listedModules));
  const unexpectedSymbols = [];
  for (const mismatch of symbolMismatches) {
    const allowed = new Set(listedSymbols[mismatch.modulePath]?.symbols ?? []);
    const missing = mismatch.missing.filter((symbol) => !allowed.has(symbol));
    if (missing.length) unexpectedSymbols.push({ ...mismatch, missing });
  }

  const missingSet = new Set(missingModules);
  const stale = Object.keys(listedModules)
    .filter((modulePath) => !missingSet.has(modulePath))
    .map((modulePath) => `${modulePath} (module now ported)`);
  const missingByModule = new Map(symbolMismatches.map((mismatch) => [mismatch.modulePath, new Set(mismatch.missing)]));
  for (const [modulePath, entry] of Object.entries(listedSymbols)) {
    const stillMissing = missingByModule.get(modulePath) ?? new Set();
    for (const symbol of entry.symbols ?? []) {
      if (!stillMissing.has(symbol)) stale.push(`${modulePath}#${symbol} (symbol now ported)`);
    }
  }

  return { unexpectedModules, unexpectedSymbols, stale };
}
