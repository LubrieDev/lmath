# Testing and regression evidence

[Documentation index](../README.md) · [Debugging tools](debugging.md)

## Simultaneous systems

For simultaneous systems use
`node tools/probarCASMemoria.cjs tests/modules/sistemas-conjuntos.test.ts tests/modules/mate.test.ts`.
The new module is also in the maintained main suite. The maintained UI command
loads `tests/system-conjuntos.test.cjs` through the scroller suite; it checks the
actual `_system` information consumer with DOM doubles and live parameters.
The canonical `legacy-equations` capability records the changed conjunction
contract; it is not a new duplicate capability inventory.

## Compact graph root summaries

Graph root summaries carry exact,
bounded and approximate contracts. Run the RAM suites
`tests/modules/resumen-raices.test.ts`,
`tests/modules/raices-reales-certificadas.test.ts` and
`tests/modules/paneles-info.test.ts` together. Existing isolation, scroller/UI
and host-worker commands register the new regression files without dependency
or script changes. Mathematical enclosures remain checked internally; UI tests
intentionally expect compact mathematics instead of operational sentences.

## Bounded Unicode aliases in the own reader

`node tools/probarCASMemoria.cjs tests/modules/unicode-lectura.test.ts`
checks exact ASTs, source positions, real root domains, floor/ceiling closures,
notation profiles and the displayed LaTeX roundtrip. Immediate powers and
multi-factor/function radicands require parentheses; the historical normalizer
is unchanged. `node --test tests/cas-independencia.test.cjs` also bundles the
five admitted aliases in memory and verifies zero emitted MathJS code and no
external runtime require. No installed build or historical evidence is replaced.

## Domain, notation and complete-branch regressions

`node tools/probarCASMemoria.cjs tests/modules/dominio-presentacion.test.ts tests/modules/sintaxis-despeje-bordes.test.ts`
checks the mapped domain/presentation failures, escaped grouping braces,
single-token TeX fractions, Unicode whitespace, inverse exclusions, independent
sign axes, narrow real branches and vertical components. It also preserves IEEE
tracing signals, valid overflow compensation and strict numerical boundaries.
These are source-only in-memory tests; no installed bundle is replaced.

The same syntax/solving suite also checks quadratic leading-coefficient
degeneracy: four exact witnesses, exact retained-relation/domain identities,
48 seeded degree-drop cases and exhausted nonvanishing proof. A non-proved
coefficient stays on the existing partial implicit route. The historical test
that accepted `x*y^2+y+x=0` as complete was corrected because it skipped (0,0);
nonvanishing variable-coefficient explicit controls remain in the suite.

Scalar grammar, host diagnostics, profile conventions and root-set checks are
separate from partial admission and periodic families. The bicuadratic test
checks all four roots instead of recognizing a repeated correlated `pm` string.

## Vector linear combinations (V1)

V2b adds `tests/modules/vector-bases.test.ts` to the same RAM runner and main
suite. It tests rational ordered bases, dependent bases, exact near-degeneracy,
frame separation, emitted LaTeX and 64 planted independent BigInt reference cases
(seed 20261022). Run it together with the existing vector/projection tests.
`node --test tests/cas-independencia.test.cjs` also registers
`tests/vector-bases-independencia.test.cjs`: actual solver certificates are
altered only in memory, retaining the production verifier; late cancellation,
late budget exhaustion and programming errors keep distinct outcomes.
`tests/vector-panel.test.cjs` checks coordinate-card selection without a world
arrow or extra height. DOM doubles do not validate native visual rendering.

`node tools/probarCASMemoria.cjs tests/modules/vector.test.ts tests/modules/vector-operaciones.test.ts`
checks existing declarations/displacements and new named/unnamed rational linear
combinations through the actual parser, card/label writers, drawing and analysis
consumers. Cases include forward/cyclic references, ambiguity, invalid operand
types, exact long decimals, irrational/symbolic components, zero-domain guards,
subnormals, underflow, unsupported syntax, cancellation and exhaustion. Sixty-four
seeded combinations (20261021) use independent BigInt cross-products as oracle.
These checks are registered in the main maintained suite.

`node --test tests/vector-operaciones-independencia.test.cjs` checks the isolated
resolver in RAM, emitted MathJS/Obsidian absence, blocked external imports and
resource/caller-error semantics. It is also registered in
`tests/cas-independencia.test.cjs`. The complete vector block retains historical
MathJS compatibility routes; resolver independence is narrower. Semantic tests
with controlled clocks establish budget behavior, not latency. Sequential
wall-clock measurements, raw observations and source hashes belong to the V1
stage evidence. Node tests do not establish visual Obsidian/mobile correctness;
builds are deliberately unchanged.

`node tools/probarCASMemoria.cjs tests/modules/vector.test.ts tests/modules/vector-operaciones.test.ts tests/modules/vector-proyecciones.test.ts`
also validates V2a rational `proj(u,v)` / `perp(u,v)` calls through the real parser,
cards, labels and drawing model. The projection suite adds 24 cases, including
64 seeded exact decompositions using the existing independent rational model
(20261021), reconstruction, perpendicularity, parallelism, idempotence and scale
invariance. Whole-call admission, nesting, written decimals, binary64 range
boundaries, zero target, unsupported inputs, depth, budgets and cancellation are
covered. It is registered in the main suite; isolation checks and the existing
selector test exercise the new calls too. These semantic clocks do not establish
latency: cold/warm source-pinned sequential measurements are stage evidence.

The vector presentation selector is checked by
`node --test tests/scroller.test.cjs tests/integral-panel.test.cjs tests/ajustes.test.cjs tests/cabecera.test.cjs`.
The maintained `test:ui` command includes `vector-panel.test.cjs` through the
scroller suite. Tests exercise the actual shared menu, styles, reparto and
scroller with DOM/Obsidian doubles; rendered glyphs are captured, not actual
MathJax pixels. They cover source-order selection, fixed column height, one/two/
many entries, narrow layouts, original/default toggle glyphs, keyboard, long
menus, async replacement and unload. The host mount smoke test intentionally
uses an unavailable canvas; it does not validate vector rendering. Localized
selector labels are covered by the existing eight-catalog and source contracts.
Installed builds, browser/mobile appearance and performance require separate
validation; these source tests do not establish them.

`perfil=dominio` in the existing numerical emitter prevents finite composition
from hiding admitted written poles. Explicit real-function consumers opt in;
the default `trazado`, opt-in `finito` and diagnostic contracts remain distinct.
This is a numerical safeguard, not a certificate of real domain or rounding.
Compatibility masks prepare once and use strict boundaries without EPS bands.

## Rational presentation stability and shared resources

`node tools/probarCASMemoria.cjs tests/modules/fracciones-anidadas.test.ts`
checks actual first/second internal text and published LaTeX for factored
polynomial denominators. These four synchronous presentation cases control the
clock to specify completed-operation behavior; they do not require a cold
request that legitimately exhausts its budget to normalize the source. The
failing controlled-clock run is retained separately from the corrected run.
Existing resource tests and real-clock consumer measurements retain their
deadlines. Neither golden files nor existing regression assertions change.

The optional `simplificarRacionalTexto` formatting callback now also receives
`{ recursos }`, sharing the original session. Existing one-argument callbacks
remain valid. Nested exact work must reuse this context: tests check cumulative
operation counts and sticky operation/cell/bit/time exhaustion and cancellation,
followed by the final exact value/domain proof. The productive denominator
proposal reuses the kernel polynomial operation and its verifier, rather than
starting another text admission with a separate clock or counter. The rational
24-ms budget is unchanged; legacy algebra/formatting still depends on MathJS.

## Generated families and mapped failures

