# Algebra, notation, and evaluation

[Documentation index](../README.md) · [Solver](solver.md) · [CAS boundaries](cas.md)

## Responsibility and entry points

`src/algebra/` implements the current notation and expression pipeline. Production
consumers in the host use exports from
[CAS/api-legado.ts](../../src/CAS/api-legado.ts).

| Implementation | Role |
|---|---|
| [parser.ts](../../src/algebra/parser.ts) | User notation to mathjs-compatible text; unsupported-command detection |
| [evaluador.ts](../../src/algebra/evaluador.ts) | Scoped, single-variable and two-variable evaluation; constant evaluation |
| [compilador.ts](../../src/algebra/compilador.ts) | Native numerical compilation, guarded powers, differential validation |
| [cacheAcotada.ts](../../src/algebra/cacheAcotada.ts) | Bounded LRU storage for immutable normalization and validated native preparation |
| [potenciaRacional.ts](../../src/algebra/potenciaRacional.ts) | Exact literal exponent recognition and real rational powers |
| [constantes.ts](../../src/algebra/constantes.ts) | Shared function implementations and domain/sign helpers |
| [simplificar.ts](../../src/algebra/simplificar.ts) | Simplification and validation of candidate results |
| [formato.ts](../../src/algebra/formato.ts), [expr/](../../src/algebra/expr/) | Expression utilities, canonical text, fractions, signs, expansion and radicals |
| [latex.ts](../../src/algebra/latex.ts), [latex/](../../src/algebra/latex/) | Presentation of expressions and equations |
| [degeneradas.ts](../../src/algebra/degeneradas.ts) | Detection and classification of degenerate functions |

## The input contract

The expression helpers share the existing mathjs node representation; they do
not introduce a second expression tree for presentation.

| Helper | Contract |
|---|---|
| [expr/nodo.ts](../../src/algebra/expr/nodo.ts) | Node constructors and flattened signed terms/numerator-denominator factors; preserve grouping when serializing a factor |
| [expr/fracciones.ts](../../src/algebra/expr/fracciones.ts) | Exact fraction reduction and fraction normalization |
| [expr/combinarFracciones.ts](../../src/algebra/expr/combinarFracciones.ts) | Shared fraction combination and nesting-depth measurement |
| [expr/constantesExactas.ts](../../src/algebra/expr/constantesExactas.ts) | Protect exact coefficients and decimal powers while other algebra runs |
| [expr/diagnosticoConstante.ts](../../src/algebra/expr/diagnosticoConstante.ts) | Inspect constant children before cancellation so undefined/non-real factors keep their diagnostic |
| [expr/valorConstante.ts](../../src/algebra/expr/valorConstante.ts) | Evaluate scalar arithmetic through exact rationals before falling back to numerical evaluation |
| [expr/expansion.ts](../../src/algebra/expr/expansion.ts) | Estimate expansion cost before invoking rationalization; decline excessive expansion |
| [expr/radicales.ts](../../src/algebra/expr/radicales.ts) | Reduce supported radicals and recover notable symbolic constants |
| [expr/signos.ts](../../src/algebra/expr/signos.ts) | Conservative possible-sign masks for domain-sensitive rewrites |
| [expr/compactar.ts](../../src/algebra/expr/compactar.ts) | Flatten nested fractions only when depth improves and exclusions are retained |
| [expr/sumasTrigonometricas.ts](../../src/algebra/expr/sumasTrigonometricas.ts) | Bounded harmonic compaction without introducing denominator zeros |
| [latex/agrupaciones.ts](../../src/algebra/latex/agrupaciones.ts) | Grouping hierarchy, function arguments, signs and safe radical products |
| [latex/signosFraccion.ts](../../src/algebra/latex/signosFraccion.ts) | Extract explicit numerator/denominator signs without assuming the sign of a symbolic expression |
| [latex/nodoATex.ts](../../src/algebra/latex/nodoATex.ts) | Render existing nodes with the shared rational-power/radical policy |
| [latex/ordenPolinomio.ts](../../src/algebra/latex/ordenPolinomio.ts) | Descending polynomial order for typography |

