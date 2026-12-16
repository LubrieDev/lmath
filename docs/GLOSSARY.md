# Contributor glossary

[Documentation index](README.md) · [Runtime flows](development/runtime-flows.md)

Code identifiers and comments use Spanish. This glossary maps the terms in the
guides to their meaning and canonical implementation.

| Term / identifier | Meaning | Contract or guide |
|---|---|---|
| Host / `MotorExperimental` | Active Obsidian adapter: mounts blocks, owns events and presentation | [Host](modules/host.md) |
| CAS | Computer algebra system; LMath currently has production compatibility operations and a replacement symbolic core | [CAS](modules/cas.md) |
| Facade / `api`, `api-legado` | Allowed entry to CAS operations; importing it does not specify which algorithm executes | [Import boundaries](SOURCE-MAP.md#import-boundaries) |
| AST / `MathNode`, `Nodo` | mathjs expression tree used by current algebra; `Nodo` is the shared local view | [Algebra](modules/algebra.md) |
| `Expresion` | Immutable replacement CAS expression tree; distinct from mathjs nodes and graph objects | [CAS core](../src/CAS/nucleo/expresion.ts) |
| `ObjetoMatematico` | Tagged graph object with source, variables and numerical oracles | [modelo.ts](../src/engine/contracts/modelo.ts) |
| Oracle / `FuncionReal`, `CampoEscalar`, `Parametrizacion` | Numerical interface for evaluating an expression without exposing its parser to a tracer | [oraculos.ts](../src/engine/contracts/oraculos.ts) |
| Provider / `ProveedorGeometria` | Produces geometry for one object at a viewport and tolerance | [proveedor.ts](../src/engine/contracts/proveedor.ts) |
| Discovery / `semilla` | Finds candidate points from which an implicit tracer can start | [Engine](modules/engine.md) |
| Tracer / `trazador` | Samples explicit/parametric curves or follows implicit curves to produce branches | [Engine](modules/engine.md) |
| `Rama` | Connected polyline in world coordinates; coordinates are interleaved in a `Float64Array` | [geometria.ts](../src/engine/contracts/geometria.ts) |
| `Rama.parametro` | Optional samples aligned with vertices; current per-x interaction needs x-monotone branches | [Technical reference](TECHNICAL-REFERENCE.md#8-geometry-production) |
| `Geometria` | Branches, singularities, notable points and asymptotes; no style or parser data | [geometria.ts](../src/engine/contracts/geometria.ts) |
| `Viewport` | Visible world ranges plus CSS size and pixel density | [viewport.ts](../src/engine/contracts/viewport.ts) |
| `Tolerancia` / `pasada` | Requested geometry quality; `interactiva` and `final` are progressive passes | [Runtime updates](development/runtime-flows.md#updates-drawing-and-cleanup) |
| `Escena` | Orchestrates providers and cached drawing; `actualizar` recomputes, `pintar` repaints | [Escena.ts](../src/engine/scene/Escena.ts) |
| `Camara` / `Navegacion` | View/cursor state and gesture/keyboard/rail control | [Interaction](modules/engine.md) |
| Rail / `carril` | Travel along eligible curve geometry by screen arc length | [Technical reference](TECHNICAL-REFERENCE.md#10-interaction) |
| Veil / `velo` | Localized overlay explaining invalid, undefined or unsupported block input | [Classification](../src/host/analysis/clasificacion.ts) |
| Notable points / `puntosNotables` | Roots, intercepts, extrema and crossings; distinguish visual markers from equation-based answers | [Math](modules/math.md) |
| View limits / `limitesVista`, `dom:` | Initial/reset camera bounds; they do not restrict mathematical membership | [Engine](modules/engine.md#view-limits-versus-domain-restrictions) |
| Domain restriction / `restriccionDominio` | Written interval appended to an equation; a separate path from camera limits | [Engine](modules/engine.md#view-limits-versus-domain-restrictions) |
| `pm`, `mp` | Internal sentinels for correlated plus/minus branches | [Technical reference](TECHNICAL-REFERENCE.md#4-structural-extraction-and-classification) |
| `dom` | Internal expression with a domain guard; not the camera's `dom:` directive | [Solver](modules/solver.md) |
| `fam` | Internal representation of a periodic solution family with integer parameter | [Solver](modules/solver.md) |
| `completo`, `parcial`, `aproximado` | Capability/result status. Partial is not empty; numerical is not exact | [Solver](modules/solver.md#read-the-result-contract), [Math](modules/math.md) |
| Provenance / `procedencia` | Where a number or expression came from: exact text, evaluation, measurement or interpolation | [Symbolic input](development/symbolic-transformations.md#input-profiles-and-numeric-provenance) |
| Certificate / `verificarTrayectoria` | Independently checked symbolic evidence under the consumer's context and domain assumptions | [Transformations](development/symbolic-transformations.md) |
| Golden output / `dorado`, `oro` | Reviewed expected serialization in the corpus; regeneration changes expectations | [Testing](development/testing.md#golden-outputs-and-compatibility) |
| `UNSOUND`, `vacuo` | Solver-fuzzer columns: invalid complete answer; no usable comparison points | [Testing](development/testing.md#read-the-fuzzer-correctly) |
| E00–E19 | Historical symbolic development increments; their completion does not imply general runtime activation | [Transformations](development/symbolic-transformations.md) |

An exact algebraic result, a floating numerical reading, an interpolated value and
`Rama.calidad` describe different guarantees. Neither a passing sampled comparison
nor a geometry quality tag establishes a symbolic proof.
