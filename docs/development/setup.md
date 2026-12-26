# Development setup

[Documentation index](../README.md) · [Contribution policy](../../CONTRIBUTING.md)

## Requirements and installation

Use Node.js and npm; Node 24 is the tested development baseline. The coverage tool
requires Node 20.19+, 22.12+, or 23+ (the supported ranges of c8 12).
The repository does not currently pin a Node runtime through
an `engines` field or a version file; record `node --version` and `npm --version`
when reporting environment-dependent failures. TypeScript and esbuild are local
development dependencies. Obsidian's minimum version is declared by
[manifest.json](../../manifest.json).

From the repository root:

```sh
npm ci
npm run typecheck
npm run build
npm test
```

`npm ci` installs the dependency versions from the lockfile. When deliberately
changing dependencies, use npm to update the manifest and lockfile together.
There is no separate compilation step to emit intermediate JavaScript modules:
[tools/build.cjs](../../tools/build.cjs) uses esbuild to bundle the root `main.ts`
directly into `main.js`. The configuration is also used by `npm run build:analyze`.
Both use minification without `keepNames` and without property mangling, keep non-ASCII text unescaped and move dependency license comments
to the end of `main.js`. [Performance](performance.md) describes the preparation caches,
evaluation benchmark and measured bundle reduction.
Type checking is separate; `npm run check` runs documentation checks, types, all regular suites and build
in sequence. Temporary backup files under `tmp/` are excluded by `tsconfig.json`.

## Measure before reorganizing

Run `npm run build:analyze` to write `tmp/bundle/metafile.json` and
`tmp/bundle/summary.json`. It builds in memory and does not overwrite `main.js`.
The summary reports emitted bytes by module/group, whole-bundle gzip size and a
SHA-256 digest. It does not equate source file size with shipped code size.
These reports are local ignored artifacts. The [esbuild metafile documentation](https://esbuild.github.io/api/#metafile)
describes the underlying attribution.

## Load the build in Obsidian

Use a test vault. Either place the checkout at
`<vault>/.obsidian/plugins/lmath/`, or copy these files there after building:

- `main.js`
- `manifest.json`
- `styles.css`

Enable LMath under Community plugins, then reload the plugin or Obsidian after a
build. The development build command is a one-shot command, not a watcher.
The fonts imported by the source are embedded by the build's `.woff2` loader.

Create a note containing:

````markdown
```_graph(-4,4:3,-2)
y=sin(x)
```
````

Check that the graph appears, the initial ranges are respected, and pan/zoom work.
Reset should return to the written ranges. This is a load check; it does not cover
the full [manual UI matrix](ui-and-styles.md).

## Diagnose setup problems

| Symptom | Check |
|---|---|
| Changes do not appear | The loaded vault's `main.js` timestamp and whether the plugin was reloaded |
| A block stays as code | Its language name: current names begin with `_`, not `obs-` |
| TypeScript fails while build succeeds | Run `npx tsc --noEmit`; esbuild does not replace type checking |
| A Node CLI cannot import Obsidian | Run a pure diagnostic entry from `tools/`, not `main.ts` |
| A formula argument changes on Windows | Bundle the diagnostic first, then pass expressions directly to `node` |
| New test produces no output | Register its module in `tests/motor.test.ts` |

Keep source and the manifest as UTF-8 without a BOM. Do not edit `main.js` to fix
behavior: the next build replaces it. Local `data.json` is saved plugin state,
not a required repository file.

