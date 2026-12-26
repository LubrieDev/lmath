# Supported scope and current limitations

[Documentation index](README.md) · [Testing](development/testing.md)

This page describes capability boundaries in LMath 3.0.0. User-facing notation
limitations and supported input examples are listed in the
[project README](../README.md#known-limitations).

## Mathematical capabilities

A bare number inside a direct trigonometric function is read in degrees, while a
calculation such as `sin(1+1)` uses radians. Explicit `pow(0,0)` retains
mathjs's value `1`, whereas operator `0^0` is undefined. See the
[verified input distinctions](modules/algebra.md#current-notation-edge-cases).
These are compatibility limitations, not mathematical identities.

The formula shown in the information panel can lose an isolated hole that the
curve keeps, when the excluded point is not found by sampling: a zero that is only
touched (`sin(x)^2/sin(x)^2` away from round values, `(sin(x)-1)/(sin(x)-1)`),
one outside the sampled range, a condition in two variables, or a pole of `gamma`.

The replacement CAS reader is active only in the bounded certified polynomial
derivative branch; the general reader/normalizer/search are not the default note
pipeline. See the
[CAS guide](modules/cas.md) for the distinction between the two facades.

A `_integral` block closes the integrand at `dx`, `dt`, `\mathrm{d}u` or any other single Latin letter,
and integrates in that letter. Greek letters are not read as the variable:
`\int_0^\pi \sin\theta\,d\theta` and `x\,d\!x` are not recognised, with or without sliders.

`_limit` reads the limit from a truncated series; outside the supported functions it falls back to an
estimate from nearby values, which is labeled. `_sum` gives a series a value only after a convergence
test has decided it, and otherwise reports it as undecided.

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
- An implicit equation that factors over the rationals, or that contains only one variable, is drawn factor by
  factor and its straight lines are kept at every zoom. In the remaining implicit curves, branches closer
  together than one discovery cell, and closed ovals smaller than one, can still be missed far out; zooming in
  recovers them. Families such as `\tan(xy)=y` eventually have more curves than pixels, and what is drawn there is
  only a texture.
- Isolated points, crossings and cusps are solved exactly for polynomial equations with rational coefficients.
  Removable holes are found exactly when they come from a polynomial factor; the others are searched in the
  visible range and checked with the limit from both sides.
- Piecewise functions (`f(x) = \begin{cases}…`) are drawn only in `_graph`. Each condition has to be linear in `x`
  or of the form `|x - a| < b`, with numbers, named constants or sliders as bounds: `x^2 < 4` is reported, not solved.
  The algebra actions of the curve menu do not apply to them, and their area is a decimal.
- When an explicit curve turns back on itself more than about once every 2.4 pixels it is drawn as its
  envelope: a band with the minimum and maximum of each pixel column. The crosshair does not run on it.
- Inequalities are read one per line in `_graph` and `_system`. Chains with opposite directions
  (`1 < x > 0`) are not drawn. In polar inequalities every point has `r ≥ 0` and `θ` in `[0, 2π)`, unless the
  line itself bounds `θ` on both sides. A domain restriction is accepted there only when the boundary can be
  solved for `r`. In one variable, critical points are exact for
  polynomial and rational expressions with solvable factors and for basic trigonometric ones; the rest are
  located numerically and shown as decimals. Solutions with too many intervals raise a veil that asks for a
  restricted variable. **ⓘ** lists a vertex only when it can be solved from
  its two boundaries, and says so when some are missing; the plane still marks the others. The vertices between
  a polar curve and a Cartesian line are usually in that case.
- `data:` accepts constants, not parameters. Exponential, power and logarithmic fits minimize the
  error of the logarithms, so they need values of one sign and do not match a direct nonlinear fit.
  A sine is proposed by `auto` only when the data cover at least 0.8 of its period.
- Mathematical domain restrictions use a separate input path from view limits.
  See the [engine guide](modules/engine.md).
- The working opened over the plane (`_system`, `_derivate`, `_integral`) covers the usual textbook methods. An integral
  outside them shows the primitive without its steps, or a notice when there is none, and a system
  without an exact form gives approximate solutions and says so. Double signs (`\pm`) in an integral and
  systems with inequalities have no working.
- Heron's formula is shown only when the three sides are rational.
- Parameters work in `_graph`, `_system`, `_derivate` and `_integral`. Calculus
  formulas and information panels update when a parameter changes; integral
  shading also follows the current bounds. A parameter may use the ones declared
  above it; it then has no slider of its own, and coordinates are never accepted in its definition.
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
- A `plot:` curve has its own marks, tangents, areas and **ⓘ** (`mark: roots @2`). Crossings between
  curves of a `_graph` are not computed: that is what `_system` does. A `riemann:` line always refers to the
  block's own function.
- The Tools tab writes a formula only when its values match the expected ones at sample points. That
  check is numerical; it is not a proof of equivalence.
- **Draw and estimate** ranks function families by resemblance to the stroke. It detects where a
  curve starts and ends, not gaps or changes of formula in the middle.
- In `_graph3d` a point, a vector or a plane can be dragged only when its numbers are written in its own line:
  coordinates that use a parameter stay fixed, and solids are not dragged by their measurements. In `tangent:` and
  `normal:` with three numbers, a coordinate with two or more decimals is read as rounded and
  replaced by the nearest value on the surface.
- The settings window of `_graph3d` has no Curves tab: colors and line styles are written at the end of each line.
- `_graph3d` requires WebGL 2 and draws sampled meshes. Critical points are exact when the system of
  partial derivatives can be solved; otherwise they come from a bounded search inside the visible box, and
  the panel says so. At most eight are listed. Regions are measured
  when every face is flat or when their limits can be described in Cartesian, cylindrical or spherical
  coordinates or by slices; a named solid cut by a condition is not measured. An integral, a length or an area
  whose antiderivative is not found is given as a decimal with `≈`, and the steps say so. Divergence and empty
  regions are reported only when they can be established; with a singularity inside the region, the panel
  may say only that no exact form was found. General curvature and
  torsion are written only when the expression is short; at a `frame:` point they are always given. Global extremes with a `constraint:`
  are named only when the curve is bounded or a numerical look far away agrees. A field with zero curl and a
  hole in its domain is reported without a potential. A cylindrical or spherical equation gets a Cartesian
  one only when it reduces to a polynomial. The curve common to two surfaces is named when a combination of their
  equations contains a plane; otherwise it is drawn and reported as unclassified, and points of tangency found
  inside the box carry a warning. Regions and pairs of parametric surfaces are not cut, and the eight first
  pairs of a scene are studied.
- `_geo` builds only triangles, regular polygons of 3 to 24 sides and the six named quadrilaterals from
  their data; other figures need coordinates. A trapezoid takes `AB` and `CD` as its parallel sides.
  A tangent common to two circles has to be built from its points.
  Unknowns in angles and congruent triangles are solved only when the equations are linear.
  Marks require an exact proof over sums of square roots, so equalities that hold only as decimals
  stay unmarked. Congruence and similarity are the exception: when a measurement has no exact form,
  they compare decimals with a relative tolerance of 1e-9. The criterion comes from the data written for
  both triangles; with coordinates, or data of different kinds, it is always SSS.
- `_complex` solves only polynomial equations in one unknown. Quadratic, binomial and rational roots are
  exact when their form is short; the rest come from a numerical method and carry `≈`.
- `_matrix` takes numeric entries and parameters, up to 8×8. It does not solve for unknown entries, and
  complex eigenvalues are listed without their eigenvectors, so such a matrix has no Jordan form here. `jordan` needs exact
  eigenvalues. Eigenvalues without a short exact form come from a numerical method.
- `_sequence` finds a general term for linear recurrences with constant coefficients and for lists that follow a
  constant, polynomial, geometric, alternating, rational, factorial or linear recursive rule. Other recurrences
  are computed term by term, up to n = 20,000. Limits and monotonicity without a proof come from many terms and
  are labeled as estimated or checked.
- **ⓘ** gives a periodic system, such as `y = \sin x` with `y = \cos x`, only as decimals inside the view.
- The calculator's `cfrac` gives at most 200 terms, and about 40 for numbers such as `π` or `\sqrt[3]{2}`, where further terms
  are not certain. A square root whose period is longer than 60 terms shows the first 60.
- `_contour` finds a level curve where the function crosses the level. A level it only touches, such as level 0 of `(x-y)^2`
  or of `\sqrt{9-x^2-y^2}`, draws nothing. Near a pole the color scale leaves out the 3 % of values at each end. Critical
  points without an exact solution are searched only in the initial view.
- `_ode` covers order one and two and systems of two first-order equations, linear in the highest derivative. Some solvable
  equations are not solved exactly: homogeneous ones with a root such as `xy' = y + \sqrt{x^2+y^2}`, a Riccati equation whose
  particular solution is not simple, `y'' + y = \tan x`, `y'' - y = 1/(1+e^x)` and nonlinear boundary problems. The curves
  are then numerical. A solution stays implicit when `y` cannot be isolated, and some exact cases take a few seconds.
- `_algorithm` has limits of 2,000 rows, 52 columns, 5,000 cells with content and 50,000 executed instructions; the player keeps
  the first 1,500 steps. It exchanges cells with Excel only through the clipboard: it does not read files or macros.
- `_tensor` works with up to four coordinates. A component that is zero at every tested point without a proof is shown with a
  notice. Metrics with functions that are not declared, or a change of coordinates while a declared function is in use, are
  not supported. Kerr takes about ten seconds for its Christoffel symbols and Ricci tensor; a calculation that exceeds
  the safety time of the worker shows no result.
- `_algebra` solves one equation at a time, for one letter. Some equations, such as `|x|+|x-1| = 3`, get exact
  solutions without a written working. An equation that mixes a letter inside and outside a function, such
  as `x e^x = 1`, gets decimals. Complex solutions are listed only for factors of degree two; a note says when there
  are others. Whole intervals are found when the letter is inside absolute values, even roots or inverse
  functions. A power with the letter in the base and in the exponent is solved for a positive base, and the card
  says so: `(x^2-5x+5)^{x^2-9x+20} = 1` gives 1, 4 and 5, not the values 2 and 3 where the base is −1. Special values
  of the other letters are looked up when the equation has no solution otherwise, and when a whole interval may
  satisfy it. `\max` and `\lfloor` are not
  read. Inequalities and systems are read by other blocks.
- The folded state of a formula panel is kept in Obsidian's local storage, so it does not sync between
  devices. It follows a block by its text and position; replacing both at once forgets it.
- `_vector` draws fields of two variables without other letters; any other field is only typeset. A zero curl is
  followed by a potential only when both integrals are found and checked. Isolated zeros are searched in a bounded
  region, and the panel says when there may be more.
  See the [vector guide](modules/vector.md).

## Verification boundaries

Canvas, real Obsidian rendering, mobile gestures and theme behavior require
manual checks beyond the automated suites. DOM doubles test selected lifecycle
behavior, not the full application. The [testing guide](development/testing.md)
and [UI matrix](development/ui-and-styles.md) explain which checks to use.

When a capability changes, update its guide and user examples together with the
implementation and regression tests.