### Normalization order

User text passes through `normalizarEntrada`, then
[insertarProductoImplicito](../../src/engine/parsing/productoImplicito.ts), before
compilation. The latter distinguishes protected function names from ordinary
products such as `xy`. Configuration lines and declared parameters are handled
by the block layer before this sequence.

`compilarExpresion(expr)` takes **already normalized** text and returns
`(scope: Record<string, number>) => unknown`. Parsing can throw. The returned
function catches evaluation errors as `NaN`, but may return non-number mathjs
values. Callers must narrow the result; a cast to `number` is not validation.

`compilarFuncion(expr, variable)` and `compilarCampo(expr, varX, varY)` try native
compilation and fall back to the guarded mathjs evaluator. Their result type also
remains `unknown`. `evaluarConstante(raw)` handles the complete input sequence and
returns a finite real number or `null`; it is appropriate for a vector component
or a finite bound, not a function with free variables.

Normalization and successful native compilation now use separate bounded
preparation caches. Keys retain the complete input and variable bindings; parameter
values and numerical results are not cached. General mathjs closures and public
function wrappers remain independent. Scalar evaluation copies only the injected
bindings referenced by its rewritten tree, while other ASTs keep the full injected
scope. See [performance](../development/performance.md) for cache limits, measured
cost and the exact comparison corpus.

## Mathematical and presentation boundaries

### Current notation edge cases

The production parser is a bounded notation reader, not a complete TeX parser.
A direct trigonometric function whose argument is just a number reads it in
degrees, however the number is written:

| Input | Production interpretation |
|---|---|
| `sin(30)`, `sin( 30 )` | 30 degrees |
| `sin(1/2)`, `sin(1 / 2)`, `sin(.5)`, `sin(5e-1)` | Half a degree |
| `\sin \frac{1}{2}`, `\sin\frac{1}{2}` | Half a degree, with or without the space after the command |
| `\sin(1\,\mathrm{rad})`, `\sin 1\text{ rad}` | One radian; the unit is read as a factor 1, so the number is no longer bare |
| `sin(1+1)`, `sin(2*1)` | Radians; a calculation is not a bare number |
| `sin(1e2)` | 100 degrees |
| `sin(sin(30))` | The inner 30 is in degrees; the outer argument is a calculation, in radians |
| `\frac{1}{2}`, `\frac {1} {2}`, `\sqrt[3]{8}`, `\sqrt [3] {8}` | The same value, with or without spaces between a command and its groups |

For portable angle intent, use explicit degrees (`30°`), or `\mathrm{rad}` or an
expression containing `pi` for radians. The replacement
reader's explicit `lmath` profile is a separate contract.
These differences need compatibility regressions before changing the parser.

Power, real absolute value and direct trigonometric guards are installed on the
expression tree before mathjs compilation. Nested rewrites matter: replacing a
parent node without visiting its children can bypass a guard.

Literal rational exponents are reduced before deciding their real domain.
`x^(2/3)`, `x^{2/3}` and `x^\frac{2}{3}` agree, including negative inputs.
An odd reduced denominator permits negative bases; an even denominator does not.
Negative exponents exclude zero. Decimal exponents are not guessed to be fractions.
`log(value, base)` requires a positive argument and a finite positive base other
than one, in both evaluation routes. Domain extraction also records base conditions.

Indexed identifiers such as `x1` and `x_1` remain single symbols, not `x*1`.
They require a value in the evaluation scope; preserving an identifier does not
make it a supported graph coordinate. Plain `xy` remains an implicit product.

`2e` is the implicit product of two and Euler's constant; `2e5` is scientific
notation. Both `x mod 3` and `mod(x,3)` use the divisor's sign for the remainder.
Keep the word operator when normalizing: `%` also has percentage syntax in
mathjs, which makes a following sign ambiguous.

