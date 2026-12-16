// Execute existing TS suites without replacing any on-disk test/plugin bundle.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..');

function ejecutar(files = ['tests/motor.test.ts']) {
  if (!files.length) throw new Error('Select at least one suite');
  for (const file of files) {
    if (/(^|\/)3d(\/|$)/i.test(file) || !/^tests\/[\w/-]+\.test\.ts$/.test(file) ||
        !fs.realpathSync(path.join(root, file)).startsWith(path.join(root, 'tests') + path.sep))
      throw new Error('Only existing repository TS test suites are allowed: ' + file);
  }
  const contents = files.map(file => `import ${JSON.stringify('./' + file)};`).join('\n') +
    (files.includes('tests/motor.test.ts') ? '' : '\nimport {resumen} from "./tests/runner";resumen();');
  const result = buildSync({ absWorkingDir: root, stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs' });
  const m = new Module(path.join(root, 'tests/memory-cas-suite.cjs'), module); m.paths = module.paths;
  m._compile(result.outputFiles[0].text, m.id);
}
module.exports = { ejecutar };
if (require.main === module) ejecutar(process.argv.length > 2 ? process.argv.slice(2) : undefined);
