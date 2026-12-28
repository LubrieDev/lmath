# LMath — Architecture Overview

**Technical guide for version 3.0.1.** This map describes one version and is meant to be
edited along with the code; treat anything it says as true *of 3.0.1* and check it against the
paths it names. Companion to the
[Technical Reference](TECHNICAL-REFERENCE.md),
which has the detail.

[Documentation index](README.md) · [Module guides](README.md#module-references)

## Contents

- [Pipeline](#pipeline)
- [Rings and actual boundaries](#rings)
- [Symbolic layer](#symbolic-layer--ring-2)
- [Math engine](#math-engine--srcmath)
- [Geometry engine](#geometry-engine--ring-1)
- [Unit circle](#unit-circle--srctrig-rings-12)
- [Vectors](#vector-notation--srcvector-rings-12)
- [Host](#host--ring-3)
- [Invariants](#invariants)
- [Tests](#tests)

For a concrete source-to-render example and update lifetimes, read
[runtime flows](development/runtime-flows.md). Terms are defined in the
[contributor glossary](GLOSSARY.md).

Six Obsidian code blocks, one symbolic layer, one geometry engine, one math engine — and two
blocks with their own drawing paths. Since 2.0.0 there is also a seventh
thing in the tree, `src/CAS/`, which contains the replacement symbolic core. Its new API is
tested but is not yet the default runtime path; production consumers currently enter through
`src/CAS/api-legado.ts`, the temporary facade over the existing algebra and solver modules.

Selected `CAS/api` helpers also run in production (for example, exact vector
constants). The first certified consumer
activates the replacement reader for small total polynomial derivatives. The
general reader, structural normalizer and search are not the default pipeline.

---

## Pipeline

The source tree groups responsibilities under `host/`, `engine/`, `algebra/` and
`solver/`, alongside `math/`, `CAS/`, `trig/`, `vector/`, `espacio/`, `geometria/`, `complejos/`, `matrices/`, `sucesiones/`, `contorno/`, `diferenciales/`, `expresiones/`, `cuaderno/`, `i18n/` and `tools/`.
`main.ts` remains at the repository root. See [the source map](SOURCE-MAP.md) for
folder ownership and the dependencies retained during the CAS transition. The
reorganization changes locations and removes the inactive rendering fallback;
it does not switch mathematical algorithms or activate the replacement CAS reader.

The **graphing** blocks (`_graph`, `_system`, `_derivate`, `_integral`, `_limit`, `_sum`, `_taylor`):

```
block source
    │
    ├─ split into equations ─→ parse & normalize ─→ ObjetoMatematico
    │                                                    │
    │                                    ┌───────────────┴───────────────┐
    │                                    ▼                               ▼
    │                          LEFT: formula panel              RIGHT: canvas
    │                          simplify · solve for y           oracle → provider
    │                          derivative · integral            → tracer → Rama[]
    │                                    │                               │
    │                                    └──────→ LaTeX          renderer + overlay
```

`_trig`, `_vector`, `_graph3d`, `_geo`, `_complex`, `_matrix`, `_sequence`, `_contour`, `_ode`, `_algebra`, `_algorithm` and `_tensor` branch off at the first step and share none of it — no equation
split, no `ObjetoMatematico`, no oracle and no provider. `_vector`, `_geo`, `_complex`, `_matrix`, `_sequence`, `_contour` and `_ode` reuse the camera
and plane overlay; `_trig` has a fixed view; `_algebra`, `_algorithm` and `_tensor` have no plane of their own; `_graph3d` has its own meshes, camera and WebGL renderer. A unit circle is an `arc()` and a vector
is a segment:

```
block source
    │
    ├─ one line = one angle ─→ normalize & compile ─→ AnguloTrig[]
    │                                                    │
    │                                    ┌───────────────┴───────────────┐
    │                                    ▼                               ▼
    │                          LEFT: control panel            RIGHT: fixed canvas
    │                          reading · components           analytic figure,
    │                          angle slider                   no camera, no zoom
```

`_vector` takes the same shortcut, with two differences of its own: the block is a **list**
(one line, one card — not one formula per block), and its plane, while always present, only has
something on it when a line has numbers to draw:

```
block source
    │
    ├─ one line = one entry ─→ genus by letter case ─→ Entrada[]
    │                                                    │
    │                                    ┌───────────────┴───────────────┐
    │                                    ▼                               ▼
    │                          LEFT: one card per line       RIGHT: always a plane
    │                          \vec{v} · A · F(x,y)          arrows and dots,
    │                                                        MathJax names, ⓘ panel,
    │                          declared / deduced views       framed once, pan and zoom
    │                                                        (dimmed + reason if empty)
```

---

## Rings

Dependencies point inward. Enforced by import discipline.

| Ring | Content | mathjs | DOM |
|---|---|---|---|
| **0** | Contracts — pure types, zero logic, zero deps | no | no |
| **1** | Numerical tracing/discovery and geometry readers; scene, rendering and interaction | numerical algorithms: no; selected symbolic planning helpers in `engine/analysis`: yes or through `solver/` | Canvas and interaction adapters only |
| **1b** | Math engine (`src/math/`) — exact arithmetic, real roots, systems | selected equation/domain/branch readers and implicit analysis | no |
| **2** | Symbolic layer — parsing, algebra, LaTeX | yes | no |
| **2′** | `src/CAS/` — replacement symbolic core. Its new API is not yet the default production path; the legacy facade remains active during migration | only through its facades | no |
| **3** | Host — Obsidian plugin, settings, panels | indirect | yes |

The [boundary suite](../tests/modules/frontera.test.ts) enforces both directions
of the CAS boundary, selected host/trig/vector facade consumers, the directory
organization and Obsidian imports. Other ring expectations rely on discipline.
`engine/analysis/potenciaNula.ts` and `cerosTrigAfines.ts` inspect mathjs trees for
provider planning; `analisisDerivada.ts` delegates to `solver/analisis.ts`.
Keep those symbolic helpers distinct from oracle-only numerical algorithms.

---

## Symbolic layer — Ring 2

| Module | Role |
|---|---|
| `algebra/parser.ts` | LaTeX/Unicode → mathjs. The single normalization route every consumer shares. |
| `algebra/formato.ts`<br>`algebra/expr/` | Shared algebra toolkit: the flat node view (`algebra/expr/nodo`), sign interpretation, expansion guard, fractions, radicals. `formatoExpr` keeps serialization and canonical order and re-exports the rest, so every consumer still has one import. |
| `algebra/simplificar.ts` | Simplify, gated by a numeric equivalence check including non-finiteness. |
| `solver/despejar.ts`<br>`solver/despeje/`<br>`solver/despejeInverso.ts` | Solve for `y`: layer inversion, denominator clearing, affine-by-evaluation, radical rationalization. Every non-equivalence carries a guard or is rejected. `solver/despejar.ts` keeps the algorithm — everything to `D = lhs − rhs`, choose a strategy, validate; `solver/despeje/estrategias` holds the per-term strategies, `solver/despeje/verificacion` the numeric check, `solver/despeje/presentacion` the final tidying that only the panel sees. Two strategies recurse into the solver and receive it as an argument, so the cycle is in the signature instead of in the imports. |
| `solver/condiciones.ts` | Resolves the domain guards as one system of inequalities (sign table + intersection), so a domain reads `x ≥ √3`. |
| `solver/inecuacion.ts`<br>`solver/conjuntoReal.ts` | Solves an inequality in one variable: critical points, sign between them, union and intersection of intervals. |
| `solver/derivar.ts` · `solver/integrar.ts`<br>`solver/integral.ts` | Symbolic derivative and antiderivative; definite-integral notation and area. |
| `algebra/latex.ts` | The one typographic pipeline. Panel and plot never disagree because both start from the same normalized string. |
| `engine/parsing/restriccionDominio.ts` | The `{0 ≤ x ≤ 2π}` written next to the formula. What tells it from a LaTeX group is the comparator inside; it is split off before anything else reads the equation, and clipping is just NaN outside the interval (the parameter's domain, in parametric and polar curves). An interval it cannot read is never half-repaired: the equation comes back untouched and the group is flagged so the block says so out loud instead of coming up blank. |
| `engine/parsing/parametros.ts` | The `A = 1` declared above the formula. Split off before equations are, or it becomes the curve; the value is substituted into the text rather than passed in a scope, so the engine keeps seeing a one-variable function and keeps the fast compiler. Moving a slider replaces the scene and leaves the camera alone. |
| `engine/parsing/limitesVista.ts` | The optional `_graph(x1,x2:y1,y2)` header arguments or legacy `dom: xmin,xmax:ymin,ymax` body line. `host/cabeceraGraph.ts` reads the fence; the host validates the ranges before parameters and equations are split. Header endpoints accept either order; legacy ranges remain increasing. It supplies the camera's initial and home ranges and overrides auto-framing. Numbers mode preserves current ranges on resize; π and Both preserve equal scales and can expand a range. Pan/zoom remain free; the mathematical domain is unchanged. Invalid or duplicate directives use the translated classification veil. |
| `engine/fields/` | The mathjs boundary: expressions compiled into numeric oracles. Numerical tracing consumes those oracles rather than mathjs nodes. |

Shared normalization and validated native closures have bounded preparation caches;
scalar mathjs evaluations prepare only the injected bindings they use. Numerical
outputs and parameter values remain live. The production build is minified with
runtime names preserved. See [performance](development/performance.md) for limits,
measurements and compatibility evidence.

---

## Math engine — `src/math/`

Added in 1.4.0. It answers questions **from the equations**, never from the drawing, and it exists
because that distinction had been got wrong twice in the same way.

The solutions of a system used to be the crossings of the traced polylines, clipped to the visible
view (`engine/analysis/interseccionesRamas.ts`, which still does that job for the plane's markers).
That made a displayed value depend on where the polyline's vertices happened to fall — an
intersection at the origin read `(8.4e-6, 8.4e-6)` after a pan — and made *which* solutions existed
depend on the window. The `f(x)` of the crosshair had the same shape of defect, interpolated
between vertices. Both are now answered here.

| Module | Role |
|---|---|
| `racional.ts` | Exact rationals over `bigint`. `aNumero` is the single place where exactness is lost, and it is named so it can be found. |
| `polinomio.ts` | Polynomials in one variable over ℚ: gcd, square-free part, **Sturm sequences**, Cauchy bound, real-root isolation and refinement, exact rational roots. Sturm is what makes "all the real roots" a claim with a theorem behind it rather than an estimate — a sampling sweep cannot see a double root at all. |
| `polinomio2.ts` | Two variables, and elimination: substitution when a curve is explicit, **resultant** (Sylvester + fraction-free Bareiss) when neither is. |
| `extraer.ts` | Written equation → exact polynomial, or `null`. Carries fractions of polynomials, so `y = 1/x` stays on the exact path. Returning `null` is an answer: it sends the pair to the numeric route rather than approximating in silence. |
| `numerico.ts` | The non-polynomial route: deterministic sweep over a **constant** interval (±100), bisection, Newton, root/pole discrimination. Handles the three explicit shapes — `y = f(x)` against `y = g(x)` (sweep x), `x = f(y)` against `x = g(y)` (sweep y), and the mixed pair by **composition** (`f(g(y)) = y`) — so a vertical line is no longer out of reach. The last two are opt-in (`simetrico`) because they would otherwise pre-empt the exact answers the branch stage produces. Not complete over ℝ — no algorithm is — and the panel states the interval and the variable it searched. |
| `ramas.ts` | Written equation → the N equations it really represents. Reuses the solver for `y` (transposing x↔y when the unknown is the other one), expands the ± through `expandirDobleSigno`, and separates the `dom` domain guards so the caller can apply them as a predicate. This is the seam that was missing: the tracer already consumed equations in this form, the solver did not, and that asymmetry made the answer depend on how the user wrote the equation. |
| `simbolico/` | Exact values beyond ℚ. `valorExacto.ts` is the quadratic field `a + b√d` (canonical, so `√8` becomes `2√2` and `1/√2` becomes `√2/2` by construction); `raicesSimbolicas.ts` recovers the closed form of a polynomial's real roots by pairing conjugates and **verifying the candidate quadratic by exact division**; `polinomioExacto.ts` evaluates ℚ[x] inside that field; `constanteExacta.ts` recognises constants that are rational however they are written (`nthRoot(64,3)` is 4). |
| `resolverSistema.ts` | Classify, eliminate, solve, **verify**. Verification is not a formality: elimination genuinely produces false candidates (a resultant works over ℂ; clearing denominators invents solutions where the curve does not exist). Also applies the domain restriction, which is separated before solving and re-applied after. |
| `ordenada.ts` | The exact ordinate reader for the crosshair. Only for explicit `y = f(x)`; returns `null` otherwise, and the caller keeps reading the polyline. |

**Where the boundary is.** Exact arithmetic and real-root isolation for supported
polynomial/rational systems, with a degree-eight extraction cap, bounded recovery
and candidate verification. Preserve approximate/partial/unsupported result states;
this is not a completeness claim for every polynomial system. The
coordinates keep their **closed form** when they have one of degree ≤ 2 — `(7−√13)/2`, not
`1.6972243622680054`. Degree ≥ 3 (∛2), two different radicals (√2+√3) and transcendentals (π, e) have
no representation here and come out as decimals, marked as such. Viewport-independent but
interval-bounded for the rest. Silent about a non-polynomial implicit curve rather than guessing.
Parametric and polar curves do not reach it at all.

**The four rungs**, in the order `resolverBloque` tries them: exact direct → numeric direct → branches
→ symmetric numeric. The order is a contract, not a preference: each rung can solve things the next
one solves *worse*, so promoting any of them turns exact answers into approximate ones. That is not a
hypothesis — widening the second rung did exactly that, and the tests now pin it.

**Above the ladder, the `±` is expanded** (1.5.0). `y = ±⁴√(1−x⁴)` is not an equation but the family
of two, and the tracing side always knew that — it is why the plot draws both halves. The solver did
not, so a system whose two curves are odd listed one of its two symmetric crossings while the plot
drew the other: two halves of one engine disagreeing about how many curves are written. Branches stay
**grouped** by the equation they came from and pairing is group against group, never a branch against
its own sibling: where the two halves meet, the curve is closing on itself, not crossing another one.

---

## Geometry engine — Ring 1

| Module | Role |
|---|---|
| `engine/providers/` | One strategy per curve kind behind a single seam `geometria(viewport, tolerancia)`: explicit, implicit, rasterized, separable, periodic, parametric/polar, plus cache and union decorators. |
| `engine/tracing/` | Oracles → polylines: adaptive sampler, parametric sampler, continuation, marching squares. |
| `engine/discovery/` | Where is the curve? Sign-change seeds on a grid. |
| `engine/analysis/` | Geometry readers, numerical calculus analysis and selected symbolic provider-planning helpers. Intersections place visual markers; solution-panel answers come from the math engine. |
| `engine/scene/`<br>`engine/rendering/`<br>`engine/interaction/` | Scene orchestration and auto-framing; Canvas-2D renderer and overlay; camera and gestures. |

The overlay has one unit setting for both Cartesian axes: Numbers, π, or Both.
Numeric labels remain the default. Both picks the numerical or π step closest to
the desired zoom spacing. π and Both use a common tick step and equal camera scales
to keep the cells square, including on the vector plane. With written view bounds,
the camera expands the initial rectangle as needed to preserve the 1:1 scale.

---

## Unit circle — `src/trig/` (Rings 1–2)

Its own path, parallel to the engine. Three pure modules, a parser and a renderer.

| Module | Role |
|---|---|
| `bloqueTrig.ts` | Block source → angles. One line, one angle; no options syntax, so the block cannot grow one. The only module here that compiles expressions (Ring 2). |
| `modeloTrig.ts` | Everything derivable from an angle, once: point, quadrant or half-axis, reference angle, turns, the six ratios. Undefined ratios are `null`, never a huge number. |
| `exactosTrig.ts` | The 7 first-quadrant notables tabulated; the other 17 derived by reduction and sign. Exactness is granted by the *text* of the angle, never by proximity to a nice value. |
| `interaccionTrig.ts` | Drag, magnet, slider range and animation step — all DOM-free, so the rules are testable and only the event wiring lives in the host. |
| `renderTrig.ts` | Canvas-2D figure with a fixed framing, and the single function that writes an angle in degrees. |

---

## Vector notation — `src/vector/` (Rings 1–2)

Its own path too, and the smallest in the plugin: four pure modules. The host
owns its interactive camera and UI state.

| Module | Role |
|---|---|
| `bloqueVector.ts` | Block source → entries, and entries → what the plane can draw. The genus of a line is the **case of its first letter** (lowercase a vector, uppercase a point), overridden by arguments (a field) or by an explicitly written arrow. Two passes, so `AB` may precede the points it names. Ring 2: the only module here that compiles expressions. |
| `latexVector.ts` | Entry → LaTeX, both for its card and for its name on the plane, delegating every expression to `algebra/latex.ts` so a component is typeset as it would be in any other block. Notation the normalizer cannot read (`\nabla`) is passed to MathJax verbatim instead of being degraded. |
| `renderVector.ts` | Canvas-2D arrows with filled heads and dots for points; the *positions* of the names (which the host sets in MathJax over the canvas, so they are the same letters as the cards); and a framing computed once from the drawing — which may zoom out as well as in, because a finite set of arrows is fully known. The plane is always drawn; when there is nothing to put on it the host dims it and says why. |
| `analisisVector.ts` | What follows from the drawing, for the ⓘ panel: magnitude, direction, unit vector; for exactly two arrows the dot product, angle, determinant and areas; for exactly two dots the distance and midpoint. No new vector is created here — that is the block's line, not a limitation. |

---

## Host — Ring 3

| Module | Role |
|---|---|
| `main.ts` | Registers the six block languages and the settings tab. One string discriminant per block selects the mode. |
| `host/MotorExperimental.ts` | The adapter proper: `process(source, el, ctx)` for the four blocks that plot a curve, plus the class the plugin instantiates. Everything it owns is three things — the plugin, the mode, a getter for the live settings — declared as the `Motor` contract in `contexto.ts`. |
| `host/contexto.ts` | What a block needs from the adapter, and nothing more. The modules below depend on this interface rather than on the class, which is what keeps the graph acyclic. |
| `host/blocks/` | `_trig` and `_vector` end to end, with analytic drawing. Both share the frame; `_vector` also reuses the engine's camera and plane overlay. |
| `host/ui/` | Chrome (`estilos`), small controls (`controles`), the parameter slider (`deslizador`), the toggle bar (`menu`), the formula panel (`scrollerLatex`), the door to it on a narrow block (`botonFormula`), the door to the block's source (`edicionBloque`), the panel mounts (`paneles`) and the layout arithmetic (`reparto`). Free functions: none of them read adapter state. |
| `host/info/` | The ⓘ chips. `botones` describes a formula and is written once; `plano` reads the plane as it is now — the system's solutions with each parameter's live value, the notable points of the current view — and hands back a refresher. |
| `host/analysis/` | The pure half of the adapter: block classification, the wording of the ⓘ panels, the automatic transformations. No DOM, so it is testable without mounting a block. |
| `host/{ajustes,fuentes,plataforma}.ts` | Settings tab, embedded fonts, touch detection. |
| `i18n/` | One file per interface language (`en`, `es`, `pt`, `de`, `zh-CN`, `hi`, `ru`, `id`, `ja`, `ko`, `fr`, `ar`, `it`, `tr`) implementing the contract in `textos.ts`; `index.ts` selects resources and maps core diagnostics. New languages must also be registered and offered in settings. |
| `src/host/nombresBloque.ts` | The six block identifiers and `nombresDe`, which supplies their registered names. Since 2.0.0 only the `_` names are registered; the old vault-conversion tool is no longer part of the plugin. |
| `CAS/` | The replacement symbolic core is built and tested, but its new API is not yet the default runtime path. Production code currently enters through `api-legado.ts`, which preserves the historical `algebra/`, `solver/` and `math/` implementation while migration proceeds. `api.ts` and `api-legado.ts` are the two intentional facades, enforced by boundary tests. |

**Colour has one rule**: the frame is the theme's (`--lmath-*` tokens on `.lmath-container`, each
resolving to an Obsidian variable), the plot is ours (`paleta.ts`, two hand-tuned palettes, because
six curve hues must stay distinguishable and no theme variable promises that). No colour literal
outside those two places. The block's material is `--background-secondary`, exactly the colour of
the theme's sidebars; the plot and everything that sits on the block (card, chips, menus, ⓘ
popover) are `--background-primary`, the note. The LaTeX scrollbar has had a token of its own since 2.0.2 — `--lmath-scrollbar`, one
value per theme, carrying the whole `scrollbar-color` — so darkening it does not darken the five
other things `--lmath-borde` paints.

> **Why the host is split this way.** Not to make files shorter. `MotorExperimental` was a class
> with three fields and forty methods, and the methods did not touch the fields — so they were
> functions wearing a class. Making that explicit is what let `_trig` and `_vector` become
> modules of their own instead of a third of somebody else's file.

---

## Invariants

- **Shared input conventions.** General production consumers use
  `normalizarEntrada` followed by implicit-product insertion. The admitted
  polynomial derivative branch reads exact text with the explicit `lmath` profile;
  it preserves those conventions without claiming identical intermediate trees.
- **Value and domain are both part of correctness.** The certified CAS checks symbolic
  certificates independently, including domain conditions. Historical consumers retain
  numeric comparison guards; sampling is regression evidence, not a proof of equivalence.
- **A transformation that is not an equivalence states its condition or is rejected.** Never a
  formula laxer than the curve.
- **Non-finite samples are not curve vertices.** Field adapters convert non-number results
  to NaN and preserve numerical infinities. Tracers use those infinities to distinguish
  poles from persistent overflow; they do not connect through a domain hole. A written
  domain restriction returns NaN outside its interval — clipping needed no new
  machinery, only a function that stops answering outside its interval. *Widened in 2.0.2:* the
  evaluator no longer smuggles fake finites past this rule — `0^0` is NaN, and the six direct
  trigonometric functions answer Infinity at their exact poles instead of residues like
  `tan(π/2) = 1.63e16` — so a value that does not exist can no longer dress up as a number and
  get drawn.
- **The strategy is invisible.** Nothing above a provider knows which algorithm drew a branch.
- **Bounded work.** Deterministic operation and size caps bound symbolic work. Cooperative
  deadlines and cancellation can also stop a request; they never certify an answer.
- **Fail visibly, fail flat.** A labelled veil instead of a wrong or partial answer. *Widened in
  2.0.2 (BUG-001):* the veil also covers a **slider value** that turns the formula undefined or
  indeterminate — `Ax^{A-1}` with `A=0`, `tan(A)` with `A=90` — and it is recomputed on every
  drag, because whether the expression exists is a question about the values it has *now*. A
  constant with an invisible hole is an answer the expression does not give; the pole of `1/x`
  still draws, because there the curve is real.
- **Exactness comes from provenance, not proximity.** A closed form is shown only when the
  text asked for one; a decimal stays a decimal however close it passes to π/6. *Widened in
  2.0.0:* provenance now also decides **how many figures may be shown** and **how far a value may
  be snapped to a closed form**. Evaluated readings use six significant figures; interpolated
  cursor readings use four. Measured panel decimals instead use up to four decimal places.
  Panel recognition uses tolerance factors of 1e-12 for evaluated values and 1e-4 for measured
  values, scaled by `max(1, abs(target))`. These are display policies, not certified numerical
  error bounds. Exact trigonometric table values have their separate provenance gate.
- **Share values and provenance; choose presentation for the surface.** The crosshair keeps
  padding zeros, while panels trim them and may recognize a closed form. Measured panel
  decimals and interpolated cursor readings have different rounding policies. Both must start
  from the same underlying value and use the shared formatting functions; a display rule must
  not feed a rounded number back into mathematical computation.
- **Looking is not editing.** No interaction in any block rewrites the note.
- **A narrow block has two faces, not a stack.** *All six since 2.0.0.* The formula panel is the
  block's other side, not a card posed over the plane, so the button that swaps them names its
  **destination** (`f(x)` / the plane / the unit circle) and never a ✕ — a ✕ would claim there is
  something on top to dismiss. What survives the swap is a stylesheet rule and not a list of
  elements: a chip added tomorrow is born hidden in formula mode, and surviving is an explicit
  decision where it is created. The block's **controls** are not its content — `_trig`'s strip of
  ratio boxes, θ reading and slider stays usable in both faces, and the panel stops above it.
- **Say only what was written.** A block never invents what the author left out: `AB` without
  both points declared stays a product, and a point is drawn as a dot, not as a position vector.
  What is *deduced* from a drawing (the ⓘ of `_vector`) is a property of what is already
  there — a magnitude, an angle — never a new object: there is no `u+v` in it.
- **The drawing is not the source of truth.** *Added in 1.4.0, after breaking it twice.* The
  viewport, the polyline and the sampling exist to visualize; when a question can be answered
  from the expression, it is answered from the expression. A number the user reads must not
  change because they zoomed. The two breaches — the solutions of a system, and the crosshair's
  `f(x)` — both came from the same reasonable-sounding rule, *the interaction reads the
  geometry*, which is right for implicit and parametric curves and wrong wherever the expression
  can simply be evaluated.

  *Where it still holds in 2.0.0:* on a curve with no exact reader — implicit, parametric, polar,
  or a selected equation that expands into multiple branches — the height under the cursor is still interpolated from
  the polyline and still moves with the zoom. What changed is that the scene now **says so**
  (`lecturaEnCurva` returns the provenance alongside the value), so at least such a reading no
  longer claims six figures it does not have. A system can still evaluate the selected explicit
  curve directly: selection chooses that curve's own reader, independently of the other equations.

---

## Tests

| Command | Covers |
|---|---|
| `npm run test` | Engine, symbolic, `_trig`, `_vector` and math-engine units. Run after runtime changes. |
| `npm run test:zoom` | Zoom-out sweep: the curve must not vanish or flicker. |
| `npm run test:ui` | Formula-panel render races/cleanup, settings and header routing using doubles; no visual assertions. |
| `npm run test:todo` | i18n, main, zoom, UI, tooling and worker suites, chained. |
| `npm run check` | Documentation/metadata, types, all regular suites and production build. |
| `npm run medir:evaluacion` | Reproducible preparation, evaluation and tracing timings. |
| `npm run fuzz` | Differential fuzzer for solver soundness. The `UNSOUND` column must stay at zero. |
| `npm run bateria` | Graduated battery for solver completeness and domain. |
| `npm run oro` | Regenerates the symbolic core's golden dumps and reports what changed, classified as cosmetic / mathematical / scope / exactness / undecidable. Deliberate, never automatic: a golden file that regenerates itself proves nothing. |

> A green suite is not a proof. The corpus sweep found defects in modules the suite already
> covered, with the suite green: it checked the answers the engine had been asked for, and the
> sweep asked different questions of the same code.
