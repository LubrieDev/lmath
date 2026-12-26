# Vector notation and geometry

[Documentation index](../README.md) · [Host](host.md)

## Responsibility and flow

`_vector` reads one expression per line and classifies it by its notation. It can
present an expression even when it has no numerical geometry to draw.

| File | Responsibility |
|---|---|
| [bloqueVector.ts](../../src/vector/bloqueVector.ts) | Classify names, split pairs and evaluate components |
| [nombresVector.ts](../../src/vector/nombresVector.ts) | Shared declaration/reference name grammar |
| [parVector.ts](../../src/vector/parVector.ts) | Existing pair grouping shared with typed vector calls |
| [aritmeticaVector.ts](../../src/vector/aritmeticaVector.ts) | Existing rational dot product shared with bounded operations |
| [operacionesVector.ts](../../src/vector/operacionesVector.ts) | Resolve explicit typed linear combinations using own scalar services |
| [latexVector.ts](../../src/vector/latexVector.ts) | Format vector/point/field notation |
| [analisisVector.ts](../../src/vector/analisisVector.ts) | Pure mathematical deductions for information panels |
| [renderVector.ts](../../src/vector/renderVector.ts) | Draw points/vectors and coordinate interaction |
| [campo.ts](../../src/vector/campo.ts) | Read a two-variable field and compile it |
| [estudioCampo.ts](../../src/vector/estudioCampo.ts) | Divergence, curl, potential and zeros, with their steps; runs in the CAS worker |
| [renderCampo.ts](../../src/vector/renderCampo.ts) | Draw the arrow grid, flow lines and zeros |
| [host/info/campo.ts](../../src/host/info/campo.ts) | Panel sections and steps of a field |
| [host/blocks/vector.ts](../../src/host/blocks/vector.ts) | Obsidian assembly and presentation |
| [host/ui/panelVector.ts](../../src/host/ui/panelVector.ts) | Select formula cards using the shared LMath menu, styles and scroller |

## Input contract

````markdown
```_vector
A = (1, 2)
B = (4, 3)
v = (3, 1)
AB
u = (1/3, 2)
w = 2u-v
u+v
```
````

Uppercase names identify points; lowercase names identify vectors. A named function
such as `F(x,y) = (-y,x)` is a field. A reference such as `AB` can identify the displacement
between two declared points.

Pair splitting must respect nested function arguments and grouping. Components
use shared constant evaluation and algebraic simplification for their cards. Preserve the written component and its numerical
interpretation separately; an unevaluable pair must not become an arbitrary point.

## Formula selection and proportions

The panel initially shows the first written entry in one card. Its primary button
uses that entry's actual mathematical identity, for example `\vec{v}` for
`v=(-3,2)`. A hamburger menu lists the remaining entries in source order; selecting
one replaces the visible card. A single entry has no empty menu. Points, fields,
displacements and unnamed combinations retain their own notation. Duplicate lines
remain independently accessible.

The block uses the same **261 px** column height and card sizing as the other
blocks. The number of written entries no longer makes it taller. Exactly two
entries offer the shared two-card view when wide; narrow layouts hide that option
and return an active two-card view to the first entry. Widening does not restore it
automatically. Three or more entries always use individual selection. Long lists
scroll inside the existing dropdown, and large formulas keep the common scroller.
No formula/font downscaling or new palette is introduced.

Selection changes the displayed formula only. All drawable vectors/points,
colors, information-panel deductions and camera framing remain available. This
is not yet the proposed V3 selection of a pair for geometric comparisons. The
narrow formula-toggle chip also accepts the actual entry glyph; its default
remains `f(x)` for existing curve consumers.

## Rendering and analysis boundaries

The module has its own drawing of arrows and points while reusing camera/overlay
infrastructure. It does not send its declarations to the general curve solver.
The initial view frames the written geometry. Pan, wheel/button zoom and keyboard
navigation change the camera; home restores that initial view. Touch uses drag
and pinch. Navigation does not change the written coordinates.
Pure geometry deductions belong in `analisisVector.ts`; the host turns those
results into localized text and LaTeX. Written rational components retain their exact
values alongside the numerical drawing coordinates. Modules, distances, scalar
products, determinants, areas and midpoints use that provenance: `(0.5,1.3)` has
module `√194/10`. Irrational components without a rational representation remain
numerical in these deductions; their written cards retain the original expression.

## Explicit linear combinations (V1)

Named and unnamed sums, differences and rational scalar multiples of declared
vectors produce a card and, when both components have a finite projection, an
arrow from the origin. For example, `u=(1,2)`, `v=(3,4)`, `w=2u-v` gives
`w=(-1,0)`. Labels and colors retain their line identity. References can precede
their declarations, and computed vectors can be referenced by subsequent queries.
Parentheses and exact rational coefficients such as `1/3`, `0.125` or `2^3`
use the existing scalar reader. Products are displayed conventionally as
`2\vec{u}`, without an unnecessary multiplication dot.

