# Graph engine

[Documentation index](../README.md) · [Host](host.md) · [Exact math](math.md)

## Flow and ownership

```mermaid
flowchart LR
    Input[Prepared block source] --> Objects[Mathematical objects]
    Objects --> Composition[Provider selection]
    Composition --> Provider[Geometry provider]
    Oracles[Numerical oracles] --> Provider
    Viewport[Viewport and tolerance] --> Provider
    Provider --> Geometry[Branches and geometry]
    Geometry --> Scene[Scene and renderer]
```

This is a dependency sketch. Discovery is internal to providers that need it;
explicit functions do not pass through mandatory implicit-curve discovery.

| Area | Role |
|---|---|
| [contracts/](../../src/engine/contracts/) | Objects, numerical oracles, geometry, providers, viewport and tolerance |
| [parsing/](../../src/engine/parsing/) | Equations, parameters, restrictions and construction of graph objects |
| [fields/](../../src/engine/fields/) | Adapt compiled expressions to numerical oracles |
| [app/composicion.ts](../../src/engine/app/composicion.ts) | Select providers and construct scenes |
| [providers/](../../src/engine/providers/) | Produce geometry for each supported object family |
| [tracing/](../../src/engine/tracing/) | Explicit, parametric, continuation and raster tracing algorithms |
| [discovery/](../../src/engine/discovery/) | Find seeds for providers that need them |
| [analysis/](../../src/engine/analysis/) | Geometry-related measurements and notable points |
| [scene/](../../src/engine/scene/) | Object orchestration, viewport helpers and auto-framing |
| [interaction/](../../src/engine/interaction/) | Camera and navigation |
| [rendering/](../../src/engine/rendering/) | Canvas rendering, crosshair, overlay and palette |

## Central contracts

| Contract | What crosses the boundary |
|---|---|
| [ObjetoMatematico](../../src/engine/contracts/modelo.ts) | Tagged graph object, source/variables and numerical oracles; no pixel style |
| [Oracles](../../src/engine/contracts/oraculos.ts) | `eval` interfaces; non-finite samples indicate absent real points |
| [Geometria / Rama](../../src/engine/contracts/geometria.ts) | World-space branches, markers, asymptotes and singularities |
| [Viewport / Tolerancia](../../src/engine/contracts/viewport.ts) | Visible world ranges, CSS dimensions/DPR and requested pass/quality |
| [ProveedorGeometria](../../src/engine/contracts/proveedor.ts) | `objetoId` and `geometria(viewport, tolerancia)` |

The tagged types `relacion` and `sistema` are forward-looking model surface;
the current object parser does not emit region objects or a composite system
object. `_system` constructs independent scene objects. Inequalities use their own
path: [desigualdad.ts](../../src/engine/parsing/desigualdad.ts) reads them,
[desigualdadPlana.ts](../../src/engine/analysis/desigualdadPlana.ts) turns them into
fields and boundaries, [region.ts](../../src/engine/scene/region.ts) fills the area and
[OverlayRecta.ts](../../src/engine/rendering/overlay/OverlayRecta.ts) draws the number line.

`engine/analysis` mixes geometry readers with selected symbolic planning helpers:
`potenciaNula` and `cerosTrigAfines` parse expressions; `analisisDerivada` delegates
to the existing numerical solver analysis. Tracing and discovery consume oracles
and do not import mathjs. Browser interaction/rendering still owns Canvas/DOM.

The following file map complements the algorithm descriptions in the technical
reference. Provider selection stays in `app/composicion.ts`; these implementations
are not interchangeable merely because they implement the same interface.