The intended plotting contract treats non-finite values as absent points, including
operator `0^0`. An explicit mathjs call `pow(0,0)` currently returns `1`, since it
does not pass through the operator rewrite. The generic mathjs and native remainder
paths also retain floating residue around decimal quotient boundaries:
`mod(0.3,0.1)` returns approximately `-5.55e-17`, not an exact zero. Do not infer
exact arithmetic from these scalar numerical calls.
Exact arithmetic lives in [math](math.md) and the [new CAS](cas.md);
ordinary numerical evaluation remains floating point. Domain fidelity is an
independent requirement from approximate value equality.

The LaTeX writer is a presentation layer, not a semantic oracle. A plausible root
symbol does not establish that the evaluator preserved the corresponding branch.
Known notation differences are listed in [limitations](../KNOWN-LIMITATIONS.md).

Exact constant normalization reduces bounded integer powers of real radical
monomials whose squares are rational, including reciprocals and negative bases.
Integral operator and primitive presentation can then rationalize constant
binomials and expand constant numerators within the existing expansion budget.
For example, the coefficient `64/(2/sqrt(3)-1/sqrt(5))` becomes
`(640*sqrt(3)+192*sqrt(5))/17`. Candidates must improve the displayed form and
pass the value/domain comparison; zero denominators and non-real roots keep
their diagnostics. Variable powers retain their existing domain policy.
After candidate selection, integral presentation distributes a nonzero rational
factor over a constant denominator sum, preserving term order: `2*(32-4*sqrt(2))`
becomes `64-8*sqrt(2)`. This exact distributive pass keeps denominator zeros,
uses the 16-term budget and safe integer coefficients, and leaves variable
denominators, powers and products of sums unchanged.

## Compact fractions and trigonometric sums

Fraction signs are normalized on the presentation AST, before emitting LaTeX:
`(-a)/b` and `a/(-b)` become `-\frac{a}{b}`; two explicit negative signs cancel.
This includes signs in products, function arguments and powers. It does not infer
the sign of an unknown variable or pull the minus from just one term of a sum.
Sign alternatives retain grouping: `pm(-x/2)` is displayed as `±(-x/2)`.
Signs are also collected across a whole product: `(-x/2)*(-y/3)` displays two
positive fractions multiplied together. A sum's common explicit minus may move
out only when every term carries it: `(-x-y)/(-z)` becomes `(x+y)/z`.

[compactar.ts](../../src/algebra/expr/compactar.ts) reuses the existing fraction
combiner inside function arguments, where the old top-level pass stopped. For
example, `atan((sin(x)/2+cos(x)/3)/5)` becomes
`atan((3*sin(x)+2*cos(x))/30)`. Candidates must reduce fraction depth, stay within
the size budget, preserve structural domain conditions, and pass the shared value
and domain comparison. This runs after general simplification and is also used by
solved-equation presentation and the shared LaTeX path, including integrals.

Structural checks matter in several variables: `(a/b)/(c/d)` cannot simply become
`a*d/(b*c)`, since that would discard `d != 0`. Such cases retain their restrictions
and may remain nested. Combining is limited to subtrees of at most 128 nodes and
integer-power magnitude at most 16, with output length at most twice the input
plus 32 characters. Flat sums of fractions are not combined merely to force a
single denominator.

[sumasTrigonometricas.ts](../../src/algebra/expr/sumasTrigonometricas.ts) recognizes
complete groups of 3–64 sine or cosine terms whose arguments are positive integer
multiples of the same symbol, equally spaced, with matching signs. A common exact
scalar phase and equal or symmetric scalar amplitudes are supported. Scalars use
finite arithmetic over numeric literals and named real constants, without function
calls or free symbols. Their original trees preserve fractions and constants such
as pi. Multipliers are bounded by 1,000,000. It pairs endpoints using the
sum-to-product identities and repeats on the remaining cosine sum. A candidate is
accepted only when both its trigonometric call count and whitespace-free expression
length decrease. Missing harmonics, asymmetric coefficients and mixed phases are
not guessed into a progression. Separate sine/cosine and variable groups are
processed independently. This is bounded simplification, not a claim to find
the shortest possible expression.