`node tools/probarCorpusMultifamilia.cjs tmp/new-report.json --independiente`
generates explicit/implicit equations, planted systems, derivatives, oriented
integrals, partial rational simplifications, vectors and point pairs. The
destination must be new and under tmp; existing reports are never overwritten.
`LMATH_CORPUS_SEED` selects the seed (default 20261017), and
`LMATH_CORPUS_SAMPLES` selects 1..128 generated cases per family (default 32).
Fixed range/provenance boundaries are additional to that count. Repeated
boundary sources are intentional, not independent unique equations.

Without `--independiente`, the tool uses the existing independent rational test
model and separately derived formulas, recording every input, observation,
failure layer and partial outcome. With it, the existing isolated SymPy
1.14.0/mpmath 1.3.0 environment supplies an additional Python reference. No
dependency is installed or added to the plugin. Maintained AST/domain readers
check actual internal text and emitted LaTeX; Fraction checks written vector
relations and rational binary64 projections. Original-domain identities are
separate from finite numerical observations. Integral clocks are controlled to
isolate mathematical admission, with unchanged operation budgets; these results
are not wall-clock latency evidence. Other consumers retain their clocks.

The generated TS regression is included in the main suite; bounded partial
outcomes are never reported as calculated values in the diagnostic report.
Source hashes, actual inputs/results and the seed allow reproduction. Before
fixing a failure, retain its report and map the source path, layer and minimal
reproducer; verify the oracle itself before attributing a test limitation to
LMath. Keep red runs and test input changes as separate artifacts.

## Primitive-cache recovery regression

`node --test tests/integral-cache.test.cjs` exercises an isolated in-memory
module and clock: an exhausted first primitive request must not poison a later
request for the same written source. Recovered sin/cos/exp primitives undergo
the existing independent symbolic/domain verifier. Successful cache hits must
avoid recalculation. No global clock, mathematical deadline or installed bundle
is modified. The existing host gate includes these tests. This does not prove
that every legacy primitive proposal is certified, or that presentation is
universally deterministic. The implementation record retains the failing
baseline, broad/reference results, remaining typography differences and the
measured extra cost of retrying unsupported requests.

## Select the checks

For contract-only P0 changes, follow the [mathematical capability specification](math-capabilities-specification.md).
Run `node tools/check-cas-capabilities.cjs`, `node --test tests/cas-capabilities.test.cjs`
and `node tools/check-docs.cjs`. These read source/test syntax and validate the
canonical manifest without builds, mathematical execution or historical report
writes. The focused contract tests also run through the existing tooling suite.
A static PASS is not a new mathematical, visual or performance validation result.

For the MathJS retirement increments, run `npm run test:cas-independence`.
It executes selected public facade exports with all external `require` calls
forbidden and checks zero emitted MathJS code. Separate tests block MathJS
operations in admitted existing compilation/field/parametric/polar consumers;
they do not declare the whole consumers independent, since general syntax and
optional geometric/domain seeds retain compatibility routes. Numerical IR tests
preserve written association, direct division, signed zero, real-power syntax,
origin/cut semantics, domain holes and the tracing signal at slow poles.
Sampling is tested with resource clocks disabled after preparation.

`node tools/diferencialConstantesRacionalesCAS.cjs` checks written sources against
an independent standard-library Python AST/Fraction oracle, including exact
root reconstruction. `LMATH_CONSTANT_SEED` selects the recorded seed. Its fixed
clock isolates mathematical coverage, not latency. The numerical compatibility
corpus is `node tools/diferencialCompiladorPropioCAS.cjs` with
`LMATH_NUMERIC_SEED`: MathJS is a development oracle; the five analytical domain
corrections are checked and counted separately from compatibility agreement.
The other maintained references and the native slider oracle require the
existing isolated SymPy 1.14.0/mpmath 1.3.0 installation. In PowerShell, select
it with `$env:PYTHONPATH = (Join-Path (Get-Location) 'tmp/e17/python')`, or set
`LMATH_PYTHON` to an equivalent isolated interpreter. These are development
dependencies; the distributed plugin does not acquire Python dependencies.

Reproduce sequential validation with
`node tools/validarRetiradaMathjsCAS.cjs base`, then `references`, `build`,
`native` and `measure` as separate invocations after each preceding command
finishes. The build/native phases use existing isolated tooling with reports
under `tmp/cas-migration-20261016/`, preserving shared main.js and previous
report pointers. The native phase uses the maintained full Obsidian fixture
and seeded slider corpus with actual observed ARIA values. It is Windows
desktop evidence, not mobile or a Node visual claim. `base` runs worker files
sequentially under their unchanged deadlines. It includes the new standalone
test command, now also registered in `test:todo`.

The 2026-10-16 full native corpus is **not approved**: retained failures concern
cold absolute-value simplification and an exhausted certified projection budget.
The focused run passed 13 fixtures and 128 actual slider states; its exact
`LMATH_NATIVE_CASES` selection is recorded in
`tmp/cas-migration-20261016/native-focused-configuration.json`. Set that variable
to reproduce the subset, or leave it unset to exercise the full corpus. Never
interpret a subset PASS as full native acceptance. Both failed full runs remain
in the implementation evidence, without relaxed assertions or deadlines.

`node tools/medirRetiradaMathjsCAS.cjs` runs a fresh process per operation/input,
one at a time, with one first operation, three warmups and 21 warm observations.
It separates uncached exact constants, own preparation, repeated-source consumer
preparation/cache lookup and blocks of 10000 already-prepared binary64 samples.
Build/load are excluded; original budget conservations remain in the report.
It measures neither full tracing/painting, startup, worker transport nor mobile.
Audit static imports and selected emitted bundles with
`node tools/auditarDependenciaMathjs.cjs`; static type/facade reachability is not
an emitted-runtime dependency count.

`node tools/diferencialProductoCocientesCAS.cjs` checks the original compound
transcendental integrand, 64 seeded multiplicative quotients and 64 Laurent
quotients with logarithmic or trigonometric numerators (129 expressions). Its independent
Python reference transcribes the originals separately and evaluates actual
internal-text/TeX trees at 100/140 digits, including undefined points. Exact
domain equivalence remains the kernel's obligation; these finite numerical
comparisons are regression evidence. The same isolated SymPy/mpmath setup above
is required. Seed: 20261016. Set `LMATH_PRODUCT_REFERENCE_DIR=tmp/cas-formal-20261016`
to preserve the preceding delivery's report; the new report is
`tmp/cas-formal-20261016/independent-reference.json` (6192 observations).
The main fraction suite also checks the user-supplied x^7 LaTeX verbatim in both
consumers, idempotent formatting, lost holes, altered signs/exponents, principal
branches, implicit-product ambiguity and typed budget/cancellation failures.
The native corpus contains the unchanged integral on [-1,1], a separate [1/4,1]
control and the original `_graph` input. The first keeps its domain diagnostic;
the other two draw normally and all three must display the requested formal
expression. Isolated first-call Node budget exhaustion remains separate from
functional native observations and warm timing evidence; no deadline is raised.

For exactness near floating tolerances and difficult definite integrals, run
`node tools/diferencialBarrowEstresCAS.cjs` with SymPy 1.14.0 and mpmath 1.3.0
available to Python. `LMATH_STRESS_SEED` records the generator seed;
`LMATH_STRESS_SAMPLES` selects samples per family (default 32). The independent
oracle checks original versus displayed integrands and exact bounds, differentiates
both internal and actually printed primitives, rejects false exact equalities,
and checks numerical values and displayed magnitudes separately. Families include
almost-integer coefficients/frequencies, rational affine frequencies, written long
decimals, tiny intervals and 8/16/32-term nested fraction sums. Endpoint precision
failure and the original stress integral's nonreal logarithm are expected typed
outcomes. The real-domain stress variants use mpmath at 60 and 90 decimal digits
with independent phase partitions. Explicit resource/precision failures are counted
separately from calculated values; they are not successful integrations.

