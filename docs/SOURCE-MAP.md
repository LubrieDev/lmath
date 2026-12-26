# Source map

[Documentation index](README.md) · [Architecture overview](Architecture-Overview.md)

The plugin entry point is [main.ts](../main.ts), at the repository root. It loads
settings and registers the six Markdown code blocks. `src/` holds implementation;
contributor documentation belongs here in `docs/`.

## Responsibilities

| Directory | Owns | Guide |
|---|---|---|
| [src/algebra](../src/algebra/) | Current parser, evaluator, native compiler, simplifier, expression utilities, LaTeX | [Algebra](modules/algebra.md) |
| [src/solver](../src/solver/) | Solving, conditions, derivatives, integrals, function analysis | [Solver](modules/solver.md) |
| [src/expresiones](../src/expresiones/) | Polynomials in several letters and their factors, exact simplification with its conditions and steps, exact zeros | [Exact algebra](TECHNICAL-REFERENCE.md#84c-exact-algebra) |
| [src/math](../src/math/) | Exact arithmetic, polynomial roots, systems, symbolic values | [Math](modules/math.md) |
| [src/CAS](../src/CAS/) | Symbolic core under development and its public facades | [CAS](modules/cas.md) |
| [src/engine](../src/engine/) | Graph objects, contracts, providers, tracing, scene, camera, rendering | [Engine](modules/engine.md) |
| [src/host](../src/host/) | Obsidian lifecycle, settings, panels, controls, block adapters | [Host](modules/host.md) |
| [src/trig](../src/trig/) | Unit-circle model, values, interaction and drawing | [Trig](modules/trig.md) |
| [src/vector](../src/vector/) | Vector input, analysis, notation and drawing | [Vector](modules/vector.md) |
| [src/i18n](../src/i18n/) | Text contracts and English, Spanish, Brazilian Portuguese, German, Simplified Chinese, Hindi, Russian, Indonesian, Japanese, Korean, French, Arabic, Italian, Turkish resources | [UI](development/ui-and-styles.md) |
| [src/tools](../src/tools/) | Shared transform-tracing logic | [Debugging](development/debugging.md) |

## Files outside src

| Location | Purpose |
|---|---|
| [manifest.json](../manifest.json) | Obsidian plugin ID, version, minimum app version, platform declaration |
| [package.json](../package.json) | Dependencies and actual build/test commands |
| [styles.css](../styles.css) | Styles shipped with the plugin |
| [tools](../tools/) | Node CLI entry points for diagnostics |
| [tools/build.cjs](../tools/build.cjs) | Shared production build and in-memory bundle analysis |
| [tools/medirEvaluacion.ts](../tools/medirEvaluacion.ts) | Reproducible preparation/evaluation/tracing workload timings |
| [tools/coverage.cjs](../tools/coverage.cjs), [.c8rc.json](../.c8rc.json) | Coverage-only source-mapped test bundles and reporting scope |
| [tests/modules](../tests/modules/) | Unit and regression suites |
| [tests/oro](../tests/oro/) | Corpus, golden outputs, semantic comparison |
| [tests/referencia](../tests/referencia/) | Historical sampler and integration-test reference adapters |
| `main.js` | Generated, ignored plugin bundle; `npm run build` creates it from TypeScript |

## Source and generated artifacts

| Location | Source or output | Role |
|---|---|---|
| `main.ts`, `src/`, `styles.css`, `assets/` | Maintained source | Plugin code, styling, icons and embedded font sources |
| `package-lock.json`, `tsconfig.json` | Maintained configuration | Reproducible dependency resolution and type-check scope |
| `tools/*.cjs`, `tools/*.ts`, `tools/oraculoSimbolico.py` | Maintained tools | Build, documentation, coverage, diagnostics and external oracle |
| `tests/*.test.cjs`, `tests/*.ts`, `tests/modules/` | Maintained tests | Node test entries, the custom runner and registered suites |
| `tests/referencia/`, `tests/oro/dorados/` | Maintained reference data | Independent adapters, generator and reviewed exact/golden fixtures |
| `main.js` | Generated plugin bundle | Built locally; normally ignored, also attached as a release asset |
| `tests/.bundle*.cjs`, `tools/.*.cjs` | Generated CLI/test bundles | Build and execute through the scripts in `package.json` |
| `tmp/bundle/`, `tmp/bench/`, `tmp/cas-worker/` | Generated analysis/worker artifacts | Bundle reports, benchmark bundles and the opt-in worker |
| `coverage/` | Generated coverage | Mapped reports and raw execution data; not plugin source |
| `data.json` | Local persisted plugin settings | Owned by the test vault; not required to build or contribute |

See [.gitignore](../.gitignore) for actual ignore rules. Ignore rules do not
untrack files already present in Git; inspect `git status` before staging. The
project has no application server, npm `start` script or watch build. Obsidian
loads the built CommonJS plugin. There is no configured formatter/lint script.

## Find a component by responsibility

| Responsibility | Implementation entry | Guide |
|---|---|---|
| Plugin registration and persisted settings | [main.ts](../main.ts), [ajustes.ts](../src/host/ajustes.ts) | [Host](modules/host.md) |
| Header/body preparation and block lifetime | [MotorExperimental.ts](../src/host/MotorExperimental.ts), [cabeceraGraph.ts](../src/host/cabeceraGraph.ts) | [Runtime flows](development/runtime-flows.md) |
| Restriction, parameter, equation and object parsing | [engine/parsing/](../src/engine/parsing/) | [Engine](modules/engine.md) |
| Expression input, mathjs/native evaluation and output | [algebra/](../src/algebra/) | [Algebra](modules/algebra.md) |
| Solve, domain guards, derivative and primitive | [solver/](../src/solver/) | [Solver](modules/solver.md) |
| Equation-based solutions and exact coordinate forms | [math/](../src/math/) | [Exact math](modules/math.md) |
| Replacement expressions, bridges and exact readers | [CAS/](../src/CAS/) | [CAS](modules/cas.md) |
| Transformation search and independent verification | [CAS/transformar/](../src/CAS/transformar/) | [Transformations](development/symbolic-transformations.md#responsibilities) |
| Exact polynomial providers, calculus and presentation | [exactos/](../src/CAS/transformar/exactos/), [calculo/](../src/CAS/transformar/calculo/), [presentacion/](../src/CAS/presentacion/) | [Transformations](development/symbolic-transformations.md) |
| Active certified derivative consumer | [derivadaTexto.ts](../src/CAS/consumidores/derivadaTexto.ts) | [CAS](modules/cas.md) |
| Opt-in mathematical execution protocol/service/worker | [ejecucion/](../src/CAS/transformar/ejecucion/) | [Worker contract](development/symbolic-transformations.md#optional-mathematical-worker-execution-e16) |
| Native integral worker, scheduler and lifecycle | [host/cas/](../src/host/cas/) | [Native adoption](development/symbolic-transformations.md#native-integral-worker-adoption-m1) |
| Numerical graph oracles | [engine/fields/](../src/engine/fields/) | [Engine](modules/engine.md) |
| Strategy selection, geometry and sampling | [composicion.ts](../src/engine/app/composicion.ts), [providers/](../src/engine/providers/), [tracing/](../src/engine/tracing/) | [Engine](modules/engine.md) |
| Scene, camera, gestures and canvas | [scene/](../src/engine/scene/), [interaction/](../src/engine/interaction/), [rendering/](../src/engine/rendering/) | [Engine](modules/engine.md) |
| Step-by-step working of systems, derivatives and integrals | [desarrollo/](../src/desarrollo/), [procedimiento.ts](../src/host/ui/procedimiento.ts) | [Working](TECHNICAL-REFERENCE.md#1212-step-by-step-working-srcdesarrollo) |
| Formula cards, panels, controls, icons and layout | [host/ui/](../src/host/ui/), [info/](../src/host/info/), [analysis/](../src/host/analysis/) | [UI and styles](development/ui-and-styles.md) |
| Chosen text font | [fuenteElegida.ts](../src/host/ui/fuenteElegida.ts), [fuentes.ts](../src/host/fuentes.ts) | [Fonts](TECHNICAL-REFERENCE.md#154-fonts-srchostfuentests--stylescss) |
| Image export: window, layout and composition | [exportar.ts](../src/host/ui/exportar.ts), [medidasLamina.ts](../src/host/ui/medidasLamina.ts), [lamina.ts](../src/host/ui/lamina.ts), [imagenFormula.ts](../src/host/ui/imagenFormula.ts) | [Image export](TECHNICAL-REFERENCE.md#154a-image-export-hostuiexportarts-and-laminats) |
| 3D graphs | [espacio/](../src/espacio/), [blocks/espacio.ts](../src/host/blocks/espacio.ts), [blocks/espacioSubida.ts](../src/host/blocks/espacioSubida.ts), worker in [host/espacio/](../src/host/espacio/), tools in [catalogo3d.ts](../src/host/herramientas/catalogo3d.ts) | [Three dimensions](TECHNICAL-REFERENCE.md#127-three-dimensions-srcespacio) |
| Complex numbers | [complejos/](../src/complejos/), [blocks/complejo.ts](../src/host/blocks/complejo.ts) | [Complex numbers](TECHNICAL-REFERENCE.md#129-complex-numbers-srccomplejos) |
| Matrices and linear systems | [matrices/](../src/matrices/), [blocks/matriz.ts](../src/host/blocks/matriz.ts) | [Matrices](TECHNICAL-REFERENCE.md#1210-matrices-srcmatrices) |
| Sequences | [sucesiones/](../src/sucesiones/), [blocks/sucesion.ts](../src/host/blocks/sucesion.ts) | [Sequences](TECHNICAL-REFERENCE.md#1211-sequences-srcsucesiones) |
| Level curves | [contorno/](../src/contorno/), [blocks/contorno.ts](../src/host/blocks/contorno.ts) | [Level curves](TECHNICAL-REFERENCE.md#1217-level-curves-srccontorno) |
| Differential equations | [diferenciales/](../src/diferenciales/), [blocks/edo.ts](../src/host/blocks/edo.ts) | [Differential equations](TECHNICAL-REFERENCE.md#1216-differential-equations-srcdiferenciales) |
| What's new window | [novedades.ts](../src/host/novedades.ts), [ui/bienvenida.ts](../src/host/ui/bienvenida.ts) | [Host](modules/host.md) |
| Exact values in ⓘ, short derivatives, exact limits | [formasExactas.ts](../src/host/cas/formasExactas.ts), [presentar.ts](../src/expresiones/presentar.ts), [limiteExacto.ts](../src/solver/limiteExacto.ts) | [Exact algebra](TECHNICAL-REFERENCE.md#84c-exact-algebra) |
| Algebra worksheet | [cuaderno/](../src/cuaderno/), [blocks/algebra.ts](../src/host/blocks/algebra.ts) | [Worksheet](TECHNICAL-REFERENCE.md#1213-algebra-worksheet-srccuaderno) |
| Calculator | [calculadora/](../src/calculadora/), [lenguaje/](../src/lenguaje/), [ui/calculadora.ts](../src/host/ui/calculadora.ts) | [Calculator](TECHNICAL-REFERENCE.md#1214-shared-language-calculator-and-algorithms-srclenguaje-srccalculadora-srcalgoritmo) |
| Algorithms and spreadsheet | [algoritmo/](../src/algoritmo/), [blocks/algoritmo.ts](../src/host/blocks/algoritmo.ts), [ui/hojaCalculo.ts](../src/host/ui/hojaCalculo.ts) | [Algorithms](TECHNICAL-REFERENCE.md#1214-shared-language-calculator-and-algorithms-srclenguaje-srccalculadora-srcalgoritmo) |
| Tensors | [tensores/](../src/tensores/), [blocks/tensor.ts](../src/host/blocks/tensor.ts) | [Tensors](TECHNICAL-REFERENCE.md#1215-tensors-srctensores) |
| Pointers over the plane | [assets/cursors/](../assets/cursors/), section 10 of [styles.css](../styles.css) | [Pointers](development/ui-and-styles.md#pointers) |
| Specialized angle/vector blocks | [host/blocks/](../src/host/blocks/), [trig/](../src/trig/), [vector/](../src/vector/) | [Trig](modules/trig.md), [vector](modules/vector.md) |
| Language contracts, resources and diagnosis translation | [i18n/](../src/i18n/) | [UI languages](development/ui-and-styles.md#interface-languages) |
| Production transform tracer and CLI output | [src/tools/](../src/tools/), [tools/trazar.ts](../tools/trazar.ts) | [Debugging](development/debugging.md) |

## Import boundaries

External consumers of `CAS/` enter through [api.ts](../src/CAS/api.ts) or
[api-legado.ts](../src/CAS/api-legado.ts). Host, trig, and vector consumers use
these facades for the mathematical operations checked by the
[boundary suite](../tests/modules/frontera.test.ts).

The CAS core cannot import the host, translations, rendering, or interaction.
Obsidian imports inside `src/` belong in `host/`; the root plugin entry point also
imports Obsidian. Geometry algorithms work through numerical contracts.

Selected helpers exported by `CAS/api` already run in the vector path; the new
reader and structural normalizer are not the default production pipeline.
The first certified derivative consumer
also uses the exact reader for small total rational polynomials in production.
Use `npm run build:analyze` to inspect emitted modules.

The migration is not complete: `algebra/` and `solver/` still implement the current
mathjs-based operations behind the production facade `CAS/api-legado.ts`; some
`engine/parsing/` helpers are shared with them.
The host still accesses numerical analysis in `solver/analisis.ts` directly.
The boundary tests explicitly allow some of these existing dependencies. Do not
interpret the directory names as proof that all dependency cycles were removed.

## Finding paths from older reports

| Before the September reorganization | Current location |
|---|---|
| `src/expr/` | `src/algebra/expr/` |
| `src/parser.ts`, `evaluador.ts`, `simplificar.ts`, `constantes.ts`, `degeneradas.ts` | Same basenames in `src/algebra/` |
| `src/formatoExpr.ts` | `src/algebra/formato.ts` |
| `src/compiladorNativo.ts` | `src/algebra/compilador.ts` |
| `src/latex.ts`, `src/latex/` | `src/algebra/latex.ts`, `src/algebra/latex/` |
| Root despeje, conditions, derivative, integration and analysis modules | `src/solver/` |
| `src/despeje/` | `src/solver/despeje/` |
| `src/core/` | `src/engine/` |
| `src/host-obsidian/` | `src/host/` |
| `src/render/muestreoExplicito.ts` | `tests/referencia/muestreoExplicito.ts` |

The old `GraphEngine` and WebGL implementation are retired from the source tree
and bundle. `MotorExperimental` is still the name of the active host adapter;
its name does not imply that another graph engine is selected by a feature flag.

