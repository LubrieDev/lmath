# LMath 3.0.0 — Tools, a calculator, algebra, 3D graphs, geometry, matrices, differential equations, tensors and your own algorithms

> **Release record.** This page describes version 3.0.0. For the current implementation
> and contribution workflow, use the [documentation index](../docs/README.md)
> and [release history](README.md).

You can now work on a graph with buttons instead of code, sketch a curve and find its
function, work with algebra step by step, graph in three dimensions and draw geometric figures. There are thirteen new
blocks, a floating calculator and a new design. LMath has 19 blocks in total, in fourteen languages.

Requires Obsidian **1.13.0** or later. Existing blocks need no changes, except the
trigonometry case described below.

## Before you update

- **LMath is now licensed under GPL-3.0.** Versions up to 2.1.0 remain available under MIT.
- The interface has a new design, typefaces and icons.
- **Trigonometry with plain numbers:** `sin(1 / 2)`, `sin(.5)` or `sin(3e1)` now use degrees, like `sin(30)`. If a note
  relied on radians there, add the unit: `\sin(0.5\,\mathrm{rad})`.

## Tools in the block settings

The settings window opens on a new **Tools** tab. Choose a tool, fill in its values and press **Add**.

- **On the curve:** integral, tangent, normal, secant, roots, maxima and minima, derivative,
  antiderivative, Taylor polynomial, inverse, transformation, reflection and mean value.
- **New block from this function:** an integral, derivative, limit, Taylor polynomial or solid of
  revolution, or its simplification, factors or solution for a letter, inserted below in your note.
- **Other blocks:** any other block, ready to edit.

Each tool checks its formula against your function before writing it.

## Draw and estimate

Sketch a curve or a closed shape on the preview and LMath proposes the functions that fit it best,
with how closely each one matches. It recognizes lines, polynomials, sines, exponentials, logarithms,
circles, ellipses, polygons and more. If your curve stops before the edge, the condition is added for
you, such as `{x \leq 2}`.

## Algebra

````markdown
```_algebra
(x^2-9)/(x+3)
factor: 6x^2+11x-10
solve r: V = \frac{\pi r^2 h}{3}
\sqrt{x+3} = x-3
```
````

`_algebra` simplifies, factors, expands, solves and proves, one line at a time. The buttons under each result offer
what else makes sense there and rewrite the line in your note.

- **Exact, with its conditions:** next to each result are the values where it holds, such as `x ≠ -3`.
- **Equations and formulas:** press a letter to solve for it. Solutions that do not satisfy the original equation are
  struck through, with the reason. An answer without an exact form carries `≈`.
- **Identities:** `prove:` tells whether an equality always holds, and gives a counterexample when it does not.
- **Working:** every step, and a graph that compares the expression before and after.

## 3D graphs

````markdown
```_graph3d
z = x y
constraint: x^2 + y^2 = 8
```
````

`_graph3d` draws surfaces, also implicit, parametric and in cylindrical or spherical coordinates, together with solid
regions, space curves, points, vectors, lines and planes. Rotate and zoom it, and move its parameters with sliders.

- **Solids:** `sphere O: r = 3`, `box O: 2, 3, 4`, `pyramid ABCD, V` or `icosahedron O: a = 2`, with area and volume.
- **Intersections:** the curve two surfaces share is drawn, and named when it is a line, circle or other conic.
  Lines and planes give their common point or line, their distances, and why they do not meet.
- **Calculus:** tangent planes, gradients and directional derivatives, critical points, Lagrange multipliers,
  double and triple integrals, solids of revolution, curvature and torsion, and vector fields.
- **By hand:** drag points, vectors and cutting planes and save them to the note, or click a surface to ask for its
  tangent plane, gradient, a cut or a level curve.
- **With buttons:** the block settings have their own 3D tools, from the common quadrics to integrals.
- **Appearance:** color by height with its scale, contour lines on the surface and on the floor, and a slow spin.

