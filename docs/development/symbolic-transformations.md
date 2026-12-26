# Symbolic transformations: opt-in engine

[CAS module](../modules/cas.md)

The API in `src/CAS/api.ts` exposes an opt-in bounded search over equivalent
representations. Production operations still enter through `api-legado.ts`.
E18 activates a bounded polynomial branch of differentiation behind that facade;
its curve, operator and result use the exact reader and independent verifier.
The general
search remains separately gated beyond the bounded production elementary adapter.
Its checked worker
also supports the admitted new identities.

## Implemented contract

`buscarTransformacion(expression, context, options)` returns a selected expression,
a snapshot of its assumptions, the verified transformation path, resource counts
and a stop reason. Callers must retain that context: a result obtained under
`x > 0` is not an unconditional simplification.

The accepted fragment consists of finite exact rational literals, real scalar
symbols, the named constants already in the core, sums, products, real powers,
binary `potenciaReal` and `log` with explicit base, and 26 unary elementary
functions: `sqrt`, `abs`, `sin`, `cos`, `exp`, `expm1`, `cbrt`, `tan`, `cot`,
`sec`, `csc`, `asin`, `acos`, `atan`, `acot`, `asec`, `acsc`, `sinh`, `cosh`,
`tanh`, `sech`, `csch`, `coth`, `asinh`, `acosh` and `atanh`.
Trigonometric arguments are mathematical
radian arguments in the AST, not production input strings. Rational exponents use
the real rational-power interpretation, including odd roots of negative bases.
`0^0` remains undefined in this fragment. Exponent expressions whose properties
cannot be inferred are retained conservatively.

## Input profiles and numeric provenance

`leerEntradaSimbolica(text, profile)` is the opt-in entry for written input.
The profile is required; there is no implicit choice of conventions. It returns
`{ expresion, procedencia: { tipo: "texto-exacto", texto, perfil } }`, or `null`
for unsupported/malformed input. The source record retains the original spelling;
the expression carries exact rational values and explicit operations. Keep the
source record alongside transformation traces when provenance reporting is needed.

| Convention | `matematico` | `lmath` |
|---|---|---|
| Finite decimal/scientific literal | Exact rational from digits | Exact rational from digits |
| Bare numeric direct trigonometric argument | Radians | Degrees, converted once to radians |
| Explicit degree marker | Converted once to radians | Converted once to radians |
| `sin x^2` | `sin(x^2)` | `(sin x)^2` |
| `sin^2 x` / `sin^{-1} x` | Squared sine / inverse sine | Squared sine / inverse sine |
| `log(x)` | Base `e` | Base `10` |
| `ln(x)`, `log(x,b)`, `log_b(x)` | Explicit base wins | Explicit base wins |
| Powers | Real rational-power semantics | Written integer fractions use rational powers; other exponents use `potenciaReal` (integers coincide) |

`potenciaReal(b,e)` is a separate binary operation: negative bases require an
integer exponent, zero requires a positive exponent, and positive bases admit
finite real exponents. A decimal exponent such as `0.2` remains exactly `1/5`
as a value, but its operation under `lmath` retains the principal real domain.
Normalization must not replace it by an odd root. The syntactic distinction is
made before simplification: `1.0/5` is a written fraction of integers, whereas
`1/5+1/5` is an arithmetic expression. Rationalizing the latter does not change
its operation. Both operations coincide for a proven integer exponent; the
structural inference verifies that conversion, including the exclusion of `0^0`.

Profiles lower units, logarithm bases and operations into the AST before search.
Scoring and verification never reinterpret the original string. Unknown signs,
symbolic exponents or a logarithm base not known to differ from one remain
unknown. A `log` with base one, nonpositive base or nonpositive argument cannot
justify cancelling its domain. The added square-log rule preserves the base
and uses `2*log(abs(u),b)`; exp/log cancellation checks the required direction
and sign. See the expansion record for the current sixteen-rule registry and
independent identity checks.

The opt-in reader rejects malformed groups, conflicting log bases, invalid
function arities, nonfinite literals and unknown characters. It caps text length
at 100000, tokens at 2048 and group nesting at 64. Its grammar remains bounded:
it is not a general TeX parser, binder reader or complete production replacement.
The old `leerExpresionLatex` and production preprocessing remain separate.

`desdeCalculo(number)` always creates a floating value, even for `0`, `1`, or
`0.5`. `deMathjsConProcedencia(node)` imports unannotated numeric nodes the same
way: it does not infer an exact integer or fraction from convenient digits.
The polynomial adapter also rejects expressions containing floating values before
crossing into legacy extraction, preventing that path from promoting them.

`aMathjsConProcedencia(expression)` records a structural transport signature in
a private process-local weak map. An intact returned node restores the original
immutable AST, including floating markers, signed zeros and exact rational
operations. Any semantic edit invalidates the signature; cloning or serialization
loses the annotation. Reimport then uses the conservative path. Unsupported nodes,
cycles, or excessive node size/depth return `null`. Integers that cannot fit the
legacy node format also return `null`; they are never decimalized to fit.

This bridge is an identity transport, **not a certified mathjs evaluator**. Its
annotation does not authorize a mathjs simplification, complex evaluation or
printed-string round trip as an exact transformation. In particular, legacy
power evaluation is not a general evaluator of the core's rational-real powers,
and `potenciaReal` is a core operation with its own declared evaluator. The weak
map does not provide persistent provenance across processes. The old `deMathjs`
heuristic remains only for historical compatibility and is deprecated as an input
to certified work. Neither bridge activates a production consumer.

Floating literals, algebraic-number literals, branch/family/conditioned objects,
unknown functions and complex semantics are currently unsupported. They are
returned unchanged with an explicit status. The numeric tower now reports exact
calculation limits without an approximate fallback, but this transformation
fragment still excludes algebraic literals and does not guess provenance from
mathjs nodes. This is not a claim that these expressions are mathematically invalid.

## Scoped terms and mathematical problems

`TerminoSimbolico` is an opt-in formal layer over the accepted scalar fragment.
`terminoEscalar(expression)` embeds a core expression; `componerTerminos` composes
terms using the same scalar operations. When all arguments are scalar, it uses
the existing AST constructors, retaining rational powers versus `potenciaReal`.
It neither evaluates nor simplifies the expression. The production `Expresion`
union, parser, evaluators and printers do not consume these scoped terms.

`ligarTermino(variable, body, operator)` represents a definite integral, finite
sum or limit. The variable binds **only the body**. Bounds and the approach point
belong to the enclosing scope, so the free `x` in an upper bound stays free even
when the integration variable is also named `x`. Nested operators may reuse a
name: the nearest binder wins. Sum indices denote integers; integral and limit
variables denote reals. Existence, integer endpoints, convergence and regularity
are not inferred merely by constructing a formal term. Infinite bounds and
indefinite integrals are outside this increment.

`variablesLibres` understands these scopes. `sustituirLibres(term, map)` performs
simultaneous substitution: `{x: y, y: 1}` applied to `x` yields `y`. It never
substitutes bound occurrences or recursively substitutes inside inserted images.
When an image would be captured, it renames the original binder and its bound
occurrences first. Fresh names use deterministic suffixes and avoid all names
in the input, keys and images. Bounds, nested shadowing and images that themselves
contain binders are handled explicitly. Inputs are not mutated.

`equivalentesAlfa` compares references by binding depth and free variables by
name. It checks operators, bounds and limit sides as well as bodies. This is
structural alpha equivalence, not a general identity or convergence prover.
Legacy `Familia`, `Rama` and `Condicionado` nodes, floating and algebraic literals
remain rejected at this boundary; their historical representations are not
silently assigned new binder semantics. Use problem restrictions for predicates.
The old `simbolosDe` traversal remains unchanged; use `variablesLibres` for this
new layer.

```typescript
import {
  entero, simbolo, suma, terminoEscalar as t, ligarTermino,
  sustituirLibres, variablesLibres,
} from "../../src/CAS/api";

const integral = ligarTermino("x", t(suma([simbolo("x"), simbolo("y")])), {
  tipo: "integral-definida", inferior: t(entero(0)), superior: t(entero(1)),
});
const replaced = sustituirLibres(integral, new Map([["y", t(simbolo("x"))]]));
// Integral of x_1 + x with respect to x_1; x remains free.
variablesLibres(replaced); // ["x"]
```