| Implementation | Responsibility |
|---|---|
| [contracts/descubrimiento.ts](../../src/engine/contracts/descubrimiento.ts) | Discovery/seed contracts |
| [contracts/estilo.ts](../../src/engine/contracts/estilo.ts) | Graphical style contracts |
| [contracts/trazado.ts](../../src/engine/contracts/trazado.ts) | Tracing contracts |
| [fields/campoEscalarMathjs.ts](../../src/engine/fields/campoEscalarMathjs.ts) | Adapt two-variable evaluation to a scalar-field oracle |
| [fields/parametrizacionMathjs.ts](../../src/engine/fields/parametrizacionMathjs.ts) | Adapt component functions to a parametric oracle |
| [providers/ProveedorConCache.ts](../../src/engine/providers/ProveedorConCache.ts) | Cache geometry through the provider contract |
| [providers/ProveedorExplicito.ts](../../src/engine/providers/ProveedorExplicito.ts) | Explicit-function geometry |
| [providers/ProveedorImplicito.ts](../../src/engine/providers/ProveedorImplicito.ts) | Implicit geometry through discovery and continuation |
| [providers/ProveedorImplicitoRasterizado.ts](../../src/engine/providers/ProveedorImplicitoRasterizado.ts) | Pixel-scale marching squares for dense unresolved implicit fields, with continuation fallback |
| [providers/ProveedorImplicitoPeriodico.ts](../../src/engine/providers/ProveedorImplicitoPeriodico.ts) | Periodic implicit-curve provider |
| [providers/ProveedorCerosTrigAfines.ts](../../src/engine/providers/ProveedorCerosTrigAfines.ts) | Complete clipped lines for recognized repeated trigonometric zeros |
| [providers/ProveedorImplicitoSeparable.ts](../../src/engine/providers/ProveedorImplicitoSeparable.ts) | Supported separable implicit equations |
| [providers/ProveedorImplicitoTeselado.ts](../../src/engine/providers/ProveedorImplicitoTeselado.ts) | Reuse a periodic cell across the viewport |
| [providers/ProveedorParametrico.ts](../../src/engine/providers/ProveedorParametrico.ts) | Parametric-curve geometry |
| [providers/ProveedorSinPuntosEje.ts](../../src/engine/providers/ProveedorSinPuntosEje.ts) | Suppress axis-point annotations through a provider wrapper |
| [providers/ProveedorUnion.ts](../../src/engine/providers/ProveedorUnion.ts) | Combine provider results for multiple branches |
| [tracing/continuation/TrazadorContinuacion.ts](../../src/engine/tracing/continuation/TrazadorContinuacion.ts) | Follow implicit branches from discovered seeds |
| [tracing/explicit/TrazadorExplicitoAdaptativo.ts](../../src/engine/tracing/explicit/TrazadorExplicitoAdaptativo.ts) | Adaptive explicit-function tracing |
| [tracing/explicit/envolventeAltaFrecuencia.ts](../../src/engine/tracing/explicit/envolventeAltaFrecuencia.ts) | Represent unresolved high-frequency behavior at viewport scale |
| [tracing/parametric/TrazadorParametricoAdaptativo.ts](../../src/engine/tracing/parametric/TrazadorParametricoAdaptativo.ts) | Adaptive tracing over the parameter interval |
| [analysis/analisisIntegral.ts](../../src/engine/analysis/analisisIntegral.ts) | Integral panel analysis, with absent optional results when no conclusion is supported |
| [analysis/analisisParametrico.ts](../../src/engine/analysis/analisisParametrico.ts) | Parametric measurements, closure, symmetries and supported family recognition |
| [analysis/analisisPolar.ts](../../src/engine/analysis/analisisPolar.ts) | Radial range, pole crossings, symmetries and supported polar patterns |
| [analysis/factoresImplicita.ts](../../src/engine/analysis/factoresImplicita.ts) | Split an implicit equation into factors with their own providers |
| [analysis/raicesEnVista.ts](../../src/engine/analysis/raicesEnVista.ts) | Numerical roots in the visible range, including close pairs and domain edges |
| [analysis/ramasRepetidas.ts](../../src/engine/analysis/ramasRepetidas.ts) | Join geometries without repeating a branch |
| [analysis/desigualdadPolar.ts](../../src/engine/analysis/desigualdadPolar.ts) | Polar inequalities as signed fields with their boundaries |
| [analysis/periodicidadCampo.ts](../../src/engine/analysis/periodicidadCampo.ts) | Validate candidate periods using enough finite field comparisons |
| [analysis/cerosTrigAfines.ts](../../src/engine/analysis/cerosTrigAfines.ts) | Structural recognition of affine rational sine/cosine phases at ±1 |
| [rendering/Crosshair.ts](../../src/engine/rendering/Crosshair.ts) | Coordinate picking and readouts across curve types |

### Provider and oracle invariants

[ProveedorGeometria](../../src/engine/contracts/proveedor.ts) exposes `objetoId`
and `geometria(viewport, tolerancia)`. A provider produces the geometry for its
object at a requested region/resolution. Its result should be deterministic;
cache/budget choices must not create history-dependent missing branches.

[FuncionReal, CampoEscalar and Parametrizacion](../../src/engine/contracts/oraculos.ts)
let algorithms evaluate without importing Obsidian or interpreting notation.
The field adapters reject non-number evaluator results. Non-finite numerical
samples mean absent points, not vertices to connect across a domain gap.

Explicit adapters may supply bounded candidate abscissas from
[semillasGeometricas.ts](../../src/math/semillasGeometricas.ts). Polynomial domain
boundaries and stationary points of polynomial `exp` arguments help find details
hidden between samples, including Gaussian peaks lost to underflow. Each candidate
is evaluated with the original function and its written restrictions. Extraction
is checked against [a structural budget](../../src/math/limiteExtraccion.ts)
before polynomial expansion; these hints do not change evaluator semantics.

