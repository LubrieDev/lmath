# LMath — Internal Technical Reference

**Technical guide for version 3.0.1.**

This document describes the source tree **as it stands at one version**, and it is expected to
go out of date: the plugin keeps growing, and a reference that claimed to be permanent would
just be a reference that lies later. Read it against the version in the heading, and when you
change the code, change the section that describes it in the same pull request — that is the
only thing that keeps this file worth reading. Sections carry the paths they describe precisely
so that a stale paragraph can be checked against the file it names.

Reverse-engineered from the source tree, with implementation paths given per section.
Historical measurements describe their recorded environment; numerical guards and supported
fragments retain their stated limits. This is a reference manual for the internals — for
how to build, test and contribute, see the [documentation index](README.md) and
[CONTRIBUTING.md](../CONTRIBUTING.md). Focused [module guides](README.md#module-references)
provide entry points into the sections below.

**Coverage note.** §4.2b (domain restriction), §4.2c (declared parameters) and §18 (the math
engine) described unpublished code through several drafts; **all three shipped in 1.4.0**, together
with the sections they touch (§4.2, §4.4, §5.1, §5.2, §5.3, §5.6, §9.4, §10.2, §14, §15.1, §16.3).

**CAS migration boundary.** The replacement reader and structural normalizer in
§19 are tested but are not the general production pipeline. The bounded polynomial
derivative branch does use the exact reader, providers, verifier and writer; see
the [CAS guide](modules/cas.md). Selected `CAS/api` helpers,
including exact vector-constant handling, do run in production and contribute to
`main.js`. A directory name alone does not establish runtime ownership.

The 2.1.0 stabilization added [exact/readable algebra and grouping](modules/algebra.md),
parameterized calculus,
[formula layout and lifecycle](development/ui-and-styles.md), fourteen interface languages,
adaptive axis units and parenthesized graph headers. These focused guides carry
the current policies and regression entry points; historical measurements below
remain labeled with the version and environment that produced them.

The v1.4.0 pass added §14 for the new `_vector` block — including §14.4 for what its ⓘ panel
deduces — and §15.0 for the reorganised host layer, and updated the sections it touches (§1, §2,
§3, §13.5, §14.3, §15.1, §15.2, §15.3, §16.3), verifying them against the code. Three of those updates are about changes that reach the
published blocks: the settings that now rebuild a block on the spot (§15.2), the redrawn `_trig`
slider (§13.5), and the shared view toggle generalised to lists of formulas (§15.1). The v1.3.2
pass had done the same for `_trig` (§13,
§15.2, §15.3, §17). The engine-internals sections (§4–§12) originated in the v1.2.4 review
and receive scoped corrections for later changes; they describe machinery neither `_trig` nor `_vector`
uses — **except** where §18 corrects them: the numbers the panel shows for a system's solutions,
and the `f(x)` of the crosshair on an explicit curve, no longer come from the traced geometry.
The v2.0.2 pass updated the sections the BUG-001 fix touches (§4.2c, §4.4, §5.3, §15.4b, §18.2,
§18.2b, §19.6): the domain reader folds constant arithmetic and reads a zero exponent (§18.2b),
a new classifier veils a constant whose domain broke at a point (§4.4), the veil is recomputed on
every slider move (§4.2c), both evaluation paths answer `0^0 = NaN` and honest infinities at the
exact poles of the six direct trigonometric functions (§5.3), and the LaTeX scrollbar has a token
of its own (§15.4b).

**A correction, stated where it belongs.** Two things this document previously described as
features of the geometry-reading design were defects, and §18 says so plainly: deriving a
system's solutions from the crossings of the plotted polylines, and the crosshair's `f(x)` from
interpolation between plotted vertices. Both made a displayed number depend on the zoom. The
principle they came from — *the interaction reads the geometry* — remains correct for implicit,
parametric and polar curves, and is wrong wherever the expression can simply be evaluated.

Naming note: the codebase is written with Spanish identifiers and comments. This document
uses the actual identifiers (`Escena`, `ProveedorGeometria`, `despejar`…) so that text and
code can be cross-referenced directly.

## Contents

| Area | Sections |
|---|---|
| Startup and input | [1. Overview](#1-system-overview), [2. Registration](#2-entry-point-and-block-registration--maints), [3. Block execution](#3-per-block-execution-pipeline), [4. Extraction and classification](#4-structural-extraction-and-classification) |
| Current expression pipeline | [5. Symbolic layer](#5-the-symbolic-layer-ring-2), [6. Numerical oracles](#6-oracles--the-mathjs-boundary) |
| Geometry and drawing | [7. Composition](#7-composition-root-srcengineappcomposicionts), [8. Providers and tracing](#8-geometry-production), [9. Scene and rendering](#9-scene-and-rendering), [10. Interaction](#10-interaction) |
| Block subsystems | [11. Derivatives](#11-the-derivative-subsystem-_derivate), [12. Integrals](#12-the-definite-integral-subsystem-_integral), [13. Trig](#13-the-trigonometric-circle-subsystem-_trig-srctrig), [14. Vectors](#14-the-vector-notation-subsystem-_vector-srcvector) |
| Host and contribution | [15. Presentation](#15-host-presentation-layer), [16. Tools and tests](#16-development-tooling-and-tests), [17. Invariants](#17-cross-cutting-invariants) |
| Equation-based and replacement mathematics | [18. Math engine](#18-the-math-engine-srcmath), [19. Symbolic core](#19-the-symbolic-core--srccas--built-and-migrating-into-production) |

For a shorter first read, use [runtime flows](development/runtime-flows.md) and
the [module guides](README.md#module-references). Dated statements below describe
their recorded release; present behavior is explicitly identified where it differs.

---

## 1. System overview

The plugin registers six Markdown code-block languages in Obsidian — `_graph`,
`_system`, `_derivate`, `_integral`, `_trig`, `_vector` — and renders each
block as a two-pane widget: a panel on the left and a Canvas-2D plane on the right.

The first four are **graphing** blocks: a MathJax formula panel and a plot with camera, zoom,
pan and crosshair. `_trig` (added in 1.3.2, §13) and `_vector` (added in 1.4.0, §14)
share the frame — container, panel box, column/floating split, palette, lifecycle.
`_vector` also reuses `Camara` and the plane overlay. Neither uses `Escena`, a
`ProveedorGeometria` or a tracer: their drawings are analytic. `_trig`'s left pane is a control surface rather than
a formula showcase; `_vector`'s is a *list* of cards, one per line, and its plane is always
present — dimmed with a reason when no line has numbers to draw (§14.5). When reading §4–§12,
assume neither is involved.

Internally the code is organized in **rings** (the term appears in
`src/engine/contracts/index.ts`). Some boundaries are enforced by the
[boundary suite](../tests/modules/frontera.test.ts); others rely on import discipline:

| Ring | Content | mathjs? | Obsidian/DOM? |
|---|---|---|---|
| 0 | `src/engine/contracts/*` — types only, zero logic, zero deps | no | no |
| 1 | Numerical tracing/discovery and geometry analysis; scene/rendering/interaction; pure trig/vector models and drawing | Numerical algorithms do not parse mathjs nodes; selected symbolic planning helpers in `engine/analysis` use mathjs or delegate to `solver/` | Canvas and DOM in rendering/interaction adapters |
| 1b | Math engine: `src/math/*` (§18) — exact rational arithmetic, real roots, elimination, systems. Selected readers, domain/branch analysis and implicit notable-point analysis use mathjs; rational/polynomial arithmetic stays separate | `extraer.ts`, `dominio.ts`, `ramas.ts`, `resolverSistema.ts`, `notablesImplicita.ts` | no |
| 2 | Symbolic/parsing layer: `src/algebra/*`, `src/solver/*`, `src/engine/parsing/*`, `src/engine/fields/*`; plus `src/trig/bloqueTrig.ts`, which compiles the written angle, and `src/vector/{bloqueVector,latexVector}.ts` (§14) | yes (quarantined) | no |
| 3 | Host: `main.ts`, `src/host/*` | indirectly | yes |

Two hard quarantines follow from this:

- **mathjs boundary** — numerical tracing and discovery do not interpret mathjs trees. Expressions are compiled
  into numeric *oracles* (`FuncionReal`, `CampoEscalar`, `Parametrizacion`) in
  `src/engine/fields/*`, and everything below consumes only those interfaces
  (`src/engine/contracts/oraculos.ts`).
  `engine/analysis/potenciaNula.ts` and `cerosTrigAfines.ts` inspect expressions
  for provider planning, and `analisisDerivada.ts` delegates to `solver/analisis.ts`.
  The entire `engine/analysis` folder is therefore not a mathjs-free ring.
- **Obsidian quarantine** — only `main.ts` and `src/host/*` import the
  `obsidian` package. Numerical engine paths are framework-agnostic and tested in
  Node (`tests/motor.test.ts`, `tests/zoom.test.ts` run with esbuild + node).
  Browser rendering and event adapters still require DOM/canvas validation.

The four graphing blocks use `src/engine/` through
`src/host/MotorExperimental.ts`. `_trig` and `_vector` use the same host adapter but
have their own drawing paths; `_vector` also reuses the camera. The inactive
`GraphEngine` and its WebGL helpers have been retired from the production tree and
the entry point. The historical sampler remains in `tests/referencia/` for parity
checks (§15.5).

The [source map](SOURCE-MAP.md) describes the directory boundaries. `algebra/`
and `solver/` contain the current symbolic implementation behind `CAS/api-legado`;
the reorganization preserves the existing shared dependencies on `engine/parsing/`
and does not activate the replacement reader or normalizer.

---

## 2. Entry point and block registration — `main.ts`

`LMathPlugin.onload()` performs, in order:

1. Registers the unload hook first: it sets `descargado` and closes the CAS host if one exists.
2. `cargarAjustes()` — loads persisted preferences via `loadData()`, copying **only** keys
   that exist in `AJUSTES_POR_DEFECTO` and with matching types. This whitelist-merge exists
   because a retired setting (`simplificarAuto`) persisted forever under a naive spread
   merge; fossil keys found on disk trigger an immediate re-save with the filtered object
   (`cargarAjustes` in `main.ts`). It also calls `fijarIdioma()` before any UI text is produced, so the
   load notice and settings tab already appear in the stored language.
3. Registers the settings tab (`PestanaAjustesLMath`, §15.2) and the `css-change` listener that
   invalidates the cached plot palette.
4. Registers the six `registerMarkdownCodeBlockProcessor` callbacks and the reading-view
   Markdown postprocessor for `_graph(...)` headers (`procesarCabecerasGraph`, §4.2d). Each
   callback only forwards to `procesar(modo, …)`.

**The engine is loaded on first use, not in `onload()`.** `main.ts` imports
`MotorExperimental` and `InstanciaCASHost` with `import()` inside `cargarMotores()`, which
the first block to render calls; the promise is memoized, so concurrent blocks share one load.
Obsidian distributes a single `main.js`, so esbuild does not emit separate chunks: the engine
subtree (mathjs, the symbolic path, renderers, block UI) stays in the same file, wrapped so that
its module bodies are evaluated only when that `import()` runs. A vault with no LMath block open
therefore never instantiates mathjs. The same promise waits for `styles.css` (`esperarEstilos`):
Obsidian inserts it after `onload()`, and a block mounted earlier would be measured without styles
and take the text color for its plane. When the load resolves, `cargarMotores()` creates the CAS
host, starts `registrarFuentesFluvent()` for each window without `await` (non-blocking, §15.4)
and builds one `MotorExperimental` per block type. A **single string discriminant** selects
the mode; until 1.3.2 this was three positional booleans, which a fifth block would have
turned into `(false, false, ajustes, false, true)`:

| Block | Construction | Meaning |
|---|---|---|
| `_graph` | `new MotorExperimental(this, "graph", ajustes)` | one curve |
| `_system` | `new MotorExperimental(this, "system", ajustes)` | N equations, N colors |
| `_derivate` | `new MotorExperimental(this, "derivate", ajustes)` | plot f′(x) |
| `_integral` | `new MotorExperimental(this, "integral", ajustes)` | plot integrand + shade ∫ₐᵇ |
| `_trig` | `new MotorExperimental(this, "trig", ajustes)` | unit circle, own renderer (§13) |
| `_vector` | `new MotorExperimental(this, "vector", ajustes)` | vector notation, one card per line, own renderer (§14) |

`ajustes` is a **live getter** (`() => this.ajustes`), not a snapshot, so a settings change
reaches every block without reloading the plugin. Since 1.4.0 it does not even wait for a
re-render: the tab notifies, and each mounted block tears itself down and remounts (§15.2).

Unloading during that first load is handled at both ends: if `descargado` is already set when
the import resolves, the CAS host is created closed, so a late session request fails instead of
starting an orphan worker; and `procesar` returns without rendering when the plugin was unloaded
while it awaited the engine.

The dev-console global that used to be installed here was removed in 1.1.8 (§16.2).

---

## 3. Per-block execution pipeline

`MotorExperimental.process(source, el, ctx)`
(`src/host/MotorExperimental.ts`) is the orchestration point. The complete flow
for a block render:

`_trig` and `_vector` leave this flow **before it starts**: `process` dispatches to
`procesarTrig` (§13) / `procesarVector` (§14) as its first act, so none of the stages below run
for them — no equation split, no `ObjetoMatematico` and no curve composition root.
`procesarVector` wires its own camera around the analytic drawing (§14.5).

```
source (raw block text)
  │
  ├─ modo === "trig"   → procesarTrig(source, el, ctx)   and return  (§13)
  ├─ modo === "vector" → procesarVector(source, el, ctx) and return  (§14)
  │
  ├─ separarLimitesVista(source)              _graph view directive (§4.2d)
  ├─ separarParametros(source)                declared parameters (§4.2c)
  ├─ dividirEcuaciones(source)                 structural split (§4.1)
  │     └─ visibles = all (system) | first (others)
  │        (a trailing {a ≤ x ≤ b} rides along inside each equation and is split off
  │         by construirObjeto and by the panel, each for its own use — §4.2b)
  │
  ├─ mode-specific extraction
  │     _derivate : extraerFuncion → clasificarDegenerada → derivarEcuacion (§11)
  │     _integral : extraerIntegral → integrand/limits (§12)
  │     otherwise    : graficadas = visibles
  │
  ├─ LEFT PANEL  montarPanelLatex / montarPanelDerivada / montarPanelIntegral (§15.1)
  │     └─ transformation pipeline → bloqueALatex → MarkdownRenderer.render ($$…$$, MathJax)
  │
  └─ RIGHT PANE (canvas)
        crearMotor / crearMotorSistema (composition root, §7)
        ├─ classification veil (clasificarBloque → localizarVelo) (§4.4, §15.3)
        ├─ Camara + Navegacion wiring (§10)
        ├─ two-pass render scheduler (below)
        ├─ auto-framing (encuadreAutomatico, once) (§9.4)
        └─ UI chrome: 🏠/+/− buttons, ⌖ rail toggle,
           per-curve color selectors, ⓘ popovers
```

(The experimental ⚙ badge that used to sit in that chrome was removed in 1.2.8; the glyph
appears nowhere in `src/`.)

### 3.1 Two-pass rendering scheduler

The host implements a progressive strategy (ported from `GraphEngine`,
the two-pass budget in `MotorExperimental.ts`):

- **Interactive pass** — during any gesture (pan/zoom/rail). Coalesced through
  `requestAnimationFrame`: `programarRedibujo()` sets `pendienteRecomputar` and schedules at
  most one frame; the frame runs `escena.actualizar(vp, "interactiva")` then `pintar()`.
  Cursor-only movement calls `programarPintado()` — repaint without recompute.
- **Final pass** — `programarFinal()` (re)arms a 150 ms `setTimeout`; when the camera stops
  moving it runs `escena.actualizar(vp, "final")`, repaints, and notifies
  `alRecalcularFinal` (so an open ⓘ popover refreshes its intersection/notable lists).

The `pasada` value travels down as `Tolerancia.pasada` and every stage adapts to it:
sampler density and refinement depth, continuation step size and evaluation budgets,
discovery grid resolution, and whether "extras" (notable points, asymptotes,
intersections) are computed at all — providers only compute them on `"final"`.

### 3.2 Canvas metrics

`redimensionar()` (`MotorExperimental.ts`) measures the canvas CSS box with
`getBoundingClientRect()` on every relevant event instead of trusting the initial height
(261 px) and dpr: app-level zoom (Ctrl+wheel) changes `devicePixelRatio` and themes that
express note width in `rem` reflow the block. Both a `ResizeObserver` on the wrapper and a
window `resize` listener call it (the latter covers dpr-only changes the observer cannot
see). It sets the physical buffer (`ancho·dpr × alto·dpr`), applies `setTransform(dpr,…)`,
and re-renders.

All listeners/observers/rAF handles are released through a `MarkdownRenderChild` registered
with `ctx.addChild` — Obsidian re-renders blocks freely, and every subsystem registers its
cleanup there (`limpieza.register(...)` calls throughout `process`).

---

## 4. Structural extraction and classification

A design principle repeated in `solver/derivar.ts`, `solver/integral.ts`, and `dividirEcuaciones.ts`:
**block structure is classified and extracted before anything reaches the algebraic
parser**. Structural tokens (`d`, `dx`, `\int`, the `y` of an implicit relation, the
`x(t)=` header of a parametric component) would otherwise be normalized into garbage
symbols (`d*x`, `i*n*t`) that evaluate to NaN silently, or worse, get differentiated.

### 4.1 Block → equations: `src/engine/parsing/dividirEcuaciones.ts`

- Unwraps LaTeX environments generically (`\begin{cases}`, nested `\begin{aligned}`,
  `array` with column specs) from the outside in — precisely the format the plugin's own
  panel emits, so displayed output round-trips as input.
- Splits on newlines and on `\\` (with optional `[1ex]` spacing arg). **Never on commas**:
  the parametric tuple `(x(t), y(t))` contains one.
- Strips `&` alignment markers.
- Desugars named function definitions `f(x) = rhs → rhs` (single-letter names only,
  excluding `x, y, e, i` — see `NO_ES_ETIQUETA`), because otherwise `f(x)` normalizes to
  the implicit product `f*x` and the block is classified as a bogus implicit curve.
- Fuses two separately-written parametric components `x(t)=…` / `y(t)=…` into the canonical
  tuple `(X, Y)` via `fusionarComponentes` (`componentesParametricas.ts`). Only a complete
  pair fuses; a lone component is handled by §4.3.

This is deliberately the single choke point through which the graph, the panel, and the
tracer all pass, so the three views can never disagree about what the block contains.

### 4.2 Equation → `ObjetoMatematico`: `src/engine/parsing/construirObjeto.ts`

Classification order (order matters). Step 0 is the **domain restriction** (§4.2b): the trailing
`{…}` group is split off before anything reads the equation, and applied to the object once it is
built. `ObjetoBase.fuente` keeps the **whole** source, restriction included — it is what the
author wrote, and the panel needs it.

1. **Parametric tuple** `(X, Y)` — detected before the `=` split (a tuple has no `=`):
   enclosing parentheses + exactly one depth-0 comma.
2. **Function of the parameter** — `x(t)=…`, `y(t)=…`, or a bare expression whose free
   symbols include `t` but neither `x` nor `y` (`funcionDelParametro`,
   `componentesParametricas.ts`). Treated as an *explicit* object with the variable
   renamed `t → x` on the AST (`renombrarParametroAX` — a tree transform, not a text
   replace, so `\cot t` survives). The declared axis matters: `y(t)` keeps the classic
   orientation; `x(t)` sets `ObjetoExplicito.salida = "x"` and the curve is traced in the
   transposed world and rotated back (§8.1) — the value *is* the abscissa, so the parameter
   climbs the vertical axis.
3. **`lhs = rhs`** —
   - one side normalizes to exactly `y` → **explicit** `y=f(x)`;
   - one side normalizes to exactly `r` → **polar** `r=g(θ)` with the domain computed from
     the curve's real period (§4.5);
   - otherwise → **implicit** with `F(x,y) = (lhs)−(rhs)`.
4. **Bare expression** — implicit `expr = 0` if it contains a free `y`
   (`contieneYLibre`, `algebra/parser.ts`), else explicit `y = expr`.

The constructors compile the oracles immediately via `src/engine/fields/*` (§6.2). The
contract types `ObjetoRelacion` and `ObjetoSistema` exist in
`contracts/modelo.ts` but **have no producer or provider**: `construirObjeto` never emits
them and `crearProveedor` does not handle them. Systems are realized instead as N
independent scene objects (§7). The same holds for `HechosSimbolicos`, `CampoEscalar.gradiente`,
`Estilo.guiones`, and `Estilo.relleno`: declared in Ring 0 and **never populated** — forward-looking
contract surface only. (`restringirCampo` (§4.2b) forwards `gradiente` when it is there, so the
restriction stays correct the day something starts emitting it; nothing produces one today, so that
branch is dead code by design.)

### 4.2b Domain restriction: `src/engine/parsing/restriccionDominio.ts`

The syntax of issue #1, and Desmos's: the interval goes in **braces at the end** of the
expression — `\sin x {0 \leq x \leq 2\pi}`. `separarRestriccion` splits an equation into what is
drawn and where.

**What tells a restriction from a LaTeX group is the comparator inside it**, not its position.
Braces are the most frequent structural character of a formula (`x^{2}`, `\frac{1}{2}`,
`\sqrt{x}`) and none of those contains one, which is what keeps the rule off the notation people
already write. The group is looked for at the end only, walking back by depth — `\frac{1}{2}
{0 ≤ x ≤ 1}` has three groups and only the last is a restriction.

That reasoning held for the expression but not for the **block**: this section used to claim the
rule could not collide with existing notation, and a real block falsified it. An `_system`
written as `\begin{cases}y = x {0 ≤ x ≤ 2}\\y = x^2\end{cases}` veiled itself, because the veto
was fed a source split by newlines and a `cases` has none — the restriction survived the strip and
its `\leq` tripped the command check. Fixed with `lineasDeEcuacion`, which splits on newlines
**and** on LaTeX's `\\`, the two ways a system can be written. Worth remembering as a shape of bug
rather than as one bug: an argument about a *line* is not automatically an argument about a *block*.

It is separated **before anything else** for two reasons. The group would reach mathjs as
grouping and blow up the expression; and the comparators are not accepted by
`comandosNoSoportados`, which is what veils a block as *Unsupported symbol*. That veto is right
everywhere else — `y \le x` is a **region**, and this plugin does not draw regions — so the
comparator is accepted **inside the braces and nowhere else**, which keeps both statements true
at once. The veto covers `\le`/`\geq` (absent from `COMANDOS_SOPORTADOS`) *and* the bare
comparators `≤ ≥ ≠ < >` (`COMPARADOR_SUELTO`), so the same sentence behaves the same however it
is typed; before that, `y \le x` was veiled and `y ≤ x` came out blank. The `->` of `_vector`
is neutralised first: there the `>` is an arrowhead, not a comparison.

Accepted: `a ≤ v ≤ b`, `a ≥ v ≥ b`, and the one-sided forms with the variable on either side.
`\le`, `<=`, `≤` and `<` all read the same, and so do their mirrors — **strict and non-strict
produce the same interval**, deliberately: the difference is one point, which does not occupy a
pixel, and drawing a hollow endpoint would be a different feature. `\theta`, `θ` and `theta`
converge through `normalizarEntrada`.

**Endpoints** go through `cotaDe`: `\infty`/`∞` (with an optional sign) first, everything else
through `evaluarConstante` (§5.3), so `2\pi` and `\frac{\pi}{2}` work as anywhere else. Infinity
is read here and not in `evaluarConstante` because that function rejects non-finite results on
purpose — an infinite angle or component is an error — whereas here it means "do not bound this
side". In the one-sided form the endpoint is tried **as a constant before it is tried as a
variable name**: `\pi`, `pi` and `e` have the shape of a name and the value of a number, and
asking for the variable first made `{x ≤ \pi}` look like two variables, which the "one side and
one only" rule then discarded.

**An interval that cannot be read is reported, not swallowed.** `separarRestriccion` returns the
equation untouched (this module never half-repairs what it does not understand) and sets
`ilegible` to the group as written, which the host turns into its own veil (§4.4). Leaning on the
command veto alone was not enough: with the comparator typed in Unicode or with no comparator at
all (`{}`) there is no `\command` left to veto, so the block came out blank — and where the veto
did fire it misdirected, pointing at a `≤` that is legal inside braces. `ilegible` asks the group
to be **separated** (whitespace before it, or nothing) so that `x^{}` stays an empty exponent
rather than a half-written restriction.

**How it is applied** (in `construirObjeto`, per type):

| type | mechanism | variable it accepts |
|---|---|---|
| explicit | `f(x)` returns **NaN** outside the interval | `x` (also `t` in a `y(t)=…` component) |
| implicit | `F(x,y)` returns NaN outside, on the named axis; the gradient is wrapped the same way | `x` or `y` |
| parametric | the interval **is** `Parametrizacion.dominio` | `t` |
| polar | idem, replacing the period-derived domain (§4.5) | `theta` |

No new engine machinery: the contract already says a **non-finite value is "outside the
domain"** (§6.1), and discovery, tracing, notable points and auto-framing all read it as absence
of curve. A restricted parametric or polar also stops being `periodica` — half a circle does not
close, and saying it does would make the tracer join the last point to the first.

A restriction naming a variable the object does not have (`\sin x {0 ≤ t ≤ 3}`) is **neither
applied to whichever variable is at hand nor ignored**: the object is built empty and marked
`avisoRestriccion: "variableAjena"` (a structured warning with no text, like `AvisoTrig` §13.1),
which the host turns into its own veil (§4.4). Both alternatives would draw a curve the author
did not ask for.

Two consequences elsewhere, both about not lying:

- **Transformations must not touch it.** `simplificarEcuaciones` and `despejarEcuaciones` run
  through `transformarSinRestriccion`, which peels the restriction off and puts it back. Without
  it the pipeline degrades `\leq` through its wildcard sweep and the panel shows `*l*e*q` as if
  the author had written it. The tail survives even a solve: `x²+y²=9 {0 ≤ x ≤ 3}` becomes
  `y = ±√(9−x²), 0 ≤ x ≤ 3`.
- **The analytic ⓘ is suppressed** for a restricted block (`exprExplicita` returns `null`): that
  summary reasons over the whole f, so it would list roots that are not drawn and call periodic a
  curve that now begins and ends. The *geometric* ⓘ is unaffected — it reads the traced geometry,
  which is already clipped.

`_graph` and `_system` take restrictions; **`_derivate` and `_integral` do not**, and
there the veto still veils the block (`admiteRestriccion` in `clasificarBloque`). The panel writes
the interval as a tail, `,\quad 0 \le x \le 2\pi`, composed from the **pieces as written** (§5.6).

#### Piecewise functions: `src/engine/parsing/trozos.ts`

`\begin{cases}` means two things. After an `=`, or when every row is `expression & condition`, it is
one piecewise function; otherwise it is a system and `dividirEcuaciones` splits it as before. The
group is masked as one token while the block is split, because it carries its own `\\` and `&`.

`leerTrozos` turns each condition into intervals and the first row that holds wins, so the pieces
never overlap. `composicion.ts` traces each interval on its own, which is what keeps a jump from being
joined by a line, and `trozosCurva.ts` adds the filled and hollow points from the one-sided limits.
A limit that does not converge is left undecided: the panel says *not continuous* and gives no number.
A row that cannot be read veils the whole block instead of drawing the others.

### 4.2c Declared parameters: `src/engine/parsing/parametros.ts`

The second half of issue #1. `separarParametros(source)` splits a block into its parameters and
what is drawn; `sustituirParametros(expr, params, valores)` puts the current values in.

**Separated before equations are split**, for the same structural reason as §4.2b: a line `A = 1`
is neither a curve nor garbage, and the line splitter only knows those two. Left in, it is
classified as the implicit `A − 1 = 0` and — outside `_system`, where only the first equation
is drawn — *becomes* the block's curve.

A declaration is `name = constant`: the right-hand side must evaluate against a scope that holds only
the parameters declared **above** it (`evaluarConstante`, §5.3). `B = 2A` is therefore a dependent parameter:
it has no slider and follows the one of `A`. Looking only upwards rules out cycles without a dependency
graph, and `B = 2A` with no `A` above is still not a declaration. The exclusion list is just
`COORDENADAS` = {`x`, `y`, `r`, `t`, `theta`}: everything else may be declared, and **declaring a
name shadows any constant of that name** — the issue declares `\phi` as a phase, and `phi` is also
mathjs's golden ratio.

**Substitution, not scope.** The native compiler takes `MAX_VARIABLES = 2` (§5.7), so parameters
in scope would push every parameterised `f(x)` onto the mathjs path — 2.3× to 18× slower, in the
one case that recompiles most. Substituted, the engine still sees a one-variable function. The
value is wrapped in parentheses: without them `A = -2` breaks `x^A`, and `A\sin x` stops being a
product of two factors. Names are matched with lookarounds so `A` cannot bite inside `\Alpha` or
`BA`, and are replaced longest-first. The parentheses are not cosmetically neutral, though, and
2.0.2 learned to read them: `A = 0` turns `Ax^{A-1}` into `x^{(0)-1}`, whose exponent is a
*binary* minus of two constants, and a domain reader that only folded unary minus and division
saw no negative power there — so the fidelity guardian (§18.2b) accepted the collapse
`0·x^{(0)-1} → 0` and the block drew the line `y=0` through a point where the expression does not
exist. The reader folds constant arithmetic now, which is what makes the two BUG-001 blocks
classifiable at all (§4.4).

**Greek names are atoms** (`GRIEGAS` in §5.2). Without that, `alpha` splits into `a*l*p*h*a` and
the panel typesets `al{p}h{a}`. The short ones (`xi`, `mu`, `nu`, `chi`, `eta`, `rho`, `psi`) are
in too: split letter by letter they all contain a free variable or the imaginary unit, so they
already evaluated to NaN — the change moves what is *typeset*, not what is drawn, and the
fingerprint bank (§16.1) confirms it. Being an atom is **not** being supported: `\alpha` is still
outside `COMANDOS_SOPORTADOS`, so writing it undeclared still veils the block.

**In the host** (`process`): `escrito` (names) feeds graph/system formula labels;
`paraMotor()` (substituted) feeds `crearMotor`/`crearMotorSistema`, the command veto,
and calculus extraction before differentiation or integration. Calculus panels use
the expression for the current values. A live
`Map` holds the current values, so re-running `paraMotor` is all it takes for the plane to agree
with the slider. Moving a slider **replaces `escena`** and leaves the camera alone — that is the
point, since rebuilding the block (what a settings change does) would reset the view on every
tick — then calls `programarRedibujo` + `programarFinal`, so the drag runs at interactive quality
and refines 150 ms after release: the two-pass contract that already governs panning (§8.1), not a
new one. Auto-framing is **not** repeated, or the view would chase the curve and nothing would
appear to move. Since 2.0.2 the same drag also **recomputes the veil** (§4.4): the classification
is a closure over the live values, so a slider can carry the formula into a broken form
(`tan(A)` reaching `A = 90`) or out of one, and the label follows in the same stroke instead of
describing what was true when the block mounted. Under the veil the scene is rebuilt **empty** —
a veiled function does not draw, and the one a BUG-001 value produces would be exactly the lying
line the veil exists to deny.

`recorridoDe(valor)` gives the slider its range: −10..10, stretched to contain a declared value
outside it, with a step of range/1000. There is no syntax for the range yet, deliberately.

**The controls are a VIEW of the panel**, sibling to the formula, not a strip on the plane.
`montarCajaMandos` builds it once (hidden) at `inset:0` over the same box the formula cards use,
and `montarPanelLatex`'s bar gained a third button — an icon, not a maths glyph, because what it
shows is not another form of the formula — that toggles the two by `display`. The bar used to
exist only when there was a manual transformation to offer; now it also exists when there are
parameters, so a plain explicit curve with an `A` gets one. Transforming returns to the formula:
a transformation is a statement about the formula, so it is where you must be to see it.

Building the view once and hiding it, rather than rebuilding it per switch, is deliberate: the
sliders carry state (where each handle sits) and rebuilding would reset it on every round trip.
`montarDeslizador` gained an optional `alto` (18 here against the 22 of `_trig`'s angle) from
which the handle diameter and its margin are derived, and an optional `decimales` — which also
fixed an `aria-valuenow` that rounded to integers.

**Current scope:** `_graph`, `_system`, `_derivate` and `_integral`. The host
substitutes current values before extracting/classifying a derivative's original
function or reading an integral's integrand and limits. Moving a slider recomputes
the calculus result and its panel/diagnostic as well as replacing the scene.
Already substituted derivative/integrand strings are not substituted a second
time: a declared constant name must not reinterpret another parameter's value.
Integral declarations may occur after the differential; the notation determines
which names are reserved (§12.1). These paths supersede the original graph/system-only scope.

Information panels use current-source accessors. System solutions and supported
implicit notable points are computed from equations (§18), rather than inferred
from visible branches. Parameterized explicit graphs retain their separate
geometry-summary behavior; calculus information follows current parameter values.
General quadrature, formula rendering and final tracing are deferred during
integral slider interaction.

### 4.2d Initial view: `src/engine/parsing/limitesVista.ts`

`_graph(x1,x2:y1,y2)` supplies view limits in the Markdown fence header. The same header
is read for every block with a plane (`MODOS_CON_CABECERA`: `_graph`, `_system`, `_derivate`,
`_integral`, `_limit`, `_sum`, `_taylor`), and its contents are a `;`-separated list: at most one range, one axis unit
(`numbers`, `pi`, `both`, `auto`) and one of `lock`/`free`, in any order. Unknown or repeated
options report the typed error `opcion`. `separarLimitesVista` returns them as `opciones`
(`unidad`, `bloqueo`, each `null` when absent so the global setting applies).
`host/cabeceraGraph.ts` reads it using `ctx.getSectionInfo`, handling backtick and
tilde fences, list/quote prefixes and multiple graphs in the same section. Reading
view retains parentheses in the code language, so `main.ts` also registers the
module's postprocessor for those fences and routes each to its own block's motor; ordinary
fences keep their existing route. Because the language class stops at the first space, the
postprocessor recovers a header such as `_graph(-4,4:-3,2; pi)` from the section text (the
first unused header of that block type that starts with the truncated class).
`MotorExperimental` refreshes on header-only editor changes because Live Preview
can reuse a widget with unchanged language and body. Listeners and scheduled frames
are released with the render child. Without section information, reading view falls
back to the language token (which cannot recover whitespace-separated arguments);
Live Preview can only read body directives. No other file or active editor is guessed.

`separarLimitesVista(source, cabecera)` accepts either the header or the legacy
standalone `dom: xmin,xmax:ymin,ymax` body line, never both. It removes legacy
directives before parameter/equation splitting. The bounds never enter mathematical
compilation, the LaTeX panel or the analytic summary. It returns the cleaned source,
optional `LimitesVista` (`domX`/`domY`), and a typed validation error.
The host translates errors through `textos.limitesVista` using the classification veil.
The original body and section context are retained for settings reloads.

All four bounds must be finite numeric literals (scientific notation is accepted).
Header endpoints are sorted per axis, so `3,-2` means `[-2,3]`, not a reversed axis;
legacy `dom:` retains its strictly increasing requirement. Equal endpoints, overflowing
spans/centres and centres indistinguishable from an endpoint are rejected. Expressions
and parameter names are not evaluated. Other block modes retain their existing parsing.

The host calls `Camara.fijarLimitesBase` before the first resize/render and skips automatic
framing. The camera copies both ranges as its base: in numeric mode, home returns to those exact bounds,
including off-centre ranges. With `bloquearLimites` (setting `bloquearLimites`, on by default,
or the header's `lock`/`free`) every camera mutator — drag, pinch, wheel, ± animation, home
animation, keyboard pan, rail follow and resize — ends in `acotarALimites`, which first shrinks
the view around its centre by one common factor if it exceeds the (effective) base and then
shifts it inside. Zooming in and panning inside remain free; without written limits the lock
has no effect.
In numeric-axis mode, resize preserves the current explored ranges and updates only
pixel dimensions and DPR, allowing independent axis scales. In π and Both modes, the camera
instead expands the initial rectangle to include all written bounds at a 1:1 scale;
resize and home preserve that metric. These are view bounds: mathematical domain
restrictions and parameter substitution keep their existing semantics.

### 4.3 Double sign `±`/`∓`: `algebra/parser.ts` + `src/engine/parsing/dobleSigno.ts`

`y = ±√(4−x²)` is a *family* of two functions. The pipeline handles it in three pieces:

1. `normalizarEntrada` rewrites `\pm u`/`±u` into the unary sentinel `pm(u)` (and `∓` into
   `mp(u)`), delimiting the operand by the precedence of `+` (`convertirDobleSigno`,
   `algebra/parser.ts`). The same sentinels are emitted by the even-power branch of the solver
   (§5.4).
2. The sentinels are **evaluable**: `FUNCIONES_SIGNO` in `algebra/constantes.ts` gives them the
   principal branch (`pm(u)=+u`, `mp(u)=−u`), so single-valued consumers (degeneracy
   classification, crosshair, integral value) don't collapse to NaN.
3. The composition root expands them into the two real equations
   (`expandirDobleSigno`; signs are *correlated* per the LaTeX convention: two branches,
   never 2ⁿ) and wraps both providers in `ProveedorUnion` so they remain **one** scene
   object — one color, one selector button, no spurious "intersections" between the two
   halves of the same circle (§8.4).

### 4.4 Degenerate functions and the veil

`clasificarDegenerada` (`src/algebra/degeneradas.ts`) samples a compiled f over a wide range
(−1000…1000, 501 samples) plus a fine central strip, counting real / infinite / complex
results. If **no** sample is real, the function is unplottable and classified:
some ±∞ → *Indefinida*; some complex → *No definida en ℝ*; only NaN → *Indeterminada*.

Sampling answers "does it exist *anywhere*", and since 2.0.2 a second question follows it:
`degeneradaPorSingularidad` (`src/algebra/degeneradas.ts`) asks whether the function is **one constant
over a domain that broke at isolated points**. That is the family the sampler cannot see —
`0·x^{-1}` is zero at every sample and still does not exist at the origin — and it is exactly
what a slider produces when its value breaks the formula (BUG-001: `Ax^{A-1}` with `A=0`,
`Ax^{A}` with `A=0`). The classifier reads the domain conditions and their provenance
(§18.2b), keeps the breakpoints where a condition is actually violated, and then applies two
filters that protect everything that was always drawable:

- **A pole is not a veil.** Each broken point is probed at ±1e-3/±1e-6/±1e-9: if any probe
  escapes past 1e8, the point is an asymptote and there is a curve to draw (`1/x`, `5/(x-5)`,
  `tan x`). One pole anywhere vetoes the veil for the whole expression.
- **A removable hole in a non-constant function is not a veil either.** `(x²−1)/(x−1)` breaks
  at `x=1` with a *bounded* probe, but it equals `x+1` there — the drawn line minus a point is
  the honest picture, so only if every finite sample agrees to a relative 1e-9 does the
  expression count as constant.

What survives both filters is veiled, and the label comes from the *provenance* of the broken
condition, not from any number: an annihilated quotient or a negative power → *Indefinida*
(`0x^{-1}`), a zero power → *Indeterminada* (`0·x^0`, and `y = 0^0` itself, which the sampler
already catches since `0^0` evaluates NaN — §5.3). `degeneradaDeEcuacion`
(`host/analysis/clasificacion.ts`) chains the two questions, sampler first.

`clasificarBloque` (`host/analysis/clasificacion.ts`) layers block-level labels
on top, in priority order. The two restriction labels come **first**, and in that order, because
each is more specific than what follows and would otherwise be masked by a truer-sounding but
less useful message:

1. **"Unreadable domain restriction"** (`restriccionIlegible`, quoting the group as written) —
   ahead of the command veto on purpose: that veto would point at the `≤`, which inside braces is
   supported, sending the author to fix the one part that was right (§4.2b).
2. **"Restriction on another variable"** (`restriccionAjena`, phrasing the `avisoRestriccion` the
   classifier raised).
3. **Unsupported LaTeX commands and bare comparators** (§5.1 — `comandosNoSoportados`, checked
   against the raw source **minus its domain restrictions**, and against the raw source itself in
   `_derivate`/`_integral`, which do not take them: §4.2b).
4. Per-mode labels ("No integral", "Invalid integrand", "No system", "Incomplete system", "No
   function"), then the per-equation degeneracy test.

Steps 1 and 2 only run where restrictions mean something (`admiteRestriccion`). A non-null result
renders the **veil**: a dark overlay with a formal label floating over a still-interactive plot.
Since 2.0.2 the veil is **live** — the classification is a closure over the sliders' current
values, re-run on every drag (§4.2c), and the scene under it is empty. Core labels are produced
in canonical Spanish and translated at the host boundary (§15.3).

### 4.5 Polar period: `src/engine/parsing/periodoPolar.ts`

The parametric tracer walks the whole parameter domain, so a polar curve is complete only
if the domain covers a full period. For r built from circular trig with θ-affine arguments,
the curve's period is `2π·m` where `m` = lcm of the numerators of `1/|aᵢ|` in reduced form
(continued fractions). The result is verified numerically (`r(θ+P) ≈ r(θ)` at ≥2 points)
and capped at `MULT_MAX = 60`; anything unverifiable falls back to `[0, 2π]`. Example:
`r = sin(θ/10)` gets `[0, 20π]` instead of the historical tenth of a curve.

---

## 5. The symbolic layer (Ring 2)

### 5.1 Input normalization: `src/algebra/parser.ts`

`normalizarEntrada(raw)` converts LaTeX/Unicode input to mathjs syntax through an ordered
sequence of passes. The order is load-bearing.

The normalized string is cached by exact raw input in a bounded LRU (§5.7).
Cache hits skip these passes; misses run the same ordered normalization.

The main stages:

1. Unicode: `π→pi`, `θ→theta`, Unicode radicals `√ ∛ ∜` (wrapping the following *factor*,
   including an attached exponent, so `√x²` becomes `sqrt(x^2)` = |x|), `· × ÷`, vulgar
   fractions (`½→(1/2)`), the full superscript range (`x⁴`, `x⁻¹`), `∞`, `⌊⌋ ⌈⌉`.
2. Direct symbol table `SIMBOLOS_DIRECTOS`: `\times`, `\div`, `\infty`, `°→*(pi/180)`,
   typographic minus signs (`− – —`, the pathological copy-paste case), spacing commands.
   Typographic wrappers are unwrapped (`\operatorname`, `\mathrm`…) or deleted with their
   content (`\text`…) — otherwise the residual sweep degrades them to letter soup.
3. Double sign → sentinels (§4.3), while braces are still balanced.
4. `\left/\right` removal; floor/ceil pairs → `floor()/ceil()`; absolute-value bars →
   `abs()` via a stack-based scanner (bars are ambiguous — no regex; a bar *closes* iff
   an `abs(` is open and the previous significant char ends an operand).
   Right after `\left/\right` go, a command glued to a letter gets a space in front of it
   (`a\sin(x)` → `a \sin(x)`). Every later pass that converts a command would otherwise fuse
   it with the letter: `a\sin(x)` became `asin(x)`, the arcsine, and `x\ln(x)` a `xlogNat`
   nothing recognises. It runs after the delimiters so `x\left(t\right)` stays the component
   `x(t)` and `\sin\left(30\right)` keeps its degree reading; after a digit it is not needed.
5. Inverse trig normalization (`arcsin`, `sin⁻¹`, `sin^{-1}` → `asin`), **before** the
   function-power rule so `^{-1}` isn't read as a power.
6. Function powers `\tan^{2}(x)` → `(tan(x))^{2}` (`convertirPotenciaFuncion`), resolving
   the ambiguity against `tan(x^2)`; argument must be grouped in `()` or `{}` (the latter
   is what MathJax/MathLive editors emit).
7. Fractions `\frac{..}{..}` → `(..)/(..)` with balanced-brace recursion; fractional
   exponents `x^{m/n}` reduce the signed fraction before conversion to a real root
   or its reciprocal. A bare `x^\frac{m}{n}` retains the whole exponent. ASCII
   rational powers use the same real domain in both compilers; decimals are not
   inferred to be fractions. Other `^{…}` groups become `^(…)` recursively.
8. Logarithms — every spelling normalises to the single internal form `log(u, base)`:
   `\log_{b}{u}` → `log(u, b)`, a **base-less** `log(u)` → `log(u, 10)` (decimal, as taught
   and as on a calculator), and `\ln`/bare `ln` → `log(u, e)`. Writing the base is what makes
   the form survive a second trip through the parser, which the project's strings do make —
   trig with LaTeX-style arguments,
   and functions applied to **ungrouped** arguments (`\ln x`, `\cos 5t` — the coefficient
   run rule prevents `cos(5)*t`).

   **A function's braced argument is matched by counting levels, not by a regex** — since
   1.5.0 for the trigonometric family too. `\{([^{}]+)\}` cannot match a group that contains
   another group, and the pass ran once, outward in: `\cos{\tan{x}}` had its inner `\tan`
   converted and its outer `\cos{` left broken, the residual sweep then stripped that
   backslash, and mathjs rejected `cos{…}` — the block drew nothing, silently. Repeating the
   pass would not fix it either, because `\sqrt` is converted *after* this point (stage 9), so
   `\sin{\sqrt{x}}` still carries the root's braces here. `\ln`/`\log` had already been moved
   to the balanced-brace helper for exactly this; the trig family was left behind, and the
   **hyperbolic** family had never been in the rule at all (`\sinh{x}` simply did not parse).
   Two details in `reemplazarFuncionLlaves` that a `\command` helper does not need: the name
   may come **without** a backslash (`tan{x}` is informal notation people write), which is why
   the character to its left has to be checked — otherwise the `sin` of `asin{…}` would steal
   the inverse's argument — and the name list is **not** `FUNCIONES_TRIG`, because that one
   drives the degree heuristic and a hyperbolic argument is not an angle: `\sinh{30}` is 30,
   `\sin{30}` is 30°.
   Both spellings are read alike: with a backslash the argument goes in braces, `\sin{\pi x}`; without it, in
   parentheses, `sin(\pi x)`. When neither is written, `agruparArgumentoSuelto` takes the whole product that follows,
   so `\sin 2xy` is `\sin{2xy}`. `_algebra` writes products and fractions in braces.
9. `\sqrt[n]{…}` → `nthRoot`, `\cdot → *`, and finally the residual sweep `\cmd → cmd`.
10. Degree heuristic: pure numeric literals inside direct trig calls are converted to
    radians (`\sin(45) → sin(45*pi/180)`), including literal fractions; symbolic arguments
    are untouched (`normalizarTrigonometria`). The unit `\mathrm{rad}` (`leerRadianes`) becomes
    a factor 1, which keeps the number out of the heuristic. Computed text is read again by later
    stages, so a bare radian argument is stored as `sin(2*1)` (`conservarRadianes`) and every
    LaTeX writer prints it as `\sin(2\,\mathrm{rad})`. The exact reader in `src/CAS` applies the
    same rule to what is written, not to its value (`esNumeroSuelto`).

Everything the residual sweep would silently destroy is guarded by
`comandosNoSoportados(raw)` (`algebra/parser.ts`): a **whitelist** (`COMANDOS_SOPORTADOS`) of
commands the pipeline actually resolves. Any other `\cmd` in the raw source makes the host
show the "Unsupported symbol" veil instead of a silently empty plot (and, in
`_derivate`, instead of a *false* derivative of letter soup). `\\` is neutralized first
(it is a line separator, not the command `\y`).

The same function also reports **bare comparators** (`COMPARADOR_SUELTO`: `≤ ≥ ≠ < >`), which no
whitelist of `\commands` can catch. They are veiled for the same reason `\le` is — a loose
comparison is a region, and regions are not drawn — and adding them removed a split behaviour
where `y \le x` was veiled and `y ≤ x` came out blank. Two exemptions: `->` and `<-` are
neutralized first (in `_vector` the `>` is an arrowhead, §14.1), and a **valid domain
restriction never reaches here**, because the host strips it before asking (§4.2b).

### 5.2 Implicit multiplication: `src/engine/parsing/productoImplicito.ts`

`insertarProductoImplicito` runs on the *normalized* string and inserts the `*` users omit
(`3xy → 3*x*y`, `x(x+1) → x*(x+1)`, `xsin(x) → x*sin(x)`), while preserving: known function
names as atoms (longest-first table, including the `pm`/`mp` sentinels), multi-letter
constants (`pi`, `theta`, `tau`, `phi` plus the whole Greek alphabet, `GRIEGAS` — see §4.2c for
why the two- and three-letter ones are safe), and scientific notation (`2e5`). The invariant
used everywhere: the compiled form is always
`insertarProductoImplicito(normalizarEntrada(s))` — panel, solver, derivative, integral and
engine all share the same two-step normalization, which is why they can never disagree
about what an expression means.

### 5.3 Evaluation: `src/algebra/evaluador.ts` + `src/algebra/constantes.ts`

`compilarExpresion` parses and rewrites once, compiles the tree, prepares injected
bindings, and returns a closure that evaluates against a fresh copy of the supplied
scope. Scalar trees copy only the bindings referenced by the rewritten AST; other
nodes and unknown functions keep the full injected scope. The shared definitions include:

- `FUNCIONES_INVERSAS_EXTRA` — `acsc/asec/acot` (mathjs lacks them). `acot` uses the
  continuous convention `π/2 − atan(x)` (range (0, π)) rather than `atan(1/x)`.
- `FUNCIONES_ESCALON_RAPIDAS` — plain-`Math` floor/ceil, ~12× faster than mathjs's
  typed-function dispatch, preserving the epsilon correction (values within 1e-12 relative
  of an integer round to it).
- `FUNCIONES_SIGNO` — the `pm/mp` principal branch (§4.3).
- `FUNCIONES_TRIG_GUARDADAS` — the six direct trigonometric functions with **honest poles**
  (below).

Before compiling, the AST is rewritten once (`reescribirNodos`): literal rational
powers become `powr(base, numerator, denominator)` and other `a ^ b` nodes become
`powg(a, b)`. Every unary `tan/sec/csc/cot/sin/cos(u)` becomes its `*G` twin. The rewrite exists
because two operations lie in floating point exactly where their value does not exist, and both
lies drew curves:

- **`0^0`** — mathjs's `pow` returns 1; the motor's `potenciaReal`
  (`algebra/compilador.ts`, shared by both paths) returns NaN. This is what makes `y = 0^0`
  classify *Indeterminada* and `Ax^{A}` with `A=0` lose its fake value at the origin (§4.4).
- **A trigonometric pole** — `Math.tan(π/2)` is not infinity but the residue `1.633e16`, and
  `1/Math.sin(π)` is `8.2e15`; `tan(A)` with `A=90` drew that residue as a line off-screen. The
  guarded functions return `+Infinity` at the pole and the **exact zero** at the zero (`sin(π)`,
  `cos(π/2)` — so `1/cos(π/2)` is a division by zero, not by `6.1e-17`). Detection reads the
  *argument* with a deliberately narrow window, 1e-12 turns of π: the float of an exact pole
  (`90·π/180`, `π/2`, `3π/2`…) sits ~1e-16 from it, while `localizarPolos` probes at ±1e-9
  expecting *finite* huge values — a wider window ate those probes and the zoom-out regression
  suite caught it. Legitimate near-misses (`tan(89.99)` ≈ 5729) are untouched.

The native compiler (`algebra/compilador.ts`) consumes the same tables by original name, so the
differential validation that gates the fast path compares guarded against guarded and still
passes. With honest poles, everything downstream classifies for free: the degeneracy sampler
counts `±∞` → *Indefinida* (§4.4), the tracer breaks the segment as an asymptote, and
`evaluarConstante` answers `null` — a pole is not a number, so `A = tan(90)` declares nothing.

Rewriting visits children before replacing their parent, preserving the same guards in
`sin(u^0)` and `tan(u)^2`. Absolute value also has a real-only guard: `abs(sqrt(-1))`
returns NaN, so an intermediate complex result cannot become a plotted real value through
its modulus. The fast compiler follows the same rule. Its remainder keeps mathjs's
`a mod 0 = a` convention, and `nthRoot` defaults to index 2 and rejects index 0.

`log` also uses a real guard: its argument must be positive and its base finite,
positive and different from one. Invalid bases remain NaN through composition,
including `1/log(x,0)`. Literal rational powers use the reduced numerator and
denominator from `algebra/potenciaRacional.ts` to preserve negative real branches.

Evaluation errors return NaN; parsing/compilation errors can still throw before a
closure is returned. This evaluator serves the current plotting and legacy
symbolic consumers; the certified CAS has its own bounded supported fragment.

`evaluarConstante(expr)` is the shortcut for the places where an expression is not a curve but a
**value**: the endpoint of an interval (§4.2b), the angle of an `_trig`, the component of a
vector. It runs the full input pipeline and evaluates against an **empty scope** — the definition
of "constant" that does not fall short, since anything depending on a variable comes out NaN — and
returns `null` rather than NaN, because the caller has to *decide* what absence means.
`evaluarAngulo` (§13.1) and `evaluarComponente` (§14.1) are **aliases of it**, kept under the name
that reads right at their call site: a pair has components, not angles. They were three copies of
the same six lines until this function existed.

### 5.4 Transformations: simplify / solve-for-y / derivative

The legacy paths transform user text into a **re-parseable mathjs string** (what
the engine plots), use the shared typographic pipeline (§5.6), and apply numeric
value/domain checks to candidate rewrites. These checks reject known mismatches;
finite sampling is not a proof over the whole domain. The admitted polynomial
derivative branch instead requires independent symbolic verification and writes
its verified coefficient vector (§11).

**`src/algebra/formato.ts`** is the shared algebra toolkit:

- Term/factor flattening (`terminos`, `factores`) with two serialization orders:
  `renderTerminos` (positives first) and `renderCanonico` (variables before constants for
  polynomials; falls back to positives-first when transcendental functions appear). Both
  are format-idempotent, which is what makes "this transformation changed nothing"
  detectable and makes Simplify-after-Solve a no-op.
- **The `rationalize` quarantine**: mathjs rationalization has historically blocked
  Obsidian's main thread on large expansions (measured table in the file header:
  `(x+y)^4` = 1.4 s; `(x²+y²−1)³` never terminates). `costeExpansion` computes that monomial
  count in O(tree), and `rationalizeSeguro` refuses anything above `LIMITE_EXPANSION = 16`.
  It is the *only* call site of `rationalize` in the project. The guard is deterministic
  (not a timeout), so caches and tests are stable.
- Exact-fraction recovery (`racionalizarFracciones`: `0.5·x → x/2` — rationalize
  serializes rational coefficients as floats), like-term combination with named constants
  (`combinarYordenar`: rationalize won't combine `5πx − πx`), a structural fraction
  combiner (`combinarFracciones`: common denominators + identical-factor cancellation,
  explicitly *not* domain-preserving, so callers must validate), a readability metric
  (`profundidadFraccion` — fraction nesting depth), and `resimbolizarConstantes`, which
  recovers `ln k`, `1/ln k`, `π`, `e`, `√k` from the decimals mathjs produces
  (`d/dx 3^x` = `ln 3·3^x`, not `1.0986…·3^x`) and moves log factors to the end of products
  to avoid LaTeX gluing.

**`src/algebra/simplificar.ts`** — `simplificarExpr` = `rationalizeSeguro` for polynomials, else
`simplify` with extra whole-ℝ rules. Logarithms: `log(e^n)→n` and `log(e)→1`, each in **both**
spellings — the one-argument form mathjs itself produces internally, and the explicit
`log(u, e)` the plugin's own modules emit, which is required now that a base-less `log` reads
as base 10. The converse `e^(log u)→u` is deliberately absent: it holds only for u>0 and would
change the apparent domain. Plus five trigonometric identities (Pythagorean and three
parities) held to the same bar — `tan(-x)` and `-tan(x)` have the same poles. `simplificarLado` then applies the **fidelity guardian** `formasEquivalentes`: the
result must match the original over a "bland" sample (non-integer, both signs, near and far
from 0; each free variable de-correlated by index offsetting), *including non-finiteness* —
this is what stops `0/0 → 0` from ever reaching the panel. If the result is a nested
fraction (depth ≥ 2), flatter candidates (the user's original form, the combined-fraction
form) compete by (depth, length) and only a numerically equivalent winner is adopted.
Parametric component declarations are simplified body-only (`x(t) = <simplified>`).

**`src/solver/despejar.ts`** — solve-for-y. Additive strategy: everything to
`D = lhs − rhs`, terms without `y` move to the other side. Strategies in order for a single
y-term: pure linear (`c·y`), integer power `y^n` (odd → `nthRoot`; even → `pm(√·)`),
n-th root of y (invert by raising to n), `abs(y)^e` (two ± branches; handles `1/|y|` in both
raw and simplified shapes), multiplicative split (incomplete: `tan(y)·(x²+1)=√(x+1)` →
`tan(y) = …`). For multiple y-terms: **odd-root reduction**
(`(x²+y²−1)³ = x²y³ ⇒ x²+y²−1 = ∛(x²)·y`, valid because odd powers are bijections on ℝ;
also applied term-wise when the power is a term rather than a whole side), then the
**quadratic-in-`y^g` solver** (`despejeCuadratico`): g = gcd of y-powers, reduced quadratic
formula for biquadratics, general formula for g=1, coefficient pieces simplified
separately. Physical branches are selected *numerically* (`ramaReal`) and the final result
is validated by substitution into the **original** equation (`DVal`), so an incorrect
reduction cannot survive. Everything returns `{ecuacion, completo}` — `completo=false`
means "solved as far as possible, honestly".

Four further strategies are **rewrites of the equation** rather than inversions of one
layer, and each re-enters the solver on the result (`despejarAnidado`, depth-capped; every
rewrite may re-enter an earlier strategy; structural progress is not guaranteed):

- **Structural inversion** (`despejePorInversion` + `pelarCapa`) peels the outermost
  operation and applies its exact inverse to the other side, recursing into the child that
  holds `y`. Because the whole layer is inverted at once, `y` need not occur only once —
  it is enough that a single child contains it. When the tower gets stuck (`y` split across
  both branches, as in `\ln\frac{y-1}{y+2}=x`), what has been peeled is an equivalent,
  simpler equation and is re-solved from scratch. Only exact inverses are used: injective
  ones pass through, periodic trig carries its `fam` family, and restricted-range layers
  (even root/power, `abs`) carry the `dom` guard plus the `±`.
- **Denominator clearing** (`despejeSinDenominadores`) multiplies by every denominator that
  contains `y` and re-solves the polynomial result.
- **Affine-in-`y` by evaluation** (`despejeLinealEnY`) recovers `A` and `B` in `A·y+B = 0`
  by *substituting* two values of `y`, which works with any coefficient — no expansion, so
  it reaches what `rationalize` cannot (`y-(y+2)e^x-1=0`). Affinity itself is verified
  numerically over a grid, on triples that straddle 0 (a `|y|` is affine on any all-positive
  triple, and a naive sample "solved" `|y|=-3`). Several sampling pairs are tried so a
  singular `y` value cannot leak an `Infinity` into the formula.
- **Radical rationalization** (`despejeRadicales`) isolates one square root and squares,
  repeatedly, until the equation is polynomial. Squaring is *not* an equivalence —
  `A=B ⟺ A²=B²` **and** `B≥0` — so every step records its guard, and the guards are
  rewritten in terms of `x` by substituting back what later steps determined.

The shared depth cap in `despejarAnidado` bounds this recursion across strategies.
Exhaustion preserves a partial result, and the counter is released after failure
or success. Do not replace the cap with an assumption that each rewrite decreases size.

Because the last three can gain solutions the original never had (a cleared denominator is
defined where the original is `0/0`; squaring adds a branch), their results are validated
**branch by branch** (`solucionValida` over `expandirDobleSigno`, so what is checked is
exactly what the engine will draw) against the equation *as it was before the rewrite*. A
branch emptied by its own domain guard is not a failure; a branch that contradicts the
equation drops the whole solution back to partial. This is also why a removable hole
(`\frac{y^2-4}{y+2}=x`, missing its point at `x=-4`) is left unsolved rather than stated
more loosely than it is true: these solver strategies cannot preserve every exclusion
through their generated `c(x) ≥ 0` guards. This is a limit of those strategies, not
of every sentinel use: compatibility differentiation uses `dom(d, 0/u)` to preserve
recognized `u ≠ 0` restrictions (§11).

**`src/solver/condiciones.ts`** — the condition simplifier. Guards are emitted one at a time (one
per restricted-range layer, one per squaring step) but they are a *system* of inequalities
over the same `x`. `simplificarCondiciones` resolves each `c(x) ≥ 0` by its **sign table**
— the zeros of numerator and denominator split the line into constant-sign runs, so
locating them and probing one point per run yields a union of intervals — and intersects
the results. Redundant conditions vanish on their own (they do not cut), adjacent runs
merge, and a contradiction appears as an empty intersection (used by `despejeRadicales` to
reject a solution whose guards are jointly unsatisfiable, which the per-guard check in
`conDominio` cannot see). Critical points are computed **symbolically**, because they are
what gets displayed: the root of `x²−3` must read `√3`, not `1.7320508`. Declared reach:
rational conditions whose roots have closed form — degree 1, degree 2 by the general formula
(square factor pulled out of the radical, `√12 = 2√3`), higher degrees only where integer
roots deflate them. Everything else returns `null` and the caller keeps the guards verbatim;
the failure mode is "I don't simplify", never "I simplify wrongly". It is **presentation
only** — the engine keeps evaluating the original `dom` guards, so nothing plotted changes.

**`src/solver/derivar.ts`** — described in §11.

### 5.5 Numeric analysis of f(x): `src/solver/analisis.ts`

The classic analysis used by the ⓘ summary of explicit curves (host-side) and by the
legacy engine: a fixed-range scan (x ∈ [−10, 10], 1000 steps) producing:

- **Roots** by sign change + bisection, with pole discrimination (a root collapses |f|→0
  under refinement; a pole stays huge or goes non-finite). Runs of ≥3 exact zeros are
  **root intervals** (step functions resting on the axis), with endpoints refined by
  bisection on the predicate `f(m)=0` and open/closed evaluated at the cleaned limit;
  intervals touching the scan border are probed geometrically out to ~1e16 to decide
  whether they extend to ±∞ (`tramoHastaInfinito`). `raicesALatex` renders the interval
  union (`x∈[0,1)∪{−3}`).
- **Vertices** by discrete slope sign change, rejecting asymptote spikes with a
  scale-invariant test (`cruzaPolo`: ternary search of max |f|; divergence ≫ endpoint
  scale ⇒ pole, not extremum), and refined by parabolic fit through the three samples.
- **Group states**: `estadoGrupo(count, isTrig)` → `normal | infinitas | demasiadas`.
  `tieneTrigonometria` is a lexical test for direct trig *calls* (lookbehind excludes
  `asin`/`sinh`; accepts digits before, for implicit products like `2sin(x)`). A trig
  function with ≥3 events oscillates ⇒ "infinitely many"; >20 events ⇒ "too many".

Note the parallel system: the *new* engine computes notable points **from geometry**
(§8.5), not from this module; `solver/analisis.ts` remains the analytic path for explicit
`_graph` summaries (`montarBotonInfo`) and the legacy engine.

### 5.6 LaTeX presentation: `src/algebra/latex.ts`

One pipeline for everything the panel shows:
`normalizarEntrada → insertarProductoImplicito → parse → ordenarPolinomioDescendente →
toTex(OPCIONES_TEX) → limpiarTex`.

- `OPCIONES_TEX` installs `manejadorFuncionesTex`, an AST-driven typography policy:
  named functions drop parentheses for atomic arguments (`\sin x` vs
  `\sin\left(x+1\right)`); function powers render as `\sin^{n} x` (except negative
  constant exponents, which would read as inverses); the `pm/mp` sentinels render as
  `\pm`/`\mp`, with parentheses only around top-level additive arguments, and
  `a + pm(b)` renders as `a \pm b` (the quadratic-formula shape).
- `ordenarPolinomioDescendente` is purely presentational: stable descending-degree
  reordering of the top-level additive chain, only when *every* term is polynomial in x.
- `limpiarTex` fixes mathjs artifacts: `\mathrm{t}` unwrapping (mathjs typesets symbols
  that collide with unit names in upright font), `\cdot` collapse to juxtaposition (kept
  between two digits), brace protection for `\pi{x}`, stray-brace collapse, and promotion
  of all parentheses to `\left(\right)`.
- Trailing clauses carry the information that does not belong inside the expression:
  `, k∈ℤ` per family parameter (`parametrosDeFamilia`), the **written domain restriction**
  (§4.2b) and the **solved domain**. The restriction is separated before typesetting — its braces
  are not grouping and its `\leq` is not a function — and comes back as
  `,\quad 0 \le x \le 2\pi`, composed from the pieces *as written* through the same `ladoALatex`:
  with the parsed numbers it would print `6.283185307179586` where the author put `2\pi`, and a
  clause that does not look like what you wrote is not recognised as yours. The comparator is
  always printed `\le`/`\ge`, whichever of the six forms was typed, because the engine does not
  distinguish an open endpoint from a closed one. The domain clause
  is not a per-guard listing: `coletillaDominio` collects every `dom` sentinel in the RHS and
  hands the whole set to `simplificarCondiciones` (§5.4), printing the resolved range
  (`x ≥ \sqrt3`, `-\sqrt2 ≤ x ≤ \sqrt2`, `x = 0`); only when the system falls outside that
  module's reach does it fall back to listing each `cond ≥ 0` after its own `\quad`.
- `bloqueALatex` renders a block: `cases`+`aligned` for systems; per line it declares the
  dependence the engine actually uses — parametric tuples as
  `\left(x(t),\ y(t)\right)=…`, single components as `x(t)=…`, polars as `r(θ)=…`
  (same detection criterion as `construirObjeto`, so panel and plot always agree), bare
  expressions with free `y` as `expr = 0`, everything else as `f(x)=…`. Empty input
  renders the `\text{[...]}` placeholder (mathjs's `parse("")` yields the node
  `undefined`, which MathJax would typeset as italic letters).

---

### 5.7 Native compilation and bounded preparation reuse

`algebra/compilador.ts` parses the normalized expression and builds a tree of
numerical closures, with at most two bound variables (`MAX_VARIABLES = 2`).
It does not emit JavaScript source or invoke `new Function`. Supported numeric
operators and functions use the engine's real-power, logarithm, root, remainder
and trigonometric conventions. Unsupported nodes or symbols decline to mathjs.
Before accepting a native closure, `compilarNativo` compares it with the guarded
mathjs evaluator at fixed probe points. This is a compatibility guard, not a proof
over the entire domain; mathematical regressions must also cover unsampled points.

`algebra/evaluador.ts` reuses only successfully validated native closures. Function
and field caches are separate, keyed by the complete expression and ordered
variable names. Public wrappers remain distinct and read current arguments;
general mathjs closures, mutable return values and numerical outputs are not cached.
`algebra/parser.ts` separately caches immutable normalization results by raw text.
Each `CacheAcotada` retains at most 128 entries and skips keys longer than 4096
UTF-16 code units. These limits bound retained entry count/input length, not exact
heap bytes. See [performance](development/performance.md) for measured workloads.

---

## 6. Oracles — the mathjs boundary

### 6.1 Contracts: `src/engine/contracts/oraculos.ts`

- `FuncionReal.eval(x)` — non-finite return means "outside the real domain".
- `CampoEscalar.eval(x,y)` — same convention; optional `gradiente` is declared but no
  implementation provides it (consumers use finite differences).
- `Parametrizacion.eval(t)` + `dominio` + optional `periodica`.

### 6.2 Implementations: `src/engine/fields/*.ts`

Thin adapters over `compilarFuncion`/`compilarCampo` that coerce any non-number
(mathjs Complex, errors) to NaN. `crearParametrizacionPolar` performs the polar→Cartesian
conversion `(r cos θ, r sin θ)` — this is why polars need no dedicated provider or tracer.
A non-compilable expression yields a constant-NaN oracle (empty plot) instead of throwing.

---

## 7. Composition root: `src/engine/app/composicion.ts`

The composition root knows the concrete provider implementations. `crearProveedor(objeto)` is the
dispatcher; the implicit branch encodes the engine's strategy ladder:

```
implicita:
  0a. recognized affine repeated sine/cosine zeros → ProveedorCerosTrigAfines (bounded clipped line family)
  0b. supported positive polynomial power = 0      → select provider for equivalent base equation
  1. tienePolos(F) && despejarRamas(F)          → ProveedorImplicitoSeparable        (y = f(x) branches)
  2. same on the transposed field F(y,x)        → ProveedorImplicitoSeparable(transpuesta)
  3. separarTrigY(F)                            → ProveedorImplicitoPeriodico        (y = T⁻¹(g(x)) + k·P)
  4. same transposed                            → ProveedorImplicitoPeriodico(transpuesta)
  5. ramasMonomioY(F) (1/|y|, 1/y, 1/y², |y|)   → ProveedorImplicitoSeparable
  6. same transposed                            → ProveedorImplicitoSeparable(transpuesta)
  7. single-valued despejeExplicito(source)       → ProveedorExplicito (retains domain guards)
  8. validated axis periods                     → ProveedorImplicitoTeselado (generic continuation when zoomed in)
  9. fallback                                   → ProveedorImplicitoRasterizado (generic discovery + continuation wrapped with pixel marching squares)
parametrica | polar                             → ProveedorParametrico
explicita                                       → ProveedorExplicito
```

The rationale, recorded in the file and in `analysis/separarImplicita.ts`: whenever an
implicit curve can be *algebraically reduced to explicit branches*, the 1-D adaptive
sampler traces it more robustly than gradient continuation (clean pole cuts at any zoom;
grid discovery loses thin/asymptote-hugging/periodic families when zooming out). Smooth
conics stay on continuation, which handles vertical tangents that ±√ branches cannot.

For very dense implicit fields, the final fallback is now a viewport-aware rasterizer:
`src/engine/providers/ProveedorImplicitoRasterizado.ts` probes the field frequency and,
when the curve is too oscillatory for continuation, produces `Rama`s from pixel-level
marching squares in `src/engine/tracing/raster/marchingSquares.ts`.
`ProveedorConCache( ProveedorSinPuntosEje?( ProveedorUnion?( base ) ) )` — the axis-point
filter only in `_system`, the union only for double-sign families.

`crearMotor` (_graph: first equation only) and `crearMotorSistema` (all equations,
palette of 6 recycled colors) assemble the `Escena` with the three drawing layers
(`Overlay`, `RendererCanvas2D`, `Crosshair`). `construirObjetosEscena` is exported pure
(no Canvas) for tests.

---

## 8. Geometry production

### 8.1 The provider seam: `contracts/proveedor.ts`

`ProveedorGeometria.geometria(viewport, tolerancia): Geometria` is the universal seam.
The contract imposes **camera invariance**: geometry must be a deterministic function of
(world region, resolution, tolerance) — never of camera framing. That determinism is what
makes `ProveedorConCache` (§8.4) sound and tests reproducible. There is deliberately *no*
fixed discover→trace→render pipeline: discovery and continuation are private collaborators
of the implicit provider only (comment block in `proveedor.ts`).

`Geometria` = `{ramas, singularidades, puntosNotables, asintotas}`
(`contracts/geometria.ts`). A `Rama` is a connected polyline in world coordinates stored as
an interleaved `Float64Array` plus: `cerrada` (closed loop), `calidad` (numerical tracers
emit `"best-effort"`; `ProveedorCerosTrigAfines` emits `"exacta"` for recognized analytic
zero lines clipped to the viewport using floating-point coordinates), and optional
`parametro` — intrinsic-parameter samples aligned 1:1 with vertices. **`parametro` is the
key interaction contract**: it is x for explicit-like branches, absent for
parametric/polar/continuation branches, and its presence is what enables the per-x
crosshair and rail (§8.5, §9.2).

`Tolerancia` (`contracts/viewport.ts`) is the quality contract: `desviacionMaxPx` (Fréchet-
style screen deviation), `pasoMaxPx`, and `pasada`. `Escena.actualizar` fixes it at
`{0.5, 2, pasada}`. Only the parametric tracer currently reads `desviacionMaxPx`
numerically; the explicit tracer and continuation encode their thresholds as internal
pixel constants (`SALTO_PX_MAX = 8`, `PASO_PX_FINAL = 2.5`, …).

### 8.2 Tracers: `src/engine/tracing/`

**`TrazadorExplicitoAdaptativo`** (`explicit/`) — the _graph sampler extracted behind
the contract, with historical sampler comparisons (§15.5) and additional pole/domain
regressions for subsequent fixes. Uniform coarse sampling (1000–2000 samples interactive, 2000–8000 final,
density tied to pixels: `⌊width·20⌋` and `⌊width·50⌋` clamped to those ranges) + recursive
refinement of any interval whose screen jump exceeds 8 px (skipping intervals entirely
off-screen on the same side), with depth 12 (interactive) / 18 (final). Key mechanisms:

- **Refinement budget, per pixel column** (`VERTICES_POR_COLUMNA_MAX = 2048`, an `Int32Array`
  indexed by column). `PROF_MAX` bounds depth *per interval* but not total
  geometry: with an unbounded, irresolvable oscillation the refinement fires in every base
  interval at once. `tan(e^x)` in the default view — local frequency e^x/π, ~10⁸ oscillations
  per pixel at the right border — produced 1,084,444 branches and 21,460,279 vertices in 30 s
  and 1.14 GB of heap, which is not a curve but aliasing noise the size of RAM; Obsidian ran
  out of memory and of main thread, and since the block re-renders when the note opens, the
  freeze survived restarting the app. The cap is **per pixel**, not absolute, so resolution
  decides how much geometry is worth producing and a phone protects itself. When it runs out
  the trace is **not** cut: subdivision stops and the base sampling continues, so the curve is
  still drawn whole, without sub-pixel detail that at that density distinguishes nothing.
  Calibrated against the repertoire (the most expensive legitimate case, `tan(x²)` at
  semiY=300, peaks at 699 vertices per column), which is why no repertoire curve reaches it
  and their geometry stayed bit-identical. It arrived in two steps: 1.2.9 added the cap as a
  **global** bag (`anchoPx × VERTICES_POR_COLUMNA_MAX`, one counter spent left to right), which
  stopped the freeze but let a dense left-hand region starve the right-hand one — and since the
  exhaustion point depended on the base samples, the drawing changed between the interactive and
  the final pass. 1.3.1 made the quota per column, which removed that coupling.

- **Same-branch asymptote pre-scan** (`detectarAsintotasMismaRama`): finds x where |f| has
  a *diverging* local max (1/x², ln|tan x|) via ternary search and a three-scale divergence
  signature (1e-3/1e-7/1e-11) — stable under zoom, independent of whether a sample lands on
  the singularity. Detected poles force refinement and branch cuts. The strict `<`/`>` in
  the local-max test matters: step-function plateaus previously triggered hundreds of
  ternary searches per frame (~1 s/frame).
- **Pole vs overflow**: persistent numerical infinity toward the domain border can
  indicate overflow (`x^1000`). An all-NaN scan alone is insufficient: a restricted
  real domain can produce the same scan. Observed infinity at a finite-domain border
  is retained as pole evidence even when a slowly diverging finite tail fails the
  growth heuristic. The tracer also probes a zero crossing inside intervals, so
  `0.01*x^(-0.0218)` keeps its near-vertical branch at x=0. This is the slider state
  `A=0.01`, `B=-2.18` of `Ax^{AB}`; [tracing regressions](../tests/modules/trazado.test.ts)
  cover the branch, sign, overflow and domain-hole distinctions.
- **Pole emission**: finite endpoints are emitted *raw* (never clipped — the crosshair and
  rail read true y values; visual clipping belongs to the renderer), then a synthetic
  vertex at `yTop/yBot` = one view-height beyond the border makes the stroke climb the
  asymptote. These synthetic vertices are later recognized and pruned by interaction code
  (`podarVerticesDePolo`, §8.5).
- **Defensive cuts at exhausted refinement**: a sub-pixel interval that still jumps more
  than a view height across the visible band is a masked pole → cut; a sub-pixel jump whose
  interior probes confirm two plateaus (`esSaltoFinito`) is a step discontinuity (floor /
  ceil) → cut, so no vertical "riser" is drawn.
- Output: each polyline becomes a `Rama` with `parametro` = the x array; asymptote x's are
  returned in `ResultadoTrazadoExplicito.asintotas`.

**`TrazadorContinuacion`** (`continuation/`) — predictor–corrector continuation of
F(x,y)=0 from seeds, parametrized by arc length. Newton projection along the
finite-difference gradient (`corregir`, convergence required — no accepting garbage near
∇F≈0); tangent predictor with adaptive halving, accepted only if it converges, progresses
forward (`FWD_MIN`) and turns < ~45° (`COS_GIRO_MAX`); **straight crossing** through
singular regions (extrapolate along the previous direction and reproject; accepted < 60°)
— which continues through transversal nodes and stops cleanly at cusps. Traces forward and
backward from each seed, closes loops, stops at the expanded border.

The file documents at length the central scaling lesson: **step size and proximity
thresholds are two independent magnitudes**. The step is pixel-based (quality/cost) with a
minimum of `PASOS_MINIMOS_CURVA = 24` steps across a tiny curve; the "seed already traced"
/ "duplicate branch" / "loop closure" thresholds are fractions of the *curve size*
(diagonal of the seed cloud — `CURVA_POR_SEMILLA = 60` etc.), because thresholds tied to
the step swallowed neighboring arcs at zoom-out (mutilated, flickering curves — the
measured numbers are in the comments). Additional machinery, each fixing a measured
pathology: seeds are Newton-projected before use (unprojected seeds near tan-poles caused
85 duplicate re-tracings ≈ 470k evaluations of lag); `arranque` searches 8 directions at
scale-relative distances when the seed lands on a cusp or singular point (the astroid
disappeared entirely without this); `marcarVisitadas` and `eliminarDuplicados` measure
distance to *segments* (not vertices) through a spatial hash grid, and duplicate removal
keeps branches unless >60% covered (0.45 was tried and mutilated legitimate branches at
177 zoom levels). Deterministic work budgets (`MAX_EVALS_*`) and a memory cap
(`MAX_PUNTOS_TOTAL = 200k`) bound the worst case without clock dependence. Continuation
branches carry **no** `parametro`; `ProveedorImplicito` retrofits it for strictly
x-monotone branches (§8.3).

**`TrazadorParametricoAdaptativo`** (`parametric/`) — 1-D sampling in t with subdivision
driven by the *perpendicular deviation of the midpoint from the chord in pixels* (the
first real consumer of `Tolerancia.desviacionMaxPx`) plus a chord-length density bound.
"Utility" of a point = finite **and** within a 3×-viewport margin: a finite point running
to infinity (polar r→∞) is treated like a domain hole, so the tracer doesn't chase
infinity nor fragment into micro-branches. Domain-hole borders are bisected (24 steps).
A single un-cut branch whose endpoints coincide on screen is marked `cerrada`. Emits no
`parametro` (t ≠ x would corrupt per-x readers).

### 8.3 Providers: `src/engine/providers/`

- **`ProveedorExplicito`** — direct to the explicit tracer; extras (notable points,
  asymptotes) only on the final pass. `salida:"x"` components are traced in a transposed
  viewport and rotated by `girarGeometria` (shared with the separable provider), covering
  the full *visible* height instead of a fixed parameter range.
- **`ProveedorImplicito`** — discovery → continuation. Post-processing:
  `parametrizarMonotonasEnX` attaches `parametro` to branches whose x is strictly
  monotone (reorienting to increasing x) — the only route by which an implicit
  function-of-x becomes rail-traversable; folded branches (circles) stay non-traversable
  by design. Notable points are computed **by algebraic re-solve**: if `despejarRamas`
  applies, ephemeral explicit branches are sampled and analyzed with the same
  `analizarPuntosNotables` as explicit curves, so `x³+y³=9` reports exactly the points of
  `y=∛(9−x³)`; otherwise none (direct implicit analysis is not implemented — stated in
  the file).
- **`ProveedorImplicitoSeparable`** — traces each despejada branch with the explicit
  sampler, then `partirEnPolos` cuts branches at poles of `c(x)=F(x,0)` located by
  `localizarPolos` (needed because odd roots compress poles: `∛(2−tan x)` never reaches
  |y|→∞ at coarse sampling, and the sampler would connect across), extending cut ends to
  the off-screen border so asymptotes render vertical even in the fast pass. Transposed
  variant swaps the viewport in and rotates the geometry out (asymptotes vertical ↔
  horizontal; `parametro` deliberately dropped after rotation; notable points recomputed
  on the rotated polylines).
- **`ProveedorImplicitoPeriodico`** — for `a(x)·T(y)+c(x)=0` with periodic T: traces the
  base inverse branch(es) **once** in an auxiliary viewport with the same px/world scale,
  then emits up to `MAX_COPIAS = 400` exact vertical translations per base — O(1 tracing)
  for hundreds of visible branches. The `INVERSAS` table defines per-T inverse functions,
  base ranges and periods (sec/csc invert via 1/v; out-of-range values are NaN = domain
  hole, exactly the curve's real domain).
- **`ProveedorConCache`** — one-entry memo keyed by
  `domX|domY|anchoPx|altoPx|pasada|ε|paso` (dpr excluded: sampling is in CSS px). Cursor,
  crosshair and rail never touch these inputs, so they never invalidate. The file states
  the honest scope: same-view repaints hit; every frame of a continuous gesture misses by
  design (scale-band caching is documented as future work, not implemented).
- **`ProveedorSinPuntosEje`** — presentation decorator for `_system`: strips roots and
  y-intercepts (system plots keep only vertices and inter-curve crossings).
- **`ProveedorUnion`** — compositor for the ± family (§4.3): concatenates geometries under
  one `objetoId`.

### 8.4 Discovery: `src/engine/discovery/sampled/DescubrimientoMuestreado.ts`

Grid sampling of F over the viewport (coarser grid on the interactive pass), emitting a
seed on every cell edge with a sign change. `cruceReal` filters pole jumps (+∞→−∞ across a
tan asymptote): a genuine zero crossing has |F(mid)| bounded by its endpoints. When the midpoint fails that
test the edge is bisected before being rejected, because an oscillating field can peak inside a real crossing.
The border of the view is sampled more finely (every 2 px, 5 px while interacting): an arc that only cuts a
corner crosses the same grid edge twice and would leave no sign change.

Because grid cells are pixel-tied but bounded curves have fixed world size, a curve zoomed
out enough fits inside one cell and vanishes (differently per pass ⇒ flicker). The
**adaptive refinement** fixes this: candidate cells ranked by min |F| at their corners
(distance-to-curve proxy) feed a quadtree descent (SUB=4 per side, depth ≤ 5, ≤ 240
subdivisions, ≤ 96 seeds — deterministic budget). Three recorded anti-lessons, each a
measured bug: exploration is **breadth-first by level** (pure |F| priority starves — a
neighboring cell's fixed small-|F| corner outbids the cell actually containing the curve;
the heart at semiY=27.5 returned zero seeds); cells that already produced a seed are **not
excluded** (the lemniscate seeds only its nodal point where tracing dies; excluding its
cell emptied the curve); and refinement is skipped entirely when the base-grid seed cloud
already spans > 3 cells (refining a well-resolved curve wasted ~6000 evals/frame). The
stated known limitation: a large curve hiding an additional tiny component would not be
found. `deduplicarSemillas` thins near-coincident seeds on a cloud-relative grid
(refinement re-seeds the same curve at every level).

Singularity classification is not implemented — `singularidades` is always `[]`, and the
continuation tracer ignores its `_singularidades` parameter (it detects trouble locally
instead).

### 8.4b Factors, points and holes

An implicit equation goes through three exact readings before it is sampled:

* `src/engine/analysis/zonasDeEcuacion.ts` finds equations that hold on a whole region, such as `|x|=x`, and the
  scene fills it. `exponenteDespejado.ts` draws `x^y=2` as a function of `x`.
* `src/engine/analysis/reescribirImplicita.ts` replaces an implicit equation with an equivalent one that is easier to
  trace: `\sin(xy)=1` and `|y-x^2|=0` only touch zero, and `\tan(xy)=\tan x` changes sign at every pole. `\tan(x+y)=x` is drawn as one
  branch repeated every period. It also adds the lines an absolute value touches without crossing, such as `x=0` in
  `|xy|=x`. Rational equations are traced from their polynomial, and `singularesDe` returns the holes.
* `src/engine/analysis/unaCantidad.ts` handles equations where `x` and `y` appear only through one quantity, such as
  `\sin(xy)+\cos(xy)=\sqrt{2}`: the exact solver finds that quantity and each value is one curve.
* `src/engine/analysis/contraste.ts` checks the pieces against the equation as it was written, and tells a pole from a
  zero by bisection. `ProveedorRecortado` removes the parts that fail, or that lie inside a filled region.
* `src/engine/analysis/factoresImplicita.ts` splits `F(x,y)=0` into the factors found by
  `src/expresiones/polinomios.ts` (multivariate, by Hensel lifting) and gives each one its own provider;
  `unirSinRepetir` joins them without drawing a repeated branch twice.
* `src/solver/alcanceEcuacion.ts` tells "the whole plane", "no point" and "unknown" apart, and says whether the
  answer is proved. The veil uses it for equations such as `x = x` or `x^2+y^2 = -1`.
* `src/math/singulares.ts` solves `F = F_x = F_y = 0` and classifies each solution as an isolated point, a
  crossing, a cusp or a multiple point. `ProveedorConPuntos` adds them to the geometry.

`src/solver/huecos.ts` finds the removable holes of an explicit function. A candidate is accepted only when the
function approaches the same finite value from both sides, also for denominators whose zero is proved: at a
rounded pole the limit is a very large finite number. Results are cached, since every final pass asks again.

One step away from a hole, `(x^2-9)/(x+3)` is only rounding: it gives −4 or −8 where the curve passes through −6. The
tracer therefore does not evaluate there. `sinRedondeoEnHuecos` (`src/engine/tracing/explicit/huecos.ts`) looks at the
zeros of each denominator and at the points where the function does not exist, and follows the curve marked by the
points around them. It does so only if that curve also predicts a point it has not used, which no pole does.

`src/solver/puntoExacto.ts` writes roots and extrema in closed form only when `src/expresiones/constantes.ts`
proves that the closed form is the same number. Otherwise the text carries `≈`.

### 8.4c Exact algebra

`src/expresiones/` rewrites expressions without losing where they exist. It has no interface and does not import
the engine.

| File | Role |
|---|---|
| `arbol.ts` | Its own small tree and the reader from LaTeX. Unknown names throw `NoLegible` |
| `cuerpo.ts` | Fractions of polynomials over letters, radicals, exponentials, logarithms, sines and cosines. Two equal expressions reduce to the same fraction, so comparing with zero is exact |
| `condicionesEscritas.ts`, `condiciones.ts` | Conditions of the original expression, and how they are written: `x\ne -3`, `x\ge 0`, `x\ne \frac{\pi}{2}+k\pi` |
| `formas.ts` | Candidate forms and the fixed cost that chooses one |
| `ceros.ts` | Exact zeros in one letter, with false solutions and periodic families. `completo: false` means one may be missing |
| `pasos.ts` | The lines between the original and the result |
| `simplificar.ts` | Simplify, and `comprobada`, the check that every transformation ends with |
| `factorizar.ts` | Factoring over the rationals by textbook methods, and on request with radicals or complex numbers |
| `transformar.ts` | Expand, complete the square, one fraction, partial fractions, and the trigonometric and logarithmic rewrites |
| `identidad.ts` | Whether `A = B` always holds |
| `ecuacion.ts` | Solves an equation, or a formula for one of its letters. With letters it also gives the special values that change the answer, such as `a=0` in `\|x\| = x+a` |
| `pasosEcuacion.ts` | The lines from an equation to its solutions |
| `tramos.ts`, `rango.ts` | Splits the line where an absolute value or an even root changes sign, and proves which whole pieces satisfy the equation. The second bounds an expression over an interval |
| `fino.ts` | The sign of a constant when floating point cannot decide it |
| `numericos.ts`, `derivar.ts` | Approximate roots when there is no closed form |
| `presentar.ts` | The shorter form that derivatives and antiderivatives show, or none when it does not improve them |
| `resoluble.ts` | Proves that a polynomial of prime degree has no solution by radicals |

A result is published only after three checks: the exact reduction of both sides is the same, both agree at fixed
pseudo-random points, and the written LaTeX reads back as the same expression. If one fails, the original is
returned unchanged. Conditions come from the original expression; a transformation can only add what it needs, such as
`a \ne 0` when completing the square of `ax^2+bx+c`.

`comprobarIdentidad` answers `demostrada`, `falsa` with a value where both sides differ, `sinDemostrar`, or `vacia` when
the two sides never exist together. Agreeing at many points only serves to reject: a proof is always an exact reduction.
It also says when both sides exist for different values, as in `\ln x^2` and `2\ln x`.

`resolver` finds candidates with `ceros.ts` and keeps those that the original equation admits. The others are returned
in `descartadas` with the reason: the equation does not exist there, the two sides differ, or the value is outside the
requested interval. Its states are kept apart: `soluciones`, `conjunto` (whole intervals, as in `|x|=x`), `ninguna`, `todas`, `vacia` (the equation never exists)
and `noSe`. With other letters, each solution carries its own conditions and the shared ones are listed once.
When there is no solution for general letters, `enEspeciales` tries the values that make two cut points meet or a factor
vanish: `x+a=x` holds for every `x` if `a=0`.

Without a closed form, `numericos.ts` splits the line at the critical points. The function is monotone between two of
them, so there is at most one root in each piece and the list is known to be complete. If it cannot be, the result
carries `puedeFaltar`, or `ventana` with the interval searched. A sine and cosine equation is reduced to a polynomial
in `\cos x`, whose real roots are all counted. "No solution by radicals" is only stated when it is proved: the degrees
of the factors modulo a small prime rule out a solvable Galois group.

Other subsystems use these results without changing their own. `presentarConCondiciones` rewrites a derivative only if
it gets shorter, and adds the conditions that cancelling hides. `integralPrimitivaLatex` ends with the same rule.
`src/host/cas/formasExactas.ts` runs in the CAS host worker and gives **ⓘ** the exact roots, extrema and
intersections of `_graph` and `_system`; each one must match the value that the engine already found.

Each line in `pasosEcuacion.ts` is checked against the published solutions. The first line that does not admit them
ends the working, so a wrong line is never shown.

### 8.5 Geometry-based analysis: `src/engine/analysis/`

The following geometry readers inspect traced `Rama` objects. They supply
interaction and visual markers; equation-based panels and eligible explicit
readouts use the separate mathematical paths in §18. Symbolic provider-planning
helpers also live in this folder (§1), so its directory name is not an import guarantee:

- **`puntosNotablesDeRama.ts`** — roots (sign change interpolation; isolated exact zeros
  vs plateaus, with duplicate-sample echo skipping so the circle's tangent touch at (±3,0)
  isn't mistaken for a plateau), all y-axis crossings (`<=` on both sides catches branches
  born/dying exactly at x=0), local extrema (horizontal-tangent extrema always;
  vertical-tangent extrema only for branches *without* `parametro`, i.e. genuinely
  foldable curves, with symmetric strictness guards against synthetic pole segments;
  closed-loop seam handled explicitly), and **branch-endpoint roots** for partial domains
  (√(x+1) born on the axis) — endpoint within ½ px of y=0, not at the viewport x border
  (which would mark 1/x tails as roots). Per-category dedupe (~3 px). Drawing caps at 30
  per category (a category over the cap is omitted entirely — no misleading subset);
  `resumenPuntosNotables` returns uncapped lists for the ⓘ popover, which *summarizes*
  overflow instead.
- **`lecturaRama.ts`** — the crosshair/rail primitives: `yEnRamas` (binary search over
  `parametro`), `avanzarPorArco` (walk N *screen pixels* along the polyline — the core
  rail primitive; always returns a point on a drawn segment, jumps domain holes to the
  neighboring branch accumulating only the pure discontinuity in `hueco`, reports
  `normal|salto|tope`), `existeRamaVecina` (real-time Case A/B asymptote topology test,
  §10.2), `podarVerticesDePolo` (strip the synthetic clamp vertices — poison for arc
  walking), `recortarRamasPorPendiente` (drop near-vertical runs above screen slope 50 so
  a rail branch *ends* where the curve stops being traversable; slope is a geometric
  property, so the cut lands at the same curve point at any zoom), and
  `curvaConBlowupVertical` (detects edge-of-domain blow-ups the tracer doesn't mark as
  formal asymptotes: branch endpoint at an *interior* x, off-screen |y|, near-vertical
  approach).
- **`interseccionesRamas.ts`** — visual system markers derived from geometry: segment ×
  segment crossings between branches of *different* objects, spatial-hashed (cell = median
  segment length — the median, because pole verticals of length ~1e15 would destroy a
  mean-sized grid), segments clipped to the view region (Liang–Barsky) first. Colinear
  overlap detection (`solapanColineales`) feeds the "infinitely many solutions (curves
  coincide)" state. Deterministic cap `MAX_PUNTOS = 200`; *reaching* the cap means the
  enumeration is incomplete and biased, so the scene discards the markers entirely and the
  panel says "too many". The header records the accepted trade-offs: trace-level precision,
  undetected tangencies, no isolated points from overlaps. (This replaced the Newton solver
  of the retired SystemEngine, which needed the formulas.)
  The current solution panel calls `math/resolverSistema.ts` independently;
  geometry saturation/overlap flags are not its mathematical result contract.
- **`separarImplicita.ts`** — the numeric (oracle-only, no symbols) separability
  detectors used by the composition root: `despejarRamas` (F = a·yⁿ + c(x), a constant,
  verified over probe points with distinct x *and* y — mixtures like the folium fail the
  constancy test), `separarTrigY` (F = a(x)·T(y) + c(x): solve a,c from two reference y's,
  verify affinity on the rest), `ramasMonomioY` (same structure over the monomial bases
  1/|y|, 1/y, 1/y², |y| — these can't use `despejarRamas` because F(x,0) is infinite or
  the sign test breaks), `campoTranspuesto`, `tienePolos` (sign change with large
  magnitude on both sides along y=0 — the gate between continuation and separable
  routes), and `localizarPolos` (bracket + bisection of each +∞↔−∞ jump).
- **`areaBajoRama.ts`** — §12.2.

---

## 9. Scene and rendering

### 9.1 `Escena` (`src/engine/scene/Escena.ts`)

The orchestrator, built on one separation: **`actualizar` (expensive — ask every provider
for geometry, cache it) vs `pintar` (cheap — draw cached geometry + overlay + crosshair)**.
Mouse movement only repaints; only viewport changes recompute.

State held per scene: cached `ItemDibujo[]` (geometry + style pairs), system intersection
points + saturation/overlap flags (final pass only; world coordinates stay valid during
gestures), the selected-curve index (crosshair/rail target), the integral region polylines,
the notable-markers visibility flag (a render preference — geometry is still computed so
the ⓘ and rail are unaffected), and per-object vertical-asymptote presence. The latter is a
**monotone latch** for formal asymptotes (having poles is a property of the function, not
the framing; without the latch, zooming past the pole disabled the rail's inertia mode)
OR'd with the per-final-pass blow-up heuristic.

Query surface consumed by host and interaction: `intersecciones()`,
`interseccionesSaturadas()`, `solucionesInfinitas()`, `yEnCurva()`, `avanzarArcoEnCurva()`
(pole-vertex pruning always; slope clipping only when requested — falling back to raw
geometry if nothing traversable remains), `hayRamaVecinaCarril()`,
`tieneAsintotasVerticales()`, `encuadreAutomatico()`, selection
management, and `curvaRecorrible()` — the predicate gating crosshair and rail: branches
must carry `parametro` **and** must not overlap in x (multivalued relations like
`tan(y)·(x²+1)=√(x+1)` trace as x-monotone branches stacked in the same x band; a vertical
crosshair would be ambiguous, so they are not traversable; tan(x)'s disjoint bands are).

### 9.2 Renderer: `src/engine/rendering/RendererCanvas2D.ts`

A pure consumer of `Geometria` — the file states the rule that it never knows which
algorithm produced a branch. Draw order per frame (fixed in `Escena.pintar`): overlay
background → dashed asymptotes → integral region fill → branch strokes → notable-point
markers → intersection markers → math crosshair. The mouse pointer itself is a CSS cursor
(`--lmath-puntero-*` in `styles.css`), not part of the scene. Branch coordinates are
clamped to ±1e6 px (Canvas2D chokes on astronomical coordinates near poles; both axes,
because transposed curves blow up in x). The integral region renderer splits each clipped
polyline at y=0 crossings, fills to the axis with sign-coded translucent tints (cool above,
warm below), overlays a 45° hatch **anchored to world coordinates** (so it pans with the
camera) using `clip()`, and draws vertical boundary lines at x=a and x=b.

`Estilo.guiones` and `Estilo.relleno` are declared in the contract but not consumed by
this renderer.

### 9.3 Overlay: `src/engine/rendering/overlay/Overlay.ts`

Background, grid, axes, ticks, labels; consumes the `Viewport` and optional axis-unit preferences.
`generarTicksCuadrados` uses one "nice" step (1/2/5·10ⁿ) for both axes — the camera keeps
px/unit identical on both axes, so a common world step yields square cells.
`ticksConPaso` iterates by integer index with a hard cap, never by `t += paso`: with the
rail chasing an explosive derivative, domY reaches ~1e17, the step falls below the ULP of
t, and the accumulating loop never advanced — a main-thread freeze of all of Obsidian
(recorded in the comment).

`unidadEjes` selects `numbers` (default), `pi`, or `both` for both axes. `graduacionPi.ts`
chooses a common world step for X and Y and generates reduced fraction labels.
In Both, `Overlay.generarMarcasAmbos` compares numerical and π candidates to the
desired zoom spacing and selects one family and step for both axes. Ties favor
numbers; numerical candidates include 3. The [engine guide](modules/engine.md)
documents the selection and bounds.
The camera keeps equal world-to-pixel scales in π and Both modes; an explicit view rectangle is
expanded as necessary to include all written bounds at 1:1. Resizing and resetting
preserve this metric. Tick iteration remains bounded at large centers.
The host passes the preference through `crearMotor` / `crearMotorSistema`;
`_vector` passes it through `dibujarVectores`. Expressions, numerical readouts and
the angular display unit of `_trig` are unchanged.

### 9.4 Auto-framing: `src/engine/scene/autoencuadre.ts`

Runs **once** per block, right after the first render, only if the `encuadreAuto` setting
is on and no explicit view limits are present (the `escena.encuadreAutomatico(...)` call in
`MotorExperimental.process`). Written view bounds take precedence; an invalid directive
shows an error and also skips automatic framing.
`semiYAutoencuadre` computes the bounding box of
all traced branches (after pole-vertex pruning) and proposes a smaller vertical semi-range
iff: the curve is strictly contained (2 px cushion — touching a border means it may
continue outside; only zoom **in**, never out), the needed frame is < 60% of the current
one, occupation is capped at 60% (breathing room, matching GeoGebra/Desmos), the center
stays at the origin (scale only — axes always in frame), and the result is quantized
upward to a fine mantissa table {1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10}×10ᵏ (a coarse table
threw away up to half the computed frame). The chosen semi-range becomes the camera's
**base view** (`fijarEncuadreBase`), which is what 🏠 and the rail-toggle reset return to.

### 9.5 `viewport-utils.ts`

The single home of world↔screen mapping (`aPantallaX/Y`, `aMundoX`, `crearViewport`), so
the engine has exactly one convention. Lives in `scene/` because `contracts/` must stay
logic-free.

---

## 10. Interaction

### 10.1 `Camara` (`src/engine/interaction/Camara.ts`)

Owns the mutable view (`domX/domY`) and cursor state; emits `onViewport` (recompute+paint)
vs `onCursor` (paint only) — the split that makes cursor movement cheap. Default view:
domY = [−7, 7], domX derived from the aspect ratio (square cells; re-derived on every
`redimensionar`). With explicit view limits in numeric mode, both ranges are preserved
on resize. In π and Both modes, `escalaUniforme` fits the written rectangle at equal scales.
Home interpolates towards the corresponding effective base (§4.2d). Wheel zoom is
anchored at the cursor; one notch = ×1.05 out with the
*exact* inverse in (so a round trip restores the view bit-exactly — a 0.95 factor drifted
0.25% per round trip).

Button animations (+/−/🏠) share one rAF loop, mutually exclusive, cancelled by any manual
gesture. Zoom accumulates in **log space** (multiplicative zoom ⇒ additive logs; repeated
clicks extend the run smoothly) and is consumed with an exponential profile
(`1 − e^(−dt/90ms)` of the remainder per frame, real dt, tail snapped when < 0.01%). The
home animation interpolates the center linearly and the scale geometrically, and lands by
calling `restaurarVista()` exactly.

`enfocarCarril(railX, railY, factor)` re-frames to follow the rail point, with the center
clamped by `centroCarrilAcotado` (|c| ≤ semi·2⁴⁶): beyond that, `[c−semi, c+semi]`
degenerates in floating point (span quantized or zero) — this was the tick-loop freeze
path. `panear`/`enfocarCarril` are *passive* mutators (no callback; `Navegacion` runs its
own loop); button zoom is *active* (emits per frame).

### 10.2 `Navegacion` (`src/engine/interaction/Navegacion.ts`)

Keyboard on the focused canvas. Without rail: WASD/arrows = free pan (pixel-rate,
normalized diagonals). With rail (⌖): A/D travel along the selected curve, W/S zoom
centered on the point, Shift scales all speeds ×0.1 (continuous float movement, so
precision mode can land between pixels). The rail marker's y comes from geometry
(`LectorCurva` callbacks bound to `Escena` in `MotorExperimental.ts`). Its displayed
readout is separate: `lecturaEnCurva` evaluates an explicit curve at the current x,
or interpolates when there is no reader. At a hole such as `0/x` at zero, a finite
rail marker can coexist with an undefined-value label; it does not define the function there.

Travel is by **screen arc length** (`avanzarArco`), not by x — in near-vertical stretches
the point advances in y at a uniform rate and never leaves the polyline. Toggling the rail
resets the view to the base framing and hooks the point onto the curve nearest to (0,
seed) by a zero-length arc walk (so curves undefined at x=0, like 1/x, still get a point).

For curves with vertical asymptotes (`tieneAsintotasVerticales`), the rail switches to the
**inertia mode** (`pasoCarrilAsintota`), a substantial state machine. One camera-motion
engine — a framerate-independent exponential spring (`RIGIDEZ_CAMARA`) — aimed at
different targets depending on real-time topology (`hayVecina`, measured on the
slope-clipped geometry, never on function type):

- **Case A** (a neighboring branch exists: tan, sec, x⁻²): the point accelerates up the
  branch with a verticality ramp (×1 → ×10, `factorRampaVerticalidad` — geometric, from
  local screen slope), the slope-clipped branch *ends*, and the arc walk jumps to the
  neighbor's symmetric entry. The camera does **not** follow the jump in x: the pure
  discontinuity (`hueco`) is absorbed into `_dxReenganche` and dissolved by the spring, so
  the frame never teleports; continuous motion is tracked exactly (a spring on the full
  motion would read as lag).
- **Case B** (no neighbor — a genuine domain end like `arccot(x²)/(2√x)` at x=0⁺): the
  camera rides the point rigidly (spring stiffened by the same ramp), and past
  `ALTURA_ESCAPE_SEMIALTURAS = 18` semi-heights (or when the polyline runs out — `tope`)
  the point enters **escape mode**: its y is *integrated* here at constant screen speed
  instead of read from the finite polyline (whose last real vertex would otherwise trap
  it), the exact escape point is stored, and reversing direction descends and re-hooks at
  that same point — do/undo is exact by construction. Meanwhile the camera stops chasing
  and animates to the fixed target y=0 with a ×10→×1 stiffness curve, snapping when < ½ px
  remains. The rAF loop stays alive while any camera animation is unfinished, even with no
  keys held.

---

## 11. The derivative subsystem (`_derivate`)

`src/solver/derivar.ts`, orchestrated from `MotorExperimental.process` and
`montarPanelDerivada`.

**Extraction** (`extraerFuncion`): accepts a bare explicit form (`x^2`, `y = f(x)`,
`f(x) = y`) or the operator written by the user — `\frac{d}{dx}(f)`, `\frac{d}{dx} f`
(only with denominator exactly `dx`; any other Leibniz fraction `\frac{dy}{dx}`,
`\frac{d}{dy}` is *rejected* rather than mis-differentiated wrt x). A free `y` in the
extracted body means an implicit relation → null (prevents a silent ∂/∂x). The **written**
function is degeneracy-classified *before* differentiating (`degeneradaDeEcuacion` on the
extracted f, host side): mathjs is formal algebra and happily produces `d/dx(0/0) = 0`,
which used to display an invented `f'(x)=0` over the line y=0.

**Certified polynomial differentiation** (`derivarExpr`): a bounded branch first reads
written rational digits exactly, derives through certified providers and checks the result
with the independent real derivative verifier. Only total polynomials in `x` within the
published caps are admitted. An admitted request that exhausts resources retains the formal
operator; it does not fall back to an approximate answer.

**Compatibility differentiation**: unsupported inputs retain mathjs `derivative` with two substitution tricks for
node types it cannot handle —

- floor/ceil (`derivarConEscalones`): each step call is replaced inside-out by an opaque
  symbol (locally constant, which *is* the step's local behavior), differentiated, and
  restored; each substituted step contributes a `0·u′` domain-preserving term so
  `d/dx ⌊√x⌋` is 0 only where √x exists. Jumps (measure zero) are not represented.
- `pm/mp` sentinels (`sustituirSignos`/`restaurarSignos`): the sign is a ±1 constant, so
  `d/dx(±u) = ±u′`; after differentiation the sign symbol must be factorable out of each
  additive term or the whole derivative is declared non-representable (throw → null).

**Compatibility post-simplification** (`simplificarDerivada`): candidates — extra `sqrt(u)²→u` rule,
`combinarFracciones`, and for top-level products a term-by-term distributed form
(`derivadaDistribuida`, which yields flat terms like `arccot(x²)/(2√x) − 2x√x/(x⁴+1)`
instead of a fraction-of-fractions). Winner = lowest (fraction depth, length) that is
**numerically equivalent to the raw derivative including non-finiteness**
(`derivadasEquivalentes`); the raw derivative is the floor. Then
`racionalizarFracciones` and `resimbolizarConstantes` (last — a further simplify would
re-decimalize).

**Original-domain intersection** (`solver/dominioDerivada.ts`): after compatibility
differentiation and presentation normalization, recognized restrictions from the
original are retained with the existing `dom` sentinel. `dom(d, 0/u)` enforces
`u ≠ 0`; the numerical check uses exact zero, without an epsilon neighborhood.
Constant exponents left by slider substitution, including `floor`/`ceil`, are
checked with the production evaluator. Reciprocal trigonometric poles are retained
through `sin`/`cos` conditions. Redundant guards are omitted only through bounded
structural implications, not sampled equality. The derivative panel displays these
conditions and subsequent derivatives retain them without differentiating the
condition itself. This preserves recognized input restrictions; it does not solve
general differentiability or the jumps of step functions.

**Decimal exponents:** `derivarExpr` passes `VAR` as the optional fourth argument of
`conConstantesExactas`. If a decimal power needs presentation protection and its base
depends on that variable, the pass replaces only the constant exponent with a temporary
symbol. The base remains visible to differentiation: `u(x)^a` differentiates using the
power and chain rules rather than becoming a constant. Independent constant powers and
radicals keep their existing protection. Callers performing ordinary algebra retain the
default behavior of protecting complete powers.

After restoring the exponent, `normalizarConstantesExactas` evaluates constant arithmetic
exactly (`1.01 - 1` becomes `0.01`) and applies the shared radical-readability policy.
Keeping the exponent symbolic during differentiation also prevents an implicit conversion
of `x^1.2` to an odd-denominator rational power: its derivative remains
`6/5 * x^0.2`, without adding a negative-base branch.

The former zero-derivative defect is covered by `tests/modules/calculo.test.ts`:
`Ax^{B}` with `A=1`, `B=1.01` now yields `101/100 * x^0.01`; tests require correct values,
parameter updates, the rendered LaTeX source and real-domain behavior. Coverage includes
negative exponents, sums/products/quotients, nested powers, larger bases such as
`(x*x+1)^1.25`, and exponent arithmetic such as `x^(1+0.01)`. Explicitly written
fractions keep their previous behavior.

**Presentation**: the panel shows the unevaluated operator with the function
pre-simplified (`derivadaOperadorSimplificadoLatex`, falling back to the raw operator) as
the default view, and `f'(x) = …` (`derivadaLatex`) plus a stacked "both" view behind the
options menu. The plot always graphs the derivative string; the panel toggle is display
only.

---

## 12. The definite-integral subsystem (`_integral`)

### 12.1 Notation parser and facade: `src/solver/integral.ts`

`extraerIntegral` recognizes the LaTeX form `\int_{a}^{b} f \, dx` (with deliberate
tolerances documented in `parsearLatex`: the `\in` typo before `_`/`^`, `\limits`,
`\displaystyle`, limits in either order, missing differential → variable x, multi-char
un-braced limits like `^10`) and a secondary line form (`a=…` / `b=…` / integrand). Raw
pieces only; each consumer normalizes through the shared route. `normalizarInvisibles`
strips zero-width characters and normalizes exotic Unicode spaces first (pasted
`\, dx` used to break the differential match). `esIntegrandoValido` rejects integrands
containing `=` or free `y` (an implicit curve is graphed, not integrated) — otherwise the
block mis-reported a Level-2 "out of domain" for a Level-1 "not a function".

**Where the integral ends.** The differential closes the operator: `FIN_DIFERENCIAL` matches
`dx`/`\mathrm{d}x` at the end of a **line**, not only at the end of the source, so lines
written underneath (`a=\sqrt{3/4}`, `c=64`) never join the integrand — previously they did,
the integrand then contained `=`, and `esIntegrandoValido` rejected the whole block with the
"invalid integrand" veil. With no differential, `cortarDeclaracionesFinales` drops trailing
lines that have the shape of a declaration (`esDeclaracion`, the same rule the parameter
splitter uses).

**Which names the block owns** (`nombresReservadosIntegral`, consumed by
`MotorExperimental` before `separarParametros`): `x`, `y` and the differential's variable.
The letters `a`/`b` are reserved **only in the line form**, where those lines *are* the limits
`parsearLineas` reads. In LaTeX notation the limits live inside `\int_{a}^{b}`, so a line
`a=…` is a declaration and is substituted — reserving it left the value out of the formula
and the declaration glued to the integrand. `notacionLatex` is the single criterion for
choosing between the two forms (`\int`, or the `\in` typo followed by `_`/`^`; a plain
`\infty` is not an operator and does not switch forms).

**Two failure levels**, split consistently across the code (`solver/integral.ts` header,
`areaBajoRama.ts` header, `clasificarBloque`):

- **Level 1** — the integrand takes no real value (0/0, √−1): classified by
  `algebra/degeneradas.ts`, veiled on the plot.
- **Level 2** — the curve exists but the number doesn't (interior pole, domain gap in
  [a,b], non-numeric limits): labels produced by `areaBajoRama`, also shown **on the
  plot** via `etiquetaIntegral`. The panel never shows a verdict — it keeps the formula
  only (`cuerpoAreaLatexExacto` returns `cuerpo: null`); the diagnostic lives in exactly
  one place.

**Value rendering** (`cuerpoAreaLatexExacto` → `cuerpoAreaExactoBase`): if a symbolic
antiderivative exists (§12.3) and F(b)−F(a) is consistent with the numeric area within
1e-5 (the consistency check is what detects an interior pole where Barrow does not apply:
∫₋₁¹ 1/x has finite F at both ends), the value is recognized in **closed form** by
high-precision rational approximation (`racionalDe`, continued fractions, denominator ≤
1000, tolerance 1e-9) against rationals and rational multiples of π, e, √k, ln k —
rendering `= \frac{8}{3}`, `= \frac{\pi}{2}`, `= \ln 3` — or `\approx <4-decimals>` when
irrational with no recognizable form. Without a usable antiderivative, the Simpson value
gets `\approx` unless it is a clean integer. A `pm(...)` integrand propagates its ± to the
displayed value (∫±f = ±∫f; magnitude only).

### 12.2 Numeric area: `src/engine/analysis/areaBajoRama.ts`

`areaDefinida(f, a, b)` is viewport-independent (a property of (f, a, b)). Pipeline:
orient the interval; scan the open interior with 512 samples — NaN ⇒ *Fuera de dominio*,
±∞ ⇒ *Divergente*, sign changes bisected to distinguish roots (|f|→0) from poles (blow-up
past 1e10), same-sign spikes (1/(x−c)²) confirmed by a 256-point fine sweep; then either
plain **adaptive Simpson** (Richardson error control, tol 1e-11, depth 50; any interior
non-finite value ⇒ divergent) or, if an endpoint is singular, the **improper** route:
integrate on a geometrically shrinking ε-interval and require the estimates to stabilize
within 1e-4 (converge ⇒ `impropia: true`, rendered with `\approx`; otherwise
*Divergente*). |value| > 1e15 ⇒ divergent.

`recortarRegion(ramas, a, b)` clips the integrand's traced branches to the x-strip [a,b]
(interpolating the boundary points, splitting at holes/discontinuities) — this feeds the
renderer's shading (§9.2) and is recomputed on every `actualizar` (cheap; follows the
re-traced curve). The scene is told the limits by the host (`escena.fijarIntegral(a,b)`)
only when both evaluate numerically (`evaluarLimite`).

### 12.3 Symbolic antiderivative: `src/solver/integrar.ts`

mathjs cannot integrate, so this is a small purpose-built integrator (the header states
the scope honestly: a calculus-textbook repertoire, not a general engine — the general
problem is undecidable). Structural recursion: constants, linearity, products with exactly
one x-dependent factor, `const/q` reciprocals (power of affine base / affine log /
pure-quadratic arctangent `1/(kx²+m)`), constant-base exponentials `b^u`, a function
table (sin, cos, exp, tan, cot, sec, csc, sinh, cosh, sqrt) — all with the **linear
substitution** `∫f(ax+b)dx = F(ax+b)/a` detected by constant derivative of the argument
(`coefLineal`), which is what makes `sin(2x)`, `e^{3x}`, `(2x+1)^5` reachable.

Real partial fractions also cover reciprocals of `k*(a*x+b)^n+c` for integer
degrees 2 through 6, with nonzero real constants `k`, `a`, and `c`. The binomial
is scaled to `t^n+1` or `t^n-1`; real roots give absolute-value logarithms and
conjugate pairs give logarithms and arctangents with exact radical coefficients.
This includes `1/(x^5+1)` and its affine and constant-scaled variants. The rule
does not claim to integrate arbitrary rational functions. Regression tests compare
derivatives with the original integrands and Barrow differences with independent
numerical quadrature on both sides of poles. The integral block still requires
both limits, and a pole inside the interval still prevents Barrow evaluation.

Two rules widen this beyond the table. The **logarithmic derivative**
(`integrarDerivadaLogaritmica`) covers the quotient with `x` in *both* parts: if `p = c·q'`
then `∫p/q = c·ln|q|`. The ratio is measured by finite differences rather than by symbolic
differentiation, so it does not depend on mathjs being able to differentiate `csc` or `abs`
— this is what reaches `∫2x/(x²+1)`, `∫cot`, `∫f'/f` in general. And **trigonometric
canonicalization** (`REGLAS_TRIG`) rewrites `csc/sec/cot/tan` in `sin`/`cos` and opens the
double angle, which collapses expressions written "by identity"
(`∫1/(csc 2x − cot 2x) = ∫cot x = ln|sin x|`). It runs only as a *retry*: the original form
is integrated first, so `∫sin 2x` still yields `−cos(2x)/2` rather than the expanded form.

The correctness philosophy: *a wrong antiderivative is worse than none*. Every candidate
must pass `verificaNumerica` — its **finite-difference** derivative (independent of
mathjs's symbolic differentiation, so `abs`, `atan` etc. don't matter) must reproduce the
integrand at ≥3 comparable sample points; otherwise `integrarExpr` returns null and the
panel falls back to the numeric value. No `+C` (irrelevant under Barrow subtraction).

---

### 12.4 Limits, sums and Taylor polynomials: `src/host/analysis/calculo.ts`

`_limit`, `_sum` and `_taylor` share the curve motor. `describirCalculo` turns the source into one
`Calculo`: operator and result LaTeX, curves to trace, marks (`src/engine/scene/marcas.ts`), an
initial view and the ⓘ lines. The notation is read by `src/engine/parsing/operadorCalculo.ts`.

* `src/solver/serieLocal.ts` expands an expression around a point (or infinity) as a truncated
  series, and `limite.ts` reads the limit from its leading term. Outside its scope the limit is
  estimated from values approaching the point, and marked `estimado`.
* `src/solver/limiteExacto.ts` gives an exact form to a limit left as a decimal or undecided. It accepts two proofs:
  continuity, when the function exists at the point, and the definition of the derivative for `0/0`.
* `src/solver/sumatoria.ts` adds finite sums exactly when the terms are rational, and for a series
  applies a convergence test before giving any value. No test, no claim.
* `src/solver/taylor.ts` takes the coefficients from the same expansion.
* `src/solver/valorExacto.ts` recognizes closed forms of a computed number for display.

### 12.5 Directives: `src/engine/parsing/directivas.ts`

`tangent: a`, `riemann: n, method`, `mark: roots|extrema|conic|<conic element>`, `area: a, b` and `plot: equation` are removed
from the source before it is split into equations.
`src/host/analysis/directivasPlano.ts` resolves them (`solver/tangente.ts`, `solver/riemann.ts`) into
marks and ⓘ lines. A directive the block cannot honor raises the veil with the line as written.
`plot:` equations become extra scene objects after the block's own equation; only `_graph` admits them.
`src/host/analysis/curvasPlano.ts` reads each one like the main equation, so it has the same marks and ⓘ.
A final `@n` applies a line to curve `n`; the block's own is 1, fitted curves come next and written `plot:` lines
last. A misplaced suffix (`tangent@2: 1`) raises the veil instead of being ignored.
`src/host/edicionFuente.ts` renumbers the suffixes when a curve is removed.

Conics have their own path. `src/solver/conica.ts` reads the six coefficients of the block's equation,
exactly when they are rational and by sampling when they contain roots or `π`, classifies the curve,
including degenerate cases, and computes its elements as exact `Valor` numbers. A polar equation arrives there
through `src/solver/conicaPolar.ts`, which writes it in `x` and `y` when `θ` only appears inside sines and cosines.
`src/solver/desarrolloConica.ts` writes the standard form and the steps, and
`src/host/analysis/conicaPlano.ts` turns the requested elements into marks, framing and ⓘ sections.
With parameters, the conic is read again on every slider change.

`data:` and `fit:` are also directives, but they can give the block its equation.
`src/engine/parsing/datos.ts` reads the points and the table rows below them. `src/solver/regresion.ts`
fits each model by least squares:

* Polynomials are solved in a centered and scaled variable, because with years as abscissas the powers of
  `x` are almost proportional.
* Exponential, power and logarithmic models fit a line to the logarithms, as calculators do.
* The logistic curve and the sine search their nonlinear parameters and solve the rest linearly.
* The written formula keeps as many digits as it needs to pass where the computed curve does.
* `compararModelos` orders the candidates by the corrected Akaike criterion, with a floor for noise too
  small to see, so an extra parameter has to earn its place.

`src/solver/desarrolloRegresion.ts` writes the steps. `src/host/analysis/datosPlano.ts` turns the first
fit into the block's equation when none is written (`incorporarDatos`) and the others into `plot:` curves,
so every tool that works on a function works on a fit. It also prepares the points, residuals, framing and
ⓘ sections.

Inequalities are neither directives nor scene equations. `src/engine/parsing/desigualdad.ts` reads a line into
chains of sides and signs, joined by "or", plus its domain restriction. Two routes start there, and
`src/host/analysis/desigualdadesPlano.ts` chooses between them:

* **Plane.** `src/engine/analysis/desigualdadPlana.ts` compiles each line into a signed field and its boundary
  equations, which are drawn as ordinary curves. `src/engine/scene/region.ts` fills the cells where the field
  holds, subdividing and bisecting where it changes sign. `Escena` paints one faint layer per inequality and a
  hatched one for the common area, and keeps only the crossings that touch that area.
  `src/solver/verticesRegion.ts` finds the exact vertices for ⓘ, and the panel adds a line when some boundary
  pair could not be solved. Lines with `r` and `θ` go through `src/engine/analysis/desigualdadPolar.ts`, where every
  point has `r ≥ 0` and `θ` in `[0, 2π)` unless the line bounds `θ` on both sides; `src/solver/verticesPolares.ts`
  solves their vertices.
* **Number line.** When `_graph` contains only inequalities in one variable other than `y`,
  `src/solver/inecuacion.ts` finds the critical points, tests the sign between them and combines the lines
  with the interval sets of `src/solver/conjuntoReal.ts`. `OverlayRecta` draws the axis, one row per
  inequality, the signs and the solution.

A discovery detail matters here: a curve that passes exactly through the sampling nodes, such as `x = 0` in a
centered view, changes sign on no cell edge. `DescubrimientoMuestreado` therefore also seeds nodes where the
field is zero and its two neighbors have opposite signs.

### 12.6 Tools: `src/host/herramientas/`

* `funcion.ts` reads the function a block is about and writes new ones from it. `escribirFuncion`
  tries each candidate LaTeX (symbolic parameters first, substituted values second), reads it back with
  the block's own parser and compares it with the expected values at sample points. A candidate that
  differs is discarded; one that is defined where it should not be receives a domain restriction.
* `catalogo.ts` lists the tools as data: identifier, icon, fields and a pure `aplicar` that returns the
  new block source or a block to insert. The algebra tools insert an `_algebra` block;
  `bloquesAlgebra` gives the same ones to the menu of the curve. `host/ui/ajustesHerramientas.ts` renders it, and
  `insertarBloqueDebajo` (`reescrituraBloque.ts`) places new blocks after the closing fence.
* `catalogo3d.ts` does the same for `_graph3d`. `herramientas3D` offers only what the scene allows, new objects
  take free names, and `aplicar3D` discards a line that `leerEscena3D` could not read together with the rest.
* `src/solver/ajusteTrazo.ts` fits a stroke, given in plane coordinates, to a set of function families
  and closed figures. An end of the stroke that stops before the edge of the view becomes a domain
  condition, rounded within the tolerance of a hand. `host/ui/lienzoDibujo.ts` captures the stroke.

### 12.7 Three dimensions: `src/espacio/`

`_graph3d` does not use the 2D motor. `lectura.ts` classifies the lines, `compilar.ts` compiles the
expressions, `mallas.ts` builds the meshes, `composicion.ts` chooses the box and assembles the pieces,
`examen/` works out what the scene means and `webgl.ts` draws. `host/blocks/espacio.ts` owns the block and
`host/blocks/espacioSubida.ts` turns the pieces into GPU resources with their colors.

**Reading.** `lectura.ts` asks each module in turn: `ordenes.ts` for commands such as `sphere O: r = 3`,
`combinacion.ts` for points, vectors and lines or planes written with parameters, `coordenadas.ts` for cylindrical and
spherical equations, and `condiciones.ts` for inequalities and what goes between braces. A letter such as `r` is a
slider only when it is declared on one line and used on another (`separarParametros3D`). A command that cannot be
met reports a `Motivo3D`: a missing point, points that do not define the figure, or a measurement that is not positive.

**Cuts, regions and solids.** Every condition becomes a function that must not be negative. `recorte.ts` cuts
triangles and lines along it. `region.ts` meshes one face per condition, cut by all the others, and closes the ones the
box opens. `solidos.ts` builds the round solids and the polyhedra.

**Intersections.** `cortes.ts` finds what the drawing needs, numerically: the common curve of two surfaces is the zero
set of one along the mesh of the other, refined onto both; tangencies, where there is no change of sign, come from the
minimum of the distance. It also marks where lines and curves cross surfaces and draws the segment of each `distance`.
These pieces carry `tinta` and are painted in the text color; their points show faintly through a surface (`asoma`).
The names and exact values come from the exam, not from here.

**Calculus.** `integrales.ts` reads `integral` and `revolve`; `gradient:`, `constraint:` and `frame:` are read in
`lectura.ts`, and three components in `x`, `y` and `z` are a field. `barridos.ts` builds the solid of an integral or a
revolution, `campos.ts` places the arrows and follows `g = 0`. When derivatives are requested, the box is
taken around the point or the constraint curve (`zonaDeDerivadas`), not from the heights of the surface, unless the
points of `gradient:` are already inside the view that `interes.ts` chose.
`examen/vacias.ts` proves that a set of conditions encloses nothing before any measurement is attempted, and
`examen/dominios.ts` rejects limits that are not in increasing order over the whole region. Poles are looked for before
adding up (`diverge`), because the two sides of one can cancel into a finite sum.

**Box.** `interes.ts` samples each explicit surface and looks for maxima, minima, saddles, ridges and closed
zero sets, so the automatic box shows them instead of the values at the corners. Heights are taken from the
disc inscribed in the base, and spikes are cut by quantiles.

A box that would hold more than a few waves shrinks until they can be told apart.

**Meshes.** Explicit and parametric surfaces are sampled on a grid of 2ᵏ cells and drawn with nested right
triangles (`refinado.ts`): small where the midpoint of an edge is off the surface, large elsewhere, with no
cracks. Domain borders are found by bisection inside the cell and jumps are never joined by a wall.
`implicita.ts` runs marching tetrahedra only over the blocks where the surface can pass, plus the neighbors it
leads to; a sign change at a pole is discarded, and the border of the domain is moved onto the true boundary.
A plane is solved for one axis and drawn as two triangles.

**Thread.** `trabajo.ts` turns a scene into a box and pieces as a generator that can be
abandoned between steps. `host/espacio/` runs it in one worker shared by every block and embedded in `main.js`.
Each block has at most one request running and one waiting. While a slider moves, coarse meshes are always
finished and shown, and a fine one is dropped as soon as something newer arrives; the previous drawing stays on
screen meanwhile. If the worker cannot start or breaks, the same generator runs on the interface thread.

**Framing.** `camara.ts` fits the cylinder that the box sweeps while turning, so rotating never changes the size.
Near a preset view it blends into the tighter fit of the box itself. The block passes the margins that the axis
numbers, the height scale and the buttons need.

**Transparency.** With one surface, back faces are drawn before front faces. With several, `webgl.ts` peels four
depth layers and composes them from back to front, so the result does not depend on the order or on how they cross.

**Appearance.** `tintas.ts` adjusts colors in OKLab. `trazos.ts` extracts the edge of a mesh and its level curves
with marching triangles; edges are drawn only where the mesh ends or crosses the box. `show:` is read into
`Escena3D.aspecto`, and `alternarAspecto` rewrites it as a single line. The point of view survives that rewrite
through `EstadoBloque.mirada`.

**Settings.** The block opens the same window as the plane blocks (`montarAjustesBloque`). `VistaBloque` adds the box
and the point of view to the visible limits, so the preview keeps its orientation while the text changes. The
preview has no handles, menus or steps, and `procesarEspacio` waits for its first drawing before the old one is removed.

**Exam.** `examen/examinar.ts` reads the block again with the values of the parameters and returns the ⓘ rows, the
steps and the points to mark. It runs as the `espacio-panel` job of the CAS host worker, and the ⓘ panel and the
steps button share the result. A `Numero` (`numero.ts`) is a decimal plus, when it exists, an exact sum of products
of powers, π, e and functions at notable angles; a row shows `≈` when that exact part is missing.

* `expresion.ts` evaluates and differentiates, as a polynomial over functions when it can and through the CAS
  otherwise.
* `criticos.ts` removes the common factor of the two partial derivatives, which is a whole curve of critical
  points, and solves the rest exactly. If the system has no exact solution, it searches inside the box, proposes
  exact coordinates and verifies them. The Hessian classifies; when it is 0 the panel says that the test does not decide.
* `cuadrica.ts` classifies the 17 quadrics by completing squares, after finding the principal axes if there are
  cross terms.
* `dominios.ts` turns a region into limits, one variable after another: Cartesian in either order, polar, cylindrical,
  spherical or by slices. `primitivas.ts` finds antiderivatives and `integrales.ts` tries the drawing's own order, then the
  other order, then Cartesian. Every exact result is compared with a numerical cubature before it is shown.
* `gradiente.ts` handles `gradient:` and Lagrange multipliers, `curvas.ts` length, curvature, torsion and the frame, and
  `campos.ts` divergence, curl and potential.
* `tangente.ts` handles explicit and implicit surfaces, and `medidas.ts` points, vectors and planes, alone and in
  pairs (six pairs at most).
* `coordenadas.ts` turns a cylindrical or spherical equation into a Cartesian one, with the condition that squaring
  loses; the result goes through `cuadrica.ts`.
* `rectas.ts` writes the vector, parametric and symmetric equations of a line and the equation of a plane.
* `encuentros.ts` pairs the objects: the `distance` lines first, then three or more planes, then every other pair,
  eight at most. `planos.ts` solves systems of planes, line with plane and line with line, and measures distances with
  their feet. `secciones.ts` names the section of a quadric by a plane from its discriminant and writes its center,
  axes and parametric equations. Two quadrics are combined until the result is one or two planes. When nothing exact
  works, a search inside the box says only what it found there.
* `solidos.ts` measures the solids with their formulas, and `regiones.ts` finds the vertices of a region with flat
  faces and measures the polyhedron. A solid cut by a condition is not measured.

`tangencia.ts` finds the contact points numerically for the drawing, which does not wait for the exam. When three numbers are
given and one has two or more decimals, it is taken as rounded: that coordinate is recomputed on the surface along the
steepest axis, and the exam looks for its exact value.

**Direct manipulation.** `arrastre.ts` lists the handles of a scene (`asasDe`) from the numbers written in the note: points,
vector tips, planes with one written number and `tangent:`, `normal:` or `gradient:` contacts. `moverAsa` rewrites only the numbers that change, rounded to
what a pixel can tell apart; a coordinate that uses a parameter is locked. `peticionesEn` says which lines can be requested
at a point of a surface. `host/blocks/espacioAsas.ts` picks and moves the handles with the pointer or the keyboard and
draws them. While something moves, the block works on a modified copy of its text, and the note changes only with ✓.
The pieces that come back from the worker are copies, so `conObjetosDe` points them to the objects of the scene again.

The figure is copied to the visible canvas with the `copy` operation: on Vulkan, `clearRect` can fail to clear a canvas that receives
WebGL images.

### 12.8 Plane geometry: `src/geometria/`

`_geo` is a pipeline of pure modules. `lectura.ts` turns each line into a `Declaracion`,
`construccion.ts` resolves them in dependency order into a `Figura`, and `medidas.ts` and `marcas.ts`
derive measurements and marks. Numbers are `Valor`: a decimal plus, when it exists, an exact sum of
rational multiples of square roots (`surdo.ts`). Marks are drawn only when that exact part proves them.

`etiquetas.ts` chooses the position of each label among candidates, penalizing lines, points and other
labels, and keeps the previous choice while dragging. `renderGeo.ts` draws on Canvas 2D and computes
the framing. `host/blocks/geo.ts` owns the block; saving a dragged point rewrites only its coordinates or degrees
(`escribirPuntos`). Dragging a vertex of a figure given by measurements goes through
`arrastreMedidas.ts`: least squares finds the measurements that keep the vertex under the pointer and
the others in place, the values are rounded to what a pixel can tell apart, and the camera absorbs the
shift, since these figures are always built at the same spot. `escribirMedidas` saves them.

A triangle given by sides and angles is solved during construction; the ambiguous case keeps both
solutions and `second` selects the other. `resolverPoligono.ts` does the same for regular polygons and
quadrilaterals, and `poligonos.ts` classifies them and holds what they have in common: apothem, heights,
diagonals and the circles that exist. A figure built from data keeps its exact measurements in `dado`,
because its coordinates may have no exact form.

`circulos.ts` holds the circle geometry: points by angle, sweeps, tangency points and intersections. A
sweep is exact when its points were given in degrees or when the cosine proves a whole number of degrees.
Lines about a circle that do not name it wait until every circle is resolved, then take the only one or the
only one through their points. `edicionCirculo.ts` is the corner menu for circles.

`transformaciones.ts` applies translations, rotations, reflections and dilations as affine maps over `Valor`,
so a rotation by 90° or 60° stays exact. The image is an ordinary figure flagged `imagen`, which keeps it
out of automatic marks and of the figure other lines refer to by default.

`comparacion.ts` compares two figures. It tries every walk around the second one, starting with the order
written, and accepts the first whose sides are proportional and whose diagonals agree; the criterion is then
read from the data both triangles share. A false claim is a result (`relacion: null`), not an error. Triangles
given by their data are placed side by side before being compared. `desarrolloComparacion.ts` writes the
reasoning, also for Thales's theorem, and `edicionRelacion.ts` serves the corner menu.

`angulos.ts` places angles given by their measure: single, consecutive, vertical and derived ones. `grados.ts`
reads and writes degrees, minutes and seconds exactly. `incognitas.ts` solves the linear equations left by
measures such as `2x`, and `algebraTriangulos.ts` builds those equations from the sides and angles that
congruent triangles share, then fills in the missing data. `desarrolloAngulo.ts` writes the steps and
`edicionAngulo.ts` serves the corner menu.

`pasos.ts` rebuilds the figure for each prefix of the construction, in dependency order and with the final
colors. `desdeTrazo.ts` turns a hand-drawn stroke into the lines of a `_geo` block.

`edicion.ts` and `edicionTransformacion.ts` decide what the corner menus offer.
`desarrollo.ts`, `desarrolloPoligono.ts` and `desarrolloCirculo.ts` write the steps shown in **ⓘ**; `desarrolloAreas.ts`
adds the ones that only fit in the sheet over the plane (side lengths, Heron, base times height, circles). The formula
panel shows a summary of the figure (`host/ui/fichaGeo.ts`) instead of its source lines.

### 12.9 Complex numbers: `src/complejos/`

`_complex` has its own reader because `i` is a number here and a variable elsewhere. `expresion.ts` parses a
line into a small tree and evaluates it over `Complejo` (`numero.ts`), whose real part, imaginary part and
modulus are `Valor`s: a decimal plus, when it is proven, a sum of square roots from `geometria/surdo.ts`. The
argument is exact only for proven notable angles or angles written by the user. `ecuacion.ts` reduces an equation
to a polynomial, extracts rational, quadratic and binomial roots exactly and leaves the rest to a numerical
method. `lectura.ts` assembles the block, `latex.ts` writes the three forms, `desarrollo.ts` the steps,
`edicion.ts` the corner menu and the drag, and `vista.ts` and `renderComplejo.ts` the plane. The host half is
`host/blocks/complejo.ts`, `host/ui/fichaComplejo.ts` and `host/info/complejo.ts`.

### 12.10 Matrices: `src/matrices/`

`_matrix` reuses the exact `Valor` of §12.9 for its entries. `literal.ts` finds the matrices written in a line,
in brackets or LaTeX, and keeps the position of every cell so that a drag can rewrite just that number.
`expresion.ts` parses the operations, `matriz.ts` holds the arithmetic and a row reduction that records each
row operation, and `propios.ts` finds the eigenvalues, rational and
quadratic ones exactly and the rest numerically, with eigenvectors for the real ones.
`lectura.ts` assembles the block and turns loose equations into one system. `desarrollo.ts` writes the steps and
`propiedades.ts` what **ⓘ** lists.

`vista.ts` decides whether a line has a picture on the plane (2×2 matrices, images of vectors and polygons,
eigenlines, systems with two unknowns) and `renderMatriz.ts` draws it. Anything else goes to the board, a DOM layer
over the canvas in `host/ui/pizarra.ts`, shared with `_sequence`. The host half is completed by
`host/blocks/matriz.ts`, `host/ui/fichaMatriz.ts` and `host/info/matriz.ts`. An export from the board has no plane: `Retratable.sinPlano` makes the sheet as tall as its
formulas.

`estudio.ts` holds the orders with more than one result: LU, QR, bases of the null, column and row spaces, diagonalization,
Jordan form, least squares and Cramer's rule. Each returns a `Hallazgo`: what is written in the card, the matrices found by
name and its steps. A Jordan form is returned only when `AP = PJ` holds exactly, and never from approximate eigenvalues.

### 12.11 Sequences: `src/sucesiones/`

`forma.ts` is the core: a sequence whose general term is known is a `Forma`, a sum of terms `p(n)·rⁿ` with exact
polynomials and bases. Sums, products, shifts and partial sums stay inside that form, so an arithmetic or geometric
progression, a power sum and Binet's formula all go through the same code. `resolverLineal` solves a linear
recurrence with constant coefficients by its characteristic equation, and `hallar.ts` looks for the simplest rule
behind a list of terms.

`lectura.ts` reads the lines. References such as `a_{n-1}` are replaced by unused Greek letters before the shared
LaTeX normalization, which would otherwise read the subscript as part of a name. `propiedades.ts` finds the limit,
monotonicity, bounds and series, first from the exact form and the CAS, then from the terms; `probada` and
`estimado` keep the two apart, and **ⓘ** says which one it was. `dentroDe` finds the first term inside the ε band and
treats a distance of exactly ε as outside.

`vista.ts` decides what the plane shows for the selected line and how many terms fit without flattening the first
ones. `renderSucesion.ts` draws the terms or the cobweb diagram and frames each with a different scale per axis.
`edicion.ts` holds the corner menu and the drag of an initial value, and `desarrollo.ts` the steps. The host half is
`host/blocks/sucesion.ts`, `host/ui/fichaSucesion.ts` and `host/info/sucesion.ts`.

### 12.12 Step-by-step working: `src/desarrollo/`

The button on the plane of `_system`, `_derivate` and `_integral` shows the steps written here. `sistema.ts` picks a
method (substitution, elimination, equating, factoring) and checks its result against `resolverBloque`: a
development that does not reach the engine's solutions is not shown as exact. `derivada.ts` applies one rule per
step, and `integral.ts` integrates by the textbook rules; `esPrimitiva` differentiates every
antiderivative before it is accepted. `definida.ts` adds Barrow's rule, and `solver/impropia.ts` takes the exact limits of
an improper integral. `math/simbolico/constanteCerrada.ts` keeps the constants exact.

A `Paso` carries LaTeX, rule keys and formulas, never translated text: the host translates the keys of `REGLAS` and `AVISOS`.
The worker computes them as the `desarrollo-panel` job. `host/ui/procedimiento.ts` mounts the button and
`host/ui/pizarra.ts` the sheet, which wraps, stacks or shrinks its lines to avoid sideways scrolling. `_geo` uses the
same sheet with the steps of `src/geometria/`, computed in place, and `_graph3d` with those of `src/espacio/examen/`.

### 12.13 Algebra worksheet: `src/cuaderno/`

`_algebra` puts a page over §8.4c. `lineas.ts` separates the keyword, the letter and the restrictions of a line, and
`conAccion` writes the line that a button leaves in the note, without a keyword when the action is the default one.
`tarjeta.ts` turns a line into a `Tarjeta` (`contratos.ts`): plain data with the result, its conditions, the discarded
solutions, the steps, the other actions worth offering and the block that draws it. The reader already does the sums
between numbers, so when it has done any the card shows the line as written: `2+3`, and then 5. An action is offered only if it
gives something different from the result and from the other actions. What cannot be read is an answer too, with its
own message, and never a guess.

Each row asks for its card in the `cuaderno-panel` job of the CAS host worker, so a slow line does not hold up the
rest. `host/ui/filaCuaderno.ts` paints it and remembers the last cards: writing in the note rebuilds the block, and a
row that has not changed must not wait again. The open panels and the focus survive in `EstadoBloque.cuaderno`.

The graph of a row is a real block over a text in memory (`host/ui/bloqueEnMemoria.ts`, shared with the examples of the
welcome guide).

### 12.14 Shared language, calculator and algorithms: `src/lenguaje/`, `src/calculadora/`, `src/algoritmo/`

`src/lenguaje/` reads what a person types in the calculator or in `_algorithm`: `lector.ts` gives a tree (`arbol.ts`),
`evaluador.ts` works it out and `escribir.ts` prints it. A value (`valores.ts`) is exact whenever §8.4c can keep it, and
carries its decimal apart. A failure is a code with one piece of data (`fallas.ts`), translated only when it is painted.

`enteros.ts` has the number theory, over `BigInt`. Primality below 3.3·10²⁴ is proved with thirteen fixed witnesses; above
that bound a number can be shown to be composite, but one that passes is answered with "cannot be decided". Factoring uses
trial division and Pollard's rho with a cap on its steps.

`continuas.ts` expands a number as a continued fraction. Rationals use Euclid's algorithm. A number of the form `p + q√d` is
written as `(P + √N)/Q` and its period starts where a pair `(P, Q)` repeats, so it is exact. For any other number only the
terms shared by both ends of an interval around its decimal value are given, about 40 at most.

`src/calculadora/calculo.ts` answers one line with the names already defined. The window (`host/ui/calculadora.ts`) opens
with the command `toggle-calculator`, which has no default hotkey. It hangs from the body of the active window, above
the modals, and has its own Obsidian `Scope` so that the shortcuts of the editor do not act while it has the focus.

`traducir.ts` first turns `\int`, `\lim`, `\sum`, `\prod` and `d/dx` into calls such as `int((x);x;(0);(1))`, from right to left so
that the inner ones are ready. `algebra.ts` answers those calls and the equations with the engines of the blocks: it has no
rules of calculus of its own. A bound letter travels as `x_0` and another operator's `x_0` is set aside, so nested integrals do
not mix. Definite integrals come through a callback from `host/cas/calcular.ts`, which keeps `src/calculadora/` free of the
panel. A solution set carries `deduce`, because what was typed is not equal to it.

`src/algoritmo/documento.ts` separates the text of a block into inputs, formulas, cells, ranges, charts and steps, and
also writes: each edit in the sheet returns the whole text with the smallest change. `calculo.ts` works out cells and
formulas on demand, so their order does not matter and a reference cycle is reported, and then runs the steps with
counters, never with a clock. The trace keeps the value written by each step, and the player only paints a prefix of it.

`host/ui/hojaCalculo.ts` is the grid. It paints only the visible rows. Writing in the note rebuilds the block, so the
selection, the scroll position, an open editor and the undo history travel in `EstadoBloque.algoritmo`.

### 12.15 Tensors: `src/tensores/`

`lector.ts` reads metrics and index expressions, `campo.ts` holds a tensor as a flat list of components and derives the
connection and the curvature, and `escalares.ts` does every operation between components. `calculo.ts` follows the lines
of the block and gives a `VistaTensor` of plain data.

Each component is reduced to one fraction in the canonical body of §8.4c, where zero has a single form. That is what
proves that the Ricci tensor of Kerr vanishes. Sums use the least common denominator: with the product of all of them, the
same tensor exceeded the polynomial limits and was left written as if it were not zero. When a component cannot be reduced but is zero
at every tested point, it is shown with a notice; it is never dropped in silence.

A function without a formula, `a(t)`, is a symbol whose derivative is another symbol. The convention is
`R^k_{lij} = ∂_i Γ^k_{jl} − ∂_j Γ^k_{il} + …` with `R_{ij} = R^k_{ikj}`, and the block writes it.

Looking for the shortest form of a long component takes seconds, so beyond a certain size it is only factored. The tests compare the
connection and the curvature with finite differences of the metric, which share no code with the exact route.

### 12.16 Differential equations: `src/diferenciales/`

`lectura.ts` turns every way of writing a derivative into quotes and leaves the equation solved for its highest derivative,
with the condition that makes it possible (`noNulo`). `primero.ts` tries the types of first order from the most direct one,
`segundo.ts` the linear equations with constant coefficients, Cauchy–Euler and those that reduce their order, and `sistemas.ts` the
linear systems and the equilibrium points. `hallar.ts` picks one, fits the constants to each condition and returns plain
data: the solutions, the rules used and the notes. A solution is accepted only after it is substituted in the equation.

`numerico.ts` has two different jobs: the curves on screen come from an adaptive integrator, and the methods a person
writes run with exactly the step they ask for, even when it is unstable, because seeing that is the point. The exact
part runs in the `edo` job of the CAS host worker, so the field and the curves are drawn without waiting for it.

### 12.17 Level curves: `src/contorno/`

`_contour` is written on top of `_graph3d`'s reader. `lectura.ts` takes out `levels:`, `show:` and `hide:`, and hands the
rest to the 3D scene, which must hold one surface `z = f(x, y)`, with optional `gradient:` and `constraint:` lines. The
exact work is therefore the 3D examination: critical points, gradients, Lagrange multipliers and their steps come from the
same worker job, and `montarInfoEspacio` shows them.

`curvas.ts` samples the function on a 4 px grid and follows each level cell by cell. When both ends of an edge are on
opposite sides of the level, bisection tells a real crossing from a jump or a pole, which draws nothing. `tramoDe` decides
the values the color scale covers. When a few samples stretch the range out of proportion it leaves out the 3 % at that end,
unless the extreme is a real peak: seen closer, a peak hardly grows and a pole does.

`render.ts` paints the curves and marks first and the color map last, underneath (`destination-over`), so the map never tints
the grid or the numbers. The host rebuilds the samples only when the view or the function changes.

## 13. The trigonometric-circle subsystem (`_trig`, `src/trig/`)

Added in 1.3.2. Like `_vector`, this block bypasses the general curve scene: a unit circle is an
`arc()`, and forcing it through `ProveedorGeometria` → tracer → `Rama[]` would draw it *worse*
than the browser does, as a sampled polyline. What it does share is the host frame
(§15.1's container, panel box and column/floating split), the palette (§9.2's `paletaPlano`)
and the lifecycle. Five modules: three fully pure, one that compiles expressions and one that
draws to a canvas context:

| Module | Ring | Role |
|---|---|---|
| `bloqueTrig.ts` | 2 | Block source → angles. The only one that compiles expressions. |
| `modeloTrig.ts` | 1 | Everything derivable from one angle, computed once. |
| `exactosTrig.ts` | 1 | The exact-value table for the 24 notable angles. |
| `interaccionTrig.ts` | 1 | Drag/keyboard/slider arithmetic, DOM-free. |
| `renderTrig.ts` | 1 | Canvas-2D renderer and the angle-writing functions. |

### 13.1 Parser: `bloqueTrig.ts`

**One line, one angle; the block has no options.** `parsearBloqueTrig` splits on newlines,
takes the text left of the first `=` as a label (`θ` when absent) and evaluates the rest.
There is deliberately no key/value syntax: without a place to hang an option, the block cannot
grow one. Anything that is not a readable angle becomes an `AvisoTrig` (`{tipo, texto}`,
untranslated — the host writes it with `t()`), and a block with **no** readable angle still
renders, falling back to `ANGULO_POR_DEFECTO` (30°) while reporting what it could not read.

It does **not** go through `dividirEcuaciones` (§4.1): there is no equation here, the `=` only
names. It does reuse the input pipeline —
`compilarExpresion(insertarProductoImplicito(normalizarEntrada(s)))` — so an angle accepts
everything any other block accepts.

**Units.** The angle a block declares is read in **radians** when it is a bare number; `°` is
explicit (`normalizarEntrada` rewrites it to `*(pi/180)`, §5.1). Note that this is *not* the
same rule as the one inside a trigonometric call, where a literal argument is read in degrees
(`argumentoTrigonometrico`, §5.1): `θ = 30` is 30 radians, while `θ = sin(30)` is
`sin(30°) = 0.5` radians. Both rules are live in the same line and neither is a bug in the
other's terms.

**`fuenteSimbolica(expr)`** (in `exactosTrig.ts`) decides from the **text**, never the number,
whether the angle has a right to exact values: it must name degrees or π. `0.5236` does not
earn it however close it passes to π/6 — an exactness that lies is worse than none.

**`componenteNombrada(expr)`** returns the component a block *names*, so `sin(30)` opens with
the sine already traced. It matches on the **normalized** string, so every spelling of one call
(`\sin{30}`, `\sin 30`, `cos(45°)`) is handled by one rule. Three conditions, and the middle
one is the subtle one:

1. The name opens the string — excludes `2sin(30)`, `-sin(30)`, and also `asin`/`sinh`, which
   do not start with `sin(`.
2. The parenthesis closing that call is the **last character**, found by matching levels rather
   than by a regex: `sin(30)+cos(30)` starts and ends the right way, and only counting
   parentheses reveals that the final `)` is not the call's.
3. The argument is constant, decided by evaluating it in an empty scope (`x` yields `NaN`).

It selects a trace; it never reinterprets the angle.

### 13.2 Angle model: `modeloTrig.ts`

`modeloDeAngulo(rad)` → `ModeloTrig`: point on the circle, `PosicionAngular`, reference angle,
whole turns, principal coterminal, arc length, sector area and the six ratios. No DOM, no i18n
— positions are keys (`"II"`, `"ejeY-"`), not translated text, on the same split as
`analysis/analisisDerivada.ts` (§11).

Two decisions the tests pin down:

- **Position is decided on the angle, never on the sign of `Math.cos`/`Math.sin`.**
  `Math.cos(π/2)` is `6.1e-17` — positive — so asking the cosine would file 90° in quadrant I.
  A multiple of π/2 within `EPS_EJE = 1e-12` is an axis; that margin absorbs float noise from
  `90*(π/180)` vs `π/2`, and is far too tight to swallow a hand-written angle.
- **Undefined ratios are `null`, not a huge number.** `tan 90°` is not `1.6e16`; the panel
  writes "undefined" and the plane draws no segment. Which ones die is read off the position,
  not off a division.

Turns use `Math.trunc`, not `floor`: −400° is one turn clockwise, not two.

### 13.3 Exact values: `exactosTrig.ts`

A canonical table of the **7 first-quadrant** notables (0°…90° in steps of 15°), with the other
17 derived by reduction plus quadrant sign. Writing all 24 by hand would let a single typo
produce a cross-quadrant inconsistency — `sin 150°` ≠ `sin 30°` — that no one spots by eye;
derived, that is impossible by construction. Every cell is checked numerically against `Math`
to 1e-12 by the suite.

`ValorExacto` carries `{tex, txt}` plus a `compuesto` flag for values that are a **sum at their
outermost level** (`2+\sqrt{3}`): negating those by prefixing a minus silently produces a
different number that happens to be the *opposite* ratio's value, so it looked plausible. They
are wrapped in parentheses instead.

The panel and the labels on the circle typeset these values. The panel refreshes on every frame of a
drag, so each exact form is typeset once and kept (`celda` in `host/ui/panelTrig.ts`); decimals, which are
endless, are plain text.

### 13.4 Interaction arithmetic: `interaccionTrig.ts`

Pure, so it is testable without a DOM; the event wiring stays in the host.

- **`deltaAngular`** makes the drag *accumulate*: 350° → 370°, not → 10°, so turns can be
  counted with a finger.
- **`imantar`** snaps to multiples of 15° within 4°, preserving turns (733° → 735°, not 15°).
  **`imanVigente(ajuste, altPulsado)`** decides whether it applies at all: the setting rules,
  and `Alt` suspends it while held. It is consulted **per event**, so releasing `Alt` mid-drag
  snaps again without lifting the finger — which works only because the host keeps the raw and
  the displayed angle separate (§13.5).
- **`rangoDeslizador`** is always symmetric about 0 (base −360…360), widened in whole turns to
  contain every angle the block *writes*, so a block saying `θ = 750°` stays reachable.
  **`acotarARecorrido`** caps the raw value to that same range: the three controls write one
  number, so none may reach a value another cannot represent.
- **`pasoAnimacion`** wraps into `[0, 2π)` — the opposite of the drag, deliberately. A drag
  that keeps turning expresses intent; an animation's turns only measure elapsed time. The
  visible consequence is that the first frame reduces a multi-turn angle to its coterminal:
  the point does not move, only the number.

### 13.5 Renderer and the host path

`renderTrig.dibujarTrig` draws, in order: cartesian grid, radial spokes, axes, circle, rim
labels, the sector of the active angle, the inactive angles, the components and the active radius on top. The framing is
fixed (`encuadreTrig`: centre plus a radius at 0.7 of the shorter half-side, leaving the margin
the labels live in) — no camera, no viewport to keep in sync.

Details worth knowing before editing it:

- Spokes are drawn every 15° **except the multiples of 90°**, where the axis already is: 20
  dotted spokes, 24 dots on the rim, the 16 classics fatter.
- Rim labels degrade by radius: two lines (degrees over the π fraction) ≥ 125 px, one line in
  the chosen unit ≥ 84 px, the four axes ≥ 64 px, nothing below. The label under the active
  angle is suppressed — matched by coterminal — because the coordinates of P need that gap, and
  so is any label that a formula would cover (`ocupado`).
- The formulas over the figure (coordinates of P, names of the angles and of the lit ratios) are not
  painted on the canvas. `etiquetasTrig` proposes positions and `host/ui/rotulos.ts`, shared with
  `_geo`, places and typesets them without overlaps.
- The three components are drawn **always**, dotted at 55% when off: a component that did not
  exist until switched on would have to be discovered before it could be understood. Only for
  the active angle.
- `textoGradosDe(rad)` is the **single** way an angle is written in degrees, used by the panel,
  the slider reading and the rim.

In the host (`blocks/trig.ts`), the state that matters is the **raw vs
displayed** angle split: the drag accumulates on the raw value and the magnet is applied when
displaying it. Written to one number, the point would stick to the notable — every move would
start from the already-snapped value and fall back inside the tolerance. Components seed from
`componenteNombrada` of the angle that opens active and are the reader's from the first click;
nothing here is ever written back to the note.

**The panel** (`host/ui/panelTrig.ts`) is the legend of the figure: a unit bar, a card with the angle and
one row per ratio, and the playback control with its slider. A row carries the color of its segment and
turns it on. The control moves to a strip at the foot (`colocarMando`) when the card is out of sight: on a
narrow block, together with a summary of the ratios, and with the panel folded to the side.
`host/info/trig.ts` prepares the ⓘ sections.

**The slider** (`montarDeslizador`) is not an `<input type=range>`: it is a `div[role=slider]`
with a track and a thumb, driven by pointer capture and by the arrow keys (`Shift` = the coarse
step), so it can be styled and can accept the fractional angle a drag produces without rounding
it. Since 1.4.0 it is a **pill with a disc running inside it** (22 px tall, 16 px thumb, 3 px of
air), where it used to be a thin line. Those three numbers live in the TypeScript, because they
are what computes the travel, and reach `styles.css` as custom properties — written twice they
would be two truths for one measurement. The thumb is positioned with
`calc(margin + u × (100% - (thumb + 2×margin)))`, so the width never has to be measured on a
refresh, and `valorEn` reads the pointer over that same usable travel. The pill being 8 px taller
is why `ALTO_CONTROLES_TRIG` went from 78 to 86: on a narrow block the controls strip moves to the
foot of the plane, and without the extra room it clipped the control on precisely the device the
slider exists for. The height is an option (`alto`) rather than a constant because the parameter
sliders (§4.2c) stack three or four in one panel and use 18; the thumb diameter and its margin are
derived from it, so a caller sets one number instead of three that can drift apart.

**The unit chip**, shown only on a narrow block, cycles degrees → radians → gradians and draws its state as a glyph
(the `unit_*` icons), not as text. It was the words DEG/RAD/GRAD until the icons were redrawn as
**θᴅ / θʀ / θɢ**: a subscripted theta says "angle, in this unit" without depending on three
abbreviations that do not form a set (`°`, `rad` and `gon` are a symbol, a contraction and a word
almost nobody reads).

The three glyphs belong to the Design icon family and share its 28 × 24 canvas, so cycling moves the
letter and nothing else.

---

## 14. The vector-notation subsystem (`_vector`, `src/vector/`)

Added in 1.4.0. Like `_trig` (§13) it bypasses the geometry engine — a vector is a segment
with a known start and end, not a curve to sample — but it departs from the other five blocks in
a second, more visible way: **the block is a list, not an expression.** In `_graph` the whole
block is one formula (`f(x)=…`); here each line declares a different thing, and stacking them
into a single card would turn them into a system of equations, which is a different claim. So
the panel shows **one card per line**. The plane is always present; when no line has numbers to
draw it is dimmed and states why (§14.5).

| Module | Ring | Role |
|---|---|---|
| `bloqueVector.ts` | 2 | Block source → entries, and entries → what the plane can draw. The only one that compiles expressions. |
| `latexVector.ts` | 2 | Entry → LaTeX, both for its card and for its label on the plane. Delegates every expression to `exprALatex` (§5.6). |
| `renderVector.ts` | 1 | Canvas-2D renderer (arrows and dots), the *positions* of the labels, and the framing computation. |
| `campo.ts`, `estudioCampo.ts`, `renderCampo.ts` | 2 | A two-variable field: reading, exact study (in the worker) and drawing. |
| `analisisVector.ts` | 1 | What is *deduced* from the drawing — the content of the ⓘ panel (§14.4). Pure arithmetic; no text, no formatting. |

### 14.1 Parser: `bloqueVector.ts`

`parsearBloqueVector` splits on newlines and classifies each one. It does **not** go through
`dividirEcuaciones` (§4.1): there the `=` separates the two sides of an equation, here it
*declares a name*.

**The genus rule is the case of the first letter**, and it is the whole grammar:

| Written | Genus | Typeset | Drawn |
|---|---|---|---|
| `v = (3,2)` | `vector` | `\vec{v}` | arrow from the origin |
| `A = (1,2)` | `punto` | `A` | dot |
| `F(x,y) = (-y,x)` | `campo` | `F(x,y)` | arrow grid and flow lines |
| `AB` / `A->B` / `\vec{AB}` | `diferencia` | `\overrightarrow{AB}` | arrow from A to B |
| anything else | `libre` | as written | nothing |

The rule is the textbook convention (points are `A`, `B`, `P`; vectors are `u`, `v`, `w`), which
is why it needs no syntax of its own — the alternative, an explicit `point A = …`, would make the
author restate in every line what the letter already says. Two overrides exist: **arguments win**
(`f(x,y)` is a field regardless of case, because it is a rule that assigns a vector to each
point) and **an explicitly written arrow wins over case** (`\vec{A}` is a vector — answering it
with a point would correct the one author who wrote the correct notation).

Other decisions worth knowing before editing it:

- **`separarPar`** finds the comma at *depth 0*, not the first one: `(max(1,2), 3)` has two. The
  opening delimiter must wrap the whole text, so `(1,2)+(3,4)` is not a pair. Both `()` and `[]`
  are accepted; `\left`/`\right` are stripped first (typography, not structure).
- **`Par.valor`** holds the two components evaluated with an *empty scope*, or `null`. That null
  is exactly the boundary between what can be drawn and what can only be written: a field
  component (`-y`) evaluates to NaN, which is the correct answer — it is not a number, it is a
  rule.
- **Two passes.** Declarations are collected first, so `AB` may be written before `A` and `B`. A
  block of three lines that required a particular order would be a rule nothing on screen
  reminds you of.
- **`AB` needs both endpoints declared**, otherwise it stays `libre` and is typeset as the
  product `A·B`. The block never invents coordinates.
- **`parDiferencia`** writes its components through `numeroATexto` (§8.5's formatter): without
  it, `String(0.3-0.1)` would put `0.19999999999999998` on screen. The `valor` that gets drawn is
  still the raw floating-point difference; only the reading is rounded.

`dibujoDeBloque` turns entries into `Flecha[]` + `Marca[]` (world coordinates, plus the palette
role = the line's index). It lives next to the parser, not in the renderer, because it is a
*reading of the block* — which entries have numbers — and not a drawing decision; the renderer
never learns that fields or free lines exist. A point is a dot and **not** an arrow from the
origin on purpose: drawing it as a position vector would state something the author did not
write, and that confusion is one the block should help undo.

### 14.2 LaTeX: `latexVector.ts`

Every expression goes through `exprALatex` (§5.6), so a component is typeset exactly as it would
be inside an `_graph` in the same note. The one deviation is the escape hatch in
`trozoALatex`: if `comandosNoSoportados` (§5.1) reports anything, the text is passed to MathJax
**verbatim**. The normalizer's wildcard sweep would degrade `\nabla` to `n·a·b·l·a` in italics;
MathJax renders it perfectly. The translator is what cannot read it, not the renderer — so the
block accepts notation the engine cannot evaluate, which is precisely what is asked of a block
that only writes.

**The escape hatch is keyed on a `\command`, and that is its boundary.** A line with no unsupported
command takes the normalizing path, where `insertarProductoImplicito` puts a `*` between a name and
an opening parenthesis and `exprALatex` prints it. Two lines hit this in practice: the Unicode
`∇f(x,y)`, which carries no command at all and comes out `∇f∗(x,y)`, and a function call whose
right-hand side is not a pair (`G(x,y) = -y` → `G∗(x,y) = − y`), which `leerNombre` accepts but
`separarPar` rejects, so it falls to `libre`. The `campo` genre is precisely what saves the case
that *does* have a pair: `nombreALatex` composes `F\left(x,y\right)` itself, out of the name and
its parameters, instead of handing the call to the normalizer. That is the whole benefit of the
genre — it draws nothing, labels nothing and reports nothing.

The arrow is MathJax's own, with its weight and position — never a lookalike — but it is not always
the same command, and `conFlecha` is what picks it. `\vec` is a short mark centred on a single
glyph, so it only fits a one-letter name; from two letters on the name takes `\overrightarrow`,
which stretches over all of it. Over a difference that is always the case (`\overrightarrow{AB}`):
with `\vec` it would read as the arrow of the `A` alone, which is a different statement. Only the
**base** counts, so a subscript or a prime does not turn one variable into two (`v_1`, `u'`).

`rotuloALatex` is the second export of the module and the reason the plane and the panel cannot
drift apart: the name beside an arrow comes from **here**, with the same decoration as its card,
minus the `=` and the pair (the arrow already shows where it ends). It returns `null` for whatever
the plane does not draw — a field, a free line — which is exactly the boundary `dibujoDeBloque`
applies.

### 14.3 Renderer and the host path

`dibujarVectores` draws `Overlay` (§9.3, the same grid and axes as every other block) and then
the arrows and the dots — dots last, so an arrow landing on a point does not cover it. The
arrowhead is a filled triangle built with the same recipe as `_trig`'s axis tips, and the
stroke is **shortened by the head length** so the triangle's apex sits exactly on the vector's
endpoint. A zero-length vector has no direction to orient: it is drawn as a dot and labelled,
which is the honest answer — the null vector exists and looks like that.

**The names are not on the canvas.** A vector's name is a mathematical variable and has to be set
as one — `\vec{v}`, MathJax's filled arrow, the same letter as its card — and `fillText` can only
put the system's italic there. So the renderer exports *positions* (`rotulosDeDibujo`) and the host
mounts one DOM span per label in a `.lmath-rotulos` layer over the canvas, rendering the LaTeX that
`rotuloALatex` (§14.2) returns.

The order of that array is **part of the contract**: arrows first, then dots, the same order as
`dibujarVectores`. The host creates one element per label the first time and only repositions them
afterwards (MathJax is asynchronous, and remounting on every resize would make them flicker), so if
the order shifted, the names would change owner on resize. Positions are handed over as CSS custom
properties (`--lmath-rotulo-x/y/color`); the rule that uses them lives in `styles.css`.

A label sits at the *midpoint* of the stroke, offset along the normal that points up on screen (so
they never swap sides by quadrant) — not at the tip, which leaves the canvas as soon as the vector
points at a border. A dot's label, and that of a null arrow with no stroke to step away from, goes
diagonally above the disc.

`encuadreDeDibujo` computes the framing once. Unlike the curve auto-framing (§9.4) it may zoom
**out** as well as in: a finite set of arrows is known in full, whereas a curve that touches a
border may continue past it. It returns `null` when the default view already fits the drawing
without wasting it, so two ordinary vectors do not leave the block at a different zoom from the
note next to it.

In the host (`blocks/vector.ts`) the plane carries **the same camera as `_graph`**: `Camara` for
the viewport, `Navegacion` for wheel zoom and drag, the same CSS pointers and the
🏠︎/+/− chips. An earlier revision had none of that — the framing was recomputed on resize and
nothing else — which made the only interactive-looking plane in the plugin the one you could not
touch.

The host owns the canvas sizing: `Camara.redimensionar` updates the camera's own state, and
`canvas.width`/`canvas.height`/`ctx.setTransform(dpr, …)` are set alongside it. Dropping those three
lines leaves the canvas at its default 300×150 and the origin pinned to an edge — worth stating
because it happened. `fijarEncuadreBase` is called on the **first** sizing only: it restores the
view internally, so calling it on every resize would undo the reader's zoom.

The plane also carries the ⓘ (§14.4) and, on a narrow block, the same `f(x)` button as the other
blocks; those two are mutually exclusive, because they open over the same plane. One `Reparto` field
carries the layout difference: `alto` (the panel height; `_vector` passes `ALTO_PANEL`, and its cards
share that height rather than asking for more).

**Correction (1.4.0, in the tree).** An earlier revision of this section described a *conditional*
plane, carried by a second `Reparto` field (`completo`, the panel taking the full width) and the
`.lmath-solo-formula` class. Both are gone. Hiding the plane made the same block look like two
different blocks depending on what was written, and — worse — a plane that is simply absent, or
present and empty, says nothing about why. The plane is now always drawn and dimmed with a reason
when empty (§14.5), which is what the graphing blocks have always done.

**Two views.** When the block both declares something and asks for a result — at least one
`declaracion` and at least one `diferencia` — the panel is built with `montarPanelVistas` (§15.1)
instead of a plain scroller: the main button holds the block's canonical line (`\vec{v}=(x, y)`,
what `f(x)` is to `_graph`) and shows every declared line, one card each; the options menu holds
`\overrightarrow{AB}` and switches to the differences alone. Besides separating two different kinds
of statement, it buys room: stacked, N cards split the column equally (`flex: 1 1 0`) and
`\overrightarrow{AB}` — taller than a bare name — was the only one to overflow; alone in its view a
card grows with its content up to `ALTO_TARJETA_MAX`. The panel is sized for the fullest view
(`Math.max` of both), so switching never changes the block's height.

### 14.4 What is deduced: `analisisVector.ts` and the ⓘ panel

The block's rule is that it writes what you wrote and resolves nothing. This module is the other
half of that rule — what *follows* from what is already drawn — and the boundary is thin and
deliberate: **no new vector is born here.** A panel that showed `u+v` would be writing into the
note something the author did not write.

`analizarDibujo(dibujo)` returns `null` when there is nothing drawn, and otherwise:

- `vectores: AnalisisFlecha[]` — per arrow: `componentes` (for `AB`, the difference `B − A`),
  `modulo`, `direccion` in `[0, 2π)`, `posicion` (the same eight `PosicionAngular` values as the
  circle, §13), `unitario`. The **null vector** returns `direccion`, `posicion` and `unitario` as
  `null`: it has no direction, and a 0° would suggest it points east.
- `par: AnalisisPar | null` — only with **exactly two** arrows: dot product, angle, determinant,
  parallelogram and triangle areas, and `relacion` (`perpendicular` / `paralelo` / `null`).
- `puntos: AnalisisPuntos | null` — only with **exactly two** dots: distance and midpoint.

The "exactly two" is not a technical limit; the pairs would compute just as well. It is that five
vectors make ten pairs and the panel becomes a matrix nobody reads. With two, "what is the relation
between these?" has *one* answer.

Three decisions are worth keeping:

- **The exactness rule.** Written rational components are retained separately from
  drawing coordinates, including fractions and finite decimals. Exact norms, dot
  products, determinants, areas, distances and midpoints use that representation:
  `(0.5,1.3)` has norm `√194/10`. Without rational provenance, deductions remain
  numerical even if the component's card has a symbolic expression. Exact rational
  radical formatting extracts square factors without guessing from a floating value.
- **Angles leave in raw radians**, deliberately. The host writes them with `textoAngulo`, the same
  function that labels the circle, so they follow `unidadAngulo` and already know when an angle has
  an exact form. A notable-angle table of its own here would give two truths for one number — the
  mistake the circle made once, with `114.6°` in one place and `114.59°` a centimetre away.
- **The angle is `atan2(|det|, dot)`, not `acos(dot/(|u||v|))`.** Near 0 and π the arccosine's
  derivative is unbounded, so the quotient's rounding error is amplified without remedy: `u=(1,2)`
  and `v=(2,4)`, parallel by inspection, gave a cosine of `0.9999999999999998` and with it an angle
  of 2·10⁻⁸ rad — far enough from 0 for the notable table to reject it, so the panel printed a
  decimal for a null angle. With `atan2` the parallel case is `atan2(0, +) = 0` exactly and the
  perpendicular one `atan2(+, 0) = π/2` exactly. Since `|det| ≥ 0`, the result is already in
  `[0, π]`.

The panel itself (`montarBotonInfoVector`) is **static**: camera pan and zoom do not change the
written arrows, so it is built on first open and rebuilt only when a section is folded. Its
values are plain text with Unicode (`√13`, `π/4`), like the circle's ⓘ: at that size they read the
same as MathJax and the popover does not depend on an asynchronous render. Nothing in this module is
translated or formatted — labels and language belong to the host (`t().vector.info`).

### 14.5 When there is nothing to draw

The plane is always built. When `hayDibujo` is false, the host lays a
dimmed layer over it with a reason, in two variants:

| Condition | Veil |
|---|---|
| No entries at all | `velo.sinVector` — *No vector*, with the shape the block expects (`v = (3, 2)`). The card still shows `PLANTILLA_VACIA`. |
| Entries exist, none drawable | `velo.nadaQueDibujar` — *Nothing to draw*: a field `F(x,y)`, a gradient, an unresolved `w = u + v`. Those lines *are* typeset; they are simply not arrows. |

Two messages and not one because they say different things — *you wrote nothing* and *what you
wrote is not an arrow* — and not three because the veil only appears when nothing at all is
drawable, so distinguishing a field from a free expression there would be a classification with no
reader. The parser already keeps those apart (§14.1); the veil does not need to.

The layer is CSS (`.lmath-velo`, `.lmath-velo-mensaje`, shared with `_graph`'s veil), not inline styles, so it does not
reintroduce the `no-static-styles-assignment` findings cleared in 1.3.3. Both layers are
`pointer-events: none`: the veil explains, it does not block. The ⓘ chip does not appear, since
`analizarDibujo` returns `null` with nothing drawn and a chip opening an empty box is worse than no
chip.

Note the asymmetry with a graphing block, which is deliberate: there a veil means *this cannot be
graphed*, while here the typeset cards above are perfectly valid output. The veil is about the
plane, not about the block.

---

## 15. Host presentation layer

### 15.0 How the host is laid out (1.4.0)

Before the 1.4.0 extraction the host was one file, `MotorExperimental.ts`, at 4045 lines.
That extraction reduced it to 987 lines; these are historical counts, not current
file-size budgets. The class held **three** things — the plugin,
the block mode, and a getter for the live settings — and almost nothing in it read them. The rest
were free functions with a `this.` in front.

| Path | What lives there |
|---|---|
| `MotorExperimental.ts` | `process()` for the four curve blocks, derived mode getters, `registrarRecarga`, and the class `main.ts` instantiates. Source editing is shared through `ui/edicionBloque.ts`. |
| `contexto.ts` | `interface Motor` — the plugin, mode and live-settings getter, plus three derived mode flags and `registrarRecarga`. Block adapters depend on this contract rather than importing the class; utilities take the narrower arguments they need. This avoids that class/adapter cycle without claiming that the entire source graph is acyclic. |
| `blocks/trig.ts` · `blocks/vector.ts` | §13.5 and §14.3, whole. |
| `ui/estilos.ts` | The `cssText` of the chrome: panel buttons, ⓘ chip, ⓘ popover. Strings, not nodes. |
| `ui/controles.ts` | Tooltip, icons, unit glyphs, inline-MathJax labels. `montarEtiquetaMath` takes the plugin as its first argument — the only thing it needs from it is `app`. |
| `ui/deslizador.ts` | The hand-built slider (§15.1) and the parameter rack. |
| `ui/menu.ts` | The toggle bar and its drop-down. The **only** popover in the plugin that closes on an outside click, because a menu is in the way until you choose. |
| `ui/scrollerLatex.ts` | The formula panel, below. |
| `ui/paneles.ts` | `montarPanelVistas`, `montarPanelLatex`, `montarPanelDerivada`, `montarPanelIntegral`. |
| `ui/reparto.ts` | Layout constants and the column/floating split. |
| `info/contratos.ts` | `ExclusionPopover` and `FilaInfo`. |
| `info/latexSolucion.ts` | A solution of the system as LaTeX (`\left(\frac{7-\sqrt{13}}{2},\ …\right)`), plus the plain-text form kept as the fallback if typesetting never completes. Pure. |
| `info/botones.ts` | The ⓘ of `_graph` (explicit), `_derivate` and `_integral`: written once from a formula. |
| `info/plano.ts` | The two ⓘ that are **refreshed** — the system's solutions and the summary of a non-explicit curve. They return a refresher that `process()` calls on every final pass, and the equations enter as **accessors**, not values, so that moving a slider changes what they say. Neither receives the camera any more: as of this version an implicit curve's notable points come from solving three systems (`math/notablesImplicita`) rather than from the traced polyline inside the current viewport, which is why the box no longer ends in "In the current view". `Escena.resumenNotables` went with it. |
| `analysis/` | The pure half: `clasificacion`, `lineasAnalisis`, `transformaciones`. No DOM. |

**How an ⓘ line is written.** A line is prose with its mathematics marked between `$…$`;
`pintarLineaPanel` typesets what lies between the delimiters with MathJax and leaves the rest in the
panel's font. A line with no `$` never reaches the renderer. What gets interpolated into a
translated message is **LaTeX**, and it is each message that decides where the delimiters go —
only the sentence knows how far the mathematics extends: in "Roots: …" it is the list, in "Max at
θ = …" the whole equality, in "Vertex: …" the pair with its parentheses. The five redactions
(`lineasResumen`, `lineasPolar`, `lineasParametricas`, `lineasDerivada`, `lineasIntegral`) live in
`analysis/lineasAnalisis` and are pure, so the contract is checked in
`tests/modules/paneles-info.test.ts` without mounting a block. One panel stays in plain text on
purpose: `_vector`'s values come from producers that only emit plain text. `_trig`, `_graph3d`, `_geo`, `_complex`,
`_matrix`, `_sequence`, `_contour`, `_ode`, `_algebra` and data fits use collapsible sections instead (`host/info/secciones.ts`).

**How an ⓘ panel is dismissed.** By its own chip, and by nothing else. The `_trig` and
`_vector` panels used to register a `mousedown` listener on `document`, copied from
`ui/menu.ts`; because the listener was on the document and not on the block, a click anywhere —
including the plane itself, and including another block's ⓘ — closed it. In `_trig` that meant
dragging the angle closed the panel showing the values the drag was changing. The listeners are
gone as of 1.4.0. The single remaining way a panel closes without its chip is `ExclusionPopover`:
on a narrow block the floating formula and the ⓘ cover the same plane, so opening one closes the
other.

### 15.1 Formula panels (`host/ui/`)

`crearScrollerLatex` builds the left panel: a 261-px container hosting one
independent horizontal-scroll *card* per formula (unified rule: one expression = one
framed card; card height is derived so a single card is pixel-identical to one slot of the
stacked "both" view). Each card has its own fade overlays (siblings of the scroll area —
an absolute child would scroll with the content), wheel-to-scroll clamped to ±40 px/tick,
sub-pixel overflow tolerance (3 px, MathJax artifact), and a `ResizeObserver` for the async
MathJax font load. Formulas render through Obsidian's `MarkdownRenderer.render` with
`$$…$$`, i.e. the vault's MathJax.

The layout constants (`PAD_SUP_PANEL`, `PAD_LADO_PANEL`, `HUECO_TARJETAS`, `ALTO_TARJETA`,
`ALTO_TARJETA_MAX`) sit at module scope in `ui/reparto.ts` rather than inside
`crearScrollerLatex`, next to `ALTO_PANEL`, from which `ALTO_TARJETA` and `ALTO_TARJETA_MAX` are
derived, so that one measurement has one truth. The size of the panel box itself is written in a single place,
`aplicarCajaPanel`, from the `Reparto` record — including `alto`, the one field only `_vector`
sets.

Panel variants share the same toggle chrome (math-glyph buttons rendered by MathJax
via `montarEtiquetaMath`, hamburger options menu, enabled-state = "applying this would
change the displayed LaTeX"):

- **`montarPanelLatex`** (graph/system): the displayed base is `baseAutomatica` — the
  optional auto-solve (`despejarAuto` setting) followed by the *always-on, unconditional*
  simplification; failures keep the previous form (never break the render). "Original"
  returns to that base; the only menu item is Solve-for-y (hidden when automatic). State
  is chainable: transformations apply to the current re-parseable strings.
- **`montarPanelDerivada`**: views operator / evaluated derivative / both (§11). The derivative is written by the
  `derivada-panel` worker job, because looking for its shortest form can take over a second.
- **`montarPanelIntegral`**: views operator / Barrow bracket + exact value / both (§12).
- **`procesarVector`** (§14.3): views *declared* / *deduced*, with no "both".

The last three run through one implementation, `montarPanelVistas` (`ui/paneles.ts`), which
since 1.4.0 takes a
**list** of formulas per view (`string | readonly string[]`, normalised on entry) instead of a
single one. `_vector` needs one card per declared line; the operator blocks pass a list of one
and behave exactly as before. A view's identity is its `latexDe(v).join(" ")` signature — arrays
do not compare by identity, and the signature is what decides whether an option would change
anything and therefore whether it is enabled.

### 15.1b The narrow block has two faces (`ui/botonFormula.ts`, `aplicarCajaPanel`)

In the column layout the button in the bottom-left corner folds the panel: `alternarPlegado` sets
`Reparto.plegado` and `aplicarCajaPanel` slides it out with a negative margin, so the plane grows
into its space. `altoColumnas` raises the block by the same factor (3/2), which keeps the aspect
ratio of the plane and therefore the visible domain. The button hangs from the block, not from the
plane, so it stays in the corner in both states; the panel reserves `pieDelBoton` for it. The state lasts as long as the mounted block. Below
`ANCHO_MINIMO_COLUMNAS` the block **is** the plane, and the formula needs a door: the `f(x)` button
in the bottom-left corner.

There were two shapes for what happens next, and 2.0.0 kept only one.

* **Floating card** (up to 1.5.0): a 180-px card posed over a plane that stays visible around it.
  Still the fallback for any block that does not ask for the other one.
* **Two faces** (`Reparto.panelCompleto`): the panel *is* the block's other side. No margin, no
  border, no shadow — the frame you see around it is the block's own. The plane is not covered, it
  is **not being shown**.

`panelCompleto` is a mode and not a setting: the block fixes it when it is built and it never
changes. All six blocks ask for it.

**Where the panel stops.** `aplicarCajaPanel` lays it out as `top/left/right: 0` and
`bottom: huecoInferior`, which is `0` everywhere except `_trig` (§13): there the plane cedes a strip
at its foot to the ratio boxes, the θ reading and the slider, and **those are the block's controls,
not its content**. They stay visible in both faces, so the panel occupies the rectangle of the
*plane* rather than of the block. Putting a full-height panel over the slider would have hidden the
one control that matters most on the device where dragging on a 300-px circle is imprecise.

Two traps worth naming, both of which drew blood:

* Every branch of `aplicarCajaPanel` must declare **its own width and height** even when it seems
  not to need them. The panel carries `.lmath-latex`, which the stylesheet gives `width: 50%`, and
  an inline style only overrides what it *writes*. A full-bleed panel without `width:auto` comes
  out absolute, full-height and half-wide.
* The panel sits at `z-index: 6`. Anything meant to survive the swap has to be **above** it: the
  chips that do carry `z-index: 7`, and marking one visible without raising it just hides it behind
  the formula.

**What survives the swap** is a stylesheet rule, not a list of elements to hide by hand:

```css
.lmath-grafica.lmath-modo-formula > *                          { visibility: hidden; }
.lmath-grafica.lmath-modo-formula > .lmath-sobre-panel         { visibility: visible; }
.lmath-grafica.lmath-modo-formula > .lmath-trig-pie            { visibility: visible; }
```

So a chip added tomorrow is born hidden in formula mode instead of appearing over the formula, and
surviving is an explicit decision at its `createDiv`. `_trig`'s controls strip gets a rule of its
own rather than the class, because it is not *over* the panel — it is below it, in the strip the
panel leaves free.

**The glyph names the destination, not the state.** `f(x)` when it will open the formula; the other
face's icon when it will go back — `plane` for the plane blocks, `axes_3d` for `_graph3d`,
`unit_circle` for `_trig`; and `cerrar` (✕) only in the floating-card shape, where something really is posed on top of
something else. A ✕ on a two-face block would claim there is something to dismiss, and there is not.
The glyph is only repainted when it **changes** (`dataset.glifo`), because `f(x)` goes through
`MarkdownRenderer` and this runs on every layout sync.

**The other survivor: the ✎ chip** (`ui/edicionBloque.ts`, top-left corner). Mounted **only on
touch**, because Obsidian's own `</>` needs a hover a phone does not have, and our canvases keep the
touches that start on them (`touch-action: none`, which is what lets a finger move the plane or the
angle) — so without it a block rendered on a phone can be read but not corrected. It carries
`lmath-sobre-panel` for a reason worth stating: in formula mode there is no plane, but there is
still a written block, and correcting what is written is exactly what one may want to do while
looking at it. `irAlCodigoDelBloque` handles the three things that cannot be assumed — which lines
the block occupies (`getSectionInfo`, null in a preview or a canvas), which view holds it (the
active one, *checked to be the same file*, or a chip in an embedded block would move another note's
cursor), and reading mode having no cursor to place until the view is switched.

This chip is why the module exists as a module. It was a private method of `MotorExperimental`, so
`_trig` (1.3.2) and `_vector` (1.4.0) were both born without it despite sharing the same plane and
the same problem. Extracted, each inherited it with **one line**; all six blocks mount it as of
2.0.0.

### 15.2 Settings: `src/host/ajustes.ts`

`AjustesTransformaciones` = `{despejarAuto, puntosNotables, encuadreAuto, unidadEjes,
unidadAngulo, imanTrig, idioma, fuente, fuentePersonalizada}` with defaults `{false, false, true, "numbers",
"radians", true, "obsidian", "fluvent", ""}`. The tab writes
to `plugin.ajustes` and persists via the `PluginConAjustes` contract (decoupled from the
concrete plugin class). Consumption points: `despejarAuto` in `baseAutomatica`;
`puntosNotables` read **live on every repaint** (`escena.mostrarNotables`); `encuadreAuto`
once at block mount; `unidadAngulo` and `imanTrig` once at `_trig` mount (§13.5), and
`unidadAngulo` again at `_vector`'s ⓘ (§14.4, no chip there); `idioma` re-fixes the i18n
pointer and re-renders the tab immediately.

`unidadEjes` selects Cartesian tick presentation (§9.3): `numbers` by default,
`pi`, or adaptive `both`. Loading migrates the provisional per-axis preferences to this single setting
and removes their old keys; if either used π, the shared mode uses π. An explicit
new setting takes precedence. Changes persist and notify mounted blocks through
the same path as the other settings.

**Since 1.4.0 a change applies immediately to the blocks on screen.** `PluginConAjustes` gained
`alCambiarAjustes(oyente) → baja` and `notificarCambioDeAjustes()`; `setControlValue` fires the
notifier, and every mount point (`process`, `procesarTrig`, `procesarVector`) subscribes through
`registrarRecarga`, which **rebuilds the block**: unsubscribe, `limpieza.unload()` (which runs
every registered teardown — resize observers, document listeners, workspace refs; without it each
settings change would leak another set), `el.empty()`, and mount again. One path for every setting
instead of a live route per setting — at the price of resetting zoom, pan and the angle of an
`_trig`, which the tab states in its own text.

The two trig settings are **presentation and gesture only** — neither changes how a block is
*read*. `unidadAngulo` can be overridden per block, live, by the θᴅ/θʀ/θɢ chip, which
mutates a local and repaints; it does not write to the note and does not survive a re-render.
`imanTrig` has no chip: `Alt` suspends it per gesture instead (§13.4).

The folded state of each formula panel is not a setting. `host/plegados.ts` keeps it in local storage per note and
finds the block again by a hash of its source, or by its position after an edit; a renamed note carries it along.

The blocks of the welcome guide (`host/ui/bienvenida.ts`) are the real ones. The guide registers its example in
`host/textoEnMemoria.ts` under a path that no note can have, and `host/ui/escrituraNota.ts` writes there instead of in
the vault, so a tool, a question to the curve or a dragged vertex changes the code shown next to the block. Any new write
to a note must go through `escrituraNota.ts`, or it would not work in the guide.

Since 1.3.1 the tab is declared **only** declaratively (`getSettingDefinitions()` +
`getControlValue`/`setControlValue`), so Obsidian paints it and indexes its settings in the
settings search. The imperative `display()` fallback — required for Obsidian 1.5–1.12 — went
away with `minAppVersion` 1.13.0, and with it the last deprecated API in the plugin.

### 15.3 i18n: `src/i18n/`

Framework-agnostic string tables behind `t()`, with a module-level active-language pointer set by
`fijarIdioma`. There are **fourteen** languages — `en` (fallback), `es`, `pt` (Brazilian
Portuguese), `de`, `zh-CN` (Simplified Chinese), `hi` (Hindi), `ru` (Russian), `id`
(Indonesian), `ja` (Japanese), `ko` (Korean), `fr` (French), `ar` (Arabic), `it` (Italian),
and `tr` (Turkish) — with one file per language, all implementing
the `Textos` contract in `textos.ts`. `index.ts`
is the runtime and the only door: it re-exports the contract, so consumers keep writing
`import { t, type Textos } from "../i18n"`. Adding a language is adding a file, and the compiler
lists missing entries. Register the resource and its diagnostic map in `index.ts`,
and expose its native name in the settings dropdown. Selection persists through the
existing settings path; unsupported language codes fall back to English.

The stored preference (`PreferenciaIdioma`) is a language code, `system` or `obsidian`.
`aplicarIdioma` (in `src/host/ajustes.ts`) resolves the last two with `idiomaDeCodigos`, over
`navigator.languages` and Obsidian's `getLanguage()` respectively: the first code LMath has
wins, Traditional Chinese does not count as `zh-CN`, and no match means English. Resolution
happens on load and on selection.

Arabic does not mirror the interface. Translation containers that hold prose carry
`dir="auto"` (veil messages, ⓘ lines and popovers, trig warnings, the language row), and
block roots carry `lang`, so the browser resolves bidi per text run while the plane,
panels, controls and their geometry keep their existing direction.

The core engine does **not** depend on i18n: it emits its veil labels in canonical Spanish (fixed
by tests). `localizarVelo` translates exactly those labels at the host boundary via a map keyed by
canonical text — a `VELO_NUCLEO_*` map for each non-Spanish language; Spanish returns them untouched — passing
through anything unmapped. Host-generated labels come out of `t()` already localized.

The map replaces the label *and* its detail, which is wrong when the host has proved *why* an
integral diverges. The generic detail says only that the integral does not converge (an earlier wording,
"the function is unbounded on the interval", was false for `\int_1^\infty \frac{1}{x}\,dx`), while the
specific reasons (for example `\int_0^\infty \sin x\,dx`) live in `MOTIVOS_DIVERGENCIA`
(`engine/analysis/motivosDivergencia.ts`, a module with no imports because the translations load on activation), not in `t()`, because the host files that use them also run in the
CAS worker, whose bundle carries no translation table. `localizarVelo` recognises a reason by its
canonical text and takes its translation from `t().velo.motivosDivergencia`, which the `Textos`
contract requires in every language.

**Two traps this layer set, both fixed in 1.4.0 and neither visible in English or Spanish.** The
settings tab validated the chosen language against a hand-written expression
(`value === "es" ? "es" : "en"`), so Portuguese fell to the `else` and the whole tab came out in
English; the compiler could not warn, because `"en"` is a valid `Idioma`. It now validates against
`IDIOMAS`. And Obsidian **reuses a settings row whose `name` has not changed** — the language row is
`Language` in English but `Idioma` in *both* Spanish and Portuguese, byte for byte — so switching
between those two kept the previous description. That row is now mounted through the imperative
`render` hook, holding its `Setting` handle and rewriting name and description on the spot.

`_trig` follows the same split: its parser emits structured warnings (`AvisoTrig`,
§13.1) with no text at all, and the host phrases them with `t().trig.anguloNoValido(...)`.
The `trig` table also holds the component names, the four ⓘ section titles and the eight
`PosicionAngular` labels, which is why the model may return `"ejeY-"` and never a sentence.

### 15.4 Fonts: `src/host/fuentes.ts` + `styles.css`

The three Fluvent variable fonts, Sans Serif, Serif and Mono (`assets/fonts/Fluvent/*.woff2`), are imported as **Data URIs** — the
`.woff2: dataurl` loader in `tools/build.cjs` embeds them in
`main.js`, so the release keeps the standard Obsidian trio (main.js, manifest.json,
styles.css). `registrarFuentesFluvent` replaces the three faces in one document, because each Obsidian
window has its own font set; the browser loads a face when some text asks for it, and a failure
leaves the CSS fallback. `asegurarFuentesFluvent` covers the settings window, which does not announce itself.
`styles.css` assigns them: `--lmath-fuente-ui` for the interface and the plot, `--lmath-fuente-titulo` (Serif)
for large titles and `--lmath-fuente-mono` for code — MathJax keeps its own fonts — and
neutralizes Obsidian's own math-block overflow wrappers so the plugin's scroller is the
only scrollbar.

The **Font** setting (`src/host/ui/fuenteElegida.ts`) writes one CSS variable,
`--lmath-fuente-elegida`, on each block root and on the block settings window. `styles.css`
puts it in front of the interface, plot-label (`--lmath-plano-fuente`) and `_trig`
(`--lmath-trig-fuente`) stacks; with the default `fluvent` nothing is written and each keeps its
own face. A chosen font also adds the class `lmath-con-fuente`, which extends it to panel text
that otherwise inherits from Obsidian. MathJax output and editable code are not affected. Typing a custom family name is
saved at once, and mounted blocks are rebuilt 600 ms after the last keystroke.

### 15.4a Image export: `host/ui/exportar.ts` and `lamina.ts`

Every block hands `montarChipExportar` a `Retratable`: its plane, a way to repaint it and the formula rows.
`Lamina.componer` resizes the plane, paints it at the density and theme of the image (`Reparto.densidad`), copies
it and restores it without yielding the thread, so nothing moves on screen. Labels and formulas are redrawn from
their MathJax SVG (`imagenFormula.ts`). `medidasLamina.ts` is pure: options, layout and file names. The options,
except the title, are kept in local storage.

### 15.4b Colour: `--lmath-*` tokens (`styles.css`) and `paleta.ts`

The rule the whole plugin follows: **the frame is the theme's, the plot is ours.** Everything that
is chrome — panels, cards, popovers, chips, menus, borders, text — is painted with `--lmath-*`
custom properties declared on `.lmath-container`, and each of those resolves to an Obsidian
variable. Everything *inside* the plot — curve colours, grid, axes — comes from `paleta.ts`, which
carries a hand-tuned pair of palettes (dark and light) because a graph's six hues have to stay
distinguishable from each other, which no theme variable can promise. **No colour literal, ever**,
outside those two places.

The chrome stack has two materials, both taken from the theme unmodified:

| token | what it paints | how it is derived |
|---|---|---|
| `--lmath-superficie` | the plot's surface | `--background-primary` — the note itself |
| `--lmath-panel` | the block's own material: the area around the formula card, the mobile card | `--background-secondary` — the theme's side panels |
| `--lmath-elevado` (`--lmath-tarjeta`, `--lmath-flotante`) | everything that sits *on* the block: formula card, chips, buttons, menus, ⓘ popover | `--background-primary` |

**The block is exactly the colour of the sidebars**, not a mix that approximates it. How it
contrasts with the note is therefore the theme's choice: in a theme whose two backgrounds are
equal, only the block's border sets it apart.

Two derived rules that are easy to break:

* **The card's background and its fade gradients are the same colour** (`scrollerLatex.ts`, the
  frame and `fadeColor`). They must move together or the edge of the fade shows against the card
  when a formula overflows.
* **Anything that floats over the plot carries its own `border` and `box-shadow`** — ⓘ popover,
  menu, mobile card — so none of them depends on its background differing from what is behind it.
  That is what makes it safe for the panel token to coincide with the note's own background.

Since 2.0.2 the LaTeX panel's scrollbar has a token of its own, `--lmath-scrollbar`, declared
twice — on the dark base block and on `.theme-light .lmath-container` — because the two themes
are meant to be tuned separately. Its value **is** the whole `scrollbar-color` (thumb, then
track), and it is consumed by the inline style `scrollerLatex.ts` writes, so editing the colours
in `styles.css` needs no rebuild. It is deliberately *not* `--lmath-borde`: that token paints
five other things (block border, panel divider, slider track, ⓘ border, and feeds
`--lmath-borde-activo`), and darkening the scrollbar must not darken the chrome with it.

Since 1.5.0 the ⓘ popover also needs one rule that an inline style cannot express, so the element
carries the class `CLASE_POPOVER_INFO` (`lmath-info-pop`, named in `ui/estilos.ts`) alongside its
inline geometry:

```css
.lmath-container .lmath-info-pop p { margin: 0; }
```

An ⓘ line is rendered by `MarkdownRenderer`, which wraps it in a `<p>` carrying Obsidian's
paragraph margins. `pintarLineaPanel` unwraps that `<p>`, but it does so in the render promise's
`.then()`, and the popover is shown *before* that resolves. Without the rule, the user sees the
box in its margined state first: five lines went from ~96 px to over 200 px, hit the popover's
`max-height`, grew a scrollbar, and then snapped shut when the renders landed. With margins at
zero the box measures the same in both states. The left formula panel has had the equivalent rule
(`.lmath-latex p`) since it started rendering markdown; the ⓘ boxes only began doing so when their
lines moved to LaTeX, and were left without it. The unwrap is still needed — this equalises the
**height**, that puts the line in the box's flow as text rather than as a block.

### 15.4c Number provenance: `src/engine/analysis/formatoNumero.ts`

Three different jobs print numbers, and until 2.0.0 all three used the formatter written for one
of them. The fix is not a digit count: **a number carries where it came from**, because "how many
of these figures mean anything" is not a property of the format — it is a property of how the
number was obtained, and the only place that knows is whoever computed it.

```ts
export type Origen = "evaluado" | "medido";
const CIFRAS          = { evaluado: 6,     medido: 4    };
const TOL_SNAP_POR_ORIGEN = { evaluado: 1e-12, medido: 1e-4 };
```

Note that the provenance governs **two** things, not one. The significant figures, and the
tolerance of the closed-form recogniser — a value that came out of a bisection may legitimately be
snapped to `3` from 1e-4 away, because below that scale the estimator cannot tell them apart; a
value that was *evaluated* may not, or the panel would announce a `3` that is not one.

A printed number that is not the computed one carries `≈`. `medidaALatex`, `listaMedidaALatex` and
`puntoMedidoALatex` compare what they write with the value they received, beyond the noise of an estimator
(`1e-7` relative), and `fundirAproximados` turns `x = ≈1.33` into `x ≈ 1.33`.

**The three surfaces:**

| Surface | Function | Format |
|---|---|---|
| Crosshair readout | `formatearLectura` | 6 significant figures when evaluated, 4 when interpolated; **padding zeros kept**; normally fixed notation for `1e-4 ≤ abs(value) < 1e6` |
| ⓘ panels | `numeroALatex` / `numeroATexto` / `puntoALatex` / `intervaloALatex` / `listaALatex` | integer or rational multiple of π when recognized; otherwise 6 significant figures for evaluated values or up to 4 decimal places for measured values, **padding zeros trimmed** |
| Axis tick marks | `formatearNumero` (`rendering/overlay/Overlay.ts`) | **untouched.** 4 significant figures, exponent past a thousand. Its job is legibility |

The measured panel fallback is `parseFloat(value.toFixed(4))`, not four significant figures.
Recognition precedes that fallback: `123.456789` displays as `123.4568`, while `0.00005678`
is recognized as `0` under the measured integer tolerance. The recognition comparison scales
its tolerance by `max(1, abs(target))`; these formatting tolerances do not certify estimator error.
Zero is printed as `0` in the cursor, and rounding near a decade boundary can produce exponential
notation even within the usual fixed-notation range.

The padding split is deliberate and both halves have a reason. In the readout the number **changes
as the cursor moves**: a fixed width keeps `1.49050` and `1.48990` apart and stops the decimal
count from jumping between adjacent pixels. In a panel the number is static and competes with
nothing, so the zeros only got in the way — a slope of 0.05 read `0.0500000`. Trimming costs no
significant figure, which is the condition that makes it safe: `1.4905` and `1.4899` still read
apart. The single trim point is `decimalDe`, so the readout cannot pick it up by accident.

**Who supplies the provenance.** The default is `"medido"` everywhere, so adding the parameter
moved nothing until each caller was examined. Two suppliers:

* `Escena.lecturaEnCurva(worldX)` returns `{ y, evaluada }` instead of just `y`. It is `true` when
  the scene has a `lectorExacto` (§18.5) — a single explicit `y = f(x)` — and `false` when the
  height was interpolated from the traced polyline, which is also **why that reading still moves
  with the zoom**: the polyline's density depends on the framing. `yEnCurva` delegates to it, so
  its six existing callers did not change.
* The panel line builders, one call site at a time. The full classification, with the reason for
  each number, is in the header of `host/analysis/lineasAnalisis.ts` and is the thing to
  read before adding a number to a panel.

Six of the ~38 panel numbers are evaluated: `f(0)`; the slope at the origin (computed on the
**symbolic** derivative, already compiled); the limits of an integral and the singularities of an
improper one (both are what the user typed, run through `evaluarLimite`); the parameter interval;
and the analysis window. The other thirty-two stay measured — roots by bisection, vertices and
critical points by parabolic fit, areas by quadrature, periods by harmonic fit — and that is the
half worth stating: numerical estimates use the compact panel policy rather than the evaluated
format. Their displayed precision is a convention, not a guarantee on numerical error.
The two policies sit side by side in the same box, and `tests/modules/paneles-info.test.ts`
pins that they do.

### 15.5 Historical rendering reference

The original `GraphEngine` used three stacked canvases, WebGL quad-strips, its own
crosshair and rail implementation. It is archived outside the production tree,
together with its WebGL helpers. `main.ts` instantiates only the current host;
there is no rendering-engine selector or runtime dependency on the archive.

`tests/referencia/muestreoExplicito.ts` retains the historical sampler as a test
oracle. `tests/modules/trazado.test.ts` compares it with the current
`TrazadorExplicitoAdaptativo`, including the documented finite-value clipping
difference. This reference is not included in the plugin bundle.

### 15.6 The block rename, and where its tool went

Up to 1.4.0 the six blocks were `obs-graph`, `obs-system`, `obs-derivate`, `obs-integral`,
`obs-trig` and `obs-vector`. 1.5.0 renamed them to `_graph`, `_system`, `_derivate`, `_integral`,
`_trig` and `_vector`, registering **both** spellings so nothing broke while people converted, and
shipped a tool that rewrote a whole vault. **2.0.0 registers only the new names** and **the tool is
gone from the published tree.**

What remains is `src/host/nombresBloque.ts`: the six identifiers and `nombresDe`, which
`main.ts` walks in `registrarBloque`. It still returns a *list* although there is one name in it —
so admitting a second spelling again is one function and nothing else — and the call still sits in a
`try/catch`, which is not defensive habit: a block identifier is a **global key shared by every
installed plugin**, so a collision would otherwise abort `onload()` and take down the whole plugin
over one name.

**Why the tool was removed, which was not tidiness.** Its vault walk called
`app.vault.getMarkdownFiles()`, and Obsidian's automated review flags that as **Vault Enumeration**
— *"gives the plugin access to every file path in the vault"*. It was the only place in LMath that
enumerated anything: the plugin reads the note it is rendering and nothing else, and walking the
vault existed solely to convert notes.

Turning it off was not enough, and the reason is worth keeping. A constant `MIGRACION_A_LA_VISTA =
false` removed the startup notice and the settings row, but `ajustes.ts` still imported the modal at
top level, so the vault walk stayed in `main.js`. **Obsidian's check is static**: it sees the call,
not whether anything can reach it. Only cutting the import edge silenced it — verified by symbol,
`getMarkdownFiles`, `getFiles`, `getAllLoadedFiles` and `vault.adapter` all appear **0 times** in
the bundle.

Version 1.5.0 was the release that offered automatic vault conversion. That tool
is not included in current releases.

**Why the underscore**, since the choice outlived the tool. `graph` bare is among the easiest names
for another plugin to have taken, and whoever loses that draw stops rendering with no warning. The
first attempt at a prefix was `graph*`, and it did not work: Obsidian does not preserve the asterisk
from a fence's info string, so the registered key never matched what was written in the note.
`\graph` and `.graph` fail the same way. The underscore is a word character, survives the round
trip, and still marks the block as ours at a glance.

**The consequence, deliberate and real:** a vault still written `obs-*` has no in-app way out. Those
blocks render as the plain code blocks they are until the fences are renamed by hand. The release
notes say so where a user will read it, rather than only here.

---

## 16. Development tooling and tests

The shared production build configuration is in `tools/build.cjs`. `npm run build`
writes `main.js`; `npm run build:analyze` uses the same options with `write: false`
and records emitted bytes, a metafile and a digest under ignored `tmp/bundle/`.
The shared build enables `minify` without `keepNames` and without property mangling.
mathjs' `typed-function` names its functions from each factory's explicit name, so
minified identifiers do not change them.
`charset: 'utf8'` writes non-ASCII characters as they are instead of `\uXXXX` escapes, and
`legalComments: 'eof'` moves license comments from bundled dependencies to the end of
`main.js` rather than dropping them. The whole file is wrapped in one function, `codigoLmath`, whose first
argument selects what `tools/entrada.cjs` loads: the plugin, or the CAS worker. The worker is started
from the text of that same function, so the CAS is not shipped twice. The small 3D worker
(`tools/worker3D.cjs`) is embedded as a string: reading all of `main.js` delayed the first 3D drawing by
about 400 ms. `npm run typecheck` runs TypeScript separately, and
`npm run check` chains documentation/metadata, types, the i18n/main/zoom/UI/tooling/worker
suites and the production build. `npm run medir:evaluacion` executes the deterministic
preparation/evaluation/tracing benchmark described in [performance](development/performance.md).

`npm run test:coverage` builds separate source-mapped test bundles and runs the
Node suites through c8. Its scope includes `main.ts` and all non-declaration
TypeScript files in `src/`, including unexecuted files. Reports remain in ignored
`coverage/`; they do not certify browser layout or credit unmapped VM-generated UI
code. See [testing](development/testing.md) for the report paths and limits. These tools do not activate the new CAS.

### 16.1 Pipeline tracer: `src/tools/trazador.ts` + `formato.ts`

A pure (no DOM/Obsidian) reproduction of what each block computes, calling the *same*
mathematical functions as panel and engine (`dividirEcuaciones`, `simplificarEcuaciones`,
`despejarEcuaciones`, `bloqueALatex`, `derivada*`, `extraerIntegral`, `construirObjeto`) —
it does not mount the host or apply its view-header/parameter preprocessing. Host
behavior therefore needs separate reproduction. For each mathematical step it reports the
re-parseable mathjs string (what is plotted), the LaTeX (what MathJax renders), and a
diagnosis (object type, normalized form, solve status). Input syntax `[ec1/ec2]` passes
several equations on one terminal line. `formato.ts` renders the structure to plain text
with facet flags.

### 16.2 Consumers

- `tools/trazar.ts` — the terminal CLI, and since 1.1.8 the only consumer. Bundled
  once with `npm run trazar`, executed with plain `node`
  (`node tools/.trazar.cjs <block-type> "<input>" [--grafica|--latex|--diagnostico]`;
  the header documents why not `npm run … --` on Windows: cmd.exe corrupts `^` and
  parentheses).
- A `window.lmath` DevTools global used to exist in a retired console module; it was
  removed in 1.1.8 (commit `d75536d`) while clearing the Obsidian review warnings. The tracer
  core is unaffected — it is reachable from the CLI and directly from tests.

### 16.3 Tests

Zero-dependency micro-runner (`tests/runner.ts`; per-`describe` timing decides which suite
a new block belongs to). The main and zoom suites use this runner; i18n, UI,
tooling and worker checks have their own entries in `package.json`:

- `tests/motor.test.ts` (`npm run test`, ~30 s, run on every change): sampler parity vs
  the legacy reference, continuation cases, cache behavior, geometry reading, notable
  points, solve/simplify/derive/integral units, condition-system reduction,
  expansion-guard limits, tracer tool. It also pulls in `tests/modules/trig.test.ts`
  (§13): input units, the parser's no-options rule, the angle model, the exact-value
  table checked numerically against `Math`, drag/slider arithmetic, the ratio a block
  names, and that the degree formatter is shared. Since 1.4.0 it also pulls in
  `tests/modules/vector.test.ts` (§14): the pair splitter's depth-0 comma, the genus rule and
  its two overrides, the three spellings of `AB` and its two-pass resolution, the passthrough
  for unsupported LaTeX, what reaches the plane, what `analizarDibujo` deduces from it (§14.4:
  exact magnitudes, the null vector's absent direction, the exact 0 and π/2 of the `atan2`
  angle, and the "exactly two" of the pair sections), the name each entry is labelled with on
  the plane, and the framing. **532 assertions at 1.4.0, 75 of them for `_trig` and 46 for
  `_vector`.** The following restriction/parameter suites also shipped in 1.4.0:
  `tests/modules/restriccion.test.ts`
  (§4.2b): the six spellings of the comparator, the LaTeX groups that must **not** read as
  intervals (`\sqrt{x}`, `x^{2}`, and `\left(` — which begins exactly like `\le`), the safe
  return of anything unreadable, the clipping seen from the oracle (NaN outside, the interval as
  the parameter domain, `periodica` off), the warning raised by a restriction over another
  variable, and the panel's tail. It also covers the endpoint forms that were measured failing
  before release — `\infty`, a named constant on a one-sided bound, the unreadable interval that
  must be *reported* rather than drawn blank, the empty interval (`{5 ≤ x ≤ 2}`), and the
  one-point interval that must **not** be reported — plus the bare comparator reaching the veto
  without catching `A->B`, and the `cases` system whose restriction has to survive a `\\`.
  And `tests/modules/parametros.test.ts` (§4.2c): what is and is not a declaration (including the
  block from the issue, verbatim), the substitution and its boundaries (`Ax` **is** the product
  `A·x` and must be substituted; `tan`, `alpha` and `Pi` are atoms and must not), the slider's
  range, and that Greek names survive the implicit product and are typeset as letters.
  **585 assertions with both in.**

  **At 2.0.0 the suite is 974**, and the growth is mostly a different kind of test. Six modules
  joined it: `oro.test.ts` and `frontera.test.ts` (the golden files, the semantic oracle's
  self-diagnosis and the import rule — §19.5), `nucleo.test.ts`, `normal.test.ts`,
  `algebraico.test.ts` and `lector.test.ts` (the symbolic core and its reader — §19). Those six
  tested the then-unactivated replacement core. Selected core modules now ship in
  the bounded derivative consumer (§19); the test harnesses themselves stay out of
  the plugin bundle. Boundary tests enforce imports, not production activation.

  On the shipping side, `crosshair.test.ts` and `paneles-info.test.ts` grew by 24 cases covering
  number provenance (§15.4c): the values that used to collapse to the same reading, the large and
  small ones, `f(0)`, an integral's limits, the padding split between readout and panel, and — the
  assertions that matter most — that roots and vertices did **not** move.
- `tests/zoom.test.ts` (`npm run test:zoom`, ~80 s): the anti-regression sweep for "the
  curve disappears / flickers when zooming out" — each bounded curve traced across ~150
  viewports × 2 canvas sizes × 2 passes, asserting **traced world length** (branch count
  was tried and let the bug through: the same drawing can come out as 2 or 4 polylines).

- `tests/scroller.test.cjs` (`npm run test:ui`): formula-panel lifecycle tests using controlled
  DOM doubles and deferred Markdown rendering. They cover overlapping views, unloading during
  rendering, rejected renders and cancellation of pending layout frames.

`npm run test:tools` checks bundle accounting and coverage source-map normalization in
`tests/tooling.test.cjs`. `npm run test:todo` chains i18n runtime/source checks, main,
zoom, UI/settings/header, tooling and symbolic worker suites. Worker tests execute
the browser worker artifact through a Node adapter, not a native Obsidian worker.
Two further harnesses target the solver specifically and
are not part of that chain because they are slow:

- `tests/fuzz-despeje.ts` (`npm run fuzz`, several minutes): a **differential fuzzer** for
  *soundness* — it generates equations per strategy family (fixed seed) and asserts that
  every result marked `completo` satisfies its original equation numerically, honoring the
  emitted domain guards. The only column that may never be non-zero is `UNSOUND`.
- `tests/bateria-cas.ts` (`npm run bateria`): a **graduated battery** for *completeness* —
  generated inversion towers, checking that every real root of the original is claimed by
  the solved form, plus domain, representation and simplification.

**What no suite covers:** real Obsidian layout and interaction. The formula-panel lifecycle
tests use DOM doubles; everything from the panel outward — including the whole of
`procesarTrig`'s and `procesarVector`'s wiring, and every pixel `dibujarVectores` puts on the
canvas — is verified by eye in a vault. When you add host behavior, push the
decidable part down into a pure module and test *that* (`imanVigente` is the pattern: the rule
is tested, the `ev.altKey` wiring is not).

Build is esbuild, bundling `main.ts` → CJS `main.js` (target es2020, `obsidian` external).

---

## 17. Cross-cutting invariants

A consolidated list of the rules the code depends on (each stated or enforced in the files
cited):

1. **Shared input conventions** — general production consumers compile
   `insertarProductoImplicito(normalizarEntrada(s))`. The admitted polynomial
   derivative branch instead reads exact text through the `lmath` profile and
   independently verifies its output. Shared conventions do not imply identical
   intermediate trees or universal production activation of the new reader.
2. **Non-finite samples are not vertices** — oracles coerce non-numbers to NaN,
   preserve numerical infinities, and tracers use those samples to distinguish
   domain gaps, poles and overflow (`fields/*`, tracers). A written domain
   restriction is enforced through this same invariant and needed no new machinery: a
   function that stops answering outside its interval (`restringirFuncion`, §4.2b).
3. **Camera invariance of geometry** — providers are deterministic in (region, resolution,
   tolerance); the single-entry cache and the pan stability depend on it
   (`contracts/proveedor.ts`, `ProveedorConCache`).
4. **Renderer/interaction agnosticism** — nothing above a provider knows which algorithm
   made a `Rama` ("no se nota la estrategia": `contracts/geometria.ts`,
   `RendererCanvas2D`, `Crosshair`, `lecturaRama`).
5. **`parametro` gates per-x interaction** — present ⇔ branch is x-monotone; consumers
   (`yEnRamas`, `curvaRecorrible`) rely on it rather than on curve type.
6. **Value and domain are both part of correctness** — certified consumers independently
   verify symbolic certificates and domain conditions. Historical consumers keep numeric
   guards (`formasEquivalentes`, `ramaReal`, `derivadasEquivalentes`, `verificaNumerica`,
   `despejeCuadratico(DVal)`, `solucionValida`). Sampling is regression evidence, not proof.
7. **A transformation that is not an equivalence states its condition or is rejected** —
   restricted-range inversions carry a `dom` guard; rewrites that can *gain* solutions
   (clearing a denominator, squaring) are validated against the equation as it stood before
   the rewrite. Where a strategy cannot preserve the needed condition in its guards,
   the solver returns the partial form rather than a formula laxer than the curve
   (`conDominio`, `despejeRadicales`, `despejeSinDenominadores`, `despejeLinealEnY`).
8. **Bounded work** — deterministic count and size caps bound expansion, evaluation,
   subdivision and intersections. Certified symbolic requests additionally support
   cooperative deadlines and cancellation; these guards stop work and never prove correctness.
9. **Fail visibly, fail flat** — unrecognized commands, degenerate functions and absent
   values produce a *labelled* veil or a saturation message; over-cap enumerations are
   dropped entirely rather than shown as a biased subset (`comandosNoSoportados`,
   `clasificarBloque`, `interseccionesSaturadas`).
10. **Ring discipline** — contracts contain types, with no runtime dependencies;
   numerical tracing does not import mathjs or Obsidian. Mathjs enters through the
   symbolic/parsing layers and selected math readers/analysis (§1); Obsidian imports
   remain in the host and root entry point.
11. **Diagnostics have one home** — for `_integral`, all verdict labels render on the
    plot; the formula panel shows formulas only (`cuerpoAreaLatexExacto`,
    `etiquetaIntegral`, `clasificarBloque`).
12. **Exactness comes from provenance, never from proximity** — a closed form is shown only
    when the angle's *text* named degrees or π, or when the block's own controls produced the
    number. `0.5236` is never sine ½ however close it passes to π/6 (`fuenteSimbolica`,
    `derechoExacto`, §13.1).
13. **Share values and provenance** — formatting follows each surface's policy (§15.4c),
    with shared underlying values rather than independent arithmetic. The panel and the
    ⓘ popover share `textoGradosDe`; the animation reduces
    the stored angle rather than only the shown one, so the corner and the popover cannot
    disagree about how many turns there are (`textoGradosDe`, `pasoAnimacion`, §13.5).
14. **Looking is not editing** — dragging, animating, switching units and turning components
    on are all ephemeral. No interaction in any block rewrites the note; re-rendering returns
    to what is written (`procesarTrig`, §13.5).
15. **The drawing is not the source of truth** — the viewport, the polyline and the sampling
    exist to visualize. A number the user reads must not depend on how far they zoomed. Added
    in 1.4.0 after two breaches, both corrected: the solutions of a system, and the crosshair's
    `f(x)` on an explicit curve (§18).

---

## 18. The math engine (`src/math/`)

**Status: active in production.** Added in 1.4.0; the historical measurements below
describe why the math layer was introduced.

### 18.1 Why it exists — a design decision that was wrong

Until this version, the solutions listed by the ⓘ panel of `_system` were computed by
`engine/analysis/interseccionesRamas.ts`: the crossings of the **already-traced polylines**, with
the segments clipped to the visible region before being intersected. That module's own header
declares the trade — *precision = that of the tracing, subpixel on screen, not Newton's 1e-9* —
and records that it had replaced a Newton solver retired with the old `SystemEngine`.

Two consequences, and neither is a nuance:

- **The value depended on the drawing.** For `y = x` against `y = x^2`, the solution at the origin
  read `(0, 0)` at one framing and `(8.4e-6, 8.4e-6)` after a pan, because the polyline's vertex
  fell where it fell.
- **Which solutions existed depended on the window.** Clipping to the view means a solution
  off-screen does not exist.

The same defect, smaller, was in the crosshair: `lecturaRama.yEnRamas` interpolates linearly
between plotted vertices, so the reported `f(x)` moves with the sampling density. Measured on
`y=exp(x)` at `x=2.1` (true value 8.16616991…): 8.16617 at `±20`, **8.17678** at `±200` — visible
in the third digit.

Both came from one reasonable-sounding rule that earlier revisions of this document presented as a
virtue: *the interaction reads the geometry*. That rule is what lets the rail, the picking and the
crosshair work on implicit and parametric curves without knowing the formula, and it remains
correct **for those curves**. It was wrong wherever the expression can simply be evaluated.

### 18.2 Modules

| File | Role |
|---|---|
| `racional.ts` | Exact rationals over `bigint`, always reduced, sign in the numerator. `bigint` and not `number` because coefficients grow during elimination — a resultant of two conics multiplies them four times, and silent overflow at 53 bits would return a confidently wrong polynomial. `aNumero` is the only place exactness is lost. `desdeDecimal` reads the *digits* a person typed (`0.1` → 1/10); `desdeNumero` reads the *bits*. The distinction is deliberate and both exist. |
| `polinomio.ts` | One variable over ℚ. `mcdPol` (monic at each step, or coefficients explode), `libreDeCuadrados` (`p/gcd(p,p')`, which is also what makes a double root visible), `sucesionSturm`, `raicesEnIntervalo` (Sturm's theorem: the *exact* count in `(a,b]`), `cotaCauchy` (every real root satisfies `abs(x) < 1 + max abs(aᵢ/aₙ)`, so the search interval comes from the polynomial and not from a window), `raicesReales` (isolation by Sturm-guided bisection, then refinement to double precision), `raicesRacionales` (rational-root theorem, capped at divisors ≤ 100000). |
| `polinomio2.ts` | Two variables, stored as coefficients in `y`. `sustituirY` for the explicit case; `resultanteY` — Sylvester matrix, determinant by **fraction-free Bareiss** — for the rest. Bareiss and not Gauss because every division it performs is provably exact in ℚ[x], so the computation never leaves the ring. |
| `extraer.ts` | Written equation → exact polynomial, or `null`. Uses the shared production normalization and implicit-product helpers; block configuration and parameter substitution must already be handled by the caller. Carries **fractions of polynomials**, which keeps `y = 1/x` on the exact path; the denominator is returned so the verifier can reject solutions the clearing invented. Degree cap 8. |
| `numerico.ts` | The non-polynomial route. Deterministic sweep over `DOMINIO_X = [-100, 100]` with 40000 samples, bisection on each sign change, Newton polish, and root/pole discrimination — without which `y = tan x` against `y = 0` would list every asymptote. Requires both equations to have a variable **isolated**, in any of the three shapes: both `y = f(x)` (sweep x), both `x = g(y)` (sweep y), or one of each, composed into `f(g(y)) = y` (sweep y). The last two need `{ simetrico: true }`, which only the rungs *after* the branch stage pass — reaching them earlier would answer with decimals what the branch stage answers exactly. |
| `ramas.ts` | Written equation → the N equations it really represents, each with the guard under which it holds. `despejar` (transposing x↔y when the isolatable unknown is the other one) → `expandirDobleSigno` → `dom` guards pulled out as predicates. Declines an incomplete solve and a periodic family (infinitely many branches), and screens out free symbols — which is also what keeps a 40000-sample sweep from running on an expression that cannot be evaluated anywhere. ≤ 4 branches per equation by construction. |
| `simbolico/valorExacto.ts` | The quadratic field `a + b√d`, `d` square-free. Closed under +, −, ×, ÷, with a canonical form, so `√8 → 2√2`, `1/√2 → √2/2` and `√9 → 3` fall out of construction rather than from rewrite rules. Equality is field comparison, not a tolerance. Two different radicals return `null`: `√2+√3` is degree 4 and admitting it would cost the canonical form. |
| `simbolico/raicesSimbolicas.ts` | Closed form of the real roots. A quadratic irrational never comes alone — its conjugate is also a real root — so pairs of irrational roots propose `x² − Sx + M` (S and M reconstructed from doubles by continued fractions) and **exact division decides**. The floating-point step can only propose; nothing approximate can be presented as exact. |
| `simbolico/polinomioExacto.ts` | Horner over ℚ[x] evaluated inside the field: turns an exact abscissa into an exact ordinate through `y = f(x)`. |
| `simbolico/constanteExacta.ts` | A variable-free subtree evaluated in ℚ, in integer arithmetic only: `nthRoot(64,3)` is 4, `8^(2/3)` is 4, `√2` is `null`. Roots are accepted only when the integer root exists. |
| `resolverSistema.ts` | Classify → eliminate → solve → **verify**, plus the four-rung ladder (exact → numeric → branches → symmetric numeric). `resolverBloque` is the entry point the host calls; it separates the domain restriction before solving and re-applies it after, **expands the double sign before pairing anything** (§18.2c), and reports `aproximado` (values came from a sweep) and `parcial` (some pair could not be enumerated) as **independent** facts — an empty *and* partial list is "I do not know", not "they do not meet". |
| `ordenada.ts` | `lectorExacto(objeto)`: the exact ordinate reader, for explicit `y = f(x)` only. |
| `dominio.ts` | What an expression needs in order to exist, read off the tree: a denominator that does not vanish, a power base that is not zero when the exponent is negative **or zero** (`0^0` is indeterminate — 2.0.2), an even radicand that is not negative, a positive logarithm argument, an arcsine argument within [−1, 1]. Each `noCero` condition also carries its **provenance** (`division`, `potenciaNegativa`, `potenciaCero`), which is what lets the veil classifier name *why* an expression broke (§4.4). Constant arithmetic inside exponents is folded (`x^{(0)-1}` reads as `x^{-1}` — the shape the parameter substitution writes, §4.2c). From the conditions it derives the **breakpoints** — where the domain can change — solving them exactly through the CAS's own root engine when they are polynomial, and by a sign-change sweep otherwise. `mismaFuncion(a, b)` is the guard that decides whether a transformation is adopted: it compares **values** over the anodyne sample *and* **domains** over the breakpoints, and the second question is asked of the conditions, never of the numbers — in floating point `1/0` is `Infinity`, so `(1/x)^(-1)` evaluates to 0 at x=0 and agrees with `x`. `condicionesVioladas` is the same question without collapsing it to yes/no. Shared by `simplificar` and `derivar`. |
| `notablesImplicita.ts` | The notable points of an implicit curve, asked of the equation: roots are `F = 0 ∩ y = 0`, Y-intercepts `F = 0 ∩ x = 0`, and vertices `F = 0 ∩ ∂F/∂x = 0` — implicit differentiation, since `dy/dx = −Fₓ/F_y` vanishes where `Fₓ` does and `F_y` does not. That last condition is not decoration: where **both** vanish the point is singular (the cusp of `y² = x³` at the origin has no tangent), so those are filtered out. Three calls to `resolverBloque`; the states it returns travel untouched to the panel, because an empty list from an unsolved system is not "there are none". |

### 18.2b A transformation must preserve the domain, not just the values

Algebraic identities taught as rewriting rules are mostly conditional, and the two classic traps
are `(x²−1)/(x−1) → x+1` (true only for `x ≠ 1`) and `√(x²) → x` (false for every negative `x`;
the real identity is `|x|`). A simplifier that treats expressions as strings makes both.

The historical pipeline uses a **fidelity guard** to reject detected value or domain changes;
passing its finite probes is not an equivalence proof. That guard used to compare values over ten sample points —
non-integer, both signs, near and far from the origin — chosen precisely so as not to land on a
root. It catches the big error, because a form that widens the domain over a whole *interval*
(`√u² → u` for `u<0`) shows up in some sample; and it is blind to the small one **by
construction**, because a domain that changes at a single *point* is invisible to a sample that
avoids the special points. Four unsound cancellations were passing through it: `x²/x → x`,
`x³/x → x²`, `x²/x² → 1` and `sin(x)·x/x → sin(x)`, all of them filling the hole at `x = 0`.

`math/dominio.ts` detects these holes by telling the sample where to look and by asking the right question:

- **Where.** The conditions are read off the tree and their zeros — the breakpoints — are solved
  exactly through the CAS's own root engine when polynomial. Exactly matters: evaluating `x²/x` at
  `1e-13` yields `1e-13`, a perfectly finite number that betrays nothing. The hole is only visible
  if you step exactly on it.
- **What.** Whether a point is outside the domain is decided by the *conditions*, not by the value
  that comes out. `1/x` at 0 is `Infinity` in floating point, so `(1/x)^(-1)` is 0 there and
  matches `x` number for number; comparing conditions instead shows one demands `x ≠ 0` and the
  other does not.

Two identities that *are* unconditionally true were added at the same time, and they are the ones
that used to be left undone out of caution: `√(u²) → |u|` and `|u|² → u²`.

**The 2.0.2 additions** came from BUG-001, and they are the same lesson twice. The substitution
format writes values parenthesized (§4.2c), so a computed exponent arrived as `(0)-1` — a shape
`constante()` could not fold, which silenced the negative-power condition exactly where sliders
were involved; the reader now folds constant `+ − × ÷ ^` (conservatively: a division by zero or
a power that overflows folds to "unknown", never to a guess). And the exponent **zero** used to
say nothing at all, so `0·x^{(0)} → 0` passed the guard even though `0^0` is the textbook
indeterminate form; `u^0` now demands `u ≠ 0` like any negative power, with its provenance
recorded so the veil can name the form (§4.4). Both rejections are the guardian failing in its
designed direction: "no simplification" instead of "a wrong one".

**Compatibility derivative correction (2026-10-04).** The fidelity guard remains a
heuristic, not a symbolic equivalence proof. Restrictions are now retained separately
from the original input before mathjs can discard them: `d/dx(x²/x)` becomes
`dom(1, 0/x)`, displayed as `1, x ≠ 0`. The same mechanism preserves recognized
restrictions when a slider zeros a coefficient or moves a denominator, including
constant exponents computed through `floor`/`ceil`. It does not establish a complete
domain or differentiability theorem for arbitrary functions. See §11 for the
compatibility derivative pipeline and its remaining scope.

### 18.2c A `±` is two curves, and both halves of the engine have to agree on that

`y = ±⁴√(1−x⁴)` is not an equation, it is the *family* of two. The tracing side always knew this:
`composicion.ts` runs `expandirDobleSigno` and hands the two branches to a `ProveedorUnion`, which
is why the plot shows both halves. The solver did not — it paired the equations as written — so
against `y = ∛x`, a system whose two curves are **odd** and therefore cross in a symmetric pair
(x ≈ 0.7507 and x ≈ −0.7508), the ⓘ panel named one point while the plot drew the crossing of the
other. Two halves of the same engine disagreeing about how many curves are written.

Since 1.5.0 `resolverBloque` expands the double sign **before pairing anything**, through the same
`parsing/dobleSigno` the plot uses. Two properties make the fix correct rather than merely
larger:

* **Branches stay grouped by the equation they came from, and pairing is group against group.**
  A branch is never crossed with its own sibling. Where the two halves meet — the radicand at zero
  — there is no intersection between distinct curves; it is one curve closing on itself, and
  enumerating that point would invent solutions. It is the same reason the plot unites them in one
  provider instead of treating them as two objects.
* **The expansion happens above the ladder, not inside a rung**, so all four rungs see
  single-valued equations. Rung 3 already expanded `±` on its own despeje results; that still
  works, because `ramaDoble` refuses to open a second independent sign axis in a context that
  already has one.

Pairs are flattened into one list before the loop, so the four rungs still read at one level of
indentation instead of at the bottom of four nested loops. Cost is bounded the same way the tracer
bounds it: one written `±` means two branches, never four, because `expandirDobleSigno` resolves
*every* sentinel in an expression with the same sign.

Two regression tests pin both properties (`mate.test.ts`). Measured against the 162 hand-written
blocks of a real vault, this changed that one system and **no other**: every other output is
identical line by line.

### 18.3 Verification is not a formality

Elimination genuinely produces false candidates, of two kinds:

- **The resultant works over ℂ.** For `x^2+y^2=1` against `(x-10)^2+y^2=1` the resultant has a real
  root at `x = 5` — the curves do share a root in `y` there, but a complex one (`y^2 = -24`).
  Substituting back and requiring a real `y` is what rejects it; a test fixes this exact case.
- **Clearing denominators invents solutions.** `extraer.ts` returns the denominator precisely so a
  candidate that annihilates it can be discarded: the curve does not exist there.

The ordinates of an irrational abscissa are chosen among the roots of the other resultant, by residual. Approximating
the abscissa by a rational number and solving for `y` lost them whenever one equation vanished along that line.
Those solutions are then polished with a 2-D Newton step on the exact system;
solutions already known to be rational are left alone, since polishing could only degrade them.

### 18.4 Boundary — what it does not claim

- **Exact arithmetic and real-root isolation** for supported polynomial and rational systems.
  Extraction has a degree-eight cap, and symbolic coordinate recovery has bounded coverage.
  Exact displayed values, approximate coordinates, partial answers and unsupported systems
  must retain their reported status; the algorithm is not a universal completeness claim.
- **Viewport-independent but interval-bounded** for the rest. No algorithm enumerates the solutions
  of an arbitrary transcendental system over ℝ, so `numerico.ts` searches a declared interval and
  the panel states it. Two roots closer than the sampling step, or a tangency that touches without
  crossing, can be missed there.
- **Supported branch reduction before rejection.** An implicit equation outside the exact path
  can still be solved when its branches are isolatable. For example, `x^2+y^2=9` against
  `y=sin(x)` produces approximate intersections through explicit branches. Equations outside
  both the exact and branch/numerical paths remain unsupported or partial; there is no general
  two-dimensional search for arbitrary transcendental systems.
- **Solutions of the whole system.** With three or more equations, a solution must satisfy all
  of them: a pair with isolated solutions supplies candidates, and every remaining equation filters
  them, with all its sign alternatives and restrictions (`resolverBloque` in
  `src/math/resolverSistema.ts`). A pairwise crossing is not a solution of the whole system.
  The plane's markers are still pairwise crossings of the traced geometry.
- **The plane's markers still come from the geometry.** They can differ from the independently
  calculated panel solutions; accuracy depends on tracing and viewport scale.

### 18.5 The crosshair reading (`ordenada.ts`, `Escena.yEnCurva`)

`ObjetoEscena` gained an optional `lectorY`, set by `engine/app/composicion.ts` — the only place
that holds the `ObjetoMatematico`. `Escena.yEnCurva` is now the single place that decides where the
number comes from: the exact reader when there is one, `yEnRamas` otherwise. `Crosshair.dibujar`
receives the `y` already resolved and no longer calls `yEnRamas`; a renderer draws, it does not
decide what is true.

`lectorExacto` uses the object's **own `f`**, the one that traces the curve, so the domain
restriction and the substituted parameters are already applied and there is no second copy of those
rules to fall out of step with the drawing.

It declines in three cases, each for a stated reason: an implicit, parametric or polar curve (no
single `y` per `x`); `y = ±√(…)`, which expands to two curves; and the **transposed** explicit
(`salida: "x"`, a parametric component drawn on its side), whose `f` yields the abscissa — using it
would give a confidently wrong number, which is worse than the approximate one it replaced.

Newton refinement onto implicit curves is **not implemented**.

### 18.6 Tests

`tests/modules/mate.test.ts` (48) and `tests/modules/crosshair.test.ts` (10). Beyond the obvious
cases they fix: the origin as an exact `0`; a double root (invisible to any sign-change sweep); two
roots `0.002` apart (invisible to a `0.02` step); a root at `x = 12345` (outside any fixed range);
the complex-common-root trap above; a system carrying a domain restriction; and — so the crosshair
tests are not vacuous — a measurement that `yEnRamas` *does* vary with the zoom, which will fail if
that ever stops being true.

**What no suite covers:** the panel and the popover are DOM. What is tested is the engine and its
contract.

---

## 19. The symbolic core — `src/CAS/` — **built and migrating into production**

The new core has one bounded production consumer: total polynomial differentiation in `x`.
Its reader, exact providers, independent verifier and presentation are emitted in production.
The general search and worker remain opt-in. Blocks still enter through `src/CAS/api-legado.ts`;
that facade dispatches admitted derivatives to the certified branch and preserves the
historical implementations for other inputs.

It is documented here because the migration is staged and each stage must leave a
repository someone else can pick up. The boundary tests enforce the two facade
entry points and prohibit core imports from the UI; the tests are development
code and are not emitted in the plugin bundle.

### 19.1 Why there was a second engine to begin with

The diagnosis that motivated the rewrite was measured, not felt. At the time it was taken: of 145
TypeScript files under `src/`, **27 imported mathjs**, there were **62** calls to `parse(` and
roughly **90** `.toString()` on expression trees. mathjs and its satellites were **1 279 KB of a
2 615 KB bundle — 49 %**.

A later historical snapshot recorded 166 source files, 29 mathjs importers and a 2.73 MB
bundle. Those counts predate the bounded production migration and are not current inventory.
The new core initially lived beside the old one. Track migration by actual algorithm callers,
compatibility dependencies and emitted modules, rather than by directory names alone.

Underneath that, the project held **two** computer-algebra systems that barely spoke:

* **CAS A** — the everyday path: strings as the currency between stages, mathjs trees in the
  middle, and *sampling* as the final arbiter of whether a rewrite was legitimate.
* **CAS B** — the exact path: `Racional` over `bigint`, `Polinomio` over ℚ[x] with Sturm sequences,
  `Polinomio2` over ℚ[x,y] with resultants, `ValorExacto` in ℚ(√d). Correct, closed, and reached by
  a **one-way** bridge — A could call B, B could not answer in A's terms.

The consequences were structural rather than a list of bugs. Canonical form was decided **while
printing** (`renderCanonico` in `algebra/formato.ts` sorts and serialises in the same function), so
changing typography was changing algebra. A transformation that needed a condition to be valid
recorded it as a **sentinel** — a node shaped like a function call (`pm`, `mp`, `pm2`, `dom`,
`fam`) whose meaning was not a function, understood by seven separate modules. And an exact result
that crossed back into A came out as a decimal.

### 19.2 The seven invariants

These are what the core **promises**, not a description of what it currently contains, and they are
what to quote when someone — including whoever wrote it — wants to take a shortcut here. This
section is their published form; there is no other document to go and find.

1. **Exactness follows provenance; approximation is explicit.** Written digits, including
   finite decimals, are read as exact rationals in the declared input profile. Calculated or
   unproven external numbers remain floats, including integer-looking values. Decimal-origin
   exponents retain their profile's real-power semantics. `aproximar` is the named exact-to-float
   boundary; no heuristic may silently manufacture exactness.
2. **`null` is an answer.** When the engine does not know, it says so, rather than returning an
   approximation dressed as a result.
3. **Expressions travel between certified stages, not strings.** Input reading and final
   printing are boundaries. The production compatibility adapter still returns strings;
   its polynomial round trip is independently verified before publication.
4. **Canonical form is structural.** Equality is decided by comparing structures, not by printing
   them. The algebraic order and the presentation order are two different orders in two different
   places.
5. **No rule without its condition.** `√u·√v → √(uv)` carries `u ≥ 0 ∧ v ≥ 0`. Domain conditions
   and branches are **model data** (`Condicionado`, `Rama`), not functions recognised by name.
6. **A general abstraction before a special case.**
7. **The hash filters; the structure decides.** A collision must never be able to make the engine
   claim two different expressions are the same.

### 19.3 The layout

| Path | What it is |
|---|---|
| `nucleo/expresion.ts` | The AST: a closed, immutable discriminated union — `Literal`, `Simbolo`, `Constante`, `Potencia`, `Producto`, `Suma`, `Aplicacion`, `Rama`, `Condicionado`, `Familia` — each node carrying its hash. There is **no** subtraction, division, unary minus or parenthesis node: `a−b` is a sum with a −1 factor and `a/b` a product by a −1 power, which is what makes associativity and commutativity free in the canonical form. `Suma` and `Producto` are n-ary. |
| `nucleo/numero.ts` | The numeric tower: exact `racional` (over `bigint`), exact real `algebraico`, or `flotante`. `desdeTexto` reads digits exactly; `desdeCalculo` always yields a float. **Provenance is the caller's declaration**, not a guess — the same principle the panels use for their own numbers (§15.4c). `aproximar` is the exact-to-float frontier. |
| `nucleo/orden.ts` | A total order: class rank first, then per-class comparison. It deliberately does **not** use the hash as a tiebreak, so the order cannot change when the hash function does. |
| `nucleo/igualdad.ts` | Structural equality; the hash is only a fast reject. |
| `registro/ficha.ts`, `registro/catalogo.ts` | One function, one record: arity, evaluation, natural domain, sign, parity, and typed slots for derivative, antiderivative, inverse and exact values. **43 entries in the E19 review.** The replacement reader consults this catalogue to distinguish functions from products. The historical production parser and numerical compiler still have separate function tables. |
| `normal/canonica.ts` | The canonical form, computed structurally. It flattens and orders, folds numbers exactly, drops neutral elements and gathers like terms — and does **nothing** whose validity depends on a condition. The traps it dodges by hand are documented in its header (`0·u → 0` is false when the rest is undefined; `u^a·u^b → u^(a+b)` changes the domain more widely than the textbook case suggests). |
| `dominio/definicion.ts` | `siempreDefinida`: the guard the rules above consult. |
| `numeros/algebraico.ts`, `numeros/forma.ts` | General algebraic numbers and the road back to a writable closed form. This is what makes `x³ = 2` answer `∛2` instead of `1.2599210498948732`. |
| `resolver/exactas.ts` | Exact roots, pure over `Expresion`. |
| `algebra/polinomica.ts` | `Expresion` → `Polinomio2`, reusing the existing traversal rather than duplicating it. |
| `io/leer/` | The reader — see §19.4. |
| `puente/mathjs.ts` | The mathjs boundary, and the **only** place the compatibility sentinels are named. |
| `puente/lectura.ts` | The transitional text → `Expresion` boundary. Used **only by tests** today. |
| `api.ts` / `api-legado.ts` | Two doors, on purpose. |

### 19.3b The two façades, and why `api-legado.ts` matters

From outside `src/CAS/` you import **`src/CAS/api`** (the new core) or **`src/CAS/api-legado`**
(the historic engine), and nothing else. Inside, freedom.

Two doors allow consumers to migrate independently. Retire historical exports and dependencies
once their callers have migrated; a bounded replacement may still need the legacy implementation
for unsupported inputs. The earlier 24-file transitive closure is a historical baseline,
not a current count or evidence that each increment must immediately remove an export.

`tests/modules/frontera.test.ts` watches **both** directions — that nobody outside reaches into
`CAS/`'s internals, and that the consuming layers ask for the CAS through the façade instead of
through its guts. The second half was added in E3.5 and caught two leaks the same day.

### 19.4 The reader (`io/leer/`)

Three files, and the split is the point: **`lexico.ts`** breaks text into named pieces and decides
nothing (it emits letters one at a time — that `sin` is a function is the analyser's judgement,
made against the catalogue, because a tokenizer that knew the catalogue would not be a tokenizer);
**`notacion.ts`** is tables only; **`CAS/io/leer/latex.ts`** is a precedence-climbing recursive-descent analyser
that produces an `Expresion` **directly**.

It replaces:

```
text → 49 regexes → mathjs string → parse → mathjs tree → deMathjs → Expresion
```

with `text → Expresion`. The original reader-stage measurement had three transitive
dependencies outside `src/CAS/` — `racional`, `polinomio`, `polinomio2` — without
`algebra/parser.ts`. That was the architectural goal of the stage, not a current
dependency count for every input/profile or certified consumer. Use the production
metafile and source imports to inspect the current closure.

**The compatibility entry `leerExpresionLatex` reproduces historical conventions.**
The explicit-profile entry `leerEntradaSimbolica` also supports mathematical conventions;
see [input profiles](development/symbolic-transformations.md#input-profiles-and-numeric-provenance).
Two historical conventions that surprise people are the measured
behaviour of the shipping engine:

* `\sin 2x` is `sin(2x)`, but `\sin x^2` is `(sin x)^2`.
* **A bare numeric argument to one of the six direct trigonometric functions is in DEGREES**:
  `sin(45)` is the sine of 45°. Not the inverses, not the hyperbolics, and not if the argument
  contains a symbol or a constant. This mirrors `normalizarTrigonometria` in `src/algebra/parser.ts`.

Degrees written as `°`, `\degree` or `\deg` are a **postfix operator** at product precedence, so
`x^2°` is `(x²)·π/180` and not `x^(2·π/180)` — again, matching what the text rewrite does today.

The tokenizer keeps the **position** of every token. The analyser uses it in `ErrorDeLectura`,
and strict tokenization reports columns for malformed numbers and unsupported characters.
The public reader entries currently return `null` for ordinary reading errors, so these internal
positions do not establish a column-aware diagnostic in the Obsidian block UI. Historical
mathjs errors refer to the rewritten string rather than the original user input.

**Verification.** The reader is compared against the historic one over the 249-case corpus and a
78-entry hand-written bench, requiring both to produce the same expression after normalisation.
**One divergence remains, and it is declared** in `DIVERGENCIAS_CONOCIDAS` in
`tests/modules/lector.test.ts`, whose assertion demands the set of divergences be *exactly* that:
a new one fails the suite, and so does one that disappears without being removed from the list.

The remaining `x^(2/3)` divergence is structural: the historical bridge retains a
power node while the replacement reader produces a radical. The current production
evaluator already treats literal rational exponents as real rational powers.
`x^{2/3}`, `x^(2/3)` and `x^\frac{2}{3}` therefore agree on the negative branch as
well as the positive branch. The former lost-branch and bare-fraction parsing
defects are corrected; the reader comparison still records the different tree
representations. General reader activation needs its broader compatibility gates.

### 19.5 The test infrastructure this brought

It is a different kind of testing from the rest of the suite and worth knowing about.

* **A shared corpus** (`tests/oro/corpus.ts`): 100 equations across six difficulty levels (20 + 19 + 18 + 16 + 13 + 14), plus 49
  standalone expressions. `tests/bateria-cas.ts` reads it too, so the battery and the golden files
  cannot drift apart.
* **Golden dumps** (`tests/oro/dorados/`), regenerated deliberately with `npm run oro`. Their
  precondition is that the engine is deterministic, which was established by regenerating three
  times and comparing bytes.
* **A three-valued semantic oracle** (`tests/oro/oraculo.ts`): `igual | distinta | indecidible`.
  Splitting "different" from "could not decide" is the whole point — `mismaFuncion` conflates them.
  It tries identity, canonical form, exact rational identity in ℚ(x,y), domain, sampling and
  branches, in that order.
* **A change classifier** (`tests/oro/clasificar.ts`): `cosmético | matemático | alcance |
  exactitud | indecidible`. `exactitud` is a **declared heuristic** (it looks for long decimals),
  and it is declared because no oracle that compares *functions* can tell `∛2` from
  `1.2599210498948732` — they are the same function to any sampler. Writing the limitation into the
  tool was preferable to pretending it was not there.
* **Boundary tests** (`tests/modules/frontera.test.ts`): the import rule of §19.3b, enforced rather
  than trusted.

### 19.6 Stages: what is done and what is not

| Stage | What it is | State |
|---|---|---|
| **E0** | Façade, shared corpus, golden dump, semantic oracle, classifier, boundary tests | done |
| **E1** | `Expresion` with hashes, numeric tower, total order, two-way mathjs bridge | done |
| **E2** | Structural canonical form | done — see the note below |
| **E3** | General algebraic numbers; `x³ = 2` gives `∛2` | done |
| **E3.5** | Boundary hygiene (six agreed tasks) | done |
| **E4** | The reader | built and verified; now used by bounded polynomial differentiation |
| **E5–E8** | Conditional simplification, unified solver, calculus, own printer, retiring mathjs | bounded opt-in transformations/calculus/presentation exist; polynomial differentiation is activated; general migration and retiring mathjs remain pending |

These identifiers belong to the original migration roadmap, not to the later E00–E19
implementation increments.

**Why E2 did not replace the historical formatter, measured rather than assumed.** Replacing
`formatearCanonico` with the new normaliser over the whole corpus gives **0 mathematical changes
and 91 cosmetic ones** — and all 91 are *worse to read*: `x²−1` would become `−1 + x²`, and `x/x`
would become `x·x⁻¹`. The reason is that `formatearCanonico` does not only canonicalise, it
**presents**. The algebraic order serves the algebra; the presentation order serves the reader, and
it belongs with the printer, which is E7. The normaliser *is* in use where it belongs already: as
the semantic oracle's decision procedure.

**2.0.2 aligned the core with the production evaluator on one convention.** The core already
refused `u^0 → 1` for symbolic bases (`baseNoNula` in `normal/canonica.ts`) but still folded the
literal `0^0` through the numeric path, and `siempreDefinida` counted a zero exponent as total.
Since the evaluator now answers NaN there (§5.3), the core does too: `potenciaN` declines `0^0`
in both its rational and float branches — its algebraic branch already did —, `siempreDefinida`
requires an exponent **strictly positive**, and `juntarExponentes` treats a zero exponent like a
negative one (`x⁰·x⁰ → 1` fabricated a value where there is an indeterminacy). The property test
that checks the normaliser against the real evaluator is what surfaced the divergence.

**The order of the remaining stages changed** after the boundary review: the reader moved ahead of
the simplifier. The reason was measured — 39 imports from the CAS to the parser, with 27 calls to
`normalizarEntrada` spread across its stages — and it is that while the bus between stages is text,
any new stage is born with the boundaries the reader is about to change.

### 19.7 Consented debt

Written down because a debt that is not written becomes architecture by forgetting.

* **mathjs still supports the historical consumers** for simplification, solving, unsupported
  derivatives and integration. Certified polynomial differentiation uses the exact providers.
  The new core's compatibility transport is isolated in `CAS/puente/`; this does not imply
  that all legacy mathjs imports have been retired.
* **The sentinels `pm` / `mp` / `pm2` / `dom` still exist** as a compatibility format towards
  `engine/`, which is what understands them today. They are confined to that one bridge file; the
  core does not name them anywhere.
* **Historical LaTeX still uses mathjs with post-processing.** Certified presentation has its
  own bounded writer; the production polynomial adapter publishes a verified string through
  the existing panels. Replacing all notation and presentation consumers remains pending.