`ProblemaSoluciones` stores an ordered tuple of real unknowns, a conjunction of
equations/inequalities, and explicit restrictions. Each atomic predicate is true
only where both members exist and the comparison holds. Missing domain points
do not become solutions. `parametrosDelProblema` reports remaining free names.
`especializarProblema` substitutes parameters in both members and restrictions,
with capture avoidance; it rejects replacing unknowns or images depending on
those unknowns. It retains degenerate restrictions such as `0 != 0`. This operation
creates a specialized problem, **not** a proof that its solutions equal the
original parametric problem's solutions. Caller assumptions need separate review
after specialization; no assumptions are imported, substituted or inferred here.

`verificarRelacion(request, certificate, consumerContext)` separates three claims:

| Request | Accepted proof in this increment | Meaning |
|---|---|---|
| `expresiones` | Alpha equivalence, or an independently checked scalar trajectory | Equal partial functions with equal domains |
| `soluciones` | Congruence of each predicate and restriction through the proofs above | Same solution tuples under the consumer assumptions |
| `local` | A scalar trajectory checked under the requested neighborhood | Equal partial functions restricted to that neighborhood |

Certificate kinds must match the consumer request. Solution certificates preserve
the ordered unknowns, comparison operators, number/order of predicates and every
restriction. They do not yet prove solving steps such as squaring an equation,
eliminating a variable or splitting parameter cases. Without a certificate the
result is `desconocida`; `rechazada` means the supplied proof failed, not that
mathematical inequivalence was established. For example, `x=0` and `x^2=0` have the
same real solutions, but alpha equivalence of their members cannot prove that.

Local requests specify a rational finite center, positive rational radius,
variable, side and whether the center is excluded. On either side, distances are
strictly less than the radius; `perforada: false` includes the center. E12 adds
the exact interval and, when perforated, `x != center` to a temporary local
context. This also works for nonzero rational centers within the relational
input bounds. Thus `(x-3)/(x-3) -> 1` can be checked
locally at three with the point excluded, but fails globally or if that point is
included. A successful local result retains its neighborhood explicitly. These
facts never enter the caller's global context. Conflicting local/global sign
assumptions are rejected conservatively, without using vacuous truth as a shortcut.
No statement about the existence or equality of limits follows from constructing
or comparing these neighborhoods alone.

Scalar trajectories cannot be applied inside a binder using outer assumptions
about its name. That would confuse a free `x > 0` with a bound integration
variable named `x`. Only structural alpha proofs operate on bound terms here;
E14 accepts separately scoped integral requests. Traversal into the formal
binder tree remains a later consumer task.

Scoped operations inspect trees iteratively before recursion. Defaults are 2048
tree nodes and depth 48; configurable ceilings are 8192 and 64, with the scalar
4096-bit coefficient bound. Substitution accepts at most 256 entries, checks
images and intermediate compositions, and checks the final output. Failure throws
`ErrorAmbito` (`presupuesto` or `no-soportado`), never a partial substitution.
Problems have at most 64 distinct unknowns and 128 predicates plus restrictions
combined. These APIs expect typed AST objects built through the constructors,
not arbitrary untrusted JSON. Counts bound traversal and storage; they are not
wall-clock or byte-allocation guarantees. The E16 worker accepts search, exact
provider and integral jobs; these formal scope/problem operations are not worker
jobs yet.

## Example

```typescript
import {
  aplicacion, buscarTransformacion, entero, potencia, simbolo,
  verificarTrayectoria,
} from "../../src/CAS/api";

const x = simbolo("x");
const original = aplicacion("sqrt", [potencia(x, entero(2))]);
const context = {
  uso: "presentar" as const,
  variable: "x",
  supuestos: [{ simbolo: "x", propiedad: "positivo" as const }],
};
const result = buscarTransformacion(original, context);
// When the search reaches both steps: sqrt(x^2) -> abs(x) -> x.
// Without positivity, abs(x) is the valid candidate instead.
const checked = verificarTrayectoria(original, result, context);
```

Search can be interrupted before either step. Inspect the returned path and stop
reason; do not require a particular expression after a time-limited invocation.
The final verifier receives the consumer's context separately and never imports
assumptions from an untrusted result.

## Responsibilities

| Module | Role |
|---|---|
| [contrato.ts](../../src/CAS/transformar/contrato.ts) | Context, metadata, proposals, evidence, budgets and result types |
| [estructura.ts](../../src/CAS/transformar/estructura.ts) | Bounded input inspection, positions and replacement |
| [supuestos.ts](../../src/CAS/transformar/supuestos.ts) | Conservative three-valued sign/definedness/integer queries |
| [condiciones.ts](../../src/CAS/transformar/condiciones.ts) | Exact difference constraints, intervals, bounded disjunctions, case partitions and immutable context snapshots |
| [ramasComplejas.ts](../../src/CAS/transformar/ramasComplejas.ts) | Separate principal-branch domain/regularity queries over rational complex rectangles |
| [inferencias.ts](../../src/CAS/transformar/inferencias.ts) | Small trusted inference kernel with domain conditions |
| [registro.ts](../../src/CAS/transformar/registro.ts) | Transformation metadata and lazy candidate generation |
| [verificar.ts](../../src/CAS/transformar/verificar.ts) | Reconstruct and check steps and complete paths |
| [coste.ts](../../src/CAS/transformar/coste.ts) | Contextual ranking, separate from mathematical validity |
| [busqueda.ts](../../src/CAS/transformar/busqueda.ts) | Bounded beam, incumbent, visited states and cancellation |
| [normalizar.ts](../../src/CAS/transformar/normalizar.ts) | Independent structural passes with verified steps and explicit completion status |
| [ambitos.ts](../../src/CAS/transformar/ambitos.ts) | Formal binders, free variables, capture-avoiding simultaneous substitution and alpha comparison |
| [problemas.ts](../../src/CAS/transformar/problemas.ts) | Solution problems, parameter specialization and separate global/solution/local proof contracts |
| [preparar.ts](../../src/CAS/transformar/preparar.ts) | Six consumer profiles with whole-result certificates and explicit calculus obligations |
| [calculo/algebraReal.ts](../../src/CAS/transformar/calculo/algebraReal.ts) | Guarded sparse real algebra, positive powers, natural logarithms and rational quadratic radicals |
| [calculo/calculo.ts](../../src/CAS/transformar/calculo/calculo.ts) | General power integration and independent derivative/domain/endpoint verification |

The initial inference set is structural arithmetic, distribution, common-factor
extraction, expansion of a squared sum, inverse cancellation with proven
nonzero base, square-root-of-square reduction, and absolute value under a known
sign. None recognizes an integral family or a precomputed coefficient.

A proposal identifies an inference and an AST position. The verifier reconstructs
the expected entire expression and compares structure, confirming hash matches.
Changing another subtree or claiming an unjustified condition fails verification.
Adding a new identity requires extending and reviewing the trusted kernel; a
provider cannot register an arbitrary predicate saying its own answer is valid.

This is executable checking against a trusted mathematical inference kernel,
not a mechanized proof of the kernel itself. Numerical samples are not used to
accept transformations.

## Assumptions and utility

All symbols in the transformation fragment are finite real scalars. Unary
assumptions are positive, nonnegative, negative, nonpositive, zero, nonzero and
integer. Queries return `demostrado`, `refutado` or `desconocido`; unknown is not
false, and contradictory contexts do not prove arbitrary statements.

E12 adds optional `ContextoSimbolico.condiciones: FormulaSupuestos`:

- `comparacion`: two scalar expressions with `=`, `!=`, `<`, `<=`, `>` or `>=`.
- `intervalo`: a symbol and optional rational lower/upper bounds, each with an
  explicit `cerrado` flag. An omitted bound is unbounded, not a floating infinity.