`node tools/probarIntegralesEstresCAS.cjs` uses the isolated build workflow and
adds real MathJax/worker fixtures plus pointer-driven coefficient sliders to the
full Obsidian Windows corpus. `LMATH_STRESS_SLIDERS` selects actual slider states
(default 32). The oracle uses observed ARIA values and captured operator/Barrow
TeX; a completed worker must match that source, because a rounded display can
look unchanged across states. `node tools/medirBarrowEstresCAS.cjs` measures
sequential fresh-process desktop Node calls, first operation excluding build/load,
three warmups and 21 warm samples with p50/p95. Consumer parsing/caches are inside
the measurement; transport, painting, native lifecycle and mobile are outside it.
Reports are under `tmp/cas-stress/`. These are finite regressions and scoped
proofs, not evidence for a universal 99% success claim. No golden regeneration
is part of these commands, and the native build leaves shared main.js alone.

For adversarial nested fractions, run
`node tools/diferencialFraccionesAnidadasCAS.cjs` with SymPy 1.14.0 available
in Python. `LMATH_FRACTION_SEED` selects a recorded seed and
`LMATH_FRACTION_SAMPLES` selects samples per generated family (default 64).
The original, productive panel text, displayed LaTeX, repeated simplification
and both exact rational text APIs are checked separately. The oracle proves
univariate Q(x) value identities and original domains using exact polynomial
arithmetic and Sturm counts, including cancelled and irrational holes. Equal
square-free multivariate exclusion polynomials establish additional domain
identities; distinct affine exclusion hyperplanes are rejected algebraically.
Eight diagonal regressions cover zero numerators, zero powers and cancelled
factors along `x=y` or `x=-y`. Other radical cases receive exact algebraic
substitutions only.
The corpus includes 8/16/32-term finite sums, a 24-level continued fraction,
exact long decimals, large integers, algebraic poles, signs and parameter
degeneracies. An input conserved under admission/resource limits is recorded
separately from a verified normalization. Changed text and idempotent text are
format observations, not universal capability or correctness percentages.
Direct API identity checks use an injected fixed clock to isolate mathematical
coverage while retaining operation/bit/cell limits. Productive panel checks and
the separate sequential benchmarks use the actual clocks and unchanged caps.
The oracle rejects accidental Python floats and has explicit negative-power,
domain and tiny-nonzero self-checks. Reports and failing-source checkpoints are
under `tmp/cas-adversarial/`; `current-case.json` identifies the current phase.

`node tools/probarFraccionesDeslizadoresCAS.cjs` builds an isolated candidate
and moves real Obsidian Windows parameter sliders with pointer events. It uses
observed ARIA decimals, checks the actual graph MathJax after exact parameter
substitution, and independently differentiates the actual displayed primitives
and integrates their original sources. Pixel changes show curve responsiveness,
not a geometric correctness proof. Its default is 32 states each for a graph
and a definite integral, alongside the existing native fixture suite.
`LMATH_FRACTION_SLIDERS` and `LMATH_NATIVE_CASES` select focused runs, which
must retain that narrower scope in any report. A typed budget diagnostic has no
published value and is bound to the current substituted worker source; it is
not retried or counted as a calculated primitive. The shared main.js is not
written.

Run `node tools/medirFraccionesAnidadasCAS.cjs` sequentially after other test
processes finish, on stable sources. It records a fresh child process per
consumer/input, the first operation excluding compilation/loading, three
warmups, 21 warm observations and p50/p95, with conservative outcomes counted
separately. These desktop Node operations exclude native painting, worker
transport, mobile behavior and startup. The rational and elemental adapter
limits remain 24 ms.

For rational polynomial-square simplification and affine-square primitives, run
`node tools/diferencialCuadradosDeslizadoresCAS.cjs` with SymPy 1.14.0 available
in Python. It checks 96 affine parameter triples and 24 fourth-degree graph
cases with exact decimal inputs and a recorded seed. The independent reference
checks the displayed expression, both derivative branches, the exact cusp
exclusion and unequal one-sided slopes there, continuity and both
limits of the primitive's difference quotient at the cusp, and definite values
by exact integration split at the affine zero. Altered certificates, domain
holes, degenerate parameters, cancellation and exhausted resources also have
unit and actual host-worker regressions. A measured conservative fallback is
not an incorrect mathematical identity and is counted separately.
The reference separately counts certified affine derivatives, actual 2D curve
strings and unchanged legacy derivatives. Native slider derivatives must have
no expanded radical and must show their exact excluded point in MathJax.

`node tools/probarDeslizadoresCAS.cjs` builds an isolated candidate and uses real
pointer events on Obsidian Windows sliders. The default 32 samples per fixture
cover affine/quartic graphs, evaluated derivatives and evaluated primitives.
Actual ARIA decimal values feed the independent oracle. Graph formulas keep
their symbolic parameter names by design: curve pixel changes and the separate
CAS normalization of observed ARIA values are recorded with that scope. Evaluated
derivative and primitive formulas are read from actual MathJax. The run also
retains the existing native regression fixtures and checks source/bundle hashes.
The probador explicitly activates each view. A settled integral budget diagnostic
must agree with the worker's typed result and current substituted source and
must publish no value or approximation. It is counted as conserved, never retried
or presented as a successful simplification. Exact independent identities remain
mandatory for every captured answer; numerical probes only synchronize the UI.
It does not write the shared main.js. Reports are under `tmp/cas-sliders/`; native sessions remain under
`tmp/native/`. `LMATH_NATIVE_CASES` and `LMATH_SLIDER_SAMPLES` select a focused run;
such a run must not be reported as the complete default corpus.

Run `node tools/medirCuadradosDeslizadoresCAS.cjs` sequentially on stable sources
for fresh-process first-call and warm p50/p95 measurements with the existing real
clocks and resource limits. Compilation/loading is excluded from first-call
timing. Node host measurements exclude worker transport and browser painting;
neither this timing nor Windows slider observations establishes mobile behavior
or a universal simplification success percentage.

For quantified complex ranges or numerical rational root sums, run
`npm run test:root-sum-numeric-differential`, `npm run test:worker` and the full
`npm run check`. The independent reference integrates the original rational
source at two higher precisions, replays root disks with exact Python fractions,
checks final widths and parses directed presentation. Complex rectangle grids
supplement the independent whole-range kernel replay. Unsupported rectangles
are recorded explicitly. Run `npm run medir:root-sum-numeric` sequentially with
stable sources; it separates kernel and direct Node host scopes, cold/warm,
p50/p95 and unchanged production versus explicit research budgets. Native
`npm run test:obsidian` additionally requires the infinite quartic's certified
membership interval in actual MathJax output. None of this is mobile timing.

Run commands from the repository root. The authoritative command definitions are
in [package.json](../../package.json).

