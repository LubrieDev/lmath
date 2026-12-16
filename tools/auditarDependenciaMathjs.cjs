// Static inventory plus emitted evidence. Does not write sources or shared main.js.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const ts = require('typescript');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
function walk(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => {
    const f = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(f) : f.endsWith('.ts') ? [f] : [];
  });
}
function audit() {
  const files = [...walk('src'), 'main.ts'].sort(), known = new Set(files);
  const graph = new Map(), direct = [], occurrences = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const deps = [], bindings = new Map();
    const line = n => source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1;
    for (const n of source.statements) {
      if ((!ts.isImportDeclaration(n) && !ts.isExportDeclaration(n)) || !n.moduleSpecifier) continue;
      const module = n.moduleSpecifier.text;
      const typeOnly = !!n.isTypeOnly || !!n.importClause?.isTypeOnly;
      if (module.startsWith('.')) {
        const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), module));
        const resolved = [`${base}.ts`, `${base}/index.ts`].find(x => known.has(x));
        if (resolved) deps.push({ file: resolved, typeOnly });
      }
      if (module !== 'mathjs' && !module.startsWith('mathjs/')) continue;
      const named = n.importClause?.namedBindings;
      const names = named && ts.isNamedImports(named) ? named.elements.map(e => ({
        imported: e.propertyName?.text ?? e.name.text, local: e.name.text,
        typeOnly: typeOnly || !!e.isTypeOnly,
      })) : [];
      for (const e of names) if (!e.typeOnly) bindings.set(e.local, e.imported);
      direct.push({ file, line: line(n), module, typeOnly, names });
    }
    function visit(n) {
      if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
        const e = n.expression;
        if (ts.isIdentifier(e) && bindings.has(e.text))
          occurrences.push({ file, line: line(n), kind: 'imported-call', operation: bindings.get(e.text) });
        else if (ts.isPropertyAccessExpression(e) && ['compile', 'evaluate', 'toTex', 'toString', 'transform', 'traverse', 'map'].includes(e.name.text))
          occurrences.push({ file, line: line(n), kind: 'member-call-needs-type-review', operation: e.name.text });
        if (ts.isIdentifier(e) && e.text === 'require' && n.arguments?.[0] && ts.isStringLiteral(n.arguments[0]) && /^mathjs(?:\/|$)/.test(n.arguments[0].text))
          direct.push({ file, line: line(n), module: n.arguments[0].text, typeOnly: false, names: [] });
      }
      ts.forEachChild(n, visit);
    }
    visit(source); graph.set(file, deps);
  }
  const runtimeDirect = new Set(direct.filter(e => !e.typeOnly && (!e.names.length || e.names.some(n => !n.typeOnly))).map(e => e.file));
  function chain(start) {
    const queue = [[start]], seen = new Set();
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i], f = current.at(-1);
      if (seen.has(f)) continue;
      seen.add(f);
      if (runtimeDirect.has(f)) return [...current, 'mathjs'];
      for (const dep of graph.get(f) ?? []) if (!dep.typeOnly) queue.push([...current, dep.file]);
    }
    return null;
  }
  const facade = fs.readFileSync(path.join(root, 'src/CAS/api.ts'), 'utf8');
  const exports = ['leerEntradaSimbolica', 'leerRacionalConstante', 'compilarRealRapido'].filter(x => facade.includes(x));
  const bundles = exports.map(name => {
    const result = buildSync({ absWorkingDir: root,
      stdin: { contents: `export {${name}} from "./src/CAS/api";`, resolveDir: root, loader: 'ts' },
      bundle: true, write: false, metafile: true, platform: 'node', format: 'cjs', logLevel: 'silent' });
    const output = Object.values(result.metafile.outputs)[0];
    const modules = Object.entries(output.inputs).filter(([f, v]) => v.bytesInOutput > 0 && f.includes('node_modules/mathjs/'));
    return { export: name, bytes: result.outputFiles[0].contents.length,
      mathjsBytes: modules.reduce((n, [, v]) => n + v.bytesInOutput, 0),
      mathjsModules: modules.map(([f]) => f), sha256: crypto.createHash('sha256').update(result.outputFiles[0].contents).digest('hex') };
  });
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const sources = Object.fromEntries([...files, 'package.json', 'package-lock.json', 'tools/auditarDependenciaMathjs.cjs'].map(f => [f, hash(f)]));
  return { dateUTC: new Date().toISOString(), scope: 'Authorized plugin source and selected facade Node bundles; 3D read-only separation, no 3D execution or migration. Static member calls require type review and are not asserted to be MathJS calls.',
    mathjsVersion: lock.packages['node_modules/mathjs'].version,
    sourceCount: files.length, directRuntimeCount: runtimeDirect.size,
    conservativeReachableCount: files.filter(f => chain(f)).length,
    direct, occurrences, graph: Object.fromEntries(graph),
    chains: Object.fromEntries(files.map(f => [f, chain(f)]).filter(([, c]) => c)), bundles, sources };
}
if (require.main === module) {
  const output = path.resolve(root, process.argv[2] ?? 'tmp/cas-migration-20261016/mathjs-audit.json');
  if (!output.startsWith(root + path.sep)) throw new Error('Report must stay in authorized repository');
  const report = audit(); fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output, sourceCount: report.sourceCount, directRuntimeCount: report.directRuntimeCount,
    conservativeReachableCount: report.conservativeReachableCount,
    bundles: report.bundles.map(({ export: name, bytes, mathjsBytes }) => ({ export: name, bytes, mathjsBytes })) }));
}
module.exports = { audit };