- `y` / `o`: conjunction/disjunction. Empty conjunction is true; empty disjunction
  is inconsistent. There is no implicit assumption from an unhandled predicate.

The relational solver accepts total affine expressions that normalize to a
positive rational multiple of `x-y-c`, `x-c`, `-x-c`, or a constant. The offset
`c` may be `a+b*pi` with exact rational `a,b`; variable coefficients remain
rational. Directed rational enclosures of pi decide unequal constant offsets,
and equal pi coefficients cancel exactly. Rational scaling and cancellation
within affine expressions are exact. General linear
systems such as `x+y>0`, products of variables, powers and functions remain
outside this solver; their conditions produce `no-soportado`, not guesses.
In particular it never uses `0*(1/x)=0` or `x^0=1` to read a condition.

`analizarSupuestos(context, options)` expands bounded alternatives, closes exact
difference bounds with strict endpoints, and removes contradictory branches.
Equality supplies two inequalities; disequality supplies two alternatives.
Integer declarations tighten bounds between integer symbols (including the
constant zero) using exact floor/strict-integer rounding and another closure.
`compatible` means no contradiction was found in this supported analysis; it is
not a general satisfiability theorem for integer/nonlinear logic. Other states
distinguish inconsistency, unsupported input, invalid representation, exhaustion
and cancellation. Unhandled constraints are never silently discarded.

`consultarRelacionSupuestos(left, operator, right, context, options)` queries those
bounds. `consultarSupuesto` also uses them for signs, nonzero/definedness, singleton
integrality and logarithm bases. A statement must hold in every surviving branch
to be demonstrated, or fail in every branch to be refuted; a mixture is unknown.
For example `x<0 or x>0` proves nonzero but no particular sign. Unsupported or
exhausted relational contexts return unknown in these query APIs.

`partirCasosSigno(expression, context)` returns negative/zero/positive contexts
and their analyses, including impossible cases. The partition applies only to
supported total affine expressions. It preserves the original conditions and
does not solve an equation or specialize other problem objects automatically.
This exposes a degenerate parameter case explicitly instead of dividing by it.

Search, independent normalization, relation results and step evidence now copy
and freeze the full condition formula, including rational endpoints and scalar
ASTs. A consumer still supplies the context when verifying a trajectory; facts
from the candidate's own context are not trusted. Relational facts about free
symbols do not enter a bound body through the E10 relation verifier.

The real query names `continua`, `derivable` and `analitica` use sufficient
composition rules on open real neighborhoods of each admitted valuation.
Polynomial operations and entire elementary functions preserve regularity;
inverse/log/root/power rules require their domain and the relevant strict
nonzero/positive guards. Absolute value is continuous with a continuous argument;
derivability/analyticity require its argument to stay nonzero. These rules are
conservative: `sqrt(x)` at `x=0` is defined but its differentiability is unknown,
and the analyzer does not decide all removable singularities or cancellations.

Relational limits: 32 expanded branches, 12 distinct symbols, 128 combined
formula/operand nodes, formula depth 16, scalar operand depth 32 and bounded
rational input (512 bits; scalar literals use the existing combined-bit guard).
Closure/arithmetic use the E11 resource counter with a default 512-bit arithmetic
budget, 200000 work units, 100000 array/map cells and 250 ms per analysis. The
public analyzer accepts the E11 options for deterministic work budgets and
cooperative cancellation. Size validation is bounded before recursive copying.
Query exhaustion never masquerades as a contradiction. These budgets do not
establish a worker deadline or a shared arithmetic budget for the whole search.
E16 wraps selected operations in a separately terminable worker with one deadline.

### Complex principal branches

`consultarRamaCompleja(operation, {real, imaginaria}, query, options)` is a separate
API for nonempty rectangles formed from exact rational intervals. It returns a
three-valued answer with a status and explicit `rama: "principal"`. `definida`,
`continua` and `holomorfa` mean the corresponding local property at every point of
the rectangle in the complex plane, not merely continuity along the rectangle.

The principal logarithm uses `Arg` in `(-π,π]`, is defined away from zero, and is
holomorphic off `(-∞,0]`. Principal square root is also defined and continuous at
zero, but not holomorphic there; negative real points have a branch discontinuity.
Noninteger rational powers mean `exp(q*Log(z))` without extension to zero. Integer
positive powers are polynomials; integer nonpositive powers exclude zero,
including the explicit `0^0` policy. Regions wholly on a forbidden locus refute
the relevant property; regions mixing valid and invalid points remain unknown.
Empty or malformed regions are invalid, not vacuous proofs.

This API does not create complex AST values, supply real sign facts, authorize
real-root identities in the complex plane, handle arbitrary branch indices or
perform analytic continuation. General nonlinear hypotheses, arbitrary logical
formulas and complete regularity/complex solvers remain outside E12's fragment.

Correctness and exactness are admission conditions, not score penalties.
`expandir`, `resolver` and `sistema` prefer fewer outstanding expansion
opportunities. `derivar` penalizes products with several factors depending on the
target variable; `integrar` favors expansion into powers/terms when that syntax
is present. Independent parameter expressions do not create target-variable
expansion opportunities. `desigualdad` and `factorizar` prefer outer products to
outer sums; `limite` penalizes divisions and radicals. Structural cost and exact
coefficient bit size break ties. These are explicit syntactic heuristics, not
proofs of polynomial membership, integrability, numerical stability, or optimality.
Numerical evaluation still uses the structural fallback. A compact square can
win for differentiation while its expanded equivalent wins for integration.

The frontier retains verified candidates that temporarily score worse than the
incumbent. Distribution followed by arithmetic can therefore expose new useful
forms. The beam reserves one place per structural form before filling remaining
places by score (E16); it does not implement Pareto optimization. Structural normalization
is available both as a local certified provider and as the independent pass below.
Neither search idempotence nor a global optimum is claimed.

## Consumer preparation (E13)

`prepararOperacion(request, consumerContext, options)` connects profiles to the
opt-in search and E10/E12 proof contracts. The returned `salida` is another input
for the same operation, with `alcance: "preparacion"`. It is not a computed
derivative, primitive, solution set, or limit value.

| Request `tipo` | Input | Evidence preserved |
|---|---|---|
| `derivacion` | Scalar expression and variable | Equality of partial expressions, open-neighborhood and differentiability obligations |
| `integracion` | Scalar integrand and variable | Equality of partial expressions, open-neighborhood and continuity obligations for local preparation |
| `ecuacion` | One equality and one unknown | Congruence of both members, ordered coordinates and restrictions |
| `sistema` | Nonempty list of equalities and unknowns | Congruence of every member and restriction, with coordinate order retained |
| `desigualdad` | One ordered comparison and one unknown | Congruence with the exact same comparison direction and restrictions |
| `limite` | Scalar expression and an explicit punctured rational neighborhood | Local equivalence on the same center, radius, side and puncture |

The request variable must agree with the context; for solution problems the
context variable must be one of the ordered unknowns. Other symbols remain
parameters. Problem restrictions are preserved as problem data, not promoted to
global assumptions. In particular, preparation never divides an inequality by
an unknown-sign parameter. Nested formal terms/binders are preserved with alpha
evidence instead of applying free-symbol assumptions inside their bodies.

Calculus requires more than a conditional expression identity. If a context
only asserts `x=0`, then equality there cannot justify differentiating nearby.
Preparation therefore records `entorno-abierto-en-variable` and either
`derivabilidad-local` or `continuidad-local`, recomputed from the original input.
The sufficient openness check accepts supported strict affine comparisons,
disequalities, open intervals and open unary sign assumptions in the variable;
conditions mentioning only parameters do not restrict variation of that variable.
Closed endpoints, equality/integrality in the variable, unsupported conditions or
unproved regularity leave obligations unknown. Strict notation alone does not
make a partial nonlinear condition an open set. Continuity of `abs(x)` suffices
for local integrand preparation but does not prove differentiability at zero.

