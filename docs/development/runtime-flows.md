# From a note to a rendered block

[Documentation index](../README.md) · [Source map](../SOURCE-MAP.md) · [Glossary](../GLOSSARY.md)

This guide follows the active 3.0.1 code. Use it to choose a breakpoint or decide
which layer owns a change. The [technical reference](../TECHNICAL-REFERENCE.md)
describes the algorithms and their budgets.

## Three inputs with different lifetimes

| Input | Example | Lifetime and owner |
|---|---|---|
| Written source | `A = 2` followed by `y = A*x^2` | The note; retained by the host for remounting and explicit source editing |
| Current mathematics | `y = (2)*x^2` | Recomputed from declarations and current slider values; fed to evaluation and calculus |
| View configuration | `_graph(-4,4:-2,3)` | Initial/reset camera ranges; separate from the equation and its domain |

A restriction such as `{0 <= x <= 2}` belongs to the mathematics. View limits do
not clip the function. Changing a slider, panning or choosing a formula view changes
temporary block state; changing a setting persists plugin preferences and remounts
visible blocks. Only the explicit editor action leads to editing the note.

## Registration and dispatch

[main.ts](../../main.ts) loads saved settings, selects the language, registers the
settings tab and font, and creates six `MotorExperimental` adapters. Each Markdown
processor calls `motor.process(source, el, ctx)`. The additional
[graph-header postprocessor](../../src/host/cabeceraGraph.ts) handles `_graph(...)`
in reading view; Live Preview retrieves the fence through the section context.

[nombresBloque.ts](../../src/host/nombresBloque.ts) supplies the public `_graph`,
`_system`, `_derivate`, `_integral`, `_trig` and `_vector` names. Old `obs-*` names
in internal mapping code are historical keys, not additional supported languages.
`MotorExperimental` is the active adapter despite its historical class name.

```mermaid
flowchart TD
    Note[Markdown fence and body] --> Main[main.ts and graph-header routing]
    Main --> Host[MotorExperimental.process]
    Host --> Curves[graph, system, derivate, integral]
    Host --> Trig[host/blocks/trig]
    Host --> Vector[host/blocks/vector]
    Curves --> Prepare[View limits, parameters, equations, calculus]
    Prepare --> Panel[CAS facades and host formula panels]
    Prepare --> Object[construirObjeto and numerical oracles]
    Object --> Provider[crearProveedor]
    Provider --> Scene[Escena: geometry, renderer, overlay, readouts]
    Trig --> Circle[Angle model and circle renderer]
    Vector --> Arrows[Vector model, camera and vector renderer]
```