Recognized equations `(sin(u)∓1)^n=0` and `(cos(u)∓1)^n=0`, with total affine
rational phase `u` and bounded positive integer powers, use directly enumerated
lines. Each visible line is clipped to the viewport and written x/y restriction.
The original object remains available for numerical readouts. The specialized
provider handles at most 4096 visible lines and safe integer family indices;
larger families retain the previous provider's best-effort behavior.

[crearProveedor](../../src/engine/app/composicion.ts) chooses an implementation
based on the mathematical object. Providers have different internal algorithms
and may be wrapped for caching or combined for branches. Do not force them into
one sampling strategy merely to reduce the number of classes.

## View limits versus domain restrictions

[limitesVista.ts](../../src/engine/parsing/limitesVista.ts) parses
the arguments of `_graph(x1,x2:y1,y2)` and the legacy standalone
`dom: xmin,xmax:ymin,ymax` line. The header accepts endpoints in either order;
`dom:` retains increasing ranges. Both specify the initial/reset viewport. The header may
add an axis unit and `lock`/`free` separated by `;`, and is read for `_graph`, `_system`,
`_derivate` and `_integral`. Line styles (`[dashed, thick, red]` at the end of an equation
line) are parsed by [estiloLinea.ts](../../src/engine/parsing/estiloLinea.ts) and become the
`guiones`, `grosorPx` and `rol` of the curve's `Estilo`.
The host [cabeceraGraph.ts](../../src/host/cabeceraGraph.ts) reads the fence through
Obsidian's section context, including lists and callouts. Header-only edits in
Live Preview refresh the graph. Four finite numeric literals are required;
equal endpoints, duplicate declarations and invalid ranges produce structured
errors. Expressions such as `pi` are not accepted as view bounds.

The directive does not clip the mathematical function or lock navigation. A
restriction such as `{0 <= x <= 2}` follows the separate
[restriccionDominio.ts](../../src/engine/parsing/restriccionDominio.ts) path and
changes which points belong to the graph. Do not merge these meanings.

## Change verification

Axis presentation uses one setting, `unidadEjes` (`numbers` by default, `pi`, or `both`),
for both axes. [graduacionPi.ts](../../src/engine/rendering/overlay/graduacionPi.ts)
chooses one common world step and generates reduced fraction labels with bounded
iteration. The host passes the setting into `Overlay`; vectors use the same overlay.
In π and Both modes the camera keeps equal world-to-pixel scales, including when an explicit view is
present: it expands one range to include the written rectangle without distortion.
The numeric mode retains its existing behavior. Expressions and readout values
are unchanged.

**Both** chooses a single numerical or π step for both axes on each redraw.
`generarMarcasAmbos` in `Overlay.ts` compares the nearest candidates to the desired
world spacing, derived from the shorter viewport dimension and roughly 65 CSS
pixels per division (at least five divisions on the shorter axis). Numerical
candidates use `1, 2, 3, 5` times a power of ten. π candidates reuse the fixed π
mode's fractions and coarse scales. The smaller absolute distance to the desired
spacing wins; ties within relative `1e-12` favor numbers.

Thus a desired step of 3 selects 3, and a desired step of π selects π. Tick
coordinates move to the chosen grid; a tick at 3 is never merely relabelled π.
The camera's position relative to the origin does not normally select the unit:
panning retains the same family, while zoom and resizing can change it. At extreme
coordinate magnitudes a floating-point representability floor increases spacing
to keep distinct tick positions. Generation is bounded, and labels are checked
for horizontal overlap. Fixed Numbers and π keep their previous graduation rules.

[ejes-pi.test.ts](../../tests/modules/ejes-pi.test.ts) checks shared spacing and
square cells across aspect ratios, zoom levels and pixel densities, as well as
scene/vector wiring. Camera tests cover written bounds, resizing and reset.

Use [trazado](../../tests/modules/trazado.test.ts),
[implicitas](../../tests/modules/implicitas.test.ts),
[parametricas](../../tests/modules/parametricas.test.ts),
[escena](../../tests/modules/escena.test.ts), and the
[zoom suite](../../tests/zoom.test.ts). Camera changes also need gesture, range,
and crosshair tests. The historical sampler in `tests/referencia/` is a test
oracle and must stay out of the plugin bundle.

For performance changes compare [fingerprints and cost](../development/debugging.md)
as well as elapsed time. Budgets affect branch splitting and asymptotes, not only
the number of evaluations. See sections 6–10 of the
[technical reference](../TECHNICAL-REFERENCE.md) for the implementation details.
