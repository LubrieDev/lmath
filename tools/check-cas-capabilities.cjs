// P0 contract gate: read source syntax, never load mathematical implementations,
// bundle code, execute mathematical tests or write reports.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const manifestPath = 'tests/referencia/cas-capabilities-v1.json';
const categories = ['success', 'boundary', 'rejection'];
const nonempty = x => typeof x === 'string' && x.trim().length > 0;
const inside = (file, prefix) => nonempty(file) && file.startsWith(prefix) &&
  !file.includes('\\') && !file.split('/').some(x => x === '..' || x === '.' || !x);

function validateCapabilities(manifest, read = file => fs.readFileSync(path.join(root, file), 'utf8')) {
  const errors = [], sources = new Map(), exported = new Map();
  const fail = (id, message) => errors.push(`${id}: ${message}`);
  function source(file) {
    if (!sources.has(file)) {
      const parsed = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
      if (parsed.parseDiagnostics.length) throw new Error(`invalid source syntax: ${file}`);
      sources.set(file, parsed);
    }
    return sources.get(file);
  }
  // Resolve named value re-exports to their declarations. A type-only facade
  // declaration or a misspelt name must not count as a callable public API.
  function callable(file, name, seen = new Set()) {
    const key = `${file}:${name}`;
    if (exported.has(key)) return exported.get(key);
    if (seen.has(key)) return false;
    const next = new Set(seen).add(key), parsed = source(file);
    for (const node of parsed.statements) {
      if (node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name?.text === name)
          return true;
        if (ts.isVariableStatement(node)) {
          for (const d of node.declarationList.declarations) {
            if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer &&
                (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) return true;
          }
        }
      }
      if (!ts.isExportDeclaration(node) || node.isTypeOnly || !node.moduleSpecifier ||
          !ts.isStringLiteral(node.moduleSpecifier) || !node.moduleSpecifier.text.startsWith('.')) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), node.moduleSpecifier.text)) + '.ts';
      if (!inside(target, 'src/')) continue;
      if (!node.exportClause) {
        if (callable(target, name, next)) return true;
      } else if (ts.isNamedExports(node.exportClause)) {
        const binding = node.exportClause.elements.find(e => !e.isTypeOnly && e.name.text === name);
        if (binding && callable(target, binding.propertyName?.text ?? binding.name.text, next)) return true;
      }
    }
    exported.set(key, false);
    return false;
  }
  if (!manifest || manifest.schema !== 1 || manifest.specification?.version !== 1 ||
      !Array.isArray(manifest.operations) || !manifest.operations.length) {
    return ['manifest: expected schema 1, P0 specification version 1 and nonempty operations'];
  }
  if (!nonempty(manifest.scope) || !nonempty(manifest.version)) fail('manifest', 'missing scope/version');
  if (!inside(manifest.specification.guide, 'docs/development/')) fail('manifest', 'invalid specification guide');
  else { try { read(manifest.specification.guide); } catch { fail('manifest', 'missing specification guide'); } }
  const ids = new Set();
  for (const op of manifest.operations) {
    if (!op || !nonempty(op.id)) { fail('operation', 'missing id'); continue; }
    if (ids.has(op.id)) fail(op.id, 'duplicate capability id');
    ids.add(op.id);
  }
  for (const op of manifest.operations) {
    if (!op || !nonempty(op.id)) continue;
    for (const field of ['adoption', 'exactness', 'completeness', 'conditions', 'domain'])
      if (!nonempty(op[field])) fail(op.id, `missing ${field}`);
    if (!Array.isArray(op.unsupported) || !op.unsupported.length || !op.unsupported.every(nonempty))
      fail(op.id, 'unsupported must explicitly describe limitations');
    const apiFile = op.facade === 'core' ? 'src/CAS/api.ts' : op.facade === 'legacy' ? 'src/CAS/api-legado.ts' :
      op.facade === 'module' && inside(op.module, 'src/') && op.module.endsWith('.ts') ? op.module : null;
    if (!apiFile) fail(op.id, 'invalid facade/module');
    if (!Array.isArray(op.apis) || !op.apis.length || !op.apis.every(nonempty)) fail(op.id, 'missing apis');
    else {
      if (new Set(op.apis).size !== op.apis.length) fail(op.id, 'duplicate API');
      if (apiFile) for (const name of op.apis) {
        try { if (!callable(apiFile, name)) fail(op.id, `API is not a callable value export: ${name}`); }
        catch (e) { fail(op.id, `cannot inspect API ${name}: ${e.message}`); }
      }
    }
    for (const category of categories)
      if (!nonempty(op.acceptance?.[category])) fail(op.id, `missing acceptance.${category}`);
    const tests = op.acceptance?.tests;
    if (!Array.isArray(tests) || !tests.length || !tests.every(nonempty)) { fail(op.id, 'missing acceptance.tests'); continue; }
    if (new Set(tests).size !== tests.length) fail(op.id, 'duplicate test binding');
    const identifiers = new Set();
    for (const file of tests) {
      if (!inside(file, 'tests/') || !/\.test\.(?:ts|cjs)$/.test(file)) {
        fail(op.id, `invalid test path: ${file}`); continue;
      }
      try {
        let cases = 0;
        function visit(n) {
          if (ts.isIdentifier(n)) identifiers.add(n.text);
          if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'test' &&
              n.arguments.length >= 2) cases++;
          ts.forEachChild(n, visit);
        }
        visit(source(file));
        if (!cases) fail(op.id, `no test declarations: ${file}`);
      } catch (e) { fail(op.id, `cannot inspect test ${file}: ${e.message}`); }
    }
    if (Array.isArray(op.apis) && !op.apis.some(name => identifiers.has(name)))
      fail(op.id, 'test bindings do not reference any declared API');
    if (op.relatedCapabilities !== undefined) {
      if (!Array.isArray(op.relatedCapabilities)) fail(op.id, 'invalid relatedCapabilities');
      else for (const id of op.relatedCapabilities)
        if (id === op.id || !ids.has(id)) fail(op.id, `invalid related capability: ${id}`);
    }
  }
  return errors;
}

module.exports = { validateCapabilities, manifestPath };
if (require.main === module) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, manifestPath), 'utf8'));
  const errors = validateCapabilities(manifest);
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log(`P0: ${manifest.operations.length} capability contracts and their source/test bindings checked statically; mathematical tests NOT executed.`);
}