**ⓘ** gives exact values next to their decimals, and the steps button shows how each one is worked out. A value without
an exact form is marked with `≈`. With two or more planes, one button inserts a `_matrix` block that solves their system.

## Geometry

````markdown
```_geo
A = (0, 0)
B = (4, 0)
C = (0, 3)
triangle ABC
```
````

`_geo` draws points, segments, lines, triangles, polygons, circles and angles as in a textbook, with
labels and marks for right angles, equal segments and parallel sides. Drag a vertex and save it to
your note, whether you wrote its coordinates or the figure's measurements, and open **ⓘ** for exact sides, angles, perimeter and area.

It also solves a triangle from its sides and angles, `triangle ABC: a = 5, b = 6, C = 60°`, and shows the
working in **ⓘ**. When two triangles fit the data, you can switch between them. The button in the corner
of the plane adds and removes centers, altitudes, medians, bisectors and notable circles.

Regular polygons and quadrilaterals work the same way: `polygon 6: side = 4`, `rhombus ABCD: AB = 4, A = 60°`.
Add the apothem, radius, diagonals, height or the interior, exterior and central angles, and **ⓘ** names the
figure and works out each measurement step by step.

Circles have their own vocabulary: arcs, sectors, circular segments, rings, chords, diameters, tangents,
inscribed angles and intersections. Place a point by its angle, `point A: 30°`, and drag it along the circle.
**ⓘ** gives arc lengths and areas exactly, with π.

Transform any figure with `translate`, `rotate`, `reflect` and `dilate`, with the vector, axis or angle drawn
as a guide and the rule for any point in **ⓘ**.

Compare two figures with `congruent ABC, DEF` or `similar ABC, DEF`: LMath finds the matching vertices, names
the criterion, marks the equal parts and shows the reasoning. `similar ABC to DEF: k = 3/2` draws the copy for
you, `thales DE: 2/3` draws a parallel to a side with its proportion, and `divide P: AB, 2:3` divides a segment.

Draw angles from their measure, in degrees, minutes and seconds or radians, with their complement, supplement,
conjugate or vertical angle and a protractor. Angles and congruent triangles can carry an unknown:
`angles AOB, BOC, COD: 2x, 3x, 4x = 90°` solves for `x` and shows the steps. `congruent` also compares three
or more triangles and explains why two of them are not congruent.

Play any construction step by step from the plane, or draw a figure by hand in **Tools** and insert it as a
`_geo` block.

## Complex numbers

````markdown
```_complex
z = 3 + 2i
w = 1 - i
z \cdot w
```
````

`_complex` draws numbers on the complex plane and operates on them in rectangular, polar or exponential form.
It also finds powers, `roots 5: 32`, and the solutions of equations such as `x^2 + 2x + 5 = 0`. Drag a number and
the results follow, add operations from the button in the corner, and open **ⓘ** for the working.

## Matrices and linear systems

````markdown
```_matrix
A = [2 1; 1 3]
eigen A
```
````

`_matrix` adds, multiplies and inverts matrices, and finds determinants, ranks, row echelon forms and eigenvectors
with exact values and every step. A 2×2 matrix also shows what it does to the plane: drag its columns or press ▶ to
see the grid move. Write one equation per line to solve a linear system by Gauss-Jordan elimination.

`lu A`, `qr A`, `diagonalize A` and `jordan A` factor a matrix. `null A`, `col A` and `row A` give a basis of each space,
`leastsquares A, b` the least-squares solution and its projection, and `cramer A, b` solves a system by determinants.

## Sequences

````markdown
```_sequence
a_1 = 1
a_{n+1} = \frac{a_n}{2} + 1
S_{10}
```
````

`_sequence` draws a sequence term by term from its formula, a recurrence, a progression or a list such as
`2, 5, 8, 11, ...`. It finds the general term, the limit, the bounds and the partial sums, with the working. Add
`\varepsilon = 0.1` to see from which term on it stays close to its limit, drag the first term of a recurrence to
change it, or switch to its cobweb diagram.

