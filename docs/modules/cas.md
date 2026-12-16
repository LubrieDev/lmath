# CAS: facades and transition

[Documentation index](../README.md) · [Algebra](algebra.md) · [Source map](../SOURCE-MAP.md)

## Current versus replacement implementations

[api-legado.ts](../../src/CAS/api-legado.ts) exposes the mathjs-based production
operations implemented in `algebra/`, `solver/` and `math/`.
[api.ts](../../src/CAS/api.ts) exposes the new symbolic core.

`encerrarEnIntervaloComplejo` binds one variable to a finite rational rectangle
under explicit complex/principal/maximum-norm semantics. `evaluarIntegralRaices`
keeps a real rational integral's ordinary convergence contract and composes
complete polynomial root disks with checked real/complex ranges and endpoint
phases. `evaluarValorIntegralRaicesTexto` rechecks an existing exact value against
its original bounded text before numerical reuse. The real integral host worker
displays a directed interval with membership notation and keeps numerical
projection failures separate from the exact result. Working precision and final
value precision remain distinct; a zero-containing interval is not equality.

The replacement reader and structural normalizer are built and tested, but they
do not replace the general parser and formatter used by production notes. The
bounded polynomial derivative consumer uses the exact reader and certified writer.
The existing simplification panel now also admits small total Q polynomials in
x,y,z,t through [polinomioTexto.ts](../../src/CAS/consumidores/polinomioTexto.ts).
It verifies expansion and the formatted text exactly before adoption. Large
coefficients reach the LaTeX panel through the exact writer. The bounded
[elementary adapter](../../src/CAS/consumidores/elementalTexto.ts) now admits
domain-valid elementary identities through contextual search and verifies the
entire trajectory and formatted text before adoption. Its shared deadline is
24 ms; interruption preserves the original. Nine new theorem families include
weighted trigonometric/hyperbolic pairs, parity, absolute values, logarithms,
conditioned compositions and notable values. Eighteen reciprocal inverse
descriptions declare principal real ranges; contextual composition checks retain
open pi endpoints and gaps. Global pairs such as `atanh(tanh(x))` also enter the
bounded production adapter. Constant-sign inference now also uses source-bound
certified enclosures for all six registered circular inverses and all nine
registered direct/inverse hyperbolics. Real branch and domain checks refine
uncertain intervals; mathematical expressions remain exact in the panel.
The catalogue supplies LaTeX
metadata for all 43 entries. Unsupported larger coefficients are preserved
instead of entering the double parser. The general reader and other
partial-domain operations retain their scoped existing paths.
Explicit expression operations use a checked worker and retain
original exclusions in conditioned AST; their presentation includes those guards.
Importing a
facade under `CAS/` does not imply that the new symbolic algorithm is active.
The normalizer is used in test infrastructure for semantic comparisons.

