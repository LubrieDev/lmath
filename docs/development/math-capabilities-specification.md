# Mathematical capability specification (P0)

[Documentation index](../README.md) · [Testing](testing.md)

## Canonical contracts

The [existing capability manifest](../../tests/referencia/cas-capabilities-v1.json)
is the single inventory of current mathematical operation families. P0 extends
that manifest in place; this guide defines how to interpret and verify it rather
than copying its entries into another table. The function registry remains the
source of function-level metadata. Neither this manifest nor a registry entry
claims universal mathematical coverage or complete migration of its consumers.

The original 74 family identifiers and their recorded guarantees remain intact.
Eight previously unlisted foundations/consumers are described in the same
manifest: numeric values, real algebraic arithmetic, own symbolic reading,
expression structure, scoped terms/problems, compound quotient presentation,
historical general numerical evaluation and adaptive numerical quadrature.
These entries document existing code; P0 implements no mathematical capability.

Subsequent verified implementations extend this same manifest. The bounded
elementary infinite-tail consumer adds one family after P0; its exact fragment,
separate optional numerical projection, limits and executable acceptance cases
live in that entry. The original 82 contracts remain intact. Static validation
of the additional entry is separate from its mathematical and host test runs.

Every family has the following contract fields:

| Field | Meaning |
|---|---|
| `id` | Stable identity of the operation family; multiple families can share APIs when they have different input fragments or guarantees. |
| `facade`, `apis` | Callable value exports from the existing `core` or `legacy` facade. `facade: module` plus `module` records an existing operation outside those facades, without moving or exporting runtime code. |
| `adoption` | Existing consumer activation, separate from algorithm availability and independence. Historical mentions of other consumers are not approval to change them. |
| `domain` | Input universe, coefficient domain, source-definedness and branch/scope interpretation. |
| `exactness` | Nature of the result: exact, approximate, certified enclosure, structural or mixed historical behavior. |
| `completeness` | What a completed computation covers; independent of exactness and candidate validity. |
| `conditions` | The operation contract, sufficient hypotheses, resource/admission limits and relevant compatibility behavior. |
| `unsupported` | Limits of this family/provider, not a claim that the capability is absent everywhere in LMath. |
| `relatedCapabilities` | Links to existing complementary providers where relevant; these do not silently widen this family's admission. |
| `acceptance.success` | Mathematical or behavioral property that an accepted result must satisfy. |
| `acceptance.boundary` | Exceptional, endpoint, precision, degeneracy or domain cases that must retain their declared behavior. |
| `acceptance.rejection` | Invalid proposals, unsupported inputs or interrupted computations that must not be reported as stronger success. |
| `acceptance.tests` | Existing test modules that exercise the contract. They remain the executable cases and expected outcomes; no golden results are regenerated. |

Schema 1 and the original manifest version are retained: the new specification
metadata is additive. `specification.version` versions this contract layer.
Existing runtime inventory tooling also understands module entry points.

## Shared mathematical obligations

Interpret each family's criteria together with these obligations, only where
that operation actually promises the corresponding guarantee:

- Exact written integers and decimals retain their rational value. A calculated
  binary64 value remains explicitly approximate; provenance cannot be recovered
  by rounding it to a nearby integer or fraction.
- Simplification preserves the original partial domain, or exposes and checks
  the conditions of its narrower claim. Cancelling a denominator never erases
  its exclusions. Undefined operands survive multiplication by zero.
- Real and complex requests are explicit. Complex principal roots/logarithms
  retain their cuts and origin conventions. Structural interpretation of a
  symbol does not implicitly assign it a complex value.
- Equality of expressions, equality of solution sets and equality in a local
  punctured neighborhood are different relations. A hash or overlapping
  numerical enclosures proves none of them.
- Exactness, certificate validity and solution completeness are independent.
  Candidate substitution checks soundness; completeness needs a coverage,
  counting or branch argument within the declared family.
- Precision is the actual API's precision contract. Certified real evaluation
  accepts absolute OR relative tolerance; supplying both selects the maximum
  tolerance. Relative-only zero needs an exact singleton. Adaptive quadrature's
  error estimate is not a certified enclosure or a convergence proof.
- Preserve each current result protocol. Exact/approximate/partial outcomes,
  unsupported requests, invalid inputs, cancelled work and exhausted resources
  must not be conflated. Some compatibility wrappers currently return `null`;
  P0 documents this rather than introducing the P1 result envelope.
- Shared resource sessions cover generation, verification and relevant
  presentation. Changing strategy cannot restart an exhausted session. Unexpected
  programming/callback errors must not be disguised as capability failures.
- Keep the productive elementary consumer's 24-ms cap. Do not increase limits
  or regenerate golden results to satisfy a contract check.
- Exact output and typography are separate concerns: verify actual emitted text
  and LaTeX, preserve justified grouping/branches and use conventional implicit
  multiplication, including `6\pi^{\pi}`.

## Numerical, symbolic and certified evaluation

The fast real compiler consumes the existing operational numerical IR. It
prepares once and samples binary64 closures; association, direct division and
signed zero matter. Static exact power metadata can be prepared before sampling,
but no exact simplification or certificate generation belongs in each sample.
Its currently admitted grammar and two-variable limit are explicit in its entry.