| Command | Checks | Use after |
|---|---|---|
| `npm run typecheck` | TypeScript types (`tsc --noEmit`) | TypeScript or import changes |
| `npm run build` | Browser plugin bundle | Runtime source or build changes |
| `npm run build:analyze` | Emitted module sizes, gzip estimate and esbuild metafile, without writing `main.js` | Bundle, dependency or architecture changes |
| `npm run medir:evaluacion` | Deterministic preparation, numerical evaluation and tracing timings; see [performance](performance.md) | Shared parser/evaluator cost changes |
| `npm test` | Main unit, regression, corpus, and boundary suites | Runtime changes |
| `npm run test:i18n` | The fourteen text catalogs, core diagnostics, function arity, source placeholders and LaTeX | Localization changes |
| `npm run test:zoom` | Geometry across progressively wider viewports | Tracer, provider, scene, camera changes |
| `npm run test:ui` | Formula panel races/cleanup with DOM doubles and settings persistence/notifications | Rendering lifecycle or settings changes |
| `npm run test:tools` | Bundle accounting and coverage-map normalization | Development tooling changes |
| `npm run test:worker` | Exact worker transport plus the real host-integral browser bundle: FIFO ownership, admission deadlines, cancellation, malformed replies, stale parameters, compatibility status and cleanup | Symbolic worker, host scheduler or protocol changes |
| `npm run test:cas-independence` | Standalone facade execution without dependencies, own numerical IR, exact literal/domain regressions and admitted consumer preparation without MathJS operations | Own reader/compiler changes or dependency retirement |
| `npm run test:differential` | Fresh SymPy 1.14.0 corpus reproduction and exact comparison | Exact provider/calculus changes; optional isolated Python dependency |
| `npm run test:expansion-differential` | 740 fresh comparisons: explicit expression operations, matrices, rational/prime-field factors, Hensel, 111 Groebner bases under lex/grlex/grevlex, 60 FGLM conversions against direct target-order calculations, rational/elementary series and limits, algebraic fields/eigenspaces, parameter systems, sums, recurrences and ODEs against isolated SymPy 1.14.0 | CAS expansion provider changes |
| `node tools/medirOrdenesGroebnerCAS.cjs` | Six polynomial systems under lex/grlex/grevlex: eighteen no-cache executor cases, generation, independent proof, structured clone and input coefficient sizes | Polynomial ordering or certificate cost changes |
| `node tools/medirConversionGroebnerCAS.cjs` | Six finite polynomial ideals: direct lex versus complete grevlex/FGLM pipeline, initial generation, source proof, conversion, target proof and structured clone in one session | Order conversion or shared polynomial budgets |
| `node tools/medirSimplificacionExactaCAS.cjs` | Six productive simplification cases: text and full block LaTeX, exact verification and compatibility formatting, with independent identity checks outside the clock | Polynomial simplification or exact presentation changes |
| `npm run test:elementary-differential` | 214 proposed identities with independent symbolic value proofs, exact rational domain samples and 10 deliberate falsifications, using isolated SymPy 1.14.0 | Elementary search rules, assumptions or function metadata changes |
| `node tools/medirElementalesCAS.cjs` | Fourteen productive elementary cases, including certified inverse/hyperbolic signs, text and full block LaTeX; includes proof and exact re-reading, records budget conservations | Elementary simplification or exact presentation changes |
| `npm run test:arctangent-differential` | Rational atan bounds at 1, 64, 256 and 1024 bits, exact widths, independent high-precision mpmath and false certificates; warm provider timing | Certified atan generation/checking, reduction or pi dependencies |
| `npm run test:complex-evaluation-differential` | Principal complex source ASTs at 1/64/256/1024 bits, cuts and lateral approaches, final maximum-norm width, closed substitutions, directed presentation text and forged certificates against mpmath 1.3.0 / SymPy 1.14.0 | Complex arithmetic, branches, precision, presentation or witness changes |
| `npm run medir:complex-evaluation` | Sequential real atan2 and complex evaluation/presentation; first numerical call in a fresh process, warm p50/p95 and stable complete source hashes | Numerical admission, refinement, proof or directed presentation cost |
| `npm run test:inverse-differential` | 114 principal inverse cases, exact or 120-digit point checks of original domains, ten pi enclosures through 1024 bits against a 400-digit reference and 14 deliberate falsifications | Inverse ranges, pi bounds or relational conditions changes |
| `npm run test:derivative-differential` | 202 proposed scalar/higher/partial/matrix/implicit cases, including eleven actual 2D outputs; 264 symbolic identities, 2,598 exact signed point comparisons and twelve false outputs against SymPy; four point values use two exact derivative-definition limits | Differential generation, verification, domain conditions or worker changes |
| `npm run test:root-sum-differential` | Complete rational logarithmic primitives: 51 cases and 48 rejected certificate forgeries against independent exact SymPy root traces | Hermite/residue primitives or their proof changes |
| `npm run test:root-endpoints-differential` | 44 cases, ten production panels, eight complete Barrow formulas, 48 certificate forgeries and 43 altered displays; exact domain/trace/endpoint checks and independent full-formula reading with separate high-precision numerical evidence | Rational definite root-sum evaluation, phases, primitive or value presentation |
| `node tools/medirIntegracionRaicesCAS.cjs` | Eight primitive families through sixteen uncached checked job and presentation routes | Root-sum primitive cost or resource changes |
| `node tools/medirExtremosRaicesCAS.cjs` | Eight definite families through 24 uncached job, shared text and actual area/value-panel routes | Definite root-sum cost or production adoption changes |
| `node tools/medirBarrowRaicesCAS.cjs` | Eight families through sixteen shared exact primitive and actual Barrow routes, with a fresh source for every host sample | General rational primitive adoption and Barrow presentation cost |
| `npm run test:obsidian` | Real Windows Obsidian in an isolated profile/vault: rational Barrow, certified atan2 signs, parameter roots/exact integrals, real controls/MathJax, narrow layout, remount/reload and observed resource teardown | Native production integration; requires the installed desktop executable and a current build |
| `node tools/medirDiferencialesCAS.cjs` | Eleven no-cache scalar/matrix/implicit cases: generation, independent differential/domain proof, exact presentation, re-reading, guards and structured clone in one resource session | Differential presentation or resource sharing changes |
| `node tools/medirDerivadasProductivasCAS.cjs` | Twelve public 2D cases: curve, formula and operator with a new coefficient per sample to avoid caching, plus a separate cached interval; independent value/domain assertions outside the clock | Productive general differentiation, formatting, guards or cache changes |
| `node tools/medirInversasCAS.cjs` | Seven inverse searches through the checked executor without caching and three pi precisions with independent verification | Principal inverse or pi enclosure cost changes |
| `npm run fuzz:symbolic -- 23 256` | Typed rational AST properties, strict domain checks and counterexample reduction | Certified transformation changes |
| `npm run build:worker` | Independent opt-in browser worker artifact under `tmp/cas-worker/` | Worker packaging checks; does not deploy to the host |
| `npm run medir:worker` | Timings, storage counters and memory snapshots from Node worker workloads | Symbolic resource calibration |
| `npm run medir:worker-host` | Cold startup and warm end-to-end integral calculations, fresh-source scales, eight-client queuing and between-request worker heap samples | Run separately from tests/native checks; excludes DOM/MathJax, GPU and mobile |
| `npm run test:docs` | Public Markdown links/headings, reachability from README, npm script names, English filenames and aligned release metadata | Documentation, renames or release preparation |
| `npm run test:reproducibility` | The main suite under a frozen, real and ×10 `performance.now()`; reports every test whose result changes with the clock | CAS budgets, deadlines, caches or anything that reads the clock; run alone, never in parallel with another suite |
| `npm run test:todo` | i18n, main, zoom, UI, tooling, symbolic worker and CAS-independence commands in sequence | Changes across those systems |
| `npm run check` | Documentation/metadata, types, all regular suites, then production build | Stabilization and final integration checks |
| `npm run test:coverage` | Node suites with coverage remapped to TypeScript | Locating untested paths before a refactor |
| `npm run fuzz` | Differential solver soundness | Solver and mathematical transformation changes |
| `npm run bateria` | Solver completeness, domain and representation cases | Solver and domain changes |