The native definite-integral panel now uses the plugin-owned
[host worker](../../src/host/cas/worker.ts), including its algebra, Barrow/value
presentation and area quadrature. The worker is embedded in `main.js` and
instantiated lazily from a Blob; it requires no extra release file or remote
code. This matches [Obsidian's three-file plugin installation](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin).
The [scheduler](../../src/host/cas/planificador.ts) limits active consumers to
32 and browser workers to two, with FIFO queuing and a two-second deadline
starting at admission. Source identity, response shape and finite numerical
projections are checked at the transport boundary. These checks do not replace
the mathematical producer/verifier. Rational values identify their exact
provider and verifier; historical nonrational presentation remains explicitly
compatibility output. Invalid input, cancellation and resource exhaustion do
not trigger a second synchronous calculation on the UI thread.

Live blocks own their substituted-source results through
[IntegralRemota](../../src/host/analysis/integralRemota.ts). Pending markers
prevent the plane, value panel and info panel from repeating the area calculation.
Parameter changes invalidate immediately, before debounce. Closing a block
cancels its own work; closing the last client terminates warm workers. Plugin
unload closes the pool and revokes the Blob URL. Other 2D operations still require native worker adoption;
mobile behavior and full heap-leak coverage remain unverified.

Selected `api.ts` helpers are already live: vector parsing uses `leerRacionalConstante`
and rational arithmetic through the public facade. That constant reader delegates
to the current mathjs/exact-constant implementation; it is not the replacement
notation reader. `npm run build:analyze` lists the CAS modules that survive bundling.

## Map

| Area | Responsibility |
|---|---|
| [nucleo/](../../src/CAS/nucleo/) | Expression representation, structural identity and core types |
| [puente/](../../src/CAS/puente/) | Conversion to/from the legacy representation and mathjs |
| [io/leer/](../../src/CAS/io/leer/) | Replacement tokenization and notation reader |
| [normal/](../../src/CAS/normal/) | Structural normalization |
| [transformar/](../../src/CAS/transformar/) | Bounded contextual search, including the production elementary adapter; admitted polynomial derivatives use exact providers, calculus verification and presentation |
| [consumidores/](../../src/CAS/consumidores/) | Bounded production admission and certified derivatives; unsupported input permits compatibility fallback, exhausted admitted work preserves the formal operator |
| [presentacion/](../../src/CAS/presentacion/) | Readable output checked against the certified expression and consumer context |
| [algebra/](../../src/CAS/algebra/) | Polynomial/algebraic operations of the replacement core |
| [resolver/](../../src/CAS/resolver/) | Core solving capabilities |
| [registro/](../../src/CAS/registro/) | Function catalog and metadata |
| [dominio/definicion.ts](../../src/CAS/dominio/definicion.ts) | Conservative definedness checks used before cancellation |
| [numeros/algebraico.ts](../../src/CAS/numeros/algebraico.ts) | Algebraic real numbers represented by a polynomial and isolating interval; refinement and approximation |
| [numeros/forma.ts](../../src/CAS/numeros/forma.ts) | Recover supported closed forms and rational powers from algebraic numbers |
| [puente/constantes.ts](../../src/CAS/puente/constantes.ts) | Read an exact rational constant through `leerRacionalConstante`; return `null` for unsupported input |

`nucleo/expresion.ts` owns immutable expression constructors; `numero.ts` separates
exact rational values from calculated floating values. `igualdad.ts` uses hashes
as a filter and structural equality as the decision; `orden.ts` supplies stable
ordering independently of hashes. `registro/catalogo.ts` supplies function
metadata described by `registro/ficha.ts`.

The replacement LaTeX reader is `CAS/io/leer/latex.ts`, with `lexico.ts` and
`notacion.ts` beside it. It is distinct from the production output formatter
`algebra/latex.ts`. The bridges preserve that distinction: `puente/lectura.ts`
adapts input and `puente/mathjs.ts` converts trees, including domain and periodic
family sentinels. `normal/canonica.ts` must preserve exclusions such as `0*u`
when `u` is undefined. `algebra/polinomica.ts` extracts supported polynomials;
`resolver/exactas.ts` connects polynomial roots to exact expression results.

## Invariants

1. Preserve exact numbers until approximation is explicitly requested.
2. Represent inability to answer with an explicit absence/status, not an invented result.
3. Pass expressions between symbolic stages instead of repeatedly serializing and parsing.
4. Use structural canonical form for algebra; keep display ordering separate.
5. Carry the conditions required by a rewrite.
6. Prefer general mathematical operations over equation-specific exceptions.
7. Use a hash to reject inequality quickly, then compare structure before accepting equality.

The full rationale is in section 19 of the
[technical reference](../TECHNICAL-REFERENCE.md).

The [symbolic transformation increment](../development/symbolic-transformations.md)
documents the executable candidate/verification/search API, its supported real
exact fragment, scoped power integration with symbolic primitive/value checks,
budgets, tests and remaining migration gates.

The first production consumer activates
certified differentiation for small total rational polynomials behind the existing
facade. The elementary adapter activates a separate bounded search fragment;
other operations and unrestricted search retain their separate gates.

## Import rules

The general expansion adds the newly admitted exact linear and parameter-dependent systems,
bounded irreducible rational factorization, rational integration, conditioned
general differentials, elementary limits/series, algebraic eigenspaces and
discrete operations.

General scalar derivatives, gradients, Jacobians, Hessians and first/second
implicit derivatives now have independent forward-mode verifiers and typed
checked executor jobs. The verifier does not call catalogue derivative or domain
rules. It checks original definedness, sufficient open regularity conditions,
candidate domain and exact algebraic identities separately. Bounded scalar 2D note differentiation now enters
`derivarElementalTexto` after polynomial admission declines. Its exact value and
original-domain proofs precede format proposals and guarded publication.

`verificarDominioDiferencialGeneral` separately proves original definedness from
supplied conditions, without assuming it. `presentarDiferencial` requires that
proof and the differential identity before writing exact scalar/matrix/implicit
formulas, variables, order, sufficient conditions and implicit F=0. Scalar and
condition text is checked by structural re-reading; numerical guard constructors
preserve each condition's own definedness. Registered functions with several
arguments share the exact LaTeX writer. This presentation API is available to
consumers. The scalar 2D adapter independently checks compatibility text and
LaTeX proposals, carries typed guards through successive derivatives and retains
negative odd-root branches. Wider matrix/implicit host adoption and actual
native mobile and wider desktop lifecycle checks remain pending. The isolated
Windows suite now covers the admitted scalar derivative, exact parameter
updates, remount/reload and observed resource cleanup.

The explicit complex numerical API is separate from real graph evaluation.
`encerrarExpresionCompleja` requires complex domain, principal branch and maximum
norm, and returns certified rational rectangles with declared final precision.
`presentarEvaluacionCompleja` rechecks the certificate before exact singleton or
directed interval output. Principal roots and powers preserve their complex
branch; this does not change signed real roots or add complex graph blocks.
Real `atan2(y,x)` now has checked quadrants and sign-consumer adoption, with an
undefined origin and +pi on the negative axis. Numeric compilers/evaluators and
the catalogue share those boundary semantics. See the
[precision contract and validation](../development/testing.md#explicit-complex-evaluation-regression).

The separate `encerrarEnIntervaloReal` request quantifies one variable over an
exact rational closed interval. `bitsTrabajo` bounds primitive rounding and does
not promise that f(I) has that width. `resolverRaicesReales` requires an explicit
real domain, variable, finite closed search interval and absolute/relative/mixed
root-location precision. Rational expressions use complete exact Sturm sets,
original exclusions and exact multiplicities. Admitted elementary expressions
also include complete sin/cos affine zero families and powers 1..32 with a
nonzero rational factor. Independently checked pi bounds, consecutive indices
and outside neighbours establish coverage and exact multiplicities, up to 256
roots. Original affine-domain holes are rejected by this route. General expressions
use independently verified derivatives and domain conditions, interval exclusion,
monotonicity and endpoint signs. Newton witnesses only contract an already proved
unique root; residual overlap alone never proves existence or multiplicity.
Unresolved cells remain typed as partial, and only complete results enter the
checked executor cache. `verificarRaicesReales` checks the whole closed partition,
source, final width and witnesses without generating a new search.

`presentarRaicesReales` independently checks the result before writing directed
six-decimal outer enclosures, explicit search scope and multiplicities. Its display
width is distinct from the kernel location precision. Zero intervals remain sets;
original holes use exact rational points or explicitly selected polynomial roots.
`resolverRaicesTexto` connects this path to the real notable-points popup through
the existing bounded host-worker scheduler. Generation, checking and presentation
share the unchanged default 200000-operation/250-ms budget. Root work is lazy on
opening the popup; parameter changes invalidate stale replies and unloading closes
the owned client. Unsupported or exhausted requests retain labelled sampled
estimates. This real request does not supply global transcendental or complex
root solving.

`resolverRaicesComplejas` separately admits an explicit complex domain, principal
branch, maximum norm and total Q polynomial of degree at most 16. It returns all
roots if successful, with exact multiplicities and certified rational disks.
The independent checker verifies square-free factor reconstruction, strict
Taylor/Rouché disk inequalities, pairwise separation and each factor's degree
count. It performs no seed generation, Newton iteration or factor generation.
Final absolute/relative/mixed width is independent of the working bits. Exact
linear roots remain rational points; directed decimal rectangles from
`presentarRaicesComplejas` retain enclosure status. Original holes, the zero
polynomial, other coefficient fields and general transcendental zeros are
outside this fragment. The checked typed worker transports the explicit request;
native complex UI and numerical implicit-root-sum consumers remain pending.

Code outside `CAS/` may enter through its two public facades, not internal files.
The CAS core may not depend on host UI, i18n, rendering or interaction. The
[boundary tests](../../tests/modules/frontera.test.ts) verify these directions
and selected legacy facade consumers.

`api-legado.ts` is a migration surface intended to shrink. New core functionality
belongs behind `api.ts`; do not extend the legacy facade merely because an
unrelated host helper needs a convenient import path. Existing exceptions and
shared parsing dependencies are described in the source map.

## Activating a replacement is a behavior change

Compare the production and replacement readers on the corpus and adversarial
inputs. [lector.test.ts](../../tests/modules/lector.test.ts) declares the
`x^(2/3)` divergence and also records old-reader defects. Fixing a defect is
desirable, but activation must account for how existing notes change.

Canonical output and readable output also differ. The replacement normalizer is
not a drop-in replacement for the current formatter just because both simplify
an expression. Review presentation and mathematical equivalence separately.

Descending exact exponent ordering is shared through
`indicesExponentesDescendentes`. It returns a stable permutation or `null` when
the declared powers cannot be compared safely. Analyze normalized exact exponent
copies and permute original terms when retaining user notation. Rational keys
do not establish equality of terms, eliminate exclusions or authorize combining
radicals. The univariate core path keeps its structural secondary key and requires
two variable-dependent terms; the productive formatter retains stable ties and
LaTeX keeps its existing polynomial fallback in `x`. General symbolic/algebraic
exponents and a multivariate monomial order remain outside this increment. Key
arithmetic declines sums above 512 terms, more than 512 recursive key descents per
term or 4096-bit rational keys; input traversal also relies on the caller's AST
admission. Outside key limits it retains the existing ordering. Approximate core expressions are
not reassociated or reordered. No radical or exact exponent is decimalized.
The productive simplifier preserves an admitted written sum when its historical
fallback would refactor it into a product with an additive factor. It uses the
existing exact normalizer for that candidate, bounds admission to 512 characters
and 96 nodes, and retains precedence of the certified polynomial/elementary
routes. This selection does not expand written products or override the existing
single-fraction presentation of rational sums.

Use [nucleo](../../tests/modules/nucleo.test.ts),
[normal](../../tests/modules/normal.test.ts),
[algebraico](../../tests/modules/algebraico.test.ts),
[lector](../../tests/modules/lector.test.ts) and the
[golden corpus](../../tests/oro/) when changing this layer.