## Differential equations

````markdown
```_ode
y' = x - y
y(0) = 1
euler: h = 0.5, n = 8
```
````

`_ode` solves first- and second-order equations and systems of two, and draws their slope field, solution curves or phase
plane. Press the plane to see the solution through a point, or drag a condition. **ⓘ** gives the type, the general and
particular solutions and the stability of each equilibrium point, and the steps button shows the working. Compare the
solution with Euler, implicit Euler, modified Euler, trapezoidal and Runge–Kutta methods, with their error.

## Vector fields

````markdown
```_vector
F(x,y) = (-y, x)
P = (1, 0)
```
````

`_vector` now draws fields: a grid of arrows and the flow line through each point. Tap the plane to add more. The panel
gives the divergence, the curl, the potential and the zeros of the field, with their steps.

## Level curves

````markdown
```_contour
z = x^3 - 3x + y^2
gradient: 2, 1
```
````

`_contour` draws a function of two variables from above, with a color map and labeled level curves. Tap the plane to see the
gradient and the level curve through a point. It marks the critical points, finds the extrema on a `constraint:` and shows the
working.

## Your own algorithm

````markdown
```_algorithm
input a = 1
input b = -3
input c = 2
D = b^2 - 4a*c
x1 = (-b + sqrt(D)) / (2a)
check a*x1^2 + b*x1 + c = 0
```
````

`_algorithm` turns a note into a small tool with your own inputs, formulas, checks, charts and a spreadsheet that works with exact
values and accepts cells pasted from Excel. Write steps with conditions and loops and play them one at a time. It starts
with templates such as the quadratic equation, Euclid's algorithm and bisection.

## Tensor calculus

````markdown
```_tensor
coords: \theta, \phi
ds^2 = R^2 d\theta^2 + R^2 \sin^2\theta d\phi^2
christoffel
ricci
```
````

`_tensor` works out the Christoffel symbols, the Riemann, Ricci, Einstein and Weyl tensors and the geodesics of a metric, all exact and
with their steps. It also accepts your own tensors in index notation, covariant derivatives and changes of coordinates.

## Calculator

The command **Open or close the calculator** shows a floating calculator over all of Obsidian. Give it your own hotkey in
**Settings → Hotkeys**. It keeps exact values, and a key switches its keypad between functions and algebra.

| Write | Result |
|---|---|
| `x^2 = 4; x > 0`, `x^2 <= 4` | The solutions, or the interval |
| `x + y = 3; x - y = 1` | The solution of the system |
| `factor(360)`, `expand((x + 1)^3)` | Factors, or the expanded form |
| `diff(x^3)`, `int(x^2; 0; 1)` | A derivative or an integral |
| `lim(sin(x)/x; 0)`, `sum(1/n^2; n; 1; inf)` | A limit or a sum, also infinite |
| `isprime(97)`, `divisors(28)`, `crt(2; 3; 3; 5; 2; 7)` | Primes, divisors and congruences |
| `cfrac(sqrt(7))`, `convergents(pi; 4)` | Continued fractions and best approximations |

It also reads LaTeX, and one button inserts any result into your note.

## Export an image

The picture button on any plane opens a new export window with a live preview. Add a title, include the formula
or not, choose light or dark, a background, an aspect ratio and up to 4× size, then copy the image or save it as a
PNG. It replaces the previous copy and save buttons.

## Conic sections

````markdown
```_graph
9x^2 + 4y^2 - 36x + 8y + 4 = 0
mark: conic
```
````

LMath recognizes circles, ellipses, parabolas and hyperbolas from any second-degree equation, rotated ones
included, and names the degenerate cases. `mark: conic` draws the center, vertices, foci, axes, directrices and
asymptotes, and **ⓘ** gives the standard form, eccentricity and the working. Click the curve to choose what to
show, or build a conic from its measurements in **Tools**.

## Inequalities

