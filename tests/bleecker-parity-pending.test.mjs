import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { applyPending, normalizeModulePath, validatePending } from '../scripts/bleecker-parity-pending.mjs';

const pending = {
  modules: { 'components/meter': 'port pending' },
  symbols: { 'components/drawer': { symbols: ['DrawerSheetProps'], reason: 'port pending' } },
};

test('normalizeModulePath treats ./x/index as ./x', () => {
  assert.equal(normalizeModulePath('core/index'), 'core');
  assert.equal(normalizeModulePath('tokens/index'), 'tokens');
  assert.equal(normalizeModulePath('components/indexed-list'), 'components/indexed-list');
});

test('listed gaps are accepted and nothing is stale', () => {
  const result = applyPending(
    {
      missingModules: ['components/meter'],
      symbolMismatches: [{ modulePath: 'components/drawer', missing: ['DrawerSheetProps'], extra: [] }],
    },
    pending
  );
  assert.deepEqual(result, { unexpectedModules: [], unexpectedSymbols: [], stale: [] });
});

test('an unlisted module or symbol is reported', () => {
  const result = applyPending(
    {
      missingModules: ['components/meter', 'components/fader'],
      symbolMismatches: [
        { modulePath: 'components/drawer', missing: ['DrawerSheetProps', 'DrawerDetailProps'], extra: ['Native'] },
        { modulePath: 'components/button', missing: ['ButtonTone'], extra: [] },
      ],
    },
    pending
  );
  assert.deepEqual(result.unexpectedModules, ['components/fader']);
  assert.deepEqual(result.unexpectedSymbols, [
    { modulePath: 'components/drawer', missing: ['DrawerDetailProps'], extra: ['Native'] },
    { modulePath: 'components/button', missing: ['ButtonTone'], extra: [] },
  ]);
  assert.deepEqual(result.stale, []);
});

test('a listed gap that was closed is stale', () => {
  const result = applyPending({ missingModules: [], symbolMismatches: [] }, pending);
  assert.deepEqual(result.stale, [
    'components/meter (module now ported)',
    'components/drawer#DrawerSheetProps (symbol now ported)',
  ]);
});

test('an empty pending list accepts nothing', () => {
  const result = applyPending({ missingModules: ['components/meter'], symbolMismatches: [] }, {});
  assert.deepEqual(result.unexpectedModules, ['components/meter']);
});

test('validatePending requires reasons and well-formed entries', () => {
  assert.deepEqual(validatePending(pending), []);
  assert.deepEqual(validatePending(null), ['pending list is not an object']);
  assert.deepEqual(validatePending({ modules: [], symbols: [] }), [
    'modules must be an object',
    'symbols must be an object',
  ]);
  assert.deepEqual(
    validatePending({
      modules: { a: '', b: 3 },
      symbols: { c: { symbols: [], reason: 'x' }, d: { symbols: ['S'], reason: ' ' }, e: null },
    }),
    [
      'a: a reason is required',
      'b: a reason is required',
      'c: symbols must be a non-empty list',
      'd: a reason is required',
      'e: symbols must be a non-empty list',
    ]
  );
});

test('the committed pending list is valid', () => {
  const committed = JSON.parse(
    fs.readFileSync(new URL('../contracts/bleecker-parity-pending.json', import.meta.url), 'utf8')
  );
  assert.deepEqual(validatePending(committed), []);
});
