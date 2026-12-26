# Solver and calculus

[Documentation index](../README.md) · [Algebra](algebra.md) · [Exact math](math.md)

## Responsibilities

| File | Role |
|---|---|
| [despejar.ts](../../src/solver/despejar.ts) | Strategy selection and public solve-for-y operations |
| [despejeInverso.ts](../../src/solver/despejeInverso.ts) | Invert supported nested function layers |
| [despeje/](../../src/solver/despeje/) | Result contract, arithmetic helpers, strategies, verification and presentation |
| [condiciones.ts](../../src/solver/condiciones.ts) | Solve/intersect domain conditions |
| [derivar.ts](../../src/solver/derivar.ts) | Function extraction, symbolic derivative and operator presentation |
| [integrar.ts](../../src/solver/integrar.ts) | Supported symbolic antiderivatives |
| [integral.ts](../../src/solver/integral.ts) | Definite-integral notation, limits and LaTeX |
| [areaPotencia.ts](../../src/solver/areaPotencia.ts) | Analytical signed area of constant/power products, with domain and divergence checks; stable differences for close bounds and exponents near −1 |
| [serieLocal.ts](../../src/solver/serieLocal.ts) | Truncated series of an expression around a point or infinity |
| [limite.ts](../../src/solver/limite.ts) | One-sided and two-sided limits |
| [sumatoria.ts](../../src/solver/sumatoria.ts) | Finite sums and products, convergence and value of series |
| [taylor.ts](../../src/solver/taylor.ts) | Taylor coefficients |
| [tangente.ts](../../src/solver/tangente.ts), [riemann.ts](../../src/solver/riemann.ts) | Tangent line at a point; Riemann strips and their sum |
| [conica.ts](../../src/solver/conica.ts), [desarrolloConica.ts](../../src/solver/desarrolloConica.ts) | Conics from a second-degree equation: class, elements, standard form and steps |
| [regresion.ts](../../src/solver/regresion.ts), [desarrolloRegresion.ts](../../src/solver/desarrolloRegresion.ts) | Least-squares fits of a data table, comparison of models and steps |
| [inecuacion.ts](../../src/solver/inecuacion.ts), [conjuntoReal.ts](../../src/solver/conjuntoReal.ts) | Inequalities in one variable: critical points, signs, interval sets and their LaTeX |
| [verticesRegion.ts](../../src/solver/verticesRegion.ts) | Exact vertices of the area shared by several inequalities |
| [ajusteTrazo.ts](../../src/solver/ajusteTrazo.ts) | Functions and figures that fit a hand-drawn stroke |
| [valorExacto.ts](../../src/solver/valorExacto.ts) | Closed form of a computed number, for display |
| [verticesPolares.ts](../../src/solver/verticesPolares.ts), [conicaPolar.ts](../../src/solver/conicaPolar.ts) | Vertices between polar boundaries; polar conics written in `x` and `y` |
| [huecos.ts](../../src/solver/huecos.ts) | Removable holes of an explicit function |
| [alcanceEcuacion.ts](../../src/solver/alcanceEcuacion.ts) | Equations true everywhere or nowhere, and whether that is proved |
| [curvaTrozos.ts](../../src/solver/curvaTrozos.ts) | The same questions for a piecewise function: roots, extrema and slopes at each break |
| [puntosCurva.ts](../../src/solver/puntosCurva.ts), [puntoExacto.ts](../../src/solver/puntoExacto.ts) | Roots and extrema of a curve, and their proved closed form |
| [analisis.ts](../../src/solver/analisis.ts) | Numerical analysis of a function |

These are current production implementations behind
[api-legado.ts](../../src/CAS/api-legado.ts), not the replacement CAS resolver.

Differentiation now delegates small total rational polynomials to the certified
core while retaining historical compatibility outside that fragment.

## Read the result contract

Within `despeje/`, [contrato.ts](../../src/solver/despeje/contrato.ts) defines the
shared result. [aritmetica.ts](../../src/solver/despeje/aritmetica.ts) supplies
arithmetic helpers, [estrategias.ts](../../src/solver/despeje/estrategias.ts)
implements strategy steps, [verificacion.ts](../../src/solver/despeje/verificacion.ts)
checks candidate results against the original problem, and
[presentacion.ts](../../src/solver/despeje/presentacion.ts) prepares their display.

[ResultadoDespeje](../../src/solver/despeje/contrato.ts) contains `ecuacion`, a
reparseable expression string, and `completo`, whether `y` is fully isolated.
`despejar` can return `null` when no strategy applies. A partial result is not a
complete answer and `null` does not mean the original equation has no solution.

The string-returning helpers used by panels add their own presentation behavior.
Inspect the actual entry point when reproducing a report: a direct strategy call
and a whole block do not necessarily have the same input preparation.

## Preserve the original problem

Squaring, removing denominators and taking inverse functions can change a solution
set. Carry the conditions that justify the operation and validate candidates
against the original expression. Simplifying away a denominator must not fill
its hole. `completo` is a claim about the solved form, not a license to discard
conditions or verification failures.