````markdown
```_system
x + y \leq 4
2x + y \leq 6
x \geq 0
y \geq 0
```
````

Each inequality shades its side, with a dashed boundary when it is strict, and the area they share is hatched
with its vertices marked. In `_graph`, an inequality in one variable such as `\frac{x - 1}{x + 2} \geq 0` is
solved on a number line, with the solution in interval notation. **ⓘ** gives exact vertices, critical points, the
sign table and the steps. In **Tools**, **Shade one side** turns your curve into an inequality.

## Data tables and curve fitting

````markdown
```_graph
data: (1, 5.1), (2, 6.3), (3, 9.8), (4, 13.2), (5, 17.9)
fit: auto
```
````

Paste a table under `data:` and LMath draws the points and fits a line, polynomial, exponential, logarithm,
power, logistic curve or sine. `auto` picks the best one, and the button on the plane compares them by their
R². **ⓘ** shows the residuals and the calculation. The fitted curve accepts tangents, areas and every tool.

## A new unit circle

`_trig` now shares the design of the other blocks. The panel shows the angle and a row for each ratio, with its
color, exact value and decimal, and each row turns its segment on. The coordinates and names are typeset on
the circle, the unit is chosen from a bar, and **ⓘ** is organized in sections.

## The full working, on the plane

`_system`, `_derivate`, `_integral` and `_geo` have a button on the plane that replaces the graph with the complete
working, written large; the same button brings the graph back.

- **Systems:** substitution, elimination or equating, down to every solution.
- **Derivatives and integrals:** one rule at a time, with its formula. Definite integrals continue with Barrow's rule.
- **Geometry:** Pythagoras, the laws of sines and cosines, side lengths from coordinates, Heron's formula, base times
  height, circles and polygons.

Values are exact. When a result has no exact form that LMath can find, the working says so and marks it as approximate.

Derivatives and antiderivatives are written in their simplest form, with the conditions that are lost when a factor
cancels, and limits such as `\lim_{x \to 3} \arctan x` keep their exact value. In `_graph` and `_system`, **ⓘ** gives exact
roots, extrema and intersections where it can.

More results are exact as well: improper integrals such as `\int_0^\infty x e^{-x} dx = 1`, integrals such as
`\int \sqrt{x^2+1}\,dx`, and more nonlinear systems.

## Limits, sums and Taylor polynomials

- **`_limit`:** two-sided, one-sided and infinite limits, with holes and asymptotes, and the reason
  when a limit does not exist.
- **`_sum`:** sums, products and series, with their partial sums and convergence.
- **`_taylor`:** a function next to its polynomial, with sliders for center and degree.

## More on every graph

- **Curve analysis:** click a curve to get its tangent, roots, extrema or an area, or to simplify, factor or solve it.
- **New lines** in `_graph`: `tangent: 1`, `mark: roots`, `mark: extrema`, `mark: conic`, `area: 0, 2`, `data:`, `fit:` and
  `plot: y = 2x`, which adds another curve. In `_integral`, `riemann: 8, left` draws a Riemann sum.
- **Piecewise functions** written with `\begin{cases}`: `_graph` draws the filled and hollow points, and the ⓘ panel
  gives the domain, the continuity at each break, the roots and the extrema.
- **Sliders** accept a range, `k = 1 {0 \leq k \leq 2}`, and can be animated with ▶.
- **Tidier formula panel:** formulas shrink to fit before they scroll, and `_geo` shows a short summary
  of the figure.
- **Welcome guide:** an optional tour the first time you install LMath, with examples that work like in a note.
  Edit the code, move a slider, click the curve, open the tools, read the working, factor an expression, drag a triangle or cut a surface, and the
  code changes next to it without touching your vault. It ends with an example of each of the 19 blocks. You can
  open it again from the settings or with the command palette, and its window grows with the example.
- **What's new:** after an update with new features, a window shows them once, with live examples. The command **Show
  what's new** opens it again.
