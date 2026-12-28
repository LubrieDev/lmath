# Evaluation cost and bundle size

[Documentation index](../README.md) · [Testing](testing.md)

The shared notation and evaluation layers reuse preparation while keeping the
existing numerical operations, domain guards and geometry tolerances. This
optimization applies wherever those layers are used; it does not establish that
every workload in every block becomes faster.

## Changes and boundaries

- [Input normalization](../../src/algebra/parser.ts) caches immutable strings by
  the exact original input. No notation rules change.
- [Evaluation](../../src/algebra/evaluador.ts) caches successful native numerical
  closures after the existing differential validation. Function and field caches
  are separate, and keys include variable names and their order. Each compilation
  still returns a distinct public function. General mathjs closures are compiled
  separately so assignments and returned mutable objects remain independent.
- Scalar mathjs expressions prepare only the injected functions referenced by
  their rewritten AST. Assignments, accessors, arrays and unknown functions retain
  the full injected scope. Each evaluation copies the supplied scope afresh;
  parameter values and evaluation results are never cached. The injected function
  tables are static engine definitions, not user settings.
- Each [preparation cache](../../src/algebra/cacheAcotada.ts) retains at most 128
  entries, evicts the least recently used entry, and skips keys over 4096 UTF-16
  code units. This bounds retained entry count and input length, not exact heap
  bytes of generated closures.
- The shared [build options](../../tools/build.cjs) enable esbuild minification
  without `keepNames`, and properties are not mangled. `keepNames` wraps every
  function and class in a `__name()` call that runs on activation. It cost about
  21–25 ms of cold activation in Obsidian, and mathjs does not need it: typed-function
  takes each function's name from its factory, not from the JavaScript identifier. `charset: 'utf8'` avoids escaping non-ASCII text and
  `legalComments: 'eof'` keeps dependency licenses at the end of the bundle.
  Build and bundle analysis use identical options.
- [main.ts](../../main.ts) loads the engine (mathjs, the symbolic path and the
  block renderers) with `import()` the first time a block renders. Obsidian ships
  one `main.js`, so this is not code splitting into separate files: esbuild keeps
  the engine in the same bundle and defers evaluating its modules. Activating the
  plugin no longer instantiates mathjs; the first block pays that cost instead.

No tracing budgets, resolutions, real-power conventions, branch handling,
symbolic algorithms or settings are relaxed to obtain these reductions.

## Reproduce measurements

```sh
npm run medir:evaluacion
npm run build:analyze
```

[The evaluation benchmark](../../tools/medirEvaluacion.ts) prints deterministic
workloads, iteration counts, Node version, median/minimum/maximum milliseconds,
and a result checksum. It discards two warm-up blocks and reports five measured
blocks. Repeated preparation measures warm-cache hits; the unique-expression
case uses a monotonic counter so its inputs remain reproducible and distinct.
Tracing uses fixed viewport and accuracy settings. These are Node diagnostics,
not browser frame-rate or whole-vault startup measurements.

For a comparison, run the same benchmark in both source trees with the same Node
version, build flags and machine. Keep formula sets and geometry options fixed.
Check outputs separately: a checksum or a faster timing cannot prove equivalence.
Run multiple alternating processes because JIT, garbage collection and other
applications affect timings. Minified plugin size is measured separately from
the unminified Node benchmark.

## Measured comparison, 2026-10-04

The reference was the working tree immediately before this optimization, including
the slow-pole slider fix. Source snapshots and a reference bundle were retained
for the local differential comparison. On Windows with Node 24.16.0, the median
of three alternating process measurements gave the following milliseconds per
complete iteration block:

| Workload | Iterations | Before | After |
|---|---:|---:|---:|
| Repeated normalization | 2500 | 82.169 | 0.634 |
| Repeated function compilation | 150 | 19.758 | 0.389 |
| Repeated field compilation | 80 | 29.229 | 0.227 |
| Unique function compilation | 100 | 22.598 | 14.526 |
| Native evaluation | 100000 | 24.483 | 24.269 |
| General scalar mathjs evaluation | 20000 | 74.664 | 33.643 |
| Fallback `erf(x)+gamma(x+5)` evaluation | 20000 | 79.898 | 27.534 |
| Slow-pole geometry | 12 | 13.366 | 9.200 |
| `sin(x)` geometry | 12 | 10.904 | 15.978 |
| `tan(x^2)` geometry | 12 | 86.311 | 71.152 |
| `erf(x)` geometry | 12 | 173.687 | 59.346 |