States are `preparada`, `requiere-condiciones`, `parcial` and `rechazada`.
`preparada` requires demonstrated obligations and completion of the available
searches; it never claims an optimal form or completed calculus.
`requiere-condiciones` retains a checked expression identity while exposing the
missing calculus justification. `parcial` retains checked results when a search
stops early or a member/formal term is preserved. Always retain its obligations
as well: partial completion does not discharge them. `rechazada` means the input
profile/context or final proof is incompatible.

`verificarPreparacion(originalRequest, result, consumerContext)` checks the full
relation and the obligation list independently of selection. It derives local
conditions from the original neighborhood, checks variables/operators/coordinate
order/restrictions, and does not adopt the result's own assumptions. Changing the
operation kind, dropping an obligation/restriction or promoting pending calculus
conditions to a `preparada` result fails. It does not replay search exhaustion or
certify performance metadata. Final proofs retain the common relation verifier's
input limits even if a caller gives a search a larger exploration budget.

The default batch limit is 16 search calls, configurable from 0 to 256, across
all members and restrictions. Remaining inputs are retained and certified by
identity/alpha equivalence. Per-search budgets/cancellation are forwarded and
stop reasons are recorded. There is no shared hard wall-clock deadline or worker
for the batch yet. This layer does not descend into calculus binders, compute
primitives or derivative formulas, prove limit existence, check definite/improper
integral convergence, run elimination, solve inequalities, or activate production
consumers. Those require further providers and migration gates.

## Independent structural normalization

`normalizarEstructural(expression, context, options)` operates on the same rational
fragment and assumptions as the search. It does not import the registry, scoring
or search. It applies the structural inference from children to parents, verifies
each replacement and repeats until a pass makes no changes. Its `normalizado`
status means a fixed point of that inference under the supplied assumptions,
not mathematical canonicality for arbitrary functions. A completed pass is
idempotent with the same context and sufficient budget.

The inference folds rational constants and bounded integer powers, orders exact
sums/products, removes neutral elements and combines coefficients of equal
terms while retaining partial domains. It also converts `potenciaReal` with a
proven literal integer exponent to the common integer power. It does not expand, factor, cancel inverse
factors or apply root identities. Contextual nonzero/definedness facts can justify
neutral or zero-power removal; the context must travel with the result.

The result contains `expresion`, `contexto`, `pasos`, `estado`, optional `limite`
and `intentos`. `verificarTrayectoria(original, result, consumerContext, budget)`
also accepts this result: verification depends only on the expression and steps,
not on a search score or a claimed completion status.

Statuses are `normalizado`, `presupuesto`, `cancelado`, `entrada-no-soportada`
and `supuestos-inconsistentes`. The `candidatos` budget counts local attempts,
including unchanged nodes. Time/cancellation checks occur between attempts;
node, AST depth and bit bounds also apply. Beam, search depth, expansion count,
growth and state budgets have no role in this pass. An arithmetic limit yields
`presupuesto`, retaining the already verified prefix. No such prefix is claimed
to be a fixed point. Invalid configuration or an internal verification mismatch
throws an error.

## Numeric tower audit

Exact addition and multiplication now either return an exact number or throw
`LimiteExacto`. Algebraic isolation still returns `null` at its lower-level
200-step limit. Algebraic ordering throws after 400 unsuccessful separation
steps instead of comparing interval centers. The sign query uses an exact Sturm
count, so refinement exhaustion cannot become a false zero. Invalid input errors
and unexpected errors are not caught as calculation limits.

Rational constructors reduce and normalize signs; integer construction rejects
fractional, nonfinite and unsafe `number` values. Use `bigint` for large integers.
The shared nonnegative rational power primitive validates its exponent. Numeric
tower powers retain their existing `null` contract for unsupported exponents or
undefined exact powers, and do not round large floating-base integer exponents.
Written decimal limits are checked before bigint allocation: 100000 mantissa
digits and absolute exponent at most 100000. Exceeding these limits throws;
it never converts an exact literal to a floating number.

Algebraics use a polynomial and an isolating interval `(a,b]`. Negation preserves
included/excluded root endpoints. Arithmetic uses a shrinking interval margin
instead of a fixed epsilon. Rational results are recognized using a denominator
bound from the primitive integer polynomial and exact continued fractions:
after interval width is below `1/(2 B²)`, any rational root with denominator at
most `B` must occur among the midpoint's convergents. Membership in the interval
and exact polynomial evaluation certify the candidate. Exhausting 400 refinement
steps throws rather than claiming irrationality. These routines assume valid
rational coefficients and a genuinely isolating interval; structural TypeScript
interfaces are not a runtime validator for externally fabricated objects.

Numeric structural order is by class, then by value within that class. It does
not compare different classes through floating approximations. NaN is a single
reflexive structural atom, including different IEEE payloads; negative and
positive zero remain different. NaN has no sign. An algebraic value can have
different defining polynomials and intervals, so algebraic literal hashes use
a common bucket and exact equality confirms matches. This also preserves hash
coherence in parent nodes. The extra collisions are a deliberate performance
limit until a better certified invariant is available.

Constructors flatten associative operations only in exact trees. Trees containing
floating literals retain their grouping; a supplied list is stored as an explicit
left fold. The existing `normalizar` leaves such trees unchanged and retains
exact expressions when `LimiteExacto` occurs. Nonfinite literals and invalid
function arities cannot justify total-domain cancellation. Its algebraic path
does not claim universal canonicality or universal idempotence under exhaustion.

The explicit rational-to-IEEE conversion rounds the integer quotient/remainder
to nearest, ties to even, including subnormals. It no longer divides two
separately overflowing `number` conversions. This is approximation at a named
boundary; it is never used as an equivalence certificate.

## Resource and failure contract

### Exact univariate providers (E11)

`ejecutarProveedorExacto(request, options)` provides bounded algorithms over
`ℚ[t]` independently of search/scoring. Coefficient arrays are ordered from the
constant term upward; `[]` denotes zero. Inputs must contain reduced rationals
with positive denominators. The variable is explicit when reading an AST;
other symbols are unsupported coefficients, not implicitly assigned values.
Implementation: [exactos/proveedores.ts](../../src/CAS/transformar/exactos/proveedores.ts),
[polinomios.ts](../../src/CAS/transformar/exactos/polinomios.ts),
[recursos.ts](../../src/CAS/transformar/exactos/recursos.ts) and
[verificar.ts](../../src/CAS/transformar/exactos/verificar.ts).

| Request `operacion` | Result and precise scope |
|---|---|
| `polinomio` | Exact dense coefficients from a total univariate rational AST |
| `fraccion` | Coprime numerator/denominator, monic denominator and original domain exclusions |
| `dividir` | Quotient and remainder with strictly smaller degree than the divisor |
| `mcd` | Monic GCD and Bézout coefficients `s*a + t*b = gcd`; `gcd(0,0)=0` |
| `factorizar` | Rational content and pairwise coprime monic square-free factors with multiplicities |
| `parciales` | Polynomial part and proper numerators over powers of square-free coprime factors |
| `raices` | All distinct real roots as square-free polynomials and isolating intervals `(a,b]` |
| `radical` | Real root of a rational radicand; the nonnegative root for even index |

Factorization reports `alcance: "libre-de-cuadrados"`. Factors need not be
irreducible: `t²-1` may remain one factor. Partial fractions use this decomposition
by default; callers can supply finer monic factors, which are checked for
square-freeness, coprimality and reconstruction of the denominator. Zero cannot
be factored this way and has infinitely many roots, so those requests report
`entrada-invalida`. Roots are distinct, not repeated by multiplicity. Algebraic
outputs need not have a minimal polynomial, a narrow interval, or a rational/radical
display form. No floating approximation participates in isolation or selection.

AST extraction admits rational literals, the chosen real symbol, sums, products
and literal integer powers, including `potenciaReal` with an integer exponent.
Fractional/symbolic exponents, approximate literals, named constants, other
functions, binders and parameter coefficients are outside this provider fragment.
It does not reuse the legacy mathjs extraction path or infer exactness from digits.