The typed consumer reuses `CAS/api.ts`: own scalar parser/AST, rational constant
evaluation, constructors, identity/domain verifier, text/LaTeX writers and finite
numerical compiler. It introduces vector references/sums/scales, not another
scalar arithmetic engine. Rational components are folded before binary64
projection; exact long decimals and integer cancellation survive that projection.
An approximate zero does not prove an exact zero. Nonzero rational underflow
and unproved nonrational zero projections do not become zero arrows. Existing
exact identity/domain checks can admit proven cancellations. Symbolic or
unprojectable components retain their own expressions without invented geometry.
Original component domains remain relevant even in `0u`.

Names follow the shared existing grammar: letters/digits, an optional subscript
and primes. A written `\vec{A}` can explicitly declare a vector. Points and fields
cannot be used as vectors. A complete declared name is resolved as one reference;
`uv` is not split into two vector factors. Ambiguous names and cyclic dependencies
are rejected for the requested operation; preexisting direct declarations retain
their cards. Existing `AB` displacement resolution has priority and is unchanged.

V1 does not accept irrational/free-parameter coefficients, vector products,
vector division or powers. Irrational components supported by the own scalar
profile can be retained and projected, but general exact algebraic geometry
deductions remain V4. Syntax outside that profile is not silently reinterpreted.
Unresolved requests remain free written lines; programmatic `incidencias` explain
rejection, cancellation or resource exhaustion without adding overlay messages.

The new resolver has one shared session capped at **24 ms**, 128 processed lines,
2048 source characters per query, 32 reference levels, 512 component nodes,
24000 operations/cells and at most 4096 bits. Parent/caller budgets can only
reduce these caps. This bounds preparation of the new operation route; it is not
a latency guarantee for the whole block, historical pair evaluation, LaTeX
rendering or camera interaction. There is no exact algebra per drawing sample.

The resolver emits no executable MathJS/Obsidian dependency. Historical pair
evaluation, free-line presentation and the rest of `_vector` still use legacy
compatibility services. V1 does not establish whole-block MathJS independence.

A block containing only unsupported geometry can still have meaningful notation.
Keep its explanation and readable cards rather than treating lack of drawable
vectors as a parser crash.

## Vector fields

A field of two variables is treated as the system `x' = P, y' = Q`, so its flow lines and zeros come from
[src/diferenciales](../../src/diferenciales/). `dibujoDeBloque` still ignores fields: they are read by `camposDeBloque`
and painted under the arrows and points.

A potential is only reported when the curl is proved to be zero, both integrals are found and the result follows the
field along random segments. This rejects a primitive that jumps where the field is continuous. A closed loop with
non-zero circulation means that the domain has a hole, as in `(-y, x)/(x^2+y^2)`.

Tapping the plane adds a point to a copy of the block. Nothing is written to the note until the check button is pressed.

## Rational projections and decomposition (V2a)

````markdown
```_vector
u=(3,4)
v=(1,1)
p=proj(u,v)
q=perp(u,v)
s=p+q
```
````

`proj(u,v)` projects **u onto v**: `p=(7/2,7/2)`. `perp(u,v)` is the
orthogonal remainder `u-proj(u,v)`, here `q=(-1/2,1/2)`; it does not rotate
u by a quarter turn. Thus `s=(3,4)`, and q is perpendicular to v. Cards and
labels display conventional projection notation; the remainder uses projection
onto the orthogonal complement. All requested drawable results use the existing
arrows, colors and formula selector, without changing the block's dimensions.

Each call must occupy the whole query/right-hand side. Arguments may be existing
linear combinations or nested whole calls. For mixed arithmetic, assign the
projection a name first: `p=proj(u,v)` followed by `w=u+p`. Inline
`proj(u,v)+u` is outside this admission. `\operatorname{proj}(u,v)` and
`\operatorname{perp}(u,v)` are supported aliases, including existing vec/left/right
notation. General subscript projection TeX is currently presentation, not an
input spelling promised by this provider. Forward references and ambiguity/cycle
rules are unchanged; points and fields are not coerced into vectors.

Both vectors need **verified rational components**; exact constant proofs may
admit more than rational literal syntax. Irrational, complex, symbolic or
calculated approximate components are not approximated to force admission.
A zero source is valid. A zero receiver makes both operations undefined and
records `fuera-de-dominio` while retaining the original request. Undefined input
components are not erased. Dot products, norms and division are exact before any
binary64 conversion; numerical underflow or overflow does not decide zero.
Results outside representable drawing coordinates retain exact components and
have no invented arrow.