For example:

```text
sin(x)+sin(2*x)+sin(3*x)+sin(4*x)+sin(5*x)+sin(6*x)+sin(7*x)
  = sin(4*x)*(2*cos(2*x)*(2*cos(x)+1)+1)
2*sin(x)+3*sin(2*x)+2*sin(3*x)
  = sin(2*x)*(4*cos(x)+3)
```

This identity is valid for every real `x`. The alternative
`sin(7*x/2)*sin(4*x)/sin(x/2)` needs an exceptional case at `x = 2*k*pi`; it is not
substituted automatically because it would introduce holes. Solving the same sum
plus `tan(y)=0` retains `y=atan(-sum)+k*pi`, with integer `k`, and uses the compact
product inside the inverse tangent. The evaluator and source note retain the
original mathematical meaning. Tests cover the exceptional points, both signs,
even/odd progressions, periodic branches, nested fractions and repeated simplification.
The release regression suite also samples four variables independently, including
zero denominators and negative radicands, rather than tying their values together.

### Grouping, function powers and safe root products

Nested additive factors use visible outer square brackets when their contents
already contain parentheses. A further outer level uses braces; deeply nested
groups can reuse parentheses. The seven-sine result therefore displays as
`sin(4x)[2cos(2x)(2cos(x)+1)+1]`, including inside the inverse tangent when solving.
This is an AST presentation pass in `latex/agrupaciones.ts`, shared by graph,
simplification, solved equations and calculus. It does not alter function argument
delimiters, interval notation or the evaluable expression.

Negative constant powers of named functions display as reciprocals:
`sin(x)^(-1)` is `1/sin(x)`, never `arcsin(x)`. Positive readable rational powers
use the shared radical policy before function-power notation. Symbolic powers
group the whole function, `(sin x)^n`, so a negative value of `n` cannot suggest
an inverse function. Logarithms with an explicit base also group their whole base.

Even-index roots are combined only when both radicands are known nonnegative or
one is known strictly positive. One merely nonnegative radicand is insufficient:
`sqrt(x^2)*sqrt(y)` must not become `sqrt(x^2*y)`, which would invent a real value
at `x=0, y<0`. Odd-index roots retain their real-root semantics.

The production parser accepts generated scalable brackets/braces and `bigl`/`bigr`
grouping, residual TeX grouping braces, powers of inverse functions, and logarithms
with atomic or nested arguments and an explicit base. The inverse convention
`sin^{-1}(x)` applies only to exponent `-1`, not a prefix of `-10` or `-1.5`.
Regression tests parse the emitted LaTeX and compare values and real-domain
membership over a grid, including zeros and negative inputs. This does not claim
support for every possible TeX command or optimal simplification of every formula.

## Decimal exponents and readable radicals

All decimal exponents are considered, regardless of the number of decimal places.
More digits do not imply a simpler rational: `0.625 = 5/8`, whereas
`0.555 = 111/200` and `0.333 = 333/1000`, never `1/3`. The shared policy lives in
[potenciaRacional.ts](../../src/algebra/potenciaRacional.ts). It uses
`math/racional.desdeDecimal` and its BigInt GCD; it does not approximate a decimal
with a nearby fraction. `analizarDecimal` counts decimal places, including trailing
zeros and scientific notation. The current mathjs AST stores numbers rather than
their original spelling, so redundant zeros are not retained by rendering.

The initial readability budget is an **index at most 8** and a **residual numerator
at most 5**, after reducing the fraction and extracting its integer part. This is
a presentation heuristic, not a mathematical bound. It extends the existing pure
root limit of 8 to permit `5/8`, while still rejecting `7/8`, `49/50`, and `111/200`.
The denominator alone is insufficient.

