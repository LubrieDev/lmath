const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Independent repositories exercise the public gate without altering project metadata.
function fixture(t) {
  const base = path.resolve(__dirname, '../tmp/docs-gate-tests');
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'fixture-'));
  t.after(() => {
    const target = path.resolve(dir);
    assert.equal(path.dirname(target), base);
    assert.ok(path.basename(target).startsWith('fixture-'));
    fs.rmSync(target, { recursive: true, force: true });
  });
  const write = (file, content) => {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content));
  };
  write('README.md', '# Project\n[Contribute](CONTRIBUTING.md)\n[Docs](docs/README.md)\n[Releases](releases/README.md)\n');
  write('CONTRIBUTING.md', '# Contributing\n');
  write('docs/README.md', '# Documentation\n[Guide](guide.md#setup)\n');
  write('docs/guide.md', '# Guide\n## Setup\n```sh\nnpm run test:docs\n```\n');
  write('releases/README.md', '# Releases\n[Current](release-1.0.0.md)\n');
  write('releases/release-1.0.0.md', '# Release 1.0.0\n');
  write('package.json', { version: '1.0.0', scripts: { 'test:docs': 'node tools/check-docs.cjs' } });
  write('package-lock.json', { version: '1.0.0', packages: { '': { version: '1.0.0' } } });
  write('manifest.json', { version: '1.0.0', minAppVersion: '1.13.0' });
  write('versions.json', { '1.0.0': '1.13.0' });
  write('tools/check-docs.cjs', fs.readFileSync(path.join(__dirname, '../tools/check-docs.cjs'), 'utf8'));
  const run = () => {
    const result = spawnSync(process.execPath, [path.join(dir, 'tools/check-docs.cjs')], { cwd: dir, encoding: 'utf8' });
    assert.ifError(result.error);
    return { status: result.status, output: result.stdout + result.stderr };
  };
  return { write, run };
}

test('documentation gate accepts navigable pages, existing commands and aligned metadata', t => {
  const { run } = fixture(t);
  const result = run();
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /navigation, npm scripts/);
});

test('an orphan cycle cannot satisfy navigation', t => {
  const { write, run } = fixture(t);
  write('docs/a.md', '# A\n[B](b.md)\n');
  write('docs/b.md', '# B\n[A](a.md)\n');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.output, /a\.md: unreachable/);
  assert.match(result.output, /b\.md: unreachable/);
});

test('linking a new page from the index makes it reachable', t => {
  const { write, run } = fixture(t);
  write('docs/new.md', '# New guide\n');
  write('docs/README.md', '# Documentation\n[Guide](guide.md#setup)\n[New](new.md)\n');
  const result = run();
  assert.equal(result.status, 0, result.output);
});

test('unknown npm commands in fenced examples fail the gate', t => {
  const { write, run } = fixture(t);
  write('docs/guide.md', '# Guide\n## Setup\n```sh\nnpm run missing:script\n```\n');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.output, /unknown npm script: missing:script/);
});

test('missing heading targets fail while duplicate headings have numbered anchors', t => {
  const { write, run } = fixture(t);
  write('docs/guide.md', '# Guide\n## Setup\n## Setup\n');
  write('docs/README.md', '# Documentation\n[Guide](guide.md#setup-1)\n');
  assert.equal(run().status, 0);
  write('docs/README.md', '# Documentation\n[Guide](guide.md#absent)\n');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.output, /missing heading/);
});

test('an explicit anchor inside a collapsible section is a valid target', t => {
  const { write, run } = fixture(t);
  write('docs/guide.md', '# Guide\n<details>\n<summary><a id="folded"></a><b>Folded</b></summary>\n\nBody\n\n</details>\n');
  write('docs/README.md', '# Documentation\n[Guide](guide.md#folded)\n');
  assert.equal(run().status, 0);
  write('docs/README.md', '# Documentation\n[Guide](guide.md#unfolded)\n');
  assert.equal(run().status, 1);
});

test('private artifact dependencies and nonexistent local files fail', t => {
  const { write, run } = fixture(t);
  write('tmp/local.txt', 'Private evidence');
  write('docs/guide.md', '# Guide\n## Setup\n[Private](../tmp/local.txt)\n[Missing](absent.md)\n');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.output, /private dependency/);
  assert.match(result.output, /missing absent\.md/);
});

test('mismatched versions fail even when navigation is valid', t => {
  const { write, run } = fixture(t);
  write('package-lock.json', { version: '0.9.0', packages: { '': { version: '0.9.0' } } });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.output, /Release versions differ/);
});