Conditions come from [math/dominio.ts](../../src/math/dominio.ts) as well as the
transformations themselves. The solver has intentionally bounded strategies; an
unsupported problem should remain partial or return `null` rather than gain an
invented answer.

Recursive strategies must call `despejarAnidado`, which shares a depth limit
across denominator clearing, reciprocal/trigonometric inversion and structural
inversion. A domain rejection can return a transformed equation to an earlier
strategy; structural progress cannot be assumed. Reaching the limit preserves a
partial result, and the recursion counter is released even if a strategy throws.

If isolating `y` would cancel a condition or discard a vertical component, the
linear strategy keeps the original relation as partial. For example, `x*y=x^2`
cannot be replaced by the complete answer `y=x`: at `x=0` every `y` satisfies
the original. A zero coefficient also does not define a single-valued function.
Logarithmic inversion requires a valid constant base; variable bases remain partial.

## Decimal exponents in differentiation

The exact-constant pass receives the differentiation variable from `derivarExpr`.
For a protected decimal power whose base depends on `x`, it hides only the constant
exponent, keeping the base visible to the power and chain rules. After differentiation,
it restores the exponent and reduces expressions such as `1.01 - 1` exactly. The
shared readability policy decides whether the resulting exponent remains decimal.
Thus `Ax^{B}` with `A=1`, `B=1.01` gives `101/100 * x^0.01`, including when `B` changes
through a slider. A larger base or constant arithmetic in the exponent follows the
same route. Powers independent of `x` remain constants.

This fixes the former zero derivative caused by hiding the whole power. Regression
cases in [calculo.test.ts](../../tests/modules/calculo.test.ts) check independent
power/chain-rule values, negative-base domains, parameter changes, exact coefficients
and the evaluated LaTeX. Existing fractional-power behavior is retained.

## Definite area is a separate operation

`integrarExpr` attempts a symbolic primitive. `extraerIntegral` interprets written
definite-integral notation: the differential ends the operator, so declaration lines
written after it belong to the block and not to the integrand, and which letters the
block keeps for itself depends on the form being read (`nombresReservadosIntegral`).
Numerical area lives in
[engine/analysis/areaBajoRama.ts](../../src/engine/analysis/areaBajoRama.ts), with
host presentation in [areaIntegral.ts](../../src/host/analysis/areaIntegral.ts).
A missing primitive does not by itself say that numerical area is unavailable;
an area drawn from branches is not an exact symbolic antiderivative.

Binomial reciprocals `1/(k*(a*x+b)^n+c)`, with integer degrees 2 through 6
and nonzero real constants, use real partial fractions with exact radical
coefficients. This covers `1/(x^5+1)` without approximating its roots. The
numerical derivative guard still checks every candidate, and poles inside a
definite interval still prevent Barrow evaluation. Both limits remain required
by the block. This rule belongs to the runtime integrator in `integrar.ts`;
the opt-in certified calculus fragment retains its existing scope.

A declared limit is a parameter, so the value must be substituted before the limits
are evaluated: the host reads the declarations, replaces them and only then asks for
the integral, the area and the shading. Reading the written source alone cannot
produce a number for `a` in `\int_{a}^{b}`.

Rational powers and equivalent affine roots retain exact fractional exponents in
their primitives. The numerical derivative check rejects a candidate if it cannot
be evaluated at a sampled point where the integrand is real; it cannot silently
skip the entire negative half of the domain.

## Verification

The production two-curve system solver now admits total rational affine source
equations through `resolverLinealTexto` before historical polynomial elimination.
The shared exact row certificate establishes a unique point, a complete affine
family or inconsistency. All original digits survive into the exact coordinates
shown by the panel; only the graphical coordinates convert to double. Input with
holes, nonlinear terms or symbolic parameters retains its historical route.
The adapter shares a 10 ms budget through extraction and verification, and
graphical overflow/underflow returns inability rather than an invented point.

Start with [despeje.test.ts](../../tests/modules/despeje.test.ts),
[despeje-radicales.test.ts](../../tests/modules/despeje-radicales.test.ts),
[despeje-bateria.test.ts](../../tests/modules/despeje-bateria.test.ts),
[calculo.test.ts](../../tests/modules/calculo.test.ts),
[integral-parametros.test.ts](../../tests/modules/integral-parametros.test.ts), and
[dominio.test.ts](../../tests/modules/dominio.test.ts).

Run the fuzzer and battery for transformation changes. They check different
properties: returned solutions satisfying the original versus expected solutions
being represented. See [testing](../development/testing.md) for interpreting
incomplete and vacuous cases.

## General calculus expansion

`integrarExpr` now combines its existing rules with structural substitution,
polynomial-times-exp/sin/cos integration by parts, reduction of trigonometric
powers and the kernel's exact rational provider for repeated linear/quadratic
factors. The new primitive rules reach the existing definite-integral and Barrow
presentation; both input limits remain mandatory. The five missing primitives
in the initial expansion inventory now have answers.

The logarithmic-derivative rule requires an exact symbolic identity `p=c*q'`.
Quadratic admission requires an exactly zero linear coefficient. Small numerical
perturbations are not silently dropped. The final finite-difference guard is
numerical evidence, not a mathematical proof.