The compiler's default `trazado` profile keeps IEEE infinities as tracing signals.
The opt-in `finito` profile rejects nonfinite inputs and intermediate results
using the same emitter. Its NaN is a computational rejection, not a proof of
undefinedness: a defined expression such as `1/exp(1000)` has an overflowing
intermediate, although its final binary64 rounding is zero. This profile remains
separate from certified real evaluation and has not replaced the plugin's
constant evaluator. The separate diagnostic entry uses the same emitter and
records numerical guards, indeterminacy and overflow without erasing them under
outer operations. It can preserve compensated overflow (such as `1/exp(1000)`),
returning a binary64 approximation with observations. These observations prove
neither original-domain membership nor correct final rounding. For example,
`1/log(exp(1000),e)` retains the historical IEEE result zero and a range warning,
although its real value is 1/1000. Certified real evaluation is a different API.

The existing constant consumer now uses diagnostic preparation for admitted
normalized scalar syntax. Rejected/indeterminate/range results return null;
only `no-soportado` from preparation retains the compatibility route. Calculated or
closed nonrational exponents, additional constants and unsupported syntax remain
on that route. Exact static power metadata also requires a compatibility
gate for historically computed binary64 exponents.

`leerProgramaNumericoAcotado` exposes the existing reader through the bounded
operation contract. It separates calculated IR, unsupported notation, invalid
input, cancellation and exhausted resources. `leerProgramaNumerico` remains
the nullable compatibility projection. The same 24-ms, 4096-bit, 2048-node and
64-level ceilings apply, with the existing 48 nested-group limit. Validation
precedes capping requested budgets; children share counters, cancellation and
failure with their parent. The time budget now includes lexical admission.
Constant preparation shares these caps through its admission and compilation;
invalid, cancelled or exhausted preparation cannot activate MathJS. The old
rational exponent provider still uses `no-soportado` for some undefined and
nonrational expressions: this conservative classification is retained and
does not authorize a theorem about their domain.

Symbolic operations consume the own exact AST and context, returning expressions,
structured mathematical values, families or problems. Formal terms with bound
variables are already implemented; representing an integral or sum does not
claim that every such term can be evaluated.

Certified evaluators return rational intervals or complex rectangles plus
source-bound witnesses. They provide final-width guarantees for admitted inputs,
not a general fast numeric backend or a general multiprecision floating type.
The historical general evaluator still uses MathJS outside native admission.
Own algorithms that consume MathJS-shaped nodes remain structurally coupled.

## Verifying P0 without changing mathematical evidence

Run the focused specification checks:

```sh
node tools/check-cas-capabilities.cjs
node --test tests/cas-capabilities.test.cjs
node tools/check-docs.cjs
```

The contract checker reads TypeScript syntax without importing implementations.
It checks required fields, unique identities, actual callable facade/module
exports (including re-exports), existing test declarations, at least one declared
API identifier in each family's bound test modules, and related-family
references. Its adversarial tests remove fields, invent APIs, use type-only
exports, break evidence bindings and forge capability links. These checks do
not bundle code, run mathematical cases, write reports or load MathJS/Obsidian.
The focused tests are also included by the existing tooling test entry point.

A static PASS establishes contract structure and traceability. It does not prove
that the named tests passed, that every criterion is logically entailed by those
tests, or that runtime/visual/performance acceptance is complete. A mathematical
change must run the affected existing tests and independent references according
to [testing](testing.md); record the source/artifact identity and untested scope.
Historical reports keep their original hashes, dates and scope. In particular,
the existing full native-corpus failures are not converted into a PASS by P0.

Compatibility comparisons against MathJS and independent exact/high-precision
references have separate roles. Actual rendered LaTeX, observed seeded slider
values, desktop timing and mobile behavior are also separate evidence levels.
Measure sequentially with stable sources; separate cold/warm calculation, cache
lookup and prepared samples, reporting p50/p95 and coverage.

Retain the established 9/5 deep fraction, parameter roots, exact integral 3,
trigonometric divergence, system button and compound-integrand regressions.
The corresponding existing regression modules remain unchanged.

## Maintenance and completion

Before declaring a gap, inspect the API, implementation, consumer and tests, then
follow related providers. For example, rational series limits do not remove
elementary series already implemented elsewhere; rational primitive limits do
not remove root-sum primitives; rational linear-provider limits do not remove
parameter/algebraic linear solvers.

When changing a family's mathematical contract, update its canonical entry and
the existing relevant tests in the same delivery. Add a family only for a
distinct operation/contract, never to recount the same API in another inventory.
Do not change old result expectations just to match an implementation.

P0 is complete when every canonical family has its domain, guarantees, limits,
three acceptance criteria and valid source/test bindings; the focused gate and
documentation checks pass; and the delivery states which mathematical tests
were actually executed. This is specification completion, not a claim of
universal CAS coverage or MathJS independence. Resource consolidation, result
API redesign, package extraction and runtime migration belong to later stages
and are outside this delivery.