General and fallback evaluations took about 55% and 66% less time in these
workloads. Native arithmetic is unchanged and its measured evaluation time was
similar. The `sin(x)` geometry measurement was slower in this run; an earlier
run had the opposite ordering. Do not interpret either short trace measurement
as a uniform speedup or a demonstrated change to its unchanged native arithmetic.

The emitted plugin changed from **3,065,486 to 1,899,202 bytes**, a **38.0%**
reduction. Level-9 gzip changed from **810,303 to 673,908 bytes**, a **16.8%**
reduction. Embedded fonts and all mathematical dependencies remain available.

## Behavior evidence

Fresh validation against the reference covered:

- 8,788 evaluation outputs and 836 normalized strings with exact equality,
  including nonfinite values, complex results and mutable matrix outputs.
- 34 complete geometries across explicit, implicit, parametric, polar and
  double-sign cases, with all vertices, parameters, branches, asymptotes and
  notable points compared without numerical tolerances.
- All 1,684 tests in `test:todo`, plus TypeScript checking and production build.
  [Evaluator regressions](../../tests/modules/evaluador.test.ts) cover cache bounds,
  variable isolation, fresh scopes, guarded functions and independent outputs.
- Real isolated Obsidian rendering of `_graph`, `_system`, `_derivate`, `_integral`,
  `_trig` and `_vector`: equal text, canvas dimensions and final canvas drawing
  command streams, with zero math-rendering errors. The graph check included
  `Ax^{AB}` moved by sliders to `A=0.01`, `B=-2.18`. PNG captures had tiny
  rasterization differences despite identical drawing commands.

These checks cover the recorded corpus and desktop environment. They are not a
proof for all possible mathjs expressions, themes, mobile devices or workloads.

## Measured comparison, 2026-12-09: deferred engine and build options

The reference was the working tree before this change, rebuilt from its own
sources to the same bytes as the retained reference bundle. Startup figures come
from a real Obsidian (Linux, flatpak) with an isolated profile and vault, the
plugin enabled from a cold start, and the heap measured after a forced garbage
collection:

| Measurement | Before | After |
|---|---:|---:|
| Plugin activation, no LMath block open | ~232–238 ms | ~104–111 ms |
| Heap after activation | 11.84 MB | 1.66 MB |
| First block rendered (includes loading the engine) | ~458–465 ms | ~570–630 ms |
| Heap with one block open | 18.61 MB | 18.40 MB |
| `main.js` | 3,927,533 bytes | 3,840,865 bytes |
| `main.js`, level-9 gzip | 1,265,876 bytes | 1,272,044 bytes |
| `npm run build`, median of 7 | ~770 ms | ~770 ms |

The cost of instantiating mathjs moved from activation to the first block: a vault
that opens no LMath block never pays it, and one that does pays it once, slightly
later. The raw bundle is 2.2% smaller, almost all of it from `charset: 'utf8'`;
the gzip size is 0.5% larger, because unescaped UTF-8 compresses a little worse
than `\uXXXX` runs. Removing source comments does not change the emitted code,
since minification already dropped them. The eight test notes covering all six
blocks and an implicit curve produced identical text and canvas fingerprints
before and after, and unloading the plugin while the engine was still loading
left no worker running.

## Cold activation against 2.0.1, 2026-12-15

Same environment, run under a virtual display. Each figure is the median of six
launches, each measuring the first `enablePlugin('lmath')` after start-up with no
block open. The absolute values are higher than in the table above because the
display and the machine load differ. Only the differences are comparable.

| Bundle | Cold activation |
|---|---:|
| 2.0.1 | ~325 ms |
| 2.1.0 with `keepNames` | ~382 ms |
| 2.1.0 without `keepNames` | ~357 ms |
| 2.1.0 with `keepNames`, without the embedded worker | ~363 ms |

`keepNames` accounted for about 25 ms and was removed. The eight test notes produce
the same text and canvas fingerprints with and without it. The CAS worker was
then embedded as a 1.34 MB string literal that cost about 17 ms to read and compile. Since
3.0.1 the worker reuses the code of `main.js` instead, which went from 6.56 MB to 4.57 MB;
its first start takes about 100 ms longer. The remaining few milliseconds come
from the new code in `src/CAS` and the translations.

## Engine pulled into activation by the translations, 2026-12-25