`test:todo` does **not** include documentation checks, either fuzzer, the solver
battery, fresh differential reproduction, coverage, type checks, or the plugin build.
Documentation-only changes need link, source-reference, and example checks;
running the full solver fuzzer again provides little evidence about prose.

## Reproducibility across machine speed

CAS results must not depend on how fast the machine is: consumers are bounded by
deterministic counters, and the wall clock is only a safety deadline.
`npm run test:reproducibility` builds the main suite once and runs it three times with
[`tools/relojEscalado.cjs`](../../tools/relojEscalado.cjs) preloaded: `performance.now()`
frozen (an infinitely fast machine), real, and ×10 (a machine ten times slower). It lists
every test whose result differs between clocks and every test failing with the real clock.
`--relojes=0,1,20` selects other factors.

One test is exempt because it checks the worker job deadline itself, which by definition
cannot expire with a frozen clock. The CJS suites can be run the same way with
`LMATH_RELOJ=<k> NODE_OPTIONS="--require <path>/relojEscalado.cjs"`; the path must not
contain spaces. Two worker tests check the deadline mechanism with short explicit
deadlines and change by design under a scaled clock ("el plazo mata álgebra bloqueada…"
under ×10; "un plazo mínimo no guarda resultados incompletos" under a frozen clock).

Never run two suites at the same time when judging timing: a loaded machine is exactly the
condition under which the old wall-clock budgets used to change results.

## Isolated native Obsidian checks