This diagram shows responsibility, not a complete import graph. Selected
`engine/analysis` helpers also inspect symbolic expressions; the numerical
tracers consume oracles. See [import boundaries](../SOURCE-MAP.md#import-boundaries).

## A graph with a parameter and a restriction

````markdown
```_graph(-4,4:-2,3)
A = 2
y = A*x^2 {0 <= x <= 2}
```
````

Follow [MotorExperimental.process](../../src/host/MotorExperimental.ts):

1. Read the fence and call `separarLimitesVista`. Remove a legacy `dom:` line,
   or retain the header ranges; an invalid/duplicate declaration has a typed error.
2. Call `separarParametros` before splitting equations. Keep `A` and its initial
   value in a live map; `paraMotor` applies `sustituirParametros` to mathematical
   source. Parameters are independent constant declarations, not an assignment program.
3. Call `dividirEcuaciones`. `_graph` uses its first equation, `_system` all of
   them. A paired `x(t)`/`y(t)` definition becomes one parametric tuple.
4. Mount the formula panel. `baseAutomatica` optionally solves, then simplifies
   for presentation. These buttons and views do not rewrite the note. For graph
   and system blocks the host retains written parameter names in the panel.
5. Classify the current mathematical input through
   [clasificarBloque](../../src/host/analysis/clasificacion.ts). Recognized
   restrictions are separated before compiling the expression. Invalid notation
   or an undefined expression produces a localized veil and an empty scene.
6. `crearMotor` calls `construirObjeto` for the prepared equation.
   `separarRestriccion` extracts the interval; the object is explicit, with a
   `FuncionReal` oracle. Outside the written interval the wrapper returns `NaN`.
   Compilation uses `normalizarEntrada` followed by `insertarProductoImplicito`.
7. `crearProveedor` selects `ProveedorExplicito`, which calls
   `TrazadorExplicitoAdaptativo`. Scene objects add style and a geometry cache.
   Eligible single explicit curves also receive an expression-based ordinate reader.
8. `Camara` supplies a `Viewport`. `Escena.actualizar` asks for geometry;
   `Escena.pintar` draws the cached branches, overlay and readouts. Written ranges
   supply the reset view and take precedence over automatic framing.

Use the [algebra](../modules/algebra.md), [engine](../modules/engine.md) and
[host](../modules/host.md) guides for the contracts at each step.

## What changes for the other blocks

| Block | Mathematics passed to the canvas | Panel/analysis path |
|---|---|---|
| `_system` | One scene object per written equation; `±` branches of an equation share identity and color | Solution panel calls `resolverBloque` on equations. With more than two equations it lists pairwise crossings, not a common solution of all equations |
| `_derivate` | Derivative of the first extracted function in `x` | Substitute parameters, extract and classify the original function, then differentiate. The operator is written at once; the typeset derivative arrives from the `derivada-panel` CAS-host job, and the result and combined views are disabled until it does |
| `_integral` | Integrand, with separately evaluated shading limits | Substitute parameters before `extraerIntegral`; compute signed area and attempt a primitive. Declarations after the differential remain declarations |
| `_limit`, `_sum`, `_taylor` | Curves plus marks (points, stems, asymptotes) prepared by `describirCalculo` | The same `Calculo` supplies operator, result and information lines |
| `_graph3d` | Meshes, lines and points built by `src/espacio/` in the 3D worker (`src/host/espacio/`); no 2D scene, camera or tracer | `info/espacio.ts` and the steps sheet, both from the `espacio-panel` CAS-host job (`src/espacio/examen/`) |
| `_geo` | Labeled plane figure built by `src/geometria/`; shares the camera, but no curve scene or tracer | `info/geo.ts` over the same `Figura` |
| `_complex` | Arrows, roots and guides built by `src/complejos/`; shares the camera, but no curve scene or tracer | `info/complejo.ts` over the same `BloqueComplejo` |
| `_matrix` | Transformed grid, vectors and lines built by `src/matrices/`, or a DOM board with the steps; shares the camera, but no curve scene or tracer | `info/matriz.ts` over the same `BloqueMatrices` |
| `_sequence` | Terms, partial sums, limit band and cobweb diagram built by `src/sucesiones/`, or the same DOM board with the steps; shares the camera, but no curve scene or tracer | `info/sucesion.ts` over the same `BloqueSucesiones` |
| `_algebra` | Rows of typeset results; the graph of a row is a whole `_graph` or `_system` block over a text in memory (`host/ui/bloqueEnMemoria.ts`) | `cuaderno-panel` CAS-host job, one per row, over `src/cuaderno/` and `src/expresiones/` |
| `_ode` | Slope field, solution curves, phase plane and method points built by `src/diferenciales/escena.ts`, or the DOM board with the steps; shares the camera, but no curve scene or tracer | `info/edo.ts` over the result of the `edo` CAS-host job (`src/diferenciales/hallar.ts`) |
| `_algorithm` | Rows, a virtualized sheet, a step player and SVG charts (`host/blocks/algoritmo.ts`); no scene | `algoritmo` CAS-host job over `src/algoritmo/` |
| `_tensor` | Rows of typeset components (`host/blocks/tensor.ts`); no scene | `tensor` CAS-host job over `src/tensores/` |
| `_trig` | Analytically drawn unit circle and angle segments, with typeset labels over it | `parsearBloqueTrig`, angle model, exact-value table and `panelTrig`; no curve scene, provider or tracer |
| `_vector` | Analytically drawn arrows and points | `parsearBloqueVector`, cards and pure deductions; shares camera/overlay, but no curve scene or tracer. Field declarations are typeset |

Parameters are supported in every curve block. Mathematical interval
restrictions are supported in `_graph` and `_system`; view headers (limits, axis unit,
lock) are supported in every curve block. A trailing `[dashed, thick, red]` list on an
equation line is a line style: `separarEstilosLinea` removes it after parameter separation
and the scene receives it per equation. See the [user examples](../../README.md#usage) for input syntax.

### Which symbolic implementation runs

Most operations enter through [CAS/api-legado](../../src/CAS/api-legado.ts) and
execute the current `algebra/`, `solver/` and `math/` implementations. The facade
is an import boundary, not evidence of replacement by the new CAS.

For admitted small total rational polynomials, `solver/derivar.ts` calls
`derivarPolinomioTexto` through [CAS/api](../../src/CAS/api.ts). It reads exact
text with the `lmath` profile and independently verifies the derivative before
publishing it. Its states are `verificada`, `no-soportado` and `conservada`:
only `no-soportado` permits the compatibility path. Exhausted admitted work
retains the formal operator. Vector rational-constant helpers also use `CAS/api`.

General transformation search, replacement-reader activation and worker execution
remain separate, opt-in capabilities. See
[symbolic transformations](symbolic-transformations.md).

## Updates, drawing and cleanup

| Event | Work | State preserved |
|---|---|---|
| Cursor movement | Schedule repaint of cached geometry | Scene and camera |
| Pan/zoom/rail movement | Coalesced interactive geometry pass; final pass after 150 ms of inactivity | Written source and current parameters |
| Parameter change | Coalesce events, substitute current values, reclassify and replace scene; refresh calculus/panels | Camera; automatic framing is not repeated |
| Theme change | Repaint with current palette | Mathematics and camera |
| Setting/language change | Dispose and remount visible blocks through `registrarRecarga` | Written source; temporary navigation/parameter/angle state resets |
| Note replacement/closure | Unload the registered `MarkdownRenderChild` | No callbacks should install stale UI afterward |

The host registers listeners, observers, timers and animation cleanup on the
render child added through `ctx.addChild`. Formula rendering is asynchronous:
ownership/version guards in `scrollerLatex` prevent old renders from replacing
new cards. The optional symbolic worker is not the current Obsidian lifecycle.

## Follow the first incorrect result

| Symptom | Inspect first |
|---|---|
| Declaration becomes a curve | Parameter separation before equation splitting |
| Correct expression but wrong normalized value | Notation, implicit products, evaluator result **type**, and real-domain conventions |
| Correct oracle but missing geometry | Provider selection, discovery, tracing budgets and viewport |
| Correct geometry but wrong canvas | World/screen mapping, renderer, overlay and palette |
| Solution list changes with zoom | Equation-based `math/resolverSistema` versus geometry-based plane markers |
| Stale slider formula | Current-value accessors, coalescing and asynchronous panel ownership |
| Note closure leaves animation/listeners | Render-child cleanup and scheduled callbacks |

The [CLI tracer](debugging.md) reproduces mathematical transformations, not the
host's header/parameter preparation. Validate those host steps separately and
record real Obsidian checks for visual changes.
