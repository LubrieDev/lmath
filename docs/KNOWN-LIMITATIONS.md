# Supported scope and current limitations

[Documentation index](README.md) · [Testing](development/testing.md)

This page describes capability boundaries in LMath 2.1.0. User-facing notation
limitations and supported input examples are listed in the
[project README](../README.md#known-limitations).

## Mathematical capabilities

Production notation has spelling-dependent edges: `sin(1/2)` is degree-based,
while `sin(1 / 2)` and `sin(1e2)` use radians; a nested call such as
`sin(sin(30))` does not convert the inner literal. TeX fraction/root commands
require their supported attached-group spelling. Explicit `pow(0,0)` retains
mathjs's value `1`, whereas operator `0^0` is undefined. See the
[verified input distinctions](modules/algebra.md#current-notation-edge-cases).
These are compatibility limitations, not mathematical identities.

The replacement CAS reader is active only in the bounded certified polynomial
derivative branch; the general reader/normalizer/search are not the default note
pipeline. See the
[CAS guide](modules/cas.md) for the distinction between the two facades.

A `_integral` block always integrates in `x`, and only `dx` or `\mathrm{d}x` closes the integrand.
`\int_0^\pi \sin\theta\,d\theta` and `x\,d\!x` are not recognised, with or without sliders. This is a
design boundary of the block, whose engine plots `y = f(x)`; write the integrand in `x`.

The solver and symbolic integrator have bounded strategy coverage. An unsupported
or partial result is not a proof that no mathematical answer exists. Preserve the
result status described in the [solver guide](modules/solver.md).

Compatibility differentiation retains recognized restrictions from the original
expression, including denominator zeros, zero or negative constant exponents,
even roots, logarithms, bounded inverse trigonometric arguments and the poles of
`tan`, `sec`, `cot` and `csc`. `derivarExpr("x^2/x")` returns `dom(1, 0 / x)`;
the panel displays `1` with `x ≠ 0`, and evaluation at zero is undefined.
This correction is not a complete domain or differentiability prover: the
historical function catalogue remains bounded, and `floor`/`ceil` jumps are not
represented. The independently certified total-polynomial branch retains its
separate guarantees. See technical reference section 18.2b.

Trigonometric compaction covers bounded arithmetic progressions with a common
exact scalar phase and equal or symmetric scalar amplitudes. Arbitrary unequal
weights, mixed phases and restricted-domain argument rewrites are not inferred.
Nested fractions remain nested when flattening would lose a domain condition.
Long formulas retain their supplied layout and require horizontal scrolling
when they exceed the panel width. The scroller never inserts continuation rows.

The generic evaluator returns `unknown`; its callers must validate the runtime
type before using a value as a coordinate. Constant evaluation requires a finite
real number. These contracts are described in the [algebra guide](modules/algebra.md).

## Graphs and blocks

- Finite numerical sampling cannot discover every narrow detail or repeated zero.
  Bounded structural hints recover polynomial exponential extrema, including
  Gaussian peaks hidden by underflow. Recognized repeated sine/cosine zeros with
  total affine rational phases produce complete clipped line families. Nonlinear
  phases, general transcendental extrema, and families beyond 4096 visible lines
  retain best-effort rendering. See the [engine guide](modules/engine.md).
- `_graph(x1,x2:y1,y2)` (or a legacy `dom:` line) specifies numeric initial/reset view ranges; it does not
  restrict the function. By default navigation is locked inside them (`free` or the setting turns
  that off). The same header works in `_system`, `_derivate` and `_integral`. Symbolic bounds are not accepted.
  Axis ticks use one shared unit setting: Numbers, Multiples of π, Both, or Auto (π only for circular
  trigonometry), which a block header can override.
  Both chooses one family for both axes according to zoom; it does not overlay two grids.
  In π and Both modes the camera
  expands the view to include the written bounds while keeping a 1:1 scale.
- Mathematical domain restrictions use a separate input path from view limits.
  See the [engine guide](modules/engine.md).
- Parameters work in `_graph`, `_system`, `_derivate` and `_integral`. Calculus
  formulas and information panels update when a parameter changes; integral
  shading also follows the current bounds. Parameters cannot depend on one another.
- The general simplifier keeps the written expression when it cannot prove that its
  result is the same function. A decimal exponent is read as a principal real power, defined
  only for a non-negative base. When the matching fraction has an even denominator
  (`x^0.5`, `x^0.3`), the two forms are the same function and the simplifier may use
  either. When the fraction has an odd denominator (`x^0.2`, `x^0.4`), the fraction
  form is also defined for negative bases. `x^0.2` and `x^(1/5)` are then different
  functions, so the decimal form is kept.
  The `_integral` panel avoids most of these cases by writing short decimal exponents as fractions.
  Elsewhere (`_graph`, `_derivate`, `_system`) a decimal exponent is shown as written, by design:
  those blocks present the user's own formula, and only `_integral` needs fractions for its exact value.
- Exact constant preservation does not make the symbolic solver universal. It
  retains rational coefficients and radicals; numerical readouts, unsupported
  symbolic operations and non-notable trigonometric angles can still be approximate.
- `_vector` can typeset field declarations without plotting a vector field.
  See the [vector guide](modules/vector.md).

## Verification boundaries

Canvas, real Obsidian rendering, mobile gestures and theme behavior require
manual checks beyond the automated suites. DOM doubles test selected lifecycle
behavior, not the full application. The [testing guide](development/testing.md)
and [UI matrix](development/ui-and-styles.md) explain which checks to use.

When a capability changes, update its guide and user examples together with the
implementation and regression tests.