`src/i18n` imported `MOTIVOS_DIVERGENCIA` from `engine/analysis/areaBajoRama.ts`. That
static import reached the whole symbolic engine and mathjs, so activation evaluated
them and the `import()` in `main.ts` deferred nothing. The table now lives in
`engine/analysis/motivosDivergencia.ts`, which imports nothing, and each language is
built the first time it is used. Modules evaluated on activation went from 1219 to 32.

Same environment as above, median of six interleaved cold launches per bundle:

| Measurement | Before | After |
|---|---:|---:|
| Plugin activation, no LMath block open | ~318 ms | ~182 ms |
| First block rendered (includes loading the engine) | ~464 ms | ~586 ms |

Most of the saving moves to the first block. A vault that opens no LMath block at
start-up keeps all of it. What remains of activation is mostly V8 compiling the
5.9 MB file. `tests/tooling.test.cjs` walks the static imports of `main.ts` and fails if
they reach `node_modules` or any engine folder again.

## Open/close cycles against 2.0.1, 2026-12-15

Same environment, with a viewport 9000 px tall so that every block mounts. A note with
eight blocks (every block type and an implicit curve) is opened in reading view until
all of them have drawn, then closed. One warm-up cycle comes first. The heap is
measured after a forced garbage collection. Median of four launches per bundle:

| Bundle | Blocks mounted | Heap growth, cycles 0–10 | Heap growth, cycles 10–20 |
|---|---:|---:|---:|
| 2.0.1 | 7 | +2.17 MB | −0.99 MB |
| 2.1.0 | 8 | +2.52 MB | +0.02 MB |

The runs are very repeatable: across the four launches, no figure moved by more than
0.07 MB. In 2.1.0 the growth stops after about ten cycles. A 40-cycle run stayed
within 0.2 MB of 33.0 MB from cycle 10 to cycle 40, so it is a bound reached by
caches, not a leak. After every cycle the number of live `<canvas>` elements stayed
the same: one note's worth, pinned by MathJax as described below. After the last
cycle, no CAS client and no worker remained. 2.0.1 mounts one block fewer, so its
workload is not identical.

To count live objects, release the `Runtime.queryObjects` result (pass an
`objectGroup` and call `Runtime.releaseObjectGroup`). Otherwise DevTools keeps the
array alive, and each count pins the canvases it found. That looks like a canvas
leak growing by one note at every measurement.

## Repeated blocks, concurrency and memory, 2026-12-09

Same environment as above: real Obsidian with an isolated profile and vault, heap
measured after a forced garbage collection. The reading view only mounts the
sections near the viewport, so the concurrency and memory runs use a tall emulated
viewport to keep every block of a note mounted at once.

- **One engine.** Opening ten notes covering every block, then reopening them,
  called the engine loader hundreds of times but created a single loading promise:
  the engine is instantiated once per plugin load, whatever the number of blocks.
- **Second and later blocks.** With the engine already loaded, a block renders in
  roughly 90–650 ms depending on its content; reopening a note costs about the same
  as opening it the first time, because the render, not the engine, dominates.
- **Concurrent requests.** Two panes opening the same nine-block note in the same
  tick rendered identical text to each other and to a sequential warm render, with
  one loading promise, no exception and no console error.
- **Opening and closing blocks.** Thirty open/close cycles of a note with no block
  moved the heap by about 0.01 MB. Thirty cycles of a nine-block note grew it by
  about 1.1 MB, decelerating from cycle to cycle. Part of that is not LMath's:
  Obsidian's MathJax keeps the last typeset element, which pins the last closed
  note's DOM until other math is typeset. Closing every note left no CAS client,
  no pending job and no worker running.
- **Disabling and re-enabling the plugin.** Each cycle leaves the previous plugin
  instance reachable until V8 performs a full collection (a heap snapshot frees all
  of them), and loading a `main.js` with different text releases them too. The
  bundle before the deferred engine behaves the same way. The retention is most
  likely V8's compilation cache for that script, not a reference LMath keeps.
- **`charset: 'utf8'` against an all-ASCII bundle.** Both cost the same heap on
  activation; the only remaining non-ASCII characters sit inside regular
  expression literals, which esbuild does not escape. The raw size difference is
  the only effect, so the option stays as it is.
- **Same output.** After the source changes of this pass, the eight test notes
  produced the same text and canvas fingerprints as the bundle from before the
  deferred engine, both run in the same session. Fingerprints are only comparable
  within one environment: a different virtual screen changes every canvas hash for
  both bundles alike.
