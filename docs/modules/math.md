# Exact mathematics and numerical readings

[Documentation index](../README.md) · [Solver](solver.md) · [Graph engine](engine.md)

## Responsibility

`src/math/` answers questions about the mathematical object independently of the
viewport: exact rational operations, real polynomial roots, supported systems,
domain restrictions and values displayed by the crosshair.

| File or directory | Start here for |
|---|---|
| [racional.ts](../../src/math/racional.ts) | Exact rational construction and arithmetic; explicit conversion to number |
| [polinomio.ts](../../src/math/polinomio.ts) | Polynomial operations and real-root isolation |
| [singulares.ts](../../src/math/singulares.ts) | Isolated points, crossings and cusps of a polynomial curve |
| [resolverSistema.ts](../../src/math/resolverSistema.ts) | Supported equation systems and candidate verification |
| [dominio.ts](../../src/math/dominio.ts) | Restrictions, free variables, breakpoints and function equivalence |
| [semillasGeometricas.ts](../../src/math/semillasGeometricas.ts) | Bounded polynomial candidates for domain boundaries and exponential extrema |
| [limiteExtraccion.ts](../../src/math/limiteExtraccion.ts) | Structural budget checked before optional polynomial expansion |
| [simbolico/](../../src/math/simbolico/) | Exact symbolic values and root forms |
| [ordenada.ts](../../src/math/ordenada.ts) | Mathematical y-coordinate/readout |
| [ramas.ts](../../src/math/ramas.ts) | Equation branches |
| [notablesImplicita.ts](../../src/math/notablesImplicita.ts) | Notable points for supported implicit equations |
| [numerico.ts](../../src/math/numerico.ts) | Shared numerical limits and helpers |
| [polinomio2.ts](../../src/math/polinomio2.ts) | Bivariate substitutions, resultants and common-component checks |
| [extraer.ts](../../src/math/extraer.ts) | Read supported equations as polynomials through the production notation path |
| [extraerNodo.ts](../../src/math/extraerNodo.ts) | Extract rational polynomial expressions from existing nodes |
| [simbolico/constanteExacta.ts](../../src/math/simbolico/constanteExacta.ts) | Recognize supported exact constants and integer roots |
| [simbolico/polinomioExacto.ts](../../src/math/simbolico/polinomioExacto.ts) | Evaluate polynomials in the exact value representation |
| [simbolico/raicesSimbolicas.ts](../../src/math/simbolico/raicesSimbolicas.ts) | Recover supported symbolic root forms |
| [simbolico/valorExacto.ts](../../src/math/simbolico/valorExacto.ts) | Exact symbolic arithmetic and explicit numerical/LaTeX conversion |

## Contracts to preserve

Rational and exact symbolic values should stay exact until an explicit numerical
conversion is needed. Floating-point drawing coordinates do not replace an exact
answer in the solution panel. When exact solving cannot handle an input, preserve
the reported capability/status rather than relabeling a numerical estimate exact.

System candidates must be checked against the original equations and their
domains. Intersections of displayed polylines depend on zoom, sampling and what is
visible; they are not the full mathematical solution set.

For three or more equations, `resolverBloque` now intersects all conditions.
The existing two-equation pipeline supplies a finite candidate set, preferring
an exact pair; `verificarSistema.ts` consumes the own scalar evaluator for exact
coordinates and the existing real numerical compiler for residual estimates.
Small total polynomials reuse the own multivariate extractor and existing
quadratic-field arithmetic directly (degree <=2, <=16 terms, <=256-bit coordinate
fields), avoiding an unnecessary approximation of the same radical on both sides.
Extraction, exact arithmetic and any remaining certified scalar evaluation share
one 24-ms resource session; exhaustion cannot restart another evaluation route.
Exact singleton zero proves membership; an interval overlapping zero does not.
Unknown conditions withhold their candidates and retain partial status. A proved
empty pair settles incompatibility. Pairwise overlaps of different curves do not
establish a common component: without a finite seed this route stays unsupported,
apart from identical total affine sources checked by the existing certified
linear adapter. Repeated nonlinear curves and restrictions of a component to a
single point do not obtain an automatic positive-dimensional overlap claim.
Numerical searches remain heuristic;
the UI retains their interval even when no candidates survive. Strict endpoints
are excluded from mathematical solutions without changing the tracer's closing
pixel convention. Restriction endpoints otherwise retain the existing binary64
representation; arbitrary exact comparison with symbolic endpoints is not claimed.

Similarly, an explicit curve's crosshair should evaluate the expression at the
requested x instead of interpolating sampled vertices. Implicit and parametric
curves may need geometric picking to identify a branch; keep that distinction
when changing shared interaction code.

The current math layer still uses existing parser/mathjs machinery at selected
boundaries. It is not synonymous with the replacement symbolic representation in
`src/CAS/`, and moving it under a different directory would not remove those
dependencies.

## Regression evidence

[mate.test.ts](../../tests/modules/mate.test.ts) covers exact arithmetic and
systems; [dominio.test.ts](../../tests/modules/dominio.test.ts) covers domain
fidelity. [crosshair.test.ts](../../tests/modules/crosshair.test.ts) and
[carril-readout.test.ts](../../tests/modules/carril-readout.test.ts) protect the
boundary between geometry and displayed values.

[sistemas-conjuntos.test.ts](../../tests/modules/sistemas-conjuntos.test.ts)
protects conjunctions, domains, tiny rational contradictions, long written
decimals, sign alternatives, interruptions and seeded planted systems.
`tests/system-conjuntos.test.cjs` exercises the actual information consumer,
localized empty searches, emitted mathematics and live parameter refresh with
DOM doubles; it does not establish native Obsidian rendering.

Useful counterexamples include repeated polynomial roots, removed denominator
zeros, solutions outside the current viewport, and the same crosshair coordinate
at different zoom levels. See section 18 of the
[technical reference](../TECHNICAL-REFERENCE.md) for algorithms and historical
failures that explain these boundaries.