- **Limits below the operator:** the condition of `lim`, `sum` and `prod` is now written underneath in every
  panel, working and exported image, instead of as a subscript.
- **Fold the formula panel** with the button in the bottom-left corner. The plane takes its space and
  keeps its proportions. LMath remembers it for each block after you restart, on that device.
- **Our own typeface, Fluvent, built in:** Sans Serif for the interface and its numbers, Serif for large titles and Mono for code.
- **Bibata pointers:** over the plane you now see an arrow, a hand on what you can click and a fist while you drag,
  instead of the small cross LMath drew. They are included under GPL-3.0.
- **Menus close with the button that opened them**, as well as with a click outside.

## Fixes

- **Axis numbers** below 100,000 are written in full: `2000` instead of `2.0e+3`.
- **Missing solutions** in `_system`: when an equation vanished along a vertical line with an irrational `x`, as in
  `y(x^2 - 2) = 0` with `x(y - 1) = 0`, only some solutions were listed. All of them are found now.
- **Vertical lines** such as `x = 0` no longer disappear at some zoom levels.
- **Colors after turning LMath on:** blocks could appear with a white grid and lines when the plugin was enabled
  again. They now wait for the styles before drawing.
- **Many blocks open at once:** with more than 32 integrals, systems or workings open, the next ones showed "The
  calculation exceeded its limit" without calculating anything. There is no such cap now, and waiting for other
  blocks no longer uses up a block's time.
- **Curves far out and close up:** a review of the 2D graphs corrected missing pieces, false crossings between dense
  curves and solutions that were listed without saying that some could be missing.
- **Radians in exact results:** `_derivate` of `x\sin(1+1)` used 2 degrees instead of 2 radians. Exact results now carry
  the unit, `sin(1 rad)`, and you can write it too.
- **Degrees, however the number is written:** `sin(30.)`, `sin(.5)`, `sin(3e1)`, `sin(1 / 2)` and the inner number of
  `sin(sin(30))` were read in radians. They now use degrees, like `sin(30)`.
- **Spaces in LaTeX:** `\sqrt [3] {x}` and `\operatorname {sin}(x)` drew nothing. A space between a command and its
  group no longer matters.
- **Derivatives with `tan`, `sec`, `csc` or `cot` of a number:** `_derivate` of `x\tan(2)` said there was no function. It now
  gives the tangent of 2 degrees.
- **`xy = 1`** is now read as a curve instead of a parameter called `xy`.

## Known limits

- The new features were checked in Obsidian on Linux. The calculator, `_ode`, `_contour`, `_tensor`, `_algorithm`,
  vector fields and piecewise functions were also checked on an Android phone. Nothing has been verified on Windows,
  macOS or iOS.
- `_graph3d` needs WebGL 2.
- The elements of a conic are not computed for polar equations or for half a curve, such as `y = \sqrt{9 - x^2}`.
- Polar inequalities are not drawn, and those with too many solution intervals need a restricted variable.
- `_geo` builds triangles, regular polygons (up to 24 sides) and the named quadrilaterals from their data;
  other figures need coordinates.
- `_complex` solves polynomial equations in one unknown.
- `_matrix` works with numbers and parameters, up to 8×8, and gives eigenvectors only for real eigenvalues.
- `_contour` draws one function per block, and a level the function only touches draws no curve.
- `_ode` handles orders one and two and systems of two equations. When it finds no formula, the curves are numerical and it says so.
- `_algorithm` exchanges cells with Excel by copy and paste. It does not open Excel files or run macros.
- `_tensor` takes up to four coordinates, and heavy metrics such as Kerr take about ten seconds.
- `_algebra` solves one equation per line. Some solutions come without a written working, and others only as decimals.
- `_sequence` gives the simplest rule it finds for a list of terms, which is never the only one possible.
- **Draw and estimate** finds functions that resemble the stroke; it cannot know which one you had in mind.

If something looks wrong, please open an issue with the exact block that reproduces it.