`FraccionExacta.exclusiones` is a conjunction of polynomial nonzero conditions.
For `(t²-1)/(t-1)` the result is `t+1` together with `t-1 != 0`. Zero products,
cancellation, nested inverses and exponent zero retain restrictions from every
subtree. An empty polynomial in this list denotes an empty domain, as in `1/0`
or `0^0`; the returned quotient alone has no meaning without these restrictions.
`polinomio` rejects such partial functions even if the reduced denominator is one.
Partial fractions likewise retain the original denominator as an exclusion,
including for a zero numerator. No consumer may discard these conditions.

`calculado` means the provider finished its calculation, not that a rewrite has
been accepted. `verificarProveedorExacto(request, value, options)` checks the
original request and returns `demostrada`, `rechazada`, or `inconclusa`. It checks
division reconstruction and remainder degree, GCD divisibility plus Bézout,
factor reconstruction and square-freeness, and cleared-denominator partial
fraction identities plus retained exclusions. Sturm counts, a common polynomial
factor and disjoint intervals validate root identity and completeness; even
radicals additionally require the candidate root to be nonnegative. The checker
does not rerun factorization, extended Euclid, partial fraction selection or root
isolation. AST fraction checking shares the bounded canonical extractor and
checks the full exclusion list. Shared exact arithmetic/Sturm are part of the
trusted implementation, not an external formal proof.

Provider failure returns no partial value: `presupuesto`, `cancelado`,
`no-soportado`, or `entrada-invalida`. An exhausted verifier is inconclusive,
not evidence of mathematical inequality. Unexpected errors propagate.

All nested routines share one resource object, including rational reduction,
polynomial division, Euclid, Sturm evaluations and bisection. Defaults: 200000
work units, degree/exponent 32, 2048 bits per integer/intermediate bound, 100000
cumulative array/list cells, 512 AST nodes, depth 48 and 250 ms. Hard configuration
ceilings: 2000000 work units, degree/exponent 128, 8192 bits, 2000000 cells,
2048 nodes, depth 64 and 10000 ms. Preflight bounds reject growing integer
products and polynomial arrays before allocation. Conservative bounds can reject
a computation whose reduced final coefficients would fit. The cell counter is
an allocation budget for algorithm arrays/lists, not complete heap accounting.
Time and cancellation remain cooperative; a bounded bigint operation or a caller
callback cannot be interrupted halfway. `reloj` allows deterministic budget tests.

These providers are separate bounded capabilities. They do not enter the search registry,
accept algebraic literals as polynomial coefficients, perform general arithmetic
between algebraic extensions, factor into irreducibles, handle multivariate or
complex branches, or replace the legacy unbudgeted resultant/Sturm APIs.
E16 adds optional worker execution and E18 uses selected providers in the admitted
polynomial derivative consumer. That activation does not migrate every provider or
enable the general search/worker in the Obsidian host.

### Certified real algebra and scoped integration (E14)

`transformarReal(expression, context, options)` and
`verificarIgualdadReal(original, result, context, options)` provide a separate
opt-in real algebra capability. Both sides must be defined throughout the supplied
context before a rational cancellation can certify equality. This is a sufficient
guard, not a general decision procedure for equal partial domains. For example,
`(x²-1)/(x-1) = x+1` needs the retained assumption `x != 1`; `0/x` cannot become
an unconditional zero. These APIs do not join the existing search registry.

The bounded sparse algebra uses exact rational coefficients, structural atoms,
cross multiplication and checked exact polynomial division. It implements integer
powers, positive-base exponent splitting, logarithm product/power identities on
positive arguments, and quadratic radicals of nonnegative rational constants.
Conjugation rationalizes constant quadratic denominators when the resulting norm
is nonzero; symbolic conjugation is not allowed to introduce a new domain hole.
Radical square extraction uses bounded trial division, not a promised independent
algebraic-extension basis. Equality can therefore remain unproved even for an
exact elementary identity. Traversal order determines atom order; this is not the
independent canonical normalizer or a guarantee of a minimal representation.

`calcularIntegral(request, context, options)` accepts `primitiva` or
`integral-propia`, with an explicit variable, integrand and (for the latter)
independent finite positive endpoints. The generator uses only constants, sums,
independent factors and powers of that variable. It separates inverse products
and positive-base nested powers by general identities before integration.
For `x^q`, it requires `q+1 != 0`; the independently recognized `q=-1` case
produces `log(x,e)` on `x>0`. Natural logarithms retain the core's explicit base;
both opt-in input profiles can pass their AST directly to this capability.

`verificarCalculo(request, result, consumerContext, options)` differentiates the
proposed primitive with separate sum/product/power/log rules, checks its
regularity and compares that derivative with the original integrand using exact
algebra. An added independent constant is valid. A certificate label, reported
context, resource counter or numeric sample is insufficient evidence.

For a proper integral, the variable is bound by the request: assumptions on a
free symbol of the same name are rejected instead of being inherited. Positivity
of both endpoints proves that the complete oriented segment lies within the open
positive axis. The checker requires continuity throughout that open axis under
the parameter context, differentiability of the primitive, definition at both
endpoints, and the identity `value = F(upper)-F(lower)`. This sufficient condition
rejects interior poles. Reversed endpoints retain orientation; equal endpoints
give zero only when the integrand and primitive meet the same domain checks.
Restrictions on the integration variable, dependent endpoints, singular or
improper integrals and general convergence analysis remain unsupported by this
parameter-context calculus API. The separate rational convergence consumer
described below handles ordinary Q(x) integrals and protects the defined-integral
panel; it does not broaden this parameter-context contract.
The result explicitly reports `dominioPrimitiva`: for a proper integral its
primitive is certified under the parameter context on `eje-real-positivo`, not
unconditionally on the whole real line. A standalone primitive uses
`contexto-del-consumidor`. The verifier also checks this reported scope.

The parameter family `c(1-d)/((b^(1-d)-a^(1-d))*x^d)` is covered for arbitrary
real `c,d`, positive distinct `a,b` and `d != 1`, using monotonicity of positive
powers to justify the denominator. Its separately supplied logarithmic expression
`c/(x*ln(b/a))` is covered under positive distinct `a,b`. The original formula at
`d=1` stays undefined, including when `c=0`. Neither API recognizes this family
as a special template or guesses a requested final value.

All calculus and sparse-algebra routines share the E11 resource object for work,
integer bits, degree, allocated cells, AST limits, cooperative time and cancellation.
Guard queries additionally use the independently bounded E12 condition analyzer;
its internal allocations/work are not included in these reported counters.
The time limit is checked after those bounded synchronous queries return, and
cannot interrupt a bigint operation or user callback. Radical conjugation has
at most eight passes; square extraction has a trial-divisor ceiling of 1024.
The statuses are `demostrada`, `requiere-condiciones`, `no-soportado`,
`presupuesto`, `cancelado` and `entrada-invalida`. A stopped computation does
not return a completed proof. This increment does not supply general calculus,
floating/algebraic literal transport or complex branches. E16 provides an optional
worker wrapper for these integral requests; production activation remains separate.

### Transformation search

Defaults are 50 ms, 256 candidates, 48 expanded states, depth 8, beam width 8,
128 retained states, 512 tree nodes, AST depth 48, 4096 coefficient bits and
growth at most four times the original tree size, plus an 8 MiB estimated retained
data budget (64 MiB ceiling). Configuration is validated and
bounded by implementation ceilings. Input size is checked before recursive work.
Integer arithmetic has additional conservative preflight bounds.

Time and cancellation are cooperative between bounded operations. Synchronous
arithmetic and caller-supplied matchers cannot be forcibly preempted by this API.
The E16 wrapper below can terminate a worker from the main thread. The synchronous
API has no cross-call cache. Search records elapsed time, estimated retained bytes,
maximum beam width and distinct forms. Retention counts AST copies, certificate
data and context conservatively; it is not exact physical heap accounting. A
budget stop returns the verified incumbent and an explicit reason.

The default diversity policy groups candidates by outer AST class and the presence
of divisions, radicals and expansion opportunities. It keeps the best candidate
per group first, then fills remaining places by the existing deterministic score.
`diversidad: false` selects the original score-only beam. This policy does not
promise mathematical completeness, optimality or superiority for every consumer.

Stop reasons:

- `agotado`: the available frontier was exhausted for this registry and fragment;
  this does not mean universally simplest or complete for mathematical identities.
- `presupuesto`: a resource limit or beam/depth/growth pruning restricted exploration.
- `cancelado`: caller cancellation; the incumbent is still verified.
- `entrada-no-soportada`: original returned unchanged outside the fragment.
- `supuestos-inconsistentes`: original returned unchanged for contradictory signs.

The optional monotonic clock can be replaced with a constant clock in tests to
check deterministic work budgets independently of machine speed.

## Native integral worker adoption (M1)

The definite-integral panel uses an additional host presentation worker, built
from [worker.ts](../../src/host/cas/worker.ts) and embedded in `main.js`.
It consumes the public CAS facades; the mathematical kernel acquires no host
dependency. [The scheduler](../../src/host/cas/planificador.ts) reuses the generic
`ServicioSimbolicoWorker` transport, with two execution slots and a FIFO
queue. Blocks are never refused, since each one holds at most one request, and the safety deadline
covers the run but not the wait behind other blocks. Its host request is
distinct from the forty-two typed mathematical jobs below. Compatibility formula
presentation and numerical area computation run in the worker too.

Rational value preparation calls `integralDefinidaExactaTexto` and seeds only
verified worker-local caches. The returned diagnostic identifies
`verificarIntegralDefinidaRacional` or the root-sum verifier/presenter. This
guarantee concerns the rational value; retained compact historical Barrow
formulas do not gain a blanket new certification. Only `no-soportado` permits
the explicitly identified historical compatibility route. Invalid input,
exhaustion and cancellation keep their status. Missing bounds still do not
enable indefinite-integral UI.

Live source ownership prevents synchronous area recalculation in the plane and
info panel. Parameter input marks the result pending immediately, before its
debounced request. Old responses cannot publish after replacement or closure.
An empty pool terminates warm workers; plugin unload also revokes its Blob URL.
No extra release asset or remote code is required. The native Windows harness
verifies actual Blob workers, concurrent blocks, parameter replacement, closure
while calculating and plugin reload. Other operation consumers, native mobile
and per-operation allocation/full heap-leak validation remain pending.

## Optional mathematical worker execution (E16)

[ServicioSimbolicoWorker](../../src/CAS/transformar/ejecucion/servicio.ts) accepts
an owned worker factory, for example `() => new Worker(workerUrl)`. Run
`npm run build:worker` to create the independent browser IIFE at
`tmp/cas-worker/simbolico.js`. This ignored artifact is not included in `main.js`
or deployed to Obsidian automatically. The native integral host above owns a
separate embedded entry and its lifecycle; the general mathematical job entry
here remains independently available.

Jobs are typed `buscar`, `exacto` or `integral` requests from `CAS/api`. They use
structured clone, preserving bigint values, AST operations, assumptions and exact
intervals. They do not support serialized arbitrary JSON, custom matcher functions,
formal binder batches or callbacks. A single request is active per service. A new
request resolves the old one as `obsoleto`, terminates its worker and starts a new
worker. `cancelar()` resolves as `cancelado`; `cerrar()` also prevents reopening.
Replies carry protocol version and request ID, and old worker replies are ignored.
Errors, decode failures and deadline expiry terminate the affected worker.

The default service deadline is 1000 ms (1–60000 ms allowed). It includes input
preflight/copy, startup, calculation, checking, cache work and return messaging.
The worker forwards its remaining time to calculation and verification. The main
thread timer can terminate synchronous bigint work or a blocked matcher without
waiting for cooperative checkpoints. Timers, worker startup and termination are
scheduled by the runtime: this is not a hard real-time latency guarantee. Input
preflight and structured clone still run on the caller thread. Arithmetic/cell
budgets remain per calculation or checking pass, not one shared work counter.

[MotorTrabajosSimbolicos](../../src/CAS/transformar/ejecucion/trabajos.ts) owns a
private LRU cache, defaulting to 16 entries and 4 MiB of estimated data. Both
limits are configurable (ceilings: 128 entries, 64 MiB); zero disables storage.
The complete typed structural key includes the operation, expression/request,
consumer use/variable, assumptions, exact conditions, budgets, diversity policy,
fixed registry and engine version. A numeric hash never decides a cache hit.
Results are independently checked before storage; failed, cancelled, unsupported
and truncated jobs are not cached. Cache values and replies are copied, so client
mutations cannot modify stored proofs. Cancellation destroys that worker's cache;
an idle worker preserves it for repeated requests. `estadisticasCache()` reports
entries, estimated bytes, hits and LRU evictions.

[Data preflight](../../src/CAS/transformar/ejecucion/datos.ts) rejects cycles,
accessors, functions, non-plain objects and excessively large values before clone
or key creation; it counts shared subtrees conservatively as copies. The transport
limit is 16 MiB estimated data, 250000 cells, depth 128 and 16384-bit bigint values.
These are storage/traversal estimates, not allocator or peak RSS bounds. Temporary
keys, clones, runtime overhead and arithmetic allocations can use additional heap.
The worker and messages are owned application code, not a sandbox for hostile code.

`npm run test:worker` executes the browser bundle on real Node worker threads using
a messaging adapter. It checks exact transport, cached/domain-isolated results,
obsolete requests, explicit cancellation, blocked synchronous work, lifecycle
errors, stale replies and clone isolation. Node tests alone do not verify
browser-native Worker or Obsidian asset/lifecycle integration; the separate
native harness now covers the definite-integral host entry above.

`npm run medir:worker` writes `tmp/e16/medicion-worker.json`: 30 observations across
five workloads (large rational, diverse beam, radical, proper integral and the
symbolic parameter family), with startup/cache timings, storage/work counters,
main-thread heap and process RSS snapshots. It also measures termination of a
blocked worker while the main event loop keeps ticking. These are fresh Node
observations, not FPS measurements, peak memory bounds or symbolic proof by sampling.

## Certified calculus presentation

`expresionExactaLatex(expression)` writes the exact AST without normalization,
search, cancellation or calls to the legacy CAS. It preserves denominator holes,
nested powers, rational exponents, explicit logarithmic bases and radian arguments.
`potenciaReal` is written as `\operatorname{pot}_{\mathrm{pr}}(base, exponent)`;
this denotes the real principal-power operation from the input contract, distinct
from the real rational-power interpretation of ordinary superscripts. Fractions
do not recover decimal-origin syntax: callers keep the E09 provenance record.

`presentarCalculo(request, result, consumerContext, options)` rechecks the E14
calculus certificate before constructing LaTeX. Optional `formas` supplies explicit
alternative ASTs for the integrand, bounds, primitive or value. Each field must pass
an independent symbolic equality/domain check in its scope. Integrand and primitive
checks use the positive integration axis for a proper integral; bound and value
checks use the consumer's parameter context. The writer never generates those forms.

The returned `presentada` object contains the separate strings and **all** required
`filas`: integral/value, evaluated primitive/value, real parameter contract and
conditions, and the primitive's domain. Consumers must render the complete list
together; publishing an equality while dropping its conditions loses its scope.
The conditions come from the consumer, not a result's claimed context. Proper
integrals retain their written orientation and repeat the same bounds in the
operator and Barrow bracket. Primitives use `+\text{const.}` for an independent
integration constant, avoiding collision with a parameter called `C`.

Unverified calculations, altered forms, exhausted verification budgets and
cancellation return `rechazada` without publishable equations. Unsupported
notation also fails explicitly. The writer accepts rational literals, named
constants, scalar sums/products/powers and its declared functions; it does not
approximate floating/algebraic literals or print branches/binders as scalars.
Identifiers are bounded ASCII names `[A-Za-z][A-Za-z0-9_]*`, with multi-character
names rendered as a single escaped identifier. Unicode/general TeX names require
a future explicit notation contract. Writing is bounded to 4096 visited nodes,
depth 64, 8192-bit integers and 65536 output characters. These are conservative
writing limits, not a heap measurement or a global calculation deadline. Each
verification call retains E14's independent cooperative budget.