This extends the same bounded V1 session, without resetting time, operations or
caller cancellation. The **24-ms** cap and structural/arithmetic ceilings are
unchanged; the usual parent bit limit may be stricter than the child maximum.
Large intermediates may exhaust resources even when the final fraction is small.
The pair splitter and rational dot-product formula were extracted from existing
code and reused, not replaced with parallel parsers/arithmetic. Algebraic component
projections and geometric pair selection remain pending.

## Rational coordinates in an ordered basis (V2b)

````_vector
u=(8,13)
v=(1,2)
w=(3,5)
c=coords(u,(v,w))
````

The ordered basis is `(v,w)`: its vectors are the **columns** of the system.
Here `c=(-1,3)` because `u=-v+3w`. The card shows
`c=[u]_(v,w)` with vector arrows on u/v/w and the coefficients in a column.
Reversing the basis gives `(3,-1)`. The coordinate name c has no vector arrow:
these coefficients belong to the stated basis, not the displayed Cartesian plane.
They are selectable in the existing formula menu and add no drawing arrow or
height. Using c in a vector sum, projection or another basis is rejected; no
implicit change of frame is performed.

`coords(u,(v,w))` must occupy the whole query/RHS. It also supports
`\operatorname{coords}` and existing vec/left/right spellings. Each vector
argument may use admitted linear combinations or nested proj/perp calls.
Named queries follow the existing lowercase-vector declaration convention;
an uppercase bare name still denotes a point. General bracket/subscript notation
is output, not a promise of input admission.

The provider requires **proven rational components** for all three vectors and
reuses `resolverLinealExacto` and `verificarLinealExacto` through `CAS/api.ts`.
It verifies the existing certificate before accepting a rank-two unique solution.
No floating determinant/tolerance or parallel inversion algorithm is introduced.
Dependent bases record `base-dependiente` and retain the request, whether the
source is zero, lies in the span (nonunique), or lies outside it (incompatible).
The core solver still distinguishes those cases; this consumer does not present
a particular family member as unique coordinates. An altered witness records
`verificacion-fallida`. Unsupported, undefined, ambiguous or cyclic input,
cancellation and exhausted resources also retain the original query without
overlay messages. A cancellation/budget failure during verification retains its
resource status rather than becoming a mathematical rejection.

The same shared **24-ms** session and V1 ceilings cover parsing, rational
arithmetic, solving, verification and presentation admission. Binary64 never
decides independence or exactness; exact coefficients remain available even if
their numerical projection underflows. Irrational/complex/free-parameter or
approximate components remain outside this rational provider, although the CAS
already has broader linear and algebraic facilities. This is the rational V2
fragment, not universal change of basis or a replacement for those facilities.

## Verification

[vector.test.ts](../../tests/modules/vector.test.ts) checks classification, pair
splitting, formatting and deductions.
[vector-operaciones.test.ts](../../tests/modules/vector-operaciones.test.ts)
checks real block/card/arrow consumers, domains, typing, exactness, references,
resource outcomes and 64 seeded combinations against independent BigInt cross
products (seed 20261021). The isolated
[independence checks](../../tests/vector-operaciones-independencia.test.cjs)
inspect emitted modules and block external runtime imports. Controlled-clock
semantic tests do not measure wall-clock performance.
[vector-proyecciones.test.ts](../../tests/modules/vector-proyecciones.test.ts)
adds exact fixtures, source/text/LaTeX checks, domain and resource cases, plus
64 seeded rational decompositions against the existing independent BigInt model.
Reconstruction, perpendicularity, parallelism, idempotence and receiver-scale
invariance are checked exactly. Isolation tests execute the new calls with
external imports blocked. Controlled clocks are separate from the stage's
sequential real-clock measurements.
[vector-bases.test.ts](../../tests/modules/vector-bases.test.ts) covers ordered
bases, reversal, forward references, exact degeneracy, long decimal/large integer
coefficients, near parallelism, non-Cartesian coordinates and 64 independently
planted rational cases (seed 20261022), with exact reconstruction and swapped
bases. [vector-bases-independencia.test.cjs](../../tests/vector-bases-independencia.test.cjs),
registered by the isolation suite, alters generated witnesses only in RAM while
retaining the real verifier. It checks changed coefficients, reduced rows,
pivots, provider exceptions and cancellation/budget exhaustion after solving.
[vector-panel.test.cjs](../../tests/vector-panel.test.cjs), registered by the
maintained scroller suite, checks real menu/scroller behavior with controlled
DOM/Obsidian doubles: one/two/many entries, selection, narrow transitions,
keyboard, long menus, async replacement and unload. Its host smoke test stops at
the unavailable canvas; it does not validate pixel layout, MathJax rendering or
real camera interaction. Manually inspect labels, pan/zoom, framing,
empty-plane explanations and information panels after rendering changes.

Section 14 of the [technical reference](../TECHNICAL-REFERENCE.md) describes the
complete notation and analysis rules.

