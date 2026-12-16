const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateCapabilities, manifestPath } = require('../tools/check-cas-capabilities.cjs');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, manifestPath), 'utf8'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const one = () => ({ ...manifest, operations: [structuredClone(manifest.operations[0])] });

test('P0: canonical contracts resolve current value exports and existing mathematical tests', () => {
  assert.deepEqual(validateCapabilities(manifest), []);
});

test('P0: every contract needs domain, guarantees, limitations and three acceptance categories', () => {
  for (const field of ['domain', 'exactness', 'conditions', 'completeness', 'unsupported']) {
    const m = one(); delete m.operations[0][field];
    assert.ok(validateCapabilities(m).some(e => e.includes(field)), field);
  }
  for (const category of ['success', 'boundary', 'rejection']) {
    const m = one(); delete m.operations[0].acceptance[category];
    assert.ok(validateCapabilities(m).some(e => e.includes(`acceptance.${category}`)), category);
  }
});

test('P0: duplicate identities and misspelt public APIs fail rather than inflate coverage', () => {
  const duplicate = one(); duplicate.operations.push(structuredClone(duplicate.operations[0]));
  assert.ok(validateCapabilities(duplicate).some(e => e.includes('duplicate capability')));
  for (const symbol of ['doesNotExist', 'Expresion']) {
    const m = one(); m.operations[0].apis = [symbol];
    assert.ok(validateCapabilities(m).some(e => e.includes('not a callable value export')), symbol);
  }
});

test('P0: evidence must point to existing test declarations, not an arbitrary file', () => {
  for (const replacement of ['tests/missing.test.ts', 'tests/runner.ts', '../outside.test.ts', 'tmp/evidence.test.ts']) {
    const m = one(); m.operations[0].acceptance.tests = [replacement];
    assert.ok(validateCapabilities(m).length, replacement);
  }
  const file = manifest.operations[0].acceptance.tests[0];
  assert.ok(validateCapabilities(one(), p => p === file ? '// no test cases\n' : read(p))
    .some(e => e.includes('no test declarations')));
  const m = one();
  assert.ok(validateCapabilities(m, p => p === file ? 'test("unrelated", () => {});' : read(p))
    .some(e => e.includes('do not reference any declared API')));
});

test('P0: invalid facade/module and related-capability references fail', () => {
  const m = one(); m.operations[0].facade = 'unknown';
  assert.ok(validateCapabilities(m).some(e => e.includes('invalid facade')));
  m.operations[0].facade = 'module'; m.operations[0].module = 'src/../tmp/pretend.ts';
  assert.ok(validateCapabilities(m).some(e => e.includes('invalid facade')));
  const n = one(); n.operations[0].relatedCapabilities = ['invented-capability'];
  assert.ok(validateCapabilities(n).some(e => e.includes('invalid related capability')));
});

test('P0: named re-export aliases resolve but type-only aliases cannot satisfy APIs', () => {
  const m = one(); m.operations[0].apis = ['publicOperation'];
  delete m.operations[0].relatedCapabilities;
  const virtual = (typeOnly = false) => file => file === 'src/CAS/api.ts'
    ? `export { ${typeOnly ? 'type ' : ''}operation as publicOperation } from './p0-fixture';`
    : file === 'src/CAS/p0-fixture.ts' ? 'export function operation() { return 1; }'
      : file === m.operations[0].acceptance.tests[0] ? 'test("fixture", () => publicOperation());' : read(file);
  assert.deepEqual(validateCapabilities(m, virtual()), []);
  assert.ok(validateCapabilities(m, virtual(true)).some(e => e.includes('not a callable value export')));
});

test('P0: validation is read-only and does not load plugin, MathJS or mathematical test modules', () => {
  const before = JSON.stringify(manifest), loaded = new Set(Object.keys(require.cache)), reads = [];
  assert.deepEqual(validateCapabilities(manifest, file => { reads.push(file); return read(file); }), []);
  assert.equal(JSON.stringify(manifest), before);
  assert.deepEqual(Object.keys(require.cache).filter(file => !loaded.has(file)), []);
  assert.ok(reads.every(file => /^(src|tests|docs)\//.test(file)));
  assert.ok(!reads.some(file => /(?:^|\/)main\.js$|node_modules|^tmp\//.test(file)));
});

test('P0: the existing inventory consumer derives optional module imports without running an audit', () => {
  const { moduleFacadeSource } = require('../tools/auditarExpansionCAS.cjs');
  const ts = require('typescript'), code = moduleFacadeSource(manifest);
  const modules = manifest.operations.filter(c => c.facade === 'module');
  assert.ok(modules.length > 0);
  for (const entry of modules) assert.ok(code.imports.includes(entry.module));
  assert.equal(ts.createSourceFile('facades.ts', `${code.imports}\nconst facades=${code.lookup};`,
    ts.ScriptTarget.Latest, true).parseDiagnostics.length, 0);
  assert.deepEqual(moduleFacadeSource({ operations: [] }), { imports: '', lookup: '{}' });
});