The seven-case E15 fixture was rendered in real Obsidian/MathJax through the shared
formula scroller in the isolated vault, at wide and narrow widths. It covers the
symbolic family, separate logarithmic case, radical coefficient/value 64, exact
decimal bounds, reversed bounds, another integration variable and principal-power
notation. This historical E15 run verified opt-in output in a temporary test
plugin. Production rational-value adoption and the native integral worker are
subsequent increments recorded above and in the implementation record. Broader
worker/memory gates and consumer migration remain separate work.

## Validation and migration gates

[transformaciones.test.ts](../../tests/modules/transformaciones.test.ts) covers
domain holes, rational-power parity, false certificates, hash collisions,
assumption isolation, context-dependent choices, cycles, budgets, cancellation,
and 200 deterministic generated polynomial expressions plus 150 partial
expressions sampled at domain boundaries. Exact point evaluations
in those tests are regression evidence; the engine relies on checked inference
paths, not those samples. The module is included in `npm test`.

[torre-numerica.test.ts](../../tests/modules/torre-numerica.test.ts) adds 28 tests:
400 generated rational-law trials, 800 IEEE bit-pattern trials, 51 rational roots
of reducible polynomials, 300 generated normalization inputs and 200 partial
expressions with independently checked trajectories, plus adversarial interval,
hash, sign, exception, budget and IEEE grouping cases. These are regression and
property-based evidence, not a formal proof or differential CAS oracle.

[procedencia.test.ts](../../tests/modules/procedencia.test.ts) adds 18 tests for
explicit profiles, decimal/scientific digit preservation, written-fraction syntax,
negative-base and zero-power domains, log degeneracies, degree conventions,
tampered transport nodes and conservative unknown provenance. Generated evidence
includes 200 decimal exponents and 120 complete opt-in reading/normalization/
verified-search/transport paths. Production visual behavior and a complete
cross-profile corpus migration are not certified by these tests.

[ambitos-problemas.test.ts](../../tests/modules/ambitos-problemas.test.ts) adds 26
tests for scopes, nested shadowing, dependent bounds, simultaneous substitution,
fresh names, alpha comparison, unsupported inputs, cycles and growth limits.
It includes 250 generated capture/renaming cases and 160 generated solution
congruences with tampered counterparts. Relation tests cover domain holes, local
versus global certificates, sides, invalid neighborhoods, foreign assumptions,
predicate/unknown/restriction changes and degenerate specialization. These are
executable regressions and properties, not a mechanized proof of the algorithms.

[proveedores-exactos.test.ts](../../tests/modules/proveedores-exactos.test.ts)
covers exact extraction, retained domain holes, false certificates, square-free
factorization, repeated-pole partial fractions, half-open isolating intervals,
radical sign selection and internal resource exhaustion. Generated evidence
includes 180 polynomial families checked by reconstruction/Bézout and 80 rational
root families with multiplicities. These tests use exact identities and an
existing polynomial implementation for cross-checks, not numeric sampling as proof.

[supuestos-relacionales.test.ts](../../tests/modules/supuestos-relacionales.test.ts)
adds 36 tests for relational signs, strict cycles, exact endpoints, disjunctions,
integer constraints, degenerate cases, immutable assumptions, proof-context
isolation, nonzero local centers, regularity and complex principal cuts. It
includes 120 generated rational transitivity/contradiction families and 100
disjunction/integrality families. Tests reconstruct/check exact consequences;
they do not promote sampling into a proof or certify a general condition solver.

[preparacion.test.ts](../../tests/modules/preparacion.test.ts) adds 24 tests,
including 60 families exercised through all six profiles. They cover variable-
dependent scoring, proof reconstruction, pending calculus obligations, isolated
parameter cases, bound-body preservation, retained restrictions and coordinate
order, inequality orientation, local/global proof separation and batch limits.

[calculo-certificado.test.ts](../../tests/modules/calculo-certificado.test.ts)
adds 29 tests for the symbolic parameter family, its separate logarithmic case,
the radical coefficient and integral value, both input profiles, exact decimal
bounds, independent additive constants and general sum/power rules. Forty
deterministic parameter assignments exercise coefficients of both signs,
36 power cases with rational/integer exponents and four separately constructed
logarithmic cases at `d=1`. The original formula at `d=1` is checked as undefined
in separate adversarial tests. Domain holes, conjugate degeneracy,
interior poles, variable scope, altered primitives/values/contexts, clock/AST/bit
limits and cancellation are checked independently. This is executable regression
evidence backed by symbolic certificates, not external proof-assistant verification.

[presentacion-certificada.test.ts](../../tests/modules/presentacion-certificada.test.ts)
adds 23 tests for exact notation, unchanged domain holes, principal versus rational
powers, sign/grouping, explicit bases, safe names, cycles and resource limits,
visible assumptions, exact/reversed bounds, verified alternative forms, consumer
context isolation, false calculations and cancelled verification. Twelve generated
exact family assignments check that operator and Barrow rows repeat the same value.
These are presentation regressions backed by the E14 symbolic verification, not
sampling as proof or production activation.

Before further activation: migrate each input consumer to the explicit provenance contract;
connect production problem/binder types to the scoped calculus API; implement
and certify further algebraic providers; calibrate consumer-specific utility;
validate native browser worker cancellation and memory in the host; validate operator, bounds, primitive and
result presentation against production behavior.

[ejecucion-simbolica.test.ts](../../tests/modules/ejecucion-simbolica.test.ts)
adds 23 tests for retained-data budgets, deterministic diversity, monotonic clocks,
context/condition/budget isolation, full keys under hash collisions, cloned cache
results, LRU eviction, invalid budgets before deadline clamping, and verified exact
provider/calculus storage. [worker-simbolico.test.cjs](../../tests/worker-simbolico.test.cjs)
adds ten integration tests including termination after confirming that synchronous
blocked code started on a real worker thread. Thread-based evidence is separate
from browser/Obsidian integration and from physical heap guarantees.

E17 adds typed generated properties and a separately produced SymPy 1.14.0 exact
corpus. The normalizer/search verifiers remain the acceptance mechanism; external
agreement and exact point evaluations are testing evidence. Source-mapped coverage
now includes the Node worker suite, with explicit limits for forced termination.
See [symbolic validation](symbolic-validation.md) for counts, measured coverage,
reproduction commands and the reconciled comparison domain. Further production
consumer activation remains gated independently.

## General differential jobs

The expansion executor now supports forty-two operation kinds, including
`derivada-general`, `gradiente-general`, `jacobiano-general`,
`hessiano-general` and `derivada-implicita`. Each new differential job uses an
independent forward-mode verifier after registry-based generation. Generation
and proof share one deadline and arithmetic/reservation counters; proof failure
cannot publish or populate the cache. The verifier binds the original problem,
variables, derivative order and matrix dimensions, checking candidate domains
before exact rational identities over opaque nonlinear atoms.

The polynomial jobs also retain explicit lex/grlex/grevlex orders.
`ceros-polinomicos` checks a structural zero-set reduction of total rational
polynomials: `F=c*product(f_i^m_i)` and `G=product(f_i)`, with nonzero rational
unit and positive integer multiplicities, or the all-zero polynomial. Admission
visits original children before cancellation. At most twelve exposed factors
are offered; nontrivial sums stay atoms. The independent checker accepts other
valid factorizations without generating them. Generation and proof share one
resource session and cache contract. This is zero-set equivalence, not equality
of polynomial values or ideals, and not full multivariate factorization.

`cambiar-orden-groebner` checks a bounded FGLM conversion against the original
generators and the requested target order. The existing `groebner` request
accepts an optional `ordenInicial` for generation followed by conversion in one
resource session. These choices remain part of the cache key. Positive-dimensional
conversion and quotients larger than 32 remain outside this fragment.

The `radical-ideal` job computes the ordinary radical of an admitted finite
ideal over Q, retaining original-basis, coordinate-annihilator membership and
square-free factor evidence. Its independent checker accepts alternative
annihilators and does not generate dependencies or factors. The
`sistema-polinomico-refinado` job preserves direct shapes, then uses this
reduction, an alternate coordinate and bounded rational separators for finite
nonshape ideals. The checker separately proves zero-set preservation and the
extended shape's complete real-root projection. Implicit output retains null
coordinates. Both jobs share generation/proof resources and checked caching.