Build first with `npm run build`, then run `npm run test:obsidian` separately
from performance benchmarks. [The native harness](../../tools/probarObsidianCAS.cjs)
copies only the built plugin, manifest and stylesheet into a fresh vault under
`tmp/native`, with a separate Windows APPDATA profile. `LMATH_OBSIDIAN_EXE`
can select another installed Windows executable. It uses Electron's documented
[remote debugging switch](https://www.electronjs.org/docs/latest/api/command-line-switches),
so enabling the user's Obsidian CLI is unnecessary. A vault-path guard runs
before activation; the user's existing vault/profile is not modified. The
owned test process is terminated at exit, and artifacts remain for inspection.

The harness observes the real `MathJax.tex2chtml` input and tags its returned
nodes with test metadata; it calls the original renderer. It checks exact
root-sum output and general Barrow primitives, infinite phases, a removable hole, ordinary divergence,
composed differentiation, rapid parameter changes, an asymptote, a system and
continued rejection of integrals without limits. The monomial parameter value
has an independent bigint fraction calculation. The literal csc/cot cancellation
integral must show its divergence diagnosis on the plane within the normal worker
deadline. The system button must render the requested
`\scriptstyle{\begin{cases}\\\end{cases}}` glyph without MathJax errors;
its button and glyph dimensions are recorded. `LMATH_NATIVE_CASES` optionally selects
comma-separated fixture IDs for diagnosis; concurrency, closure and reload
checks still run. Real pointer/keyboard events,
zero MathJax/runtime exceptions, a 390-pixel desktop viewport, settings remount
and plugin reload are checked. Real wheel events must reach the rightmost
edge of a long formula at both desktop and narrow widths; rendered MathJax
boxes must have positive dimensions. The resource observer requires positive active
counts before checking their return to zero: settings subscriptions, plugin
ResizeObservers and direct plugin listeners on document/window. It also observes
real browser worker creation, requests/replies and termination: three simultaneous
integral panels must share two workers; closing a note during calculation must
return worker/client/source counts to zero. Immediate parameter invalidation
marks the formula busy before debounce. Native animation frames must continue
while the worker is active; their intervals describe that isolated desktop run,
not a universal latency target. Plugin reload must create a working fresh owner.
This is not complete heap-leak coverage, native mobile validation or physical-GPU
performance. Reports and screenshots are written
to `tmp/native/browser.json` and the run's session directory.

## Where a regression belongs

| Concern | Existing tests |
|---|---|
| Notation, LaTeX, evaluation | [parser-latex](../../tests/modules/parser-latex.test.ts), [evaluador](../../tests/modules/evaluador.test.ts) |
| Fraction signs, nested fractions and trigonometric compaction | [compactacion](../../tests/modules/compactacion.test.ts) |
| Visible grouping and output round trips: function powers, logarithms, signs and root domains | [pulido-presentacion](../../tests/modules/pulido-presentacion.test.ts) |
| Solving and domain | [despeje](../../tests/modules/despeje.test.ts), [despeje-radicales](../../tests/modules/despeje-radicales.test.ts), [dominio](../../tests/modules/dominio.test.ts) |
| Weighted/shifted harmonics and independent variable domains | [release-math](../../tests/modules/release-math.test.ts) |
| Explicit LaTeX continuation input | [latex-split-input](../../tests/modules/latex-split-input.test.ts) |
| Calculus | [calculo](../../tests/modules/calculo.test.ts) |
| Graph geometry | [trazado](../../tests/modules/trazado.test.ts), [implicitas](../../tests/modules/implicitas.test.ts), [parametricas](../../tests/modules/parametricas.test.ts) |
| Camera/readout | [gestos](../../tests/modules/gestos.test.ts), [carril-readout](../../tests/modules/carril-readout.test.ts), [crosshair](../../tests/modules/crosshair.test.ts) |
| Written ranges and parameters | [limites-vista](../../tests/modules/limites-vista.test.ts), [parametros](../../tests/modules/parametros.test.ts), [restriccion](../../tests/modules/restriccion.test.ts) |
| Declared limits inside a definite integral | [integral-parametros](../../tests/modules/integral-parametros.test.ts) |
| Axis units and settings | [ejes-pi](../../tests/modules/ejes-pi.test.ts), [ajustes.test.cjs](../../tests/ajustes.test.cjs) |
| Exact math and CAS | [mate](../../tests/modules/mate.test.ts), [nucleo](../../tests/modules/nucleo.test.ts), [normal](../../tests/modules/normal.test.ts), [lector](../../tests/modules/lector.test.ts) |
| Module boundaries | [frontera](../../tests/modules/frontera.test.ts) |
| Interface languages | [i18n](../../tests/modules/i18n.test.ts), [paneles-info](../../tests/modules/paneles-info.test.ts), [ajustes.test.cjs](../../tests/ajustes.test.cjs) |
| DOM lifecycle | [scroller.test.cjs](../../tests/scroller.test.cjs) |
| Documentation gate | [docs.test.cjs](../../tests/docs.test.cjs), run with `node --test tests/docs.test.cjs` |
| Graph headers and reading-view routing | [limites-vista](../../tests/modules/limites-vista.test.ts), [cabecera.test.cjs](../../tests/cabecera.test.cjs) |

## Coverage scope

`npm run test:coverage` builds separate main/zoom test bundles with inline source
maps, then runs those suites, UI and tooling tests under [c8](https://github.com/bcoe/c8#readme).
It also runs `test:worker`, using the same browser bundle with inline maps through
Node threads. The coverage adapter loads that bundle as a separate file so its
mapping offsets remain intact, and snapshots V8 counters before posting completed
responses. Forced termination can lose counters from unfinished work; these
snapshots do not turn cancellation into evidence of executed downstream branches.
It writes `coverage/index.html`, `coverage/coverage-summary.json`,
`coverage/coverage-final.json` and `coverage/lcov.info`. All reports, raw V8 data and
coverage-only bundles remain under the ignored `coverage/` directory.

The include set is `main.ts` and `src/**/*.ts`, excluding declaration files. The
configuration includes unexecuted files as zero coverage; it does not report only
the mathematical modules reached by the tests. Generated bundles and dependencies
are excluded after source-map remapping. A missing source map or a report containing
only bundles would invalidate this baseline.

Before reporting, the tool normalizes Node's cached source-map `file://` URLs into
filesystem paths. This prevents the post-remap filter from discarding function
and branch counters in multi-source bundles while leaving default line counts
at 100%. The offsets, mapping data and execution counts are unchanged; a tooling
regression checks that property. The command also rejects a report that omits
source files, has no executed functions/branches, or lacks executed worker-entry
functions. `npm run coverage:report`
regenerates a report from existing V8 data without rerunning tests; it does not
refresh stale execution evidence.

The existing UI tests execute some bundled modules through VM doubles without
source maps. Those assertions still run, but their generated-code execution is
not credited to the corresponding TypeScript source. Host coverage can therefore
understate those tests. Browser layout, real Markdown rendering and physical
touch are not covered by this Node report. Keep these limits separate from the
test pass count, and retain Obsidian validation for user-visible changes.

No percentage threshold is imposed yet. Establish a measured baseline and close
specific gaps first; raising a number is not proof of mathematical correctness.
Coverage adds overhead, so it is separate from `npm run check`.

The measured symbolic baseline, external comparison contract and reproducible
commands are in [symbolic validation](symbolic-validation.md). The main suite
compares against the recorded exact SymPy fixture without requiring Python;
`test:differential` recomputes that fixture independently and fails if it differs.
Neither command treats agreement or point sampling as a production certificate.

## Register a suite

The main runner is synchronous and minimal. Tests import `describe`, `test`,
`assert`, `igual`, or `aprox` from [tests/runner.ts](../../tests/runner.ts).
A new suite must be imported by [tests/motor.test.ts](../../tests/motor.test.ts).
Do not call `resumen()` inside an individual module or pass an asynchronous
callback to this synchronous runner. UI tests use Node's test runner separately.

For a mathematical regression, assert independently justified values **and**
domain behavior. Include a point at a removed denominator, a root boundary, or
both sides of a pole when relevant. A formatted string alone cannot establish
that two expressions represent the same function.

## Exponential enclosure regression oracle

`npm run test:exponential-differential` checks admitted rational exp enclosures
against mpmath 1.3.0 at 4096 and 4352 working bits. Install the reference in an
isolated Python environment and select it with `LMATH_PYTHON` or `PYTHONPATH`.
The script checks positive/negative arguments, dyadic reduction boundaries,
tiny arguments and absolute binary widths from 1 to 1024. It also runs each
source-bound certificate checker and writes
`tmp/cas-expansion/exponential-reference.json` with source hashes, warm timings
and a separate provider bundle measurement. Run it separately from other tests
or benchmarks when using its timings. Numerical reference agreement is
regression evidence; the directed Horner polynomial and proven Taylor remainder
supply the mathematical enclosure check. Complex values, general function ASTs,
mobile timing and allocation measurements are outside this increment.

## Logarithmic enclosure regression oracle

`npm run test:logarithm-differential` uses mpmath 1.3.0 at 4352 and 4608 working
bits to contrast positive-rational natural logarithm enclosures at 1..1024 absolute
binary bits. Select the isolated Python reference with `LMATH_PYTHON` or
`PYTHONPATH`. The input set includes dyadic reduction boundaries, rational
arguments above/below one, values differing from one by 2^-1000 and scales up to
2^4096. Each source-bound finite Horner/remainder certificate is checked
separately. Numeric agreement is regression evidence, not the mathematical proof.
The report `tmp/cas-expansion/logarithm-reference.json` records source hashes,
an isolated facade bundle and separate generation/checking versus warm proof-cache
timings. Run this command alone when using its timing data. These timings exclude
transport, DOM, GPU, mobile and allocation measurements.

## Certified trigonometric numerical regression

`npm run test:trigonometric-differential` contrasts exact-rational sine/cosine
requests at 1/64/256/1024 binary absolute bits with mpmath 1.3.0 at 4352/4608
working bits. It checks each final width independently with Python Fraction,
requires stable references, and rejects false bounds and changed sources. Cases
include every quadrant, angles near rational approximants to pi/2, negative
inputs, values through 2^1000 and tiny rational angles. The kernel independently
checks source-bound finite Horner/remainder certificates; numerical agreement
is additional regression evidence. Report:
`tmp/cas-expansion/trigonometric-reference.json`. Its separate warm timings
include admission, exact halving, generation and independent checking; they
exclude result caching, worker transport, DOM/GPU/mobile and allocations.
Cell reservations are not heap bytes. The isolated facade size is not the
incremental production bundle cost. Run this command alone for timings.

## Selected algebraic root enclosure oracle

`npm run test:algebraic-enclosure-differential` checks exact rational final
widths and source-selected roots independently with SymPy 1.14.0. Isolated
polynomials use square-free root counts on the original `(a,b]` and the final
closed interval. Radical bounds use exact monotonic powers on their declared
real branch. Cases include excluded original left roots, repeated factors,
near collisions and general polynomials, at 1/64/256/1024 binary absolute bits.
No floating samples supply the proof. Requests may fail with a typed resource
limit; this is not an unrestricted numerical solver or multiplicity report.
The source-hashed report is `tmp/cas-expansion/algebraic-enclosure-reference.json`.
Run this command alone for timing: it measures warm admission, refinement and
independent checking, without a root-result cache, worker transport, DOM, GPU,
mobile or allocation evidence. Cell reservations are not heap bytes.

## Compositional real evaluation regression oracle

`npm run test:real-evaluation-differential` contrasts complete source ASTs with
mpmath 1.3.0 at 4352 and 4608 working bits, with SymPy 1.14.0 selecting
exact algebraic literals. It covers real radicals, phi, all six registered circular
inverses, all nine registered hyperbolic/inverse hyperbolic functions, trigonometric functions,
near-pole quotients, real atan2 axes/quadrants and both sides of its negative-axis
cut, nested exp/log, composed
positive bases, integer powers, abs, exact large integers and cancellation near
zero, at requested absolute binary widths of 1, 64, 256 and 1024 bits. Added
relative-only/mixed requests use the same precisions, including exact zero,
`exp(2^-1000)-1`, magnitudes scaled by `2^±500`, and closed simultaneous
substitution ASTs. Python `Fraction` checks the final width independently:
absolute OR relative times the minimum magnitude of the entire enclosure.
Three offers that numerically contain the correct value must still fail this
precision rule and the kernel verifier; zero-overlap is not relative accuracy.
These checks complement the separate source-AST numerical oracle. It also
contrasts 486 strict comparisons of affine natural logarithms, including negative
and fractional coefficients and nested positive algebraic/transcendental/trigonometric arguments, with the source AST
oracle. Nonzero oracle signs must be stable at both high working precisions;
unknown answers do not pass those supported comparison cases. The kernel
independently replays the certificate tree, including every primitive witness;
numerical agreement is additional regression evidence. Singleton rational
results use a declared oracle rounding tolerance because two finite-precision
computations need not round alike; exact kernel arithmetic proves those values.
The source-hashed report is `tmp/cas-expansion/real-evaluation-reference.json`.
It records warm provider timings including admission, refinement and independent
checking, separately from worker/native/UI benchmarks. Run it alone for timing.
The private sign cache recognizes reordered sums/products without dropping any
operand. Public requests and independently supplied certificates still replay
the original ordered tree. Unit tests check warmed reordered queries under a
smaller operation budget, current cancellation/exhaustion and added domain holes.
The productive text adapter directly verifies an already finished absolute-value
rewrite instead of building a search frontier. Other applicable identities keep
the search. Its optional compatibility formatter uses only the first half of the
unchanged 24 ms deadline; mandatory source/text/LaTeX checks retain the remaining
time. Native first-load regressions must be checked on the uninstrumented bundle.
Resource cell counts are reservations, not allocations or heap bytes. The
isolated facade bundle includes the notation reader, checked comparison consumer and shared machinery and is
not the production bundle increment. `acot` uses the existing continuous real
range (0, pi); the reference implements pi/2-atan(x) explicitly. Branch-boundary
crossings trigger refinement, and actual domain failures survive zero folding.
Formal scoped substitution, dependent substitution values, unregistered
reciprocal inverse hyperbolics and native-mobile measurements remain pending.
Complex requests have their own separate reference below.
Relative-only accuracy cannot be inferred from a non-singleton
interval crossing zero.

Real and complex refinement now use exact final-width/tolerance bit-length
estimates to schedule the next working precision after a completed but overwide
enclosure. These are scheduling hints, not certificates. Unresolved relative
magnitude and uncertain branches retain geometric refinement; the unchanged
source replay and final-width checks alone accept a result. Budget regressions
check tiny 1024-bit relative requests under 400000 operations without raising
production limits.

## Explicit complex evaluation regression

`npm run test:complex-evaluation-differential` evaluates the original source AST
independently with mpmath 1.3.0 at 4352/4608 working bits. SymPy 1.14.0 selects
real algebraic literals and reads exact displayed rational complex text.
The cases distinguish exact values on a cut from both lateral approaches,
principal complex roots from signed real odd roots, poles, the origin,
cancellation and tiny relative-only values. Python Fraction checks the final
maximum coordinate width against absolute OR relative tolerance; the relative
scale is the maximum of the minimum absolute magnitudes of each coordinate
over the entire offered rectangle. It also independently reads directed decimal
presentation text and checks containment. Numerically agreeing overwide offers
must fail precision. Changed source/branch/coordinate/witness trees are rejected
by the kernel checker. Singleton numerical agreement uses a declared 2^-2000
rounding tolerance and does not replace exact kernel proof.

Use `LMATH_PYTHON` or `PYTHONPATH` for an isolated reference environment; the
plugin gains no Python runtime dependency. The report is
`tmp/cas-expansion/complex-evaluation-reference.json`. Both real and complex
reference commands fingerprint the complete source tree before/after running.

`tools/medirElementalesCAS.cjs` also measures productive atan2 signs under the
existing 24 ms admission deadline. Its first-per-family sample may reuse module
or proof caches warmed by previous families; it is not process-cold evidence.

`npm run medir:complex-evaluation` separately records cold numerical calls in
fresh child processes and 15 warm samples after three warmups, with source
stability checks. Cold excludes process startup, module loading and parsing.
Generation and independent replay are included; presentation rows share the
same resource session and include its extra replay and directed writing.
Explicit research budgets are recorded without changing production deadlines.
The report `tmp/cas-expansion/complex-evaluation-performance.json` is desktop
Node evidence, excluding worker transport/startup, Obsidian/MathJax, mobile,
GPU and heap allocation bytes. Cell counters are reservations, not bytes.


## Certified real ranges and roots

`npm run test:real-roots-differential` checks original-source root enclosures
against SymPy 1.14.0 and mpmath 1.3.0 at 4352/4608 bits. The independent reference
checks rational multiplicity and holes, selected transcendental families,
near-coincident roots, closed endpoints, tiny relative roots and precision through
1024 bits. Affine sine/cosine powers additionally exercise complete periodic
families, exact multiplicities, negative slopes, consecutive indices and outside
neighbours. Fraction arithmetic checks final location width and the actual
six-decimal outward presentation separately. Range samples and numerical root
agreement are regression evidence, not interval inclusion or completeness proofs.
The kernel checker separately proves source binding, domains, existence,
uniqueness, contraction, exact partition coverage and declared partiality.
Malformed/altered proofs, budget exhaustion and cancellation have dedicated tests.
Report: `tmp/cas-expansion/real-roots-reference.json`.

`npm run medir:real-roots` measures the kernel, productive text and actual host
calculation sequentially. Cold numerical calls use fresh processes, excluding
startup/module loading and kernel parsing. Three warmups precede fifteen samples;
p50/p95 include generation, source replay and the route's presentation. The
1024-bit kernel uses explicitly declared research budgets; text/host retain
default 200000 operations and 250 ms. These desktop Node measurements exclude
worker transport/startup, DOM/MathJax, mobile and heap allocation bytes.
Report: `tmp/cas-expansion/real-roots-performance.json`.

`npm run test:obsidian` now opens the actual notable-points popups and checks
ln(2)'s outward enclosure, a double root, a canceled root excluded from the
original domain, seven double periodic roots, a parameter update and a 390-px
viewport. It uses real MathJax,
native controls and workers, with screenshots and lifecycle observations. A
desktop narrow viewport is not native mobile or touch evidence.

## Read the fuzzer correctly

The default seed is `12345`, with 500 generated cases per generator. It prints its
table after the computation, so a quiet terminal does not mean it is stuck.
Runtime depends strongly on the machine and can be tens of minutes.

`UNSOUND` counts complete answers that violate the original equation. `error`
counts exceptions and also needs investigation. The process exit status now
fails on either `UNSOUND` or execution errors. `vacuo` means no
usable comparison points were found and is not evidence of correctness.

For a reproducible reduced diagnostic after bundling the fuzzer:

```sh
node tests/.bundle.fuzz.cjs 12345 20
```

Record the seed and case count; this smaller run does not replace a full check.
The battery checks a different property: whether expected real solutions are
represented, not merely whether returned candidates are valid.

## Golden outputs and compatibility

[tests/oro](../../tests/oro/) separates the corpus, serialized outputs, semantic
oracle and change classifier. `npm run oro` **rewrites** the golden files; it is
not a normal verification command. Understand and review a changed expectation
before accepting new output.

Some reader tests record known differences between the current and replacement
parsers, including defects in the current parser. A passing test of old behavior
does not certify that behavior as mathematically correct. Read
[known limitations](../KNOWN-LIMITATIONS.md) before changing those expectations.

## Slider roots and exact rational integral display

Run `npm run test:parameters-differential` with SymPy 1.14.0 available to Python.
The reference constructs coefficients directly from the original decimal strings,
independently differentiates the displayed primitive and checks its endpoint
values. It also checks both real evaluators over a sequence of slider indices.
The report is `tmp/cas-expansion/parameter-exact-reference.json`; source hashes
bind its measurements to the implementation that ran.

`npm run test:obsidian` includes the negative-index root and the normalized
rational integral. It moves actual sliders through CDP, checks plotted blue
pixels on both sides of the origin, reads actual MathJax operator/primitive
output, and rejects stale integral results after a parameter changes. Its
isolated Obsidian profile disables Chromium background timer throttling so
another open window does not suspend the test renderer. This does not change
the installed plugin's timing limits or establish mobile performance.

## Certified complex polynomial roots

`npm run test:complex-roots-differential` checks 156 requests, including repeated
factors, degree 16, irrational cubic/quintic roots, zero roots and 1..1024-bit
absolute/relative requests and 24 generated polynomials (seed 20261012).
SymPy reconstructs the original polynomial and
square-free multiplicities. Independent Python Fraction arithmetic replays the
strict Rouché inequality and separation/degree counts. Two mpmath polyroots
calculations at 1408/1536 bits supplement that exact proof for the original corpus,
with a separately declared 1200-bit stability comparison. An additional 59
conditioned quadratic requests use 4352/4608-bit references and 2000-bit absolute
stability comparisons. They include coefficients below binary64 range, near
collisions, very unequal real roots, signed rational contents, multiplicities
and absolute/relative/mixed precision. Seventeen altered certificates are rejected.
The tool also checks final widths and directed presentation. Report:
`tmp/cas-expansion/complex-roots-reference.json`. Numerical comparisons never
establish universal convergence of the seed search or replace the exact proof.

`npm run medir:complex-roots` runs sequential desktop Node measurements: first
calculation in a fresh process, three warmups and fifteen warm samples. Parsing,
startup, module loading, worker transport, DOM and mobile are excluded. Production
and research resource rows are labelled separately; limits are never increased
implicitly. Report: `tmp/cas-expansion/complex-roots-performance.json`.

`npm run medir:cold-signs` records five separate fresh-process first productive
calls for each inverse/atan2 sign family, excluding process startup/module load.
Each sample runs actual text and LaTeX consumers, under their unchanged 24-ms
cooperative limits. It reports retained inputs explicitly; warm p50/p95 use
fifteen samples after three warmups. Report:
`tmp/cas-expansion/cold-sign-production-performance.json`. This is desktop Node
evidence, separate from the real Obsidian inverse/hyperbolic/atan2 fixtures.

## Report validation honestly

For source-only CAS changes, `node tools/probarCASMemoria.cjs` executes the
existing main TypeScript suite using an in-memory bundle (`write: false`). Pass
explicit existing `tests/modules/name.test.ts` paths to select smaller suites.
It does not replace the plugin build or saved test bundles. This is Node source
validation; it does not validate the installed `main.js`, real worker transport,
Obsidian rendering or mobile.

`node --test tests/cas-execution.test.cjs` checks the bounded execution contract,
the polynomial compatibility adapter and the isolated numerical providers. Its
module-isolation assertions concern emitted executable modules, not unused
type declarations or the independence of every export in the public facade.

`node --test tests/cas-finite-evaluation.test.cjs` exercises the optional finite
numeric profile, default tracing compatibility, signed zero, nonfinite operand
propagation and the isolated constant-admission adapter. A finite-profile NaN
does not classify domain failure versus overflow. These tests do not activate
the adapter in the plugin or establish compatibility of all constant syntax.

P3b adds `tests/cas-numerical-diagnostics.test.cjs` and
`tests/cas-native-constants.test.cjs`. The first exercises the same own emitter
with typed numerical observations, including compensable overflow, masked source
guards, input arity, IR snapshots, independent requests and escaping programming
errors. The second blocks MathJS operations in actual constant and parameter
consumers; 64 seeded parameter states produce 128 observed Node scalar outputs.
This replay does not validate slider interaction or rendered Obsidian graphs.
Run all stage checks with
`node --test --test-name-pattern="^P[0-4][a-z]?:" tests/tooling.test.cjs`.
The constant differential records intentional rejection fixes separately from
finite-value differences. Numerical guard observations are not certificates of
the real source domain or correct rounding. New reports live under
`tmp/math-core-p3b-2026-10-17T19-05-16-597Z/`; earlier evidence stays unchanged.

P4's `tests/cas-bounded-numeric-reader.test.cjs` exercises typed outcomes from
the existing numerical reader, shared sessions, persistent interruption, final
deadline checks, unchanged ceilings and budget validation before capping. The
constant tests also block MathJS operations after actual timeout and exact
metadata exhaustion. They retain calculated-exponent and other unsupported
compatibility families; unsupported rational admission is not a domain proof.
Reports for this increment live separately under
`tmp/math-core-p4-2026-10-17T19-22-22-994Z/`. Controlled-clock cases prove resource
semantics, not wall-clock latency. Parsing is still preparation, never sampling.

`npm run test:normal-order-differential` uses Python Fraction and SymPy to check
168 explicit/generated sums (seed 20261013). The productive text and presentation
passes preserve signed term multiplicities, root calls and written exact exponent
ASTs; the kernel retains its existing domain-safe normalization. It checks exact
descending degrees and equality on the positive common domain, and separately
checks the four actual productive examples and idempotence. This finite
reference supplements the unit checks for mixed variables, negative coefficients,
negative exponents, equal powers, structural order laws, undefined values and
fractions that binary64 cannot distinguish. Report:
`tmp/cas-expansion/exponent-order-reference.json`.

`npm run test:reciprocal-hyperbolic-differential` independently checks 83 real
enclosures, 66 binary64 input/function pairs including signed zero, subnormals,
nearby excluded endpoints and maximum finite magnitudes, and ten symbolic
derivative/primitive identities covering every real component. mpmath runs at
4352/4608 bits, Fraction checks final absolute OR relative width, and exact binary64
rationalization avoids decimal/subnormal input loss. Sixteen altered certificates
or source bindings are rejected by the kernel checker. Report:
`tmp/cas-expansion/reciprocal-hyperbolic-reference.json`. The primitive reference
does not introduce visual indefinite integrals. `medir:cold-signs` also includes
the three reciprocal inverse consumers under their unchanged 24-ms limits.

The native Obsidian corpus includes the displayed `x*sqrt(x)+3*x` order and all
three real inverse sign results with actual MathJax. Run the full corpus after a
build before treating its report as current. Source/report/bundle identity checks
include these new references; older hashes do not validate changed sources.

Record the commands, outcome, seed/corpus where applicable, and manual Obsidian
checks. Distinguish a pure function probe, an oracle result, and an observed graph.
Neither Node suites nor DOM doubles establish visual correctness on mobile,
community themes, touch input, or actual asynchronous Obsidian rendering.

The repository's current GitHub workflow attests published release assets; it does
not run these suites on every pull request. Local verification remains necessary.

The relocated ESLint audit runs from the repository root with
`npm --prefix .dev/scripts/eslint/eslint-audit run lint:all` (or `lint:json` for code diagnostics). It uses a separate
type project, never uses `--fix`, and fails on any warning. Its README documents
the generated-file exclusions and precise CLI/worker/compatibility exceptions;
unsafe typing and security checks remain active. The 2026-10-14 repair evidence
is in `tmp/eslint-audit/summary.json`, `validation.json` and `measurements.json`.
Native validation identifies the separately built candidate and its hash in
`tmp/cas-conditioning/native-browser.json`, rather than assuming that a build
replaced the shared main.js.


Symbolic-first system adoption: existing canonical capability entries were extended.
`node tools/probarCASMemoria.cjs tests/modules/sistemas-simbolicos.test.ts tests/modules/pareja-afin.test.ts`
checks exact points, original holes, long decimals, proved empty sets, altered
certificates, budgets/cancellation and 64 seeded affine log families (20261025).
Mathematical routing assertions use a restored deterministic clock; they do not
establish wall-clock success. `node --test tests/system-symbolic-routing.test.cjs
 tests/system-conjuntos.test.cjs` checks actual routing and displayed text/TeX
with a numerical-scan trap and DOM doubles. The independent-bundle suite rejects
MathJS/host/Obsidian runtime imports for the own adapter only. Sequential normal
clock cold/hot measurements, source pins, failures and reference checks are kept
in `tmp/symbolic-solver-2026-10-21T20-59-13-579Z/`. Cold exhaustion under the
unchanged 24-ms cap remains a budget outcome, not a false complete solution.


Algebraic system follow-up: `tests/modules/transporte-sistemas.test.ts` tests the
shared-generator transport, original-domain membership, tampered certificates,
close exact points, projections, pending candidates and typed interruptions.
`tests/modules/tangente-exponencial.test.ts` tests the admitted global theorem,
wrong slopes, offsets on both sides, tiny coefficients and altered witnesses.
`tests/system-algebraico-independencia.test.cjs` blocks external runtime imports
for these own APIs. The actual system panel tests intentionally now expect a
proved empty exp/log/identity result and exact correlated cubic coordinates.
Semantic fixed clocks are separate from sequential production-clock measurements.
The new dated `tmp/algebraic-system-2026-10-22T01-22-47-237Z/` evidence retains
failed pre-adoption tests and the rational-coordinate regression/correction.