For a decimal candidate, the policy also compares estimated visible size. A root
sign costs one symbol, a non-square index one digit, and a power its exponent digits
plus one operator. An extracted integer part counts the extra copy of the base and
the product; a reciprocal costs two additional symbols. The candidate may add at
most three visible symbols to the base plus the decimal exponent and its power
operator. This short-group allowance preserves established compact forms such as
`x^2.75 = x^2*root(4,x^3)`; it is an explicit typography choice, not an error tolerance.
This accepts `x^1.125 = x*root(8,x)` but rejects the same expansion when repeating a
long compound base would make the result larger. This is a stable estimate, not a
measurement of rendered pixels or the number of characters in TeX commands.

| Decimal | Reduced fraction | Presentation |
|---|---|---|
| `0.5` | `1/2` | square root |
| `0.25` | `1/4` | fourth root |
| `0.75` | `3/4` | fourth root of the cube |
| `0.625` | `5/8` | eighth root of the fifth power |
| `1.125` | `9/8` | base times its eighth root |
| `-0.75` | `-3/4` | reciprocal of the fourth root of the cube |
| `0.333`, `0.555`, `0.98`, `0.1234` | exact, reduced | preserve decimal |

Domain preservation is mandatory before readability: a decimal with an odd reduced
denominator stays decimal because the current evaluator rejects negative bases for
non-integer decimal powers. Rewriting `x^0.2` as a fifth root would add a branch.
Written fractions retain their existing real rational semantics, including odd
roots on negative bases. Negative powers continue to exclude zero.

**The `_integral` panel is the one exception to "preserve decimal".** There the coefficients already
print as fractions, and a slider delivers `0.1`, not `1/10`, so a decimal exponent next to
`\frac{9}{10}` mixed the two notations. When a decimal exponent has no readable radical, the
operator and the antiderivative write it as the fraction it is (`x^{0.1}` becomes
`x^{\frac{1}{10}}`, `3^{1-0.1}` becomes `3^{\frac{9}{10}}`), provided the reduced denominator is at
most 10 (`0.333` and `0.98` keep their decimal) and the domain cannot change: an even denominator,
a positive constant base, or the integration variable over an interval that is entirely
positive. An odd denominator over a base that may be negative stays decimal, as above. The
rule lives in `exponentesDecimalesEnFraccion` in [integral.ts](../../src/solver/integral.ts) and
only touches what the panel prints, never the value. The same panels fold `1^e` to `1` for an
exactly known `e` before simplifying: with lower limit 1 the leftover power made the
simplifier return the whole integrand untouched.

`normalizarConstantesExactas` applies the shared policy; `conConstantesExactas`
protects rejected decimal powers from subsequent mathjs rationalization. The LaTeX
normalizer uses the same decision and its existing extraction/reciprocal structures.
The existing radical reducer continues to extract perfect numerical factors, for
example `(4*x)^0.5` becomes `2*sqrt(x)`. Numerical compilation remains unchanged.
When a rational constant root is extracted, the existing fraction reducer also
reduces its integer coefficient before the result is protected inside another
operation: `sqrt(3/4)` becomes `sqrt(3)/2`, not `2*sqrt(3)/4`. This uses the same
bounded exact root path, not recognition from an approximate decimal.
An exactly evaluable rational constant can still simplify directly: `256^0.875`
becomes `128`, whereas `2^0.875` stays a decimal power instead of an eighth root
of `128`.

Regression coverage is in
[exponentes-decimales.test.ts](../../tests/modules/exponentes-decimales.test.ts):
exact fractions, digit counts, rendering before and after simplification,
idempotence, and native/mathjs evaluation of original, simplified, and rendered
forms at negative, zero, and positive inputs.

## Tests and change risks

Use [parser-latex](../../tests/modules/parser-latex.test.ts),
[evaluador](../../tests/modules/evaluador.test.ts),
[dominio](../../tests/modules/dominio.test.ts), and
[lector](../../tests/modules/lector.test.ts). For simplification changes also run
the solver's differential checks.

Common errors are running normalization twice, accepting a function in one path
but splitting its name in another, testing only positive inputs, and comparing
formatted values without checking their runtime types. The detailed pipeline and
algorithms are in section 5 of the [technical reference](../TECHNICAL-REFERENCE.md).