The `ecuacion-radical` job admits Q arithmetic, integer powers and principal
real roots with optional checked finite-ideal refinement. Original algebraization
equations remain intact; separate ordinary-radical/projection evidence binds
the complete real zero set after removing auxiliary multiplicities. Every branch
still passes raw-source field evaluation, including inverses and principal-root
signs. Coordinates follow the verified projected system's variable order.
Removing the refinement proof cannot authorize an equal-ideal claim.
The admitted source uses principal
real roots of indices 2..8 in one declared variable, with at most five distinct
root/inverse auxiliaries. Original domain constraints survive before any
cancellation. Complete finite polynomial shapes retain every real candidate
and a checked acceptance mask; unresolved projection is explicitly conditional.
An independent checker validates offered local algebraization identities and
reevaluates the raw original in each exact real field, without elimination or
root isolation. The `sistema-radical-afin` job binds a complete rational affine
line and simultaneous substitution for n equations in n=2..6 variables when
all but one equation are total affine. Its checker validates both the line and
every composed coordinate. Both jobs share resource sessions through proof.

The `hermite-racional` job returns a polynomial primitive, a proper rational
part and a remainder with square-free denominator. Its separate checker binds
the original exclusions and proves the differential identity without invoking
the generator. The existing `integral-racional` job also admits pure-rational
Hermite primitives with higher-degree factors and logarithmic primitives for
rational residues, together with admitted quadratic/arctangent parts. All
primitive branches check the proposed derivative and candidate domain
independently, without regeneration or factorization. Conjugate norms use
unreduced numerators and exact Sturm checks retain original holes. Both jobs share all
generation/proof resources and use checked caching and real worker transport.

The `integral-racional-raices` job completes the rational logarithmic remainder
as a structured real elementary primitive with implicit algebraic constants.
For the square-free Hermite N/S, residues r satisfy r*S'-N=q*S. The independent
checker binds the original Hermite decomposition and domain, then checks this
polynomial identity; it does not generate an inverse, factor or isolate roots.
All real roots contribute log absolute values; all upper-half-plane roots
contribute twice the real part of a principal complex Log term. Thus every
complex root is represented through conjugate pairing, with no branch cut on
the real path. Other valid representatives modulo S are accepted. Generation,
proof and checked caching share the existing budgets. A separate bounded
presenter rechecks the value and displays both sums and the original exclusions.
The scalar AST and indefinite-integral UI are not extended by this job.

The separate `integral-definida-raices` job evaluates the complete root primitive
as an exact constant at rational or signed infinite endpoints. Its independent
checker proves source-bound ordinary convergence, finite quotient identities,
separate cancellation of the complete residue trace at each infinity, and the
negative-infinity principal-log phase. Positive infinity has logarithmic limit
zero; negative infinity has limit `2*pi*Im(sum_{Im(a)>0}r(a))`. The fixed syntax
and Hermite denominator divisibility prove continuity over original removable
holes. No factorization, isolation, inverse generation or endpoint regeneration
occurs in verification. Value weights may split/reorder and residues may differ
modulo S. The checked constant presenter retains separate principal Logs and
the explicit phase. The bounded `integralDefinidaExactaTexto` consumer tries
compact scalar output and then root sums in one resource session; its exact
constants now reach the existing 2D value panel. Numerical projection retains
its own approximate provenance and may be absent at infinite endpoints. General
algebraic/transcendental endpoints and root-sum scalar-AST parsing remain pending.

`primitivaIntegralDefinidaExactaTexto` reuses the compact scalar primitive first
and extends its grammar with the checked complete root primitive. The full
source/convergence/endpoint certificate is independently checked before bounded
primitive presentation; all attempts and proofs share one resource session.
The existing Barrow consumer now admits these primitives at finite bounds,
infinite tails and original removable holes. Root sums bind alpha; gamma/delta
bind their endpoint limits, avoiding ambiguous reuse of alpha. The written
integration variable and exact rational endpoints survive host presentation.
The independent reference reads the entire printed primitive and Barrow wrapper,
checks rational-function identities, root selections and residues modulo S,
and rejects incorrect endpoints, signs, branches and appended text.
This adds no indefinite-integral UI or scalar root-sum curve evaluation.

The `convergencia-racional` job classifies ordinary Q(x) integration on closed
rational finite intervals or signed infinite endpoints. Its certificate binds
the reduced fraction and every original exclusion, complete real roots of
true-pole and removable-hole polynomials, interval membership, orientation and
degree decay. Independent verification uses Sturm counts and exact identities,
without repeating root isolation. Any real pole in the interval diverges;
infinite tails of a nonzero fraction converge absolutely iff deg(D)-deg(N)>1.
There is no Cauchy principal-value convention. Degenerate finite intervals
require original definedness. The bounded text consumer shares Hermite
admission/resources and now protects the existing defined-integral panel from
false finite quadrature across poles. Removable holes use a certified exact
continuous extension when its primitive is admitted, otherwise a numerical
extension with explicit approximation provenance. General infinite-tail values
and nonrational convergence remain outside this increment.

The `integral-definida-racional` job adds exact ordinary definite values for
the admitted rational primitive fragment. It preserves the original convergence
certificate and verifies the primitive again on the reduced continuous domain:
having a correct derivative only away from an original hole is insufficient,
because an arctangent composition can jump there. A checked rational/log/atan
decomposition supplies endpoint certificates. Polynomial quotient identities
bind finite values and infinite leading germs; the rational primitive part uses
independent rational-limit verification. Logarithmic growth must cancel at
each endpoint separately. Selected-root exact quadratic signs determine
principal arctangent limits, without floating branch selection. The checker
does not invoke integration, primitive decomposition or germ generation.

The bounded text adapter carries the same resource session through all proofs
and exact writing/re-reading. The existing value panel uses these certified
constants, including admitted infinite tails and holes, while unsupported
rational quadrature retains approximation provenance. General algebraic
residues, multiple independent roots per argument, nonrational integration and
arbitrary endpoint asymptotics remain pending. This does not enable an
indefinite-integral block.

`primitivaIntegralDefinidaRacionalTexto` exposes the same proved primitive to
the improper Barrow view. Both native presentations must have the identical
domain-preserving structural normal form; endpoint certificates are not
recomputed merely to change typography. The panel displays two independent
endpoint limits, with the original orientation and integration variable.
Finite sides and signed infinities come from the certificate, and exact rational
bounds bypass compatibility arithmetic. Fresh Greek bound symbols avoid
capture. Only successful presentations enter a bounded private cache;
unsupported, divergent and interrupted requests do not. Proper intervals retain
their existing presentation path, and indefinite-integral UI stays deferred.

These results carry sufficient open regularity conditions and original
definedness, rather than a maximal differentiability-domain claim. The two
implicit identities include `F_y!=0`. The real worker tests recheck returned
values outside the worker, distinguish variables/orders in keys and ensure
client mutation cannot change cached values. The bounded scalar 2D differentiator now uses the
exact text adapter after polynomial admission; this does not validate the native
Obsidian lifecycle.

`verificarDominioDiferencialGeneral` separately proves original definedness from
declared conditions, without assuming the original is defined. The new
`presentarDiferencial` API requires that proof, verifies the differential result,
retains dimensions/variables/order and the implicit F=0 condition, and checks
scalar/condition text on exact re-reading. Registered fixed/variable arities
share the exact LaTeX writer. Optional numerical strings encode the sufficient
conditions in a single real domain wrapper; their condition expressions must
also be defined. Presentation, verification and writing share the caller's
resource session. The separate `derivarElementalTexto` consumer now serves the
admitted scalar 2D panel and uses one session through exact proof, compatibility
format proposals, structural re-reading and guards. Necessary-definedness and
condition-implication proofs remove only redundant restrictions. `dom` is read
as a typed condition for successive derivatives. Acyclic polynomial square
relations certify compact fractions without choosing signs; branch and candidate
domain checks still precede algebra. Matrix/implicit host integration remains
separate.
