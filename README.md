# LMath

LMath is an [Obsidian](https://obsidian.md) plugin for graphing functions, systems of equations, derivatives and integrals directly inside your notes: each graphing block shows the formula rendered in LaTeX (MathJax) on the left, and an interactive Cartesian plane (pan, zoom, crosshair, rail mode) on the right. The `_trig` block shares that frame but not the plane: it draws the unit circle in a fixed view, with no camera, and puts its controls where the formula would be. The `_vector` block shares the frame too, with one card per line and a plane for its vectors and points.

## Why

LMath brings mathematical graphing directly into your Obsidian notes. Write an equation where you are already working and immediately see its graph, derivative, integral, system solution, trigonometric representation, or vectors without leaving the note.

It is designed to keep mathematical exploration and mathematical writing in the same place.

## Contents

- [Available blocks](#available-blocks) · [Features](#features) · [Cover](#cover) · [In motion](#in-motion) · [Gallery](#gallery)
- [Installation](#installation) · [Usage](#usage) · [Input syntax](#input-syntax) · [Settings](#settings)
- [Known limitations](#known-limitations) · [Documentation](#documentation) · [Contributing](#contributing)
- [Third-party resources](#third-party-resources) · [License](#license)

> The long sections fold: click a title to open it, and click it again to close it.

---

## Available blocks

| Block | What it graphs |
|---|---|
| ` ```_graph ` | A single function or curve: explicit `y=f(x)`, implicit `F(x,y)=0`, parametric `(x(t), y(t))` or polar `r(θ)`. |
| ` ```_system ` | Several equations (one per line, or LaTeX `\begin{cases}…\end{cases}`), each with its own color, plus the **solutions of the system** (intersections between curves). |
| ` ```_derivate ` | Differentiates `f(x)` symbolically and graphs **only the derivative** `f'(x)`. |
| ` ```_integral ` | Definite integral `\int_a^b f\,dx`: graphs the integrand, **shades the region** between `a` and `b` and shows the signed area (and the antiderivative, when the built-in integrator covers it). |
| ` ```_limit ` | A **limit** `\lim_{x \to a} f`, two-sided, one-sided or at infinity: its value, the curve near the point and the hole or asymptote it leaves. |
| ` ```_sum ` | A **sum, product or series** `\sum_{n=1}^{N}`, `\prod`, `\sum_{n=1}^{\infty}`: terms, partial sums, value and convergence. |
| ` ```_taylor ` | The **Taylor polynomial** of a function next to the function itself, with sliders for its center and degree. |
| ` ```_graph3d ` | **Three-dimensional graphs**: surfaces, solids, regions, lines, planes, curves, points, vectors and tangent planes that you can rotate, also in cylindrical and spherical coordinates. |
| ` ```_geo ` | **Plane geometry**: triangles, polygons, circles, lines and angles, labeled and marked as in a textbook, with exact measurements, triangle centers, transformations, congruence and similarity, and vertices you can drag. |
| ` ```_complex ` | **Complex numbers** on the complex plane: rectangular, polar and exponential form, operations, powers, roots and equations, with the working. |
| ` ```_matrix ` | **Matrices and linear systems**: operations, determinant, inverse, row reduction, eigenvectors and factorizations step by step, and what a 2×2 matrix does to the plane. |
| ` ```_sequence ` | **Sequences**: terms, general term, partial sums, limit and recurrences, drawn point by point and worked out step by step. |
| ` ```_algebra ` | **Algebra**: simplify, factor, expand, solve and prove, one line at a time, with the working and the values where each result holds. |
| ` ```_contour ` | **Level curves**: a function of two variables as a color map with labeled level curves, gradients, critical points and a constraint. |
| ` ```_ode ` | **Differential equations**: solution curves on a slope field or the phase plane, the exact solution step by step, and numerical methods to compare with it. |
| ` ```_algorithm ` | **Your own algorithm**: inputs, formulas, checks, a spreadsheet and steps you can play one at a time. |
| ` ```_tensor ` | **Tensor calculus**: write a metric and get its Christoffel symbols, curvature and geodesics, or work with your own tensors in index notation. |
| ` ```_trig ` | The **unit circle**: you write one or more angles and see where they fall, with their sine, cosine and tangent as segments and their **exact** values (`P(30°) = (√3/2, 1/2)`). |
| ` ```_vector ` | **Vector notation**: one card per line, typeset as what it is — `v = (3,2)` gets the arrow of `\vec{v}`, `A = (1,2)` does not, `F(x,y) = (-y,x)` is a field. Vectors, points and [vector fields](#vector-fields) are drawn on a plane, with an **ⓘ** panel for what follows from them. |

---

## Features

<details>
<summary><b>All features</b></summary>

- Custom graphing engine: adaptive explicit/parametric tracing and arc-length continuation for implicit curves, with zoom-out regression coverage for bounded shapes such as hearts, astroids and lemniscates.
- Dense implicit curves switch to viewport-aware pixel rasterization with marching squares when needed.
- LaTeX rendering of the entered expression, including nested exponents and roots of any index.
- Readable symbolic presentation: external fraction signs, nested grouping brackets,
  safe fraction compaction and finite trigonometric sum-to-product identities.
  Long formulas retain a single line with horizontal scrollbar, mouse-wheel and
  keyboard access. Explicit systems keep their own rows.
- Interactive zoom and pan with the mouse and the keyboard, a crosshair tracking `x` and `f(x)` in real time, and rail mode (⌖) that walks the curve by on-screen arc length and jumps between branches at asymptotes.
- Automatic detection of roots, vertices and the Y intercept, displayed as markers on the plane; functions with infinitely many notable points (periodic ones) show a summary through the ⓘ button.
- Vertical asymptotes detected and drawn as dotted lines.
- Non-graphable blocks classified with an informative overlay (*Not defined over ℝ*, *Undefined*, *Indeterminate*, *Unsupported symbol*, …).
- Input in LaTeX, Unicode (`π`, `√`, `×`, `÷`, `²`, `³`, `θ`, `∞`) and standard mathematical notation, including absolute value (`|x|`, `abs(x)`), the six inverse trigonometric functions and step functions (`⌊x⌋`, `⌈x⌉`).
- Domain restrictions written next to the formula (`\sin x {0 \leq x \leq 2\pi}`), for explicit, implicit, parametric and polar curves alike.
- Parameters declared above the formula (`A = 1`) and moved with a slider or animated with ▶, in a view of the panel that the formula's own bar switches to.
- Tangent lines (`tangent: 1`), Riemann sums (`riemann: 8, left`), shaded areas (`area: 0, 2`), marked roots and extrema (`mark: roots`), the elements of a conic (`mark: conic`) and extra curves (`plot: y = 2x`) drawn on the plane.
- Inequalities: `y < 2x + 1` shades its region, several of them show the area they share and its vertices, and those in one variable are solved on a number line with their intervals and sign table.
- Data tables (`data:`) with the curve that best fits them: linear, polynomial, exponential, logarithmic, power, logistic or sine, with R², residuals and the steps.
- **Tools** in the block settings: integral, tangent, normal, secant, derivative, antiderivative, Taylor, inverse, transformations and more, applied to the graphed function by filling in their values, plus buttons that insert the other blocks.
- **Draw and estimate:** sketch a curve or a shape on the plane and choose among the functions that fit it.
- The complete working of systems, derivatives, integrals and geometric figures, opened over the plane with one button: every rule, its formula and exact values.
- Click a curve to analyze it: its tangent, roots, extrema or area, or to simplify, factor or solve it in a block below.
- Conic sections recognized from any second-degree equation, rotated ones included, with center, vertices, foci, axes, directrices, asymptotes, eccentricity and the steps to the standard form.
- Three-dimensional graphs (`_graph3d`) rendered with WebGL, with sliders and an information panel.
- Plane geometry (`_geo`): labels, right-angle, equal-length and parallel marks, exact sides, perimeters and areas, and draggable points that can be saved to the note.
- Complex numbers (`_complex`): numbers as draggable arrows, with sums, products, quotients, powers, roots and polynomial equations solved step by step.
- Matrices (`_matrix`): exact operations, determinants, inverses, ranks, eigenvalues, LU, QR and Jordan forms, projections and linear systems worked out row by row, with the transformed grid of a 2×2 matrix and columns you can drag.
- Sequences (`_sequence`): formulas, recurrences, progressions or a list of terms, with their general term, limit, bounds, partial sums and a cobweb diagram.
- Algebra (`_algebra`): exact simplification, factoring, expansion, partial fractions, equations, formulas and identities, with conditions, discarded solutions and buttons that rewrite the line for you.
- Level curves (`_contour`): a color map and level curves of a function of two variables, with the gradient at any point, critical points and extrema with a constraint.
- Differential equations (`_ode`): first and second order and systems of two, with exact solutions, equilibrium points, phase planes, draggable conditions and Euler to Runge–Kutta methods.
- Algorithms (`_algorithm`): inputs, formulas, checks, a spreadsheet with exact values and charts, and steps with conditions and loops that play one at a time.
- Tensors (`_tensor`): exact Christoffel symbols, Riemann, Ricci, Einstein and Weyl tensors, geodesics, covariant derivatives, index expressions and changes of coordinates.
- A floating calculator over all of Obsidian, with exact results, equations, derivatives, integrals, limits, sums, a keypad and a button that inserts the result into the note.
- Bibata pointers over every plane: an arrow, a hand over what you can click and a fist while you drag.
- Image export for every block: a title, the formula, light or dark theme, background, aspect ratio and up to 4× size, copied or saved as a PNG.
- A button in the bottom-left corner that slides the formula panel aside; the plane takes its space and grows taller in the same proportion. LMath remembers it for each block on that device.
- A unit circle block (`_trig`) with exact values on the 24 notable angles, a draggable point with snapping, and a panel where each ratio is the legend of its segment on the circle.
- A vector notation block (`_vector`) where the case of the first letter decides the typography, with `AB` resolving to the vector between two declared points and a plane labelled with the same MathJax letters as the cards.
- A symbolic math engine (`src/math/`) that answers questions from the equations rather than from the drawing — exact rational arithmetic, Sturm sequences for real roots, polynomial elimination.

</details>

---

## Cover

<figure>
	<picture>
		<source media="(prefers-reduced-motion: reduce)" srcset="assets/images/cover-still.webp">
		<img src="assets/images/cover.webp" width="100%" alt="Animation: the letters of the title LMath flicker from sans serif through monospace to serif; a polar formula is written, a rotating radius traces its three-petalled curve, and the curve and its formula turn into a heart and the formula that draws it">
	</picture>
	<figcaption><strong>Cover.</strong> The heart is the curve of the formula itself: the ± gives its upper and lower halves.</figcaption>
</figure>

---

## In motion

<figure>
	<img src="assets/images/demo-sliders.svg" alt="Animation: dragging the sliders A and B changes the amplitude and frequency of a sine curve">
	<figcaption><strong>Sliders.</strong> Every declared parameter gets one, and the curve follows as you drag.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-ask.svg" alt="Animation: clicking a cubic opens a menu, and choosing Tangent draws the tangent line there">
	<figcaption><strong>Curve analysis.</strong> Click it to get its tangent, roots, extrema or area.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-draw.svg" alt="Animation: a parabola drawn by hand on the plane, and the list of functions LMath proposes for it">
	<figcaption><strong>Draw and estimate.</strong> Sketch a curve and choose the function that fits it.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-conic.svg" alt="Animation: an ellipse with its center, vertices, foci and axes changing as its semi-axes change">
	<figcaption><strong>Conics.</strong> The foci and vertices follow the equation.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-data.svg" alt="Animation: choosing between a line, a parabola and the best fit for a table of monthly temperatures">
	<figcaption><strong>Fit your data.</strong> Compare models, or let LMath pick the best one.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-algebra.svg" alt="Animation: solving the volume of a cone for its height, then factoring a trinomial and opening its working">
	<figcaption><strong>Algebra.</strong> Press a letter to solve for it, or a button to factor, and open the steps.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-geo.svg" alt="Animation: dragging a vertex of a triangle while its altitudes, orthocenter and circumcircle update">
	<figcaption><strong>Geometry.</strong> Drag a vertex and every construction follows.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-matrix.svg" alt="Animation: dragging a column of a 2×2 matrix while the grid, the parallelogram and the determinant change">
	<figcaption><strong>Matrices.</strong> Drag a column and see what it does to the plane.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-sequence.svg" alt="Animation: dragging the first term of a recurrence up and gently back down while its terms still approach the same limit, then the same recurrence as a cobweb diagram">
	<figcaption><strong>Sequences.</strong> Change the first term and watch where the rest go.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-steps.svg" alt="Animation: a triangle construction replayed one step at a time">
	<figcaption><strong>Step by step.</strong> Replay any construction in order.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-graph3d.svg" alt="Animation: turning the surface z = sin x cos y, clicking it and drawing its tangent plane">
	<figcaption><strong>Three dimensions.</strong> Turn a surface, click it and get its tangent plane.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-trig.svg" alt="Animation: a point dragged around the unit circle with its sine, cosine and tangent">
	<figcaption><strong>Unit circle.</strong> Exact values on the notable angles.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-taylor.svg" alt="Animation: raising the degree of a Taylor polynomial of the sine">
	<figcaption><strong>Taylor polynomials.</strong> Each degree hugs the function a little further.</figcaption>
</figure>

---

## Gallery

<details>
<summary><b>Show the gallery (25 screenshots)</b></summary>

<figure>
	<img src="assets/images/demo-explicit.png" alt="LMath graphing an explicit function with the rendered formula and the curve on the plane">
	<figcaption><strong>Explicit function.</strong> Rendered in the panel and traced on the plane with axes and interactive markers.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-system.png" alt="LMath solving a system of equations and showing its curves and intersections on the plane">
	<figcaption><strong>Systems of equations.</strong> Traced with differently colored curves and intersections computed from the equations.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-derivative.png" alt="LMath showing the derivative of a cubic and its graph in a split view">
	<figcaption><strong>Derivatives.</strong> The derivative is computed symbolically and drawn on the plane; <strong>ⓘ</strong> gives the result.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-integral.png" alt="LMath showing a definite integral with its region shaded">
	<figcaption><strong>Definite integrals.</strong> The region is shaded; <strong>ⓘ</strong> gives the antiderivative, when there is one, and the signed area.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-parametric.png" alt="LMath graphing a parametric curve with its component-wise equation">
	<figcaption><strong>Parametric curves.</strong> Traced from its components, with the corresponding notation in the panel.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-polar.png" alt="LMath graphing a polar curve with the r of theta notation in the panel">
	<figcaption><strong>Polar curves.</strong> Traced with the <code>r(θ)</code> notation in the panel and its corresponding geometry on the plane.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-lemniscate.png" alt="LMath graphing a lemniscate with its formula in the side panel">
	<figcaption><strong>Closed curves.</strong> A lemniscate written as two branches, framed automatically.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-styles.png" alt="LMath showing three curves with different line styles on axes labelled in multiples of pi">
	<figcaption><strong>Limits, π axes and line styles.</strong> View limits and axis units set in the block header, with a thick, a dashed and a dotted curve.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-parameters.png" alt="LMath showing parameter sliders next to a sine curve">
	<figcaption><strong>Parameters.</strong> One slider per declared value; the curve follows as you drag.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-solutions.png" alt="LMath listing the exact solutions of a system of equations">
	<figcaption><strong>Exact solutions.</strong> The information panel of a system, with radicals kept exact.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-transformations.png" alt="LMath showing the transformations menu of an implicit circle">
	<figcaption><strong>Transformations.</strong> The menu next to the formula offers the forms available for that equation.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-trig.png" alt="LMath showing the unit circle with the sine, cosine and tangent of an angle">
	<figcaption><strong>Unit circle.</strong> Exact values on the notable angles, with a point you can drag.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-vector.png" alt="LMath drawing two vectors, their sum and their difference">
	<figcaption><strong>Vectors.</strong> Declared vectors and the combinations computed from them.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-conic.png" alt="LMath showing a hyperbola with its foci, vertices, directrices and asymptotes">
	<figcaption><strong>Conic sections.</strong> A hyperbola with the elements computed from its equation.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-inequalities.png" alt="LMath shading the region shared by four linear inequalities and marking its four vertices">
	<figcaption><strong>Inequalities.</strong> The region that satisfies all of them, with its vertices.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-numberline.png" alt="LMath solving a rational inequality on a number line with open and closed endpoints">
	<figcaption><strong>Inequalities in one variable.</strong> The solution on a number line and in interval notation.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-data.png" alt="LMath fitting a sine curve to twelve monthly temperatures">
	<figcaption><strong>Fitting data.</strong> A table of points, the curve that fits it and its R².</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-limit.png" alt="LMath evaluating the limit of sin x over x at zero">
	<figcaption><strong>Limits.</strong> The value, and the hole the curve leaves at the point.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-geo.png" alt="LMath drawing a triangle with its circumcircle, incircle and altitude">
	<figcaption><strong>Plane geometry.</strong> A triangle built from its three sides.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-similar.png" alt="LMath comparing two similar triangles with their angles marked">
	<figcaption><strong>Similarity.</strong> Matching vertices, equal angles and the ratio between two triangles.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-graph3d.png" alt="LMath drawing z = sin x cos y colored by height, with contour lines and a tangent plane">
	<figcaption><strong>Three dimensions.</strong> Color by height, contour lines and a tangent plane.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-complex.png" alt="LMath drawing the five fifth roots of 32 as a regular pentagon on the complex plane">
	<figcaption><strong>Complex numbers.</strong> The five fifth roots of 32.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-algebra.png" alt="LMath simplifying a fraction, factoring a trinomial, solving a formula for r and an equation with a discarded solution">
	<figcaption><strong>Algebra.</strong> Each line with its result, the values where it holds and the solution that does not count.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-matrix.png" alt="LMath solving a system of three linear equations by row reduction, with each row operation written beside its matrix">
	<figcaption><strong>Linear systems.</strong> Three equations solved by Gauss-Jordan elimination.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-sequence.png" alt="LMath drawing the terms of a sequence, the band around its limit and the first term from which all of them stay inside">
	<figcaption><strong>Sequences.</strong> From which term on the sequence stays close to its limit.</figcaption>
</figure>

</details>

---

## Installation

### From Obsidian (recommended)

1. Open **Settings → Community plugins** and turn off **Restricted mode** if it is on.
2. Click **Browse**, search for **LMath**, and click **Install**.
3. Click **Enable**.

<details>
<summary><b>Manual</b></summary>

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/LubrieDev/lmath/releases).
2. Create the `lmath` folder inside `<your-vault>/.obsidian/plugins/`.
3. Copy the files there.
4. In Obsidian: **Settings → Community plugins** → enable **LMath**.

</details>

<details>
<summary><b>From source</b></summary>

```bash
git clone https://github.com/LubrieDev/lmath.git
cd lmath
npm ci
npm run build
```

Copy the generated `main.js`, along with `manifest.json` and `styles.css`, to your vault's plugins folder.
For a reproducible contributor installation, use `npm ci` and follow the
[development setup](docs/development/setup.md).

</details>

---

## Usage

Each block has its own section below. Click one to read how it is written.

<details open>
<summary><a id="_graph"></a><b><code>_graph</code></b> <span>— one function or curve</span></summary>

Write a function; a recognized explicit equality takes the right-hand side (`y = …`, or a single-letter function label such as `f(x) = …`). Other equalities can describe implicit curves.

````markdown
```_graph
f(x) = sin(x) * 2
```
````

Implicit, parametric and polar:

````markdown
```_graph
x^3 + y^3 = 9
```
````

````markdown
```_graph
x(t) = 5*cos(t) - cos(5*t)
y(t) = 5*sin(t) - sin(5*t)
```
````

````markdown
```_graph
r = sin(3*theta)
```
````

<details>
<summary><b>Initial graph limits</b></summary>

Write the bounds directly in the block header:

````markdown
```_graph(-4,4:3,-2)
y=\sin{x}
```
````

The format is `_graph(x1,x2:y1,y2)`: X first, Y second. Each pair gives the interval endpoints in either order, so `3,-2` means Y from −2 to 3; it does not reverse the axis. Spaces around `:` and `,` are optional. Supply four finite numbers and distinct endpoints on each axis. Decimals use a point; scientific notation such as `1e2` also works. Expressions and parameter names are not accepted here. Invalid headers show an explanatory message.

The previous standalone `dom: xmin,xmax:ymin,ymax` line is still supported inside a block without header limits, with increasing ranges as before. Declare limits in only one place; combining the header and `dom:` reports a duplicate declaration.

These limits set the initial view and override automatic framing. By default the view is also **locked** to them: you can zoom in and pan inside the written rectangle, but not zoom out or move past it (wheel, pinch, drag, keyboard, **±** buttons and rail mode all respect it). Turn this off globally with **Lock written view limits** in the settings, or per block with `free`. In Numbers mode, **🏠** returns to the written limits and resizing keeps the current ranges. In π or Both mode, the initial/reset view expands as needed to include the written limits at a 1:1 scale, and the lock uses that expanded rectangle. The formula's mathematical domain stays the same; use a [domain restriction](#restricting-the-domain) to restrict the curve itself.

</details>

<details>
<summary><b>Header options</b></summary>

The header accepts a semicolon-separated list, in any order and at most one of each kind: the limits `x1,x2:y1,y2`, an axis unit (`numbers`, `pi`, `both` or `auto`) and `lock` or `free`. Every option is optional, so `_graph(pi)` changes only the units:

````markdown
```_graph(-7,7:-2,2; pi; free)
y=\sin{x}
```
````

Headers work in every block with a plane: `_graph`, `_system`, `_derivate`, `_integral`, `_limit`, `_sum` and `_taylor`. `_graph3d`, `_geo`, `_complex`, `_matrix`, `_sequence`, `_algebra`, `_contour`, `_ode`, `_algorithm` and `_tensor` have their own ([3D](#_graph3d), [geometry](#_geo), [complex numbers](#_complex), [matrices](#_matrix), [sequences](#_sequence), [level curves](#_contour), [differential equations](#_ode), [algorithms](#_algorithm), [tensors](#_tensor)). They override the corresponding settings for that block only.

</details>

<details>
<summary><b>Tangent lines</b></summary>

Add `tangent: a` on its own line to draw the tangent to the curve at `x = a`. The **ⓘ** panel gives its equation. The point can be a constant or a parameter, so a slider moves the tangent along the curve, and it takes the same styles as an equation:

````markdown
```_graph
y = x^2
a = 1
tangent: a
tangent: -2 [dotted, green]
```
````

It works in `_graph` with an explicit function `y = f(x)`. Where the function has no finite derivative, no line is drawn and the panel says so.

</details>

<details>
<summary><b>Roots, extrema, areas and more curves</b></summary>

These lines add something to a `_graph` without changing its function:

| Line | What it draws |
|---|---|
| `mark: roots` · `mark: extrema` | The roots, or the maxima and minima, with their coordinates |
| `mark: conic` | Every element of a conic; or name them: `center`, `vertices`, `foci`, `axes`, `directrix`, `asymptotes` |
| `area: 0, 2` | The region between the curve and the X axis from 0 to 2, with its signed area |
| `plot: y = 2x` | Another curve, with its own color. It accepts any equation, a domain restriction and a line style |

````markdown
```_graph
y = x^2 - 1
mark: roots
area: -1, 1
plot: y = 2x {0 \leq x \leq 2} [dashed]
```
````

`mark: roots`, `mark: extrema` and `area:` need an explicit function `y = f(x)`; the elements of a conic do not. To apply a line to a `plot:` curve, end it with `@` and the curve's number: the block's own equation is 1 and the `plot:` lines follow in order, so `tangent: 1 @2` is the tangent to the first `plot:`. The colored dots under the plane choose which curve the crosshair and **ⓘ** describe. Use [`_system`](#_system) to find where curves meet.

A `plot:` line can also be an inequality (`plot: y > x`), and inequalities can be polar (`r \leq 1 + \cos\theta`). A conic written in polar form, such as `r = \frac{2}{1 + 0.5\cos\theta}`, accepts `mark: conic` like any other.

You can also **click a curve** to get its tangent at that point, its roots, its extrema or an area. The answer is written into the note as one of these lines.

</details>

<details>
<summary><b>Conic sections</b></summary>

Write any second-degree equation in `x` and `y`, in standard or general form, and LMath tells you which conic it is:

````markdown
```_graph
9x^2 + 4y^2 - 36x + 8y + 4 = 0
mark: foci, directrix
```
````

`mark: conic` draws everything the curve has. A hyperbola also shows the rectangle its asymptotes come from, and a circle shows its center and radius. **ⓘ** gives the standard form, the coordinates, the eccentricity, the latus rectum and the directrices, and completes the square step by step. If the equation has an `xy` term, the panel gives the rotation of the axes. Parameters work too: with `a = 3` above `\frac{x^2}{a^2} + \frac{y^2}{4} = 1`, the foci follow the slider.

An equation that reduces to a point, to lines or to nothing is named as such. You can also click the curve to add or remove each element, or open **Tools → Conic** to build one from its center and measurements.

</details>

<details>
<summary><a id="inequalities"></a><b>Inequalities</b></summary>

Write one inequality per line, with `<`, `>`, `<=`, `>=`, `≤`, `≥`, `\leq` or `\geq`:

````markdown
```_graph
y \geq x^2
y \leq x + 2
```
````

- **With `y`, or with two variables,** each one shades its side of the boundary: solid when the boundary is included, dashed when it is not. Several inequalities also show the area they share, hatched, with its vertices. An open vertex is not part of the solution.
- **With one variable other than `y`,** such as `x^2 - x - 6 \leq 0`, `_graph` draws a number line. The solution appears below it in interval notation, and several inequalities get a row each above their common solution. Trigonometric ones give the solution for every period.
- Chains are accepted, `1 < x^2 + y^2 \leq 9`, and so are alternatives, `x < -2 \lor x > 3`, parameters with sliders, line styles and domain restrictions.
- Equations and inequalities can share a block. `_system` always draws the plane, so there `x \geq 0` is a half-plane.

**ⓘ** gives the boundaries and the exact vertices of a region. For one variable it gives the critical points, the sign table and the steps, and points out when dividing by a negative number reverses the sign.

**Tools → Shade one side** turns the graphed curve into an inequality, and **Region** and **Inequality** insert new blocks.

</details>

<details>
<summary><a id="fitting-data"></a><b>Data tables and curve fitting</b></summary>

Write `data:` and your points, on the same line or as a table below it, and `fit:` with the model you want:

````markdown
```_graph
data:
| year | population |
| ---- | ---------- |
| 1980 | 4.4 |
| 1990 | 5.3 |
| 2000 | 6.1 |
| 2010 | 6.9 |
fit: exponential
```
````

The table can come from Markdown or from a spreadsheet, with columns separated by `|`, tabs, semicolons, commas or spaces, and also in two rows: `x | 1 | 2 | 3` and `y | 2 | 4 | 5`. For a few points, `data: (0, 1), (1, 3), (2, 5)` is enough.

| `fit:` | Curve |
|---|---|
| `linear` · `quadratic` · `cubic` · `quartic` | `y = mx + c` and the polynomials of degree 2, 3 and 4 |
| `exponential` · `logarithmic` · `power` | `y = a·bˣ`, `y = a + b ln x`, `y = a·xᵇ` |
| `logistic` | `y = L/(1 + a·e⁻ᵏˣ)` |
| `sine` | `y = a sin(bx + c) + d` |
| `auto` | The one that explains the data best without extra parameters |

- Several models can be compared: `fit: linear, exponential`. Add `residuals` to draw the distance from each point to the curve.
- The button under the block settings changes the model without writing, with the R² of each one.
- **ⓘ** gives the equation, R², the correlation of a line, the table of residuals and the calculation step by step.
- The fitted curve is the function of the block: `tangent:`, `area:`, `mark:`, **Tools** and clicking the curve work on it.

Without `fit:`, only the points are drawn. If a model cannot fit the points, the block explains why.

</details>

<details>
<summary><b>Tools: work on the function without writing code</b></summary>

Open the block settings (the button in the top-left corner of the plane). The **Tools** tab shows the function you are graphing and what can be done with it. Choose a tool, fill in its values and press **Add**:

- **On the curve** (in `_graph`): integral, tangent, normal, secant, roots, maxima and minima, derivative, antiderivative, Taylor polynomial, inverse, transformation, reflection, mean value or another curve. On a conic, also its elements.
- **New block from this function** (also in `_derivate`, `_integral`, `_limit` and `_taylor`): an integral, derivative, limit, Taylor polynomial or solid of revolution, inserted below with the parameters it needs. **Simplify**, **Factor** and **Solve** insert an [`_algebra`](#_algebra) block, and are also in the menu that opens when you click the curve.
- **Other blocks:** a graph, conic, data fit, system, sum or product, unit circle, vectors or 3D graph, inserted below.
- **In `_graph3d`:** its own tools, in four groups: surfaces and curves, solids, points, lines and planes, and calculus. See [3D graphs](#_graph3d).

**In this block** lists what you have added, with a button to remove each line. Every formula a tool writes is compared numerically with the expected result first; if it cannot be written correctly, the note is not changed.

**Draw and estimate** turns the preview into a sheet. Draw a curve or a closed shape with the mouse, a pen or a finger, and LMath proposes up to four functions with the percentage that matches your stroke: lines, polynomials, sines, exponentials, logarithms, roots, hyperbolas, bell and logistic curves, circles, ellipses, polygons and parametric curves. If your curve stops inside the sheet, LMath adds the condition: a parabola that ends at 2 on the right becomes `y = x^{2} {x \leq 2}`, shown as `(−∞, 2]`. A side that reaches the edge of the sheet is left unbounded. Each condition has a switch to remove it.

</details>

<details>
<summary><b>Line style</b></summary>

End an equation line with a bracketed list to change how its curve is drawn: a stroke (`solid`, `dashed`, `dotted`), a weight (`thin`, `normal`, `thick`) and a color (`blue`, `orange`, `green`, `purple`, `red`, `cyan` — the six colors of the plane palette, adapted to light and dark themes). Words may come in any order:

````markdown
```_system
y = x^2 [dashed, thick]
y = 2x + 1 [dotted, red]
```
````

The list is recognized only at the end of a line and only when every word is one of these, so mathematical brackets such as `\sqrt[3]{x}` are never mistaken for a style. It changes the drawing only; the formula panel, the analysis and the solutions are unaffected.

</details>

</details>

<details>
<summary><a id="_system"></a><b><code>_system</code></b> <span>— several equations and their solutions</span></summary>

One equation per line; each one takes its own color, and the **solutions** (intersections) between them are marked. The **ⓘ** button computes solutions from the equations independently of zoom and pan. Supported polynomial systems use exact rational arithmetic and real-root isolation; coordinates have exact display forms when the symbolic representation supports them, such as `(0, 0)` or `(-3/2, 9/4)`. Numerical results are marked approximate, and unsupported or partial systems retain that status. Supported non-polynomial systems use a fixed search interval stated in the panel. Detected overlapping curves are reported as having infinitely many solutions rather than being enumerated.

````markdown
```_system
y = x + 1
y = -x^2 + 3
```
````

</details>

<details>
<summary><a id="_derivate"></a><b><code>_derivate</code></b> <span>— graphs f′(x)</span></summary>

You only write `f(x)`; the block differentiates and graphs `f'(x)`.

````markdown
```_derivate
x^3 - 2*x
```
````

Decimal exponents also follow the power and chain rules. For example, `Ax^{B}` with
`A=1` and `B=1.01` gives `101/100 · x^0.01`, and changing the parameter updates the
derivative. Keeping an exponent decimal for readability does not make its power
constant. Decimal and explicitly fractional powers retain their respective real-domain
semantics.

</details>

<details>
<summary><a id="_integral"></a><b><code>_integral</code></b> <span>— a definite integral and its area</span></summary>

LaTeX input with the limits of integration.

````markdown
```_integral
\int_{0}^{2} x^2 \, dx
```
````

Named limits are ordinary [parameters](#parameters-with-sliders), declared on their own line
**above or below** the integral. Like every other calculus block, `_integral` substitutes the
current values in its operator and result — so the limits you get are the ones you declared:

````markdown
```_integral
\int_{a}^{b} c\,x^{o} \, dx
a = \frac{1}{2}
b = 2
c = 64
o = 2
```
````

The integral ends at its differential (`\,dx`), so nothing written underneath it is read as
part of the integrand. Without a differential the block still ends the integrand before the
first declaration line.

</details>

<details>
<summary><b>Riemann sums</b></summary>

Add `riemann: n, method` to replace the shaded region with `n` strips (up to 500). The method is `left`, `right`, `midpoint` (or `mid`) or `trapezoid`, and `n` can be a parameter. The **ⓘ** panel compares the sum with the integral:

````markdown
```_integral
\int_{0}^{3} x^2 \, dx
riemann: 8, left
```
````

</details>

<details>
<summary><a id="_limit"></a><b><code>_limit</code></b> <span>— limits</span></summary>

````markdown
```_limit
\lim_{x \to 0} \frac{\sin x}{x}
```
````

Write `x \to 0^+` or `x \to 0^-` for a one-sided limit and `x \to \infty` for a limit at infinity. The function and `x \to a` can also go on two separate lines. The plane marks the point, with an open circle when the function has a hole there, and draws the asymptotes. The **ⓘ** panel gives both one-sided limits and says why a limit does not exist.

</details>

<details>
<summary><a id="_sum"></a><b><code>_sum</code></b> <span>— sums, products and series</span></summary>

````markdown
```_sum
\sum_{n=1}^{\infty} \frac{1}{n^2}
```
````

Terms are drawn in blue and partial sums in orange. The lower index must be an integer; the upper one an integer, `\infty` or a parameter such as `N = 10`, which gets a slider. For a series the **ⓘ** panel states whether it converges, which test decided it and two partial sums. A series that cannot be decided is reported as such, never guessed.

</details>

<details>
<summary><a id="_taylor"></a><b><code>_taylor</code></b> <span>— Taylor polynomials</span></summary>

````markdown
```_taylor
\sin x
a = 0
n = 5
```
````

`a` is the center and `n` the degree, from 0 to 10. Both are optional (they start at 0 and 5) and both always have a slider. The function is blue and the polynomial orange.

</details>

<details>
<summary><a id="_trig"></a><b><code>_trig</code></b> <span>— the unit circle</span></summary>

The unit circle. An empty block already draws a working figure at 30°, because here the circle **is** the content. One line, one angle; the `=` only puts a name on it.

````markdown
```_trig
α = 30°
β = 150°
γ = 210°
δ = 330°
```
````

You can write the angle any way the rest of the plugin accepts: `30°`, `-45°`, `750°`, `\frac{\pi}{6}`, `pi/6`, `2\pi`. A line that is not a readable angle is reported in the panel instead of being dropped; if none of them is readable, the block falls back to 30° and says so.

**Two rules for degrees vs. radians.** The angle a block *declares* is read in **radians** when it is a bare number — `θ = 30` is 30 radians (it lands at 1718.9°, not at 30°) — and degrees need the `°`. Inside a **trigonometric function**, the plugin keeps its usual convention: a literal argument is read in **degrees**, so `sin(30)` is `0.5` here exactly as in `_graph`. Both rules can meet in one line: `θ = sin(30)` is 0.5 radians, because `sin(30)` is the sine of 30 degrees. To write radians there, add the unit: `\sin(1\,\mathrm{rad})`. LMath writes its own results the same way, so `\int_0^{30} \cos x\,dx` is `sin(30 rad)`.

Drag the point — the grabbable part is the rim of the circle, not the middle — or use the slider, the arrow keys (the plane has to be focused) or the ▶ button. Dragging snaps to the notable angles by default; hold **`Alt`** to place the point anywhere without going to the settings to turn snapping off.

**Naming a ratio turns its trace on.** If the expression is exactly a call to `sin`, `cos` or `tan` on a constant angle, the block opens with that component already drawn:

````markdown
```_trig
sin(30)
```
````

It chooses a trace, it does not change the angle: `sin(30)` still evaluates to `0.5`, so the block draws 0.5 radians with the sine lit. The call has to be the whole expression — `2sin(30)` and `sin(30)+cos(30)` light nothing — and `asin`, `sinh`, `cot` and `sec` do not count, because they have no trace on the figure. It is only the starting state: once you touch a toggle, the selection is yours.

On a notable angle — any multiple of 15° — the coordinates and the ratios are given in **exact** form rather than as decimals, but only if the angle earned it: either the block wrote it in degrees or in terms of π, or you reached it with the block's own controls. A decimal typed by hand stays a decimal, so `θ = 0.5236` never claims to be π/6.

**The panel is the legend of the figure.** It shows the angle in the unit you choose at the top (`°`, `rad` or `gon`), and one row per ratio with its color, exact value and decimal. Click a row to turn its segment on. With several angles, the tabs choose the active one.

**On a narrow block it has two faces**: the `f(x)` button in the bottom-left corner swaps the circle for the panel. The strip at the foot, with the slider and the angle, stays usable in both. With the panel folded to the side, the same strip shows the three ratios next to the slider.

</details>

<details>
<summary><a id="_vector"></a><b><code>_vector</code></b> <span>— vector notation, one card per line</span></summary>

Vector notation, written the way you would write it on paper. **One line, one card.** The block has no syntax of options: what a line means comes from the shape it has, and combinations of declared vectors such as `w = u + v` are [computed](#vector-operations). Scalar components are simplified with the shared algebra pipeline: `0.5` becomes `1/2` and `sqrt(12)` becomes `2sqrt(3)`.

The case of the first letter is the whole rule:

````markdown
```_vector
v = (3,2)
A = (1,2)
F(x,y) = (-y, x)
```
````

- **lowercase → a vector.** It is typeset `\vec{v}` and drawn as an arrow from the origin. A name of two or more letters takes `\overrightarrow` instead.
- **UPPERCASE → a point.** It is typeset bare, `A`, and drawn as a dot — deliberately *not* an arrow from the origin: a point is not a position vector unless you say so.
- **a name with arguments → a vector field.** `F(x,y) = (-y, x)` is drawn as a grid of arrows, with a flow line through each point of the block. See [Vector fields](#vector-fields).

If you prefer to write the arrow yourself, `\vec{v} = (3,2)` works and is not doubled up — and an explicit arrow wins over the case rule, so `\vec{A} = (1,2)` really is a vector.

**The vector between two points.** Write `AB` on its own line and it resolves to the vector from `A` to `B`, provided both are declared in the same block. `A->B`, `A → B`, `\vec{AB}` and `\overrightarrow{AB}` all mean the same thing on input; what the card shows is `\overrightarrow{AB}`:

````markdown
```_vector
A = (1,2)
B = (5,4)
AB
```
````

If the two points are not declared, `AB` is just the product `A·B` and is typeset as such: the block never invents coordinates you did not write.

<details>
<summary><a id="vector-fields"></a><b>Vector fields</b></summary>

````markdown
```_vector
F(x,y) = (-y, x)
P = (1, 0)
Q = (2, 1)
```
````

The arrows show the direction of the field everywhere in view, and their length grows with its magnitude. Each point
of the block gets the **flow line** that passes through it. Tap the plane to add another point; ✓ writes it to your note.

- **ⓘ** gives the divergence, the curl, the potential when the field is conservative, and the points where the field is
  zero with their type, such as a center or a saddle. For each point it gives the field, its magnitude, its divergence
  and its curl.
- The **steps** button shows how they are worked out.
- Discs mark the zeros. A filled disc attracts the flow lines around it.
- Any two letters work: `G(u,v) = (u v, u - v)`. Several fields can share a block, each in its own color.

</details>

<details>
<summary><a id="vector-operations"></a><b>Vector operations</b></summary>

Sums, differences and rational multiples of declared vectors are computed and drawn, and
so are projections:

````markdown
```_vector
u = (3,4)
v = (1,1)
w = 2u - v
p = proj(u,v)
q = perp(u,v)
```
````

`proj(u,v)` projects `u` onto `v` and `perp(u,v)` is the remainder. `coords(u,(v,w))`
gives the coordinates of `u` in the ordered basis `(v,w)`; they belong to that basis, so
no arrow is drawn for them. Projections and coordinates need rational components. A call
to `proj`, `perp` or `coords` must be the whole line or right-hand side.

The panel shows one card at a time, chosen from its menu. With exactly two entries, a wide
block can show both.

</details>

<details>
<summary><b>The plane and the ⓘ panel</b></summary>

**The plane is always there, and says when it is empty.** The initial view frames the vectors and points. Drag to pan, use the wheel or zoom buttons to inspect them, and use the home button to restore the initial view. Keyboard navigation and touch pan/pinch use the shared camera controls. When no line has numeric components, the plane is dimmed with a reason instead of sitting empty: *No vector* on an empty block, *Nothing to draw* when what you wrote is not an arrow (a gradient, a combination that cannot be resolved). Those lines are still typeset in their cards.

**ⓘ — what follows from what you wrote.** When there is a plane there is also an ⓘ button on it, and it reports what can be *deduced* from the arrows and dots already drawn.

- **One collapsible section per vector**, headed by its name: its `x` and `y`, its magnitude, its direction, the quadrant or semiaxis it falls in, and its unit vector. For `AB` the components are the difference `B − A`.
- **With exactly two vectors**, one more section: dot product, angle between them, determinant, the area of the parallelogram they span and that of the triangle — and, when it holds, *Perpendicular* or *Parallel*. With exactly two points: distance and midpoint.
- **Two and only two.** Five vectors make ten pairs; the block will not pick one of them for you.
- Values retain **written rational components**, including fractions and finite decimals: `(3,2)` has magnitude `√13`, and `(0.5, 1.3)` has magnitude `√194/10`, alongside a numerical approximation. Irrational components without a retained rational representation produce numerical deductions. Angles follow the **Angle unit** of [Settings](#settings), the same one `_trig` uses.

</details>

</details>

<details>
<summary><a id="restricting-the-domain"></a><b>Restricting the domain</b></summary>

Write the interval in **braces at the end** of the expression, and the curve is drawn only there:

````markdown
```_graph
f(x) = \sin x {0 \leq x \leq 2\pi}
```
````

`\leq`, `\le`, `<=` and `≤` all work. `<` draws exactly what `≤` draws, because the difference is one point and a point is not a pixel.

| you write | you get |
|---|---|
| `\sin x {0 \leq x \leq 2\pi}` | one period, nothing outside it |
| `\sqrt{x} {x \geq 4}` | bounded on one side; the other end stays where it was |
| `x^2+y^2=9 {0 \leq y \leq 3}` | the upper half of the circle — an implicit curve takes `x` **or** `y` |
| `(\cos t, \sin t) {0 \leq t \leq \pi}` | half a circle: here the interval *is* the parameter's range |

An end can be **anything that is a number**: `2\pi`, `\frac{\pi}{2}`, `e`, or `\infty` when you only want to bound one side. The panel shows the interval as a clause after the formula — `f(x) = \sin x,  0 ≤ x ≤ 2π` — with the ends **as you wrote them** (`2π`, not `6.283185…`).

The restriction has to name the **block's own variable** (`\sin x {0 \leq t \leq 3}` is reported as *Restriction on another variable*). An interval it cannot read at all is reported as *Unreadable domain restriction*, quoting what you wrote. It works in `_graph` and `_system`, one interval per equation; `_derivate` and `_integral` do not take it yet.

**Piecewise functions.** In `_graph` you can write them as in LaTeX, on one line or several:

````markdown
```_graph
f(x) = \begin{cases}
  x^2 & \text{if } x < 1 \\
  3 - x & \text{if } 1 \leq x < 3 \\
  2 & \text{otherwise}
\end{cases}
```
````

The end of each piece is a filled or hollow point, and the ⓘ panel gives the domain, the continuity at each break, the roots and the extrema. If two rows apply to the same `x`, the first one is used. Conditions can be chains, `x = 2`, `x \neq 1`, `|x| < 2`, `x \in [0, 1)` or several joined with `\text{and}` / `\text{or}`, and can use sliders.

</details>

<details>
<summary><a id="parameters-with-sliders"></a><b>Parameters with sliders</b></summary>

In every block with curves (`_graph`, `_system`, `_derivate`, `_integral`, `_limit`, `_sum` and `_taylor`), declare a value on its own line and use its name in the formula. A **sliders button** joins the bar above the formula panel; it switches the panel to one slider per parameter, and moving one redraws the curve without moving your view:

````markdown
```_graph
A = 1
\alpha = 1
\phi = 0
B = 2
f(x) = A\sin (\alpha x + \phi) + B
```
````

A line is a declaration when it is **a name, an `=`, and a constant** — `A = 1`, `\alpha = 2\pi`, `k = \frac{1}{2}`. Anything else stays what it always was: `y = 2` is still the horizontal line, and `x` and `y` cannot be parameters. Graphs and systems also reserve `r`, `t` and `\theta` for polar and parametric curves. Calculus blocks allow `r`; integrals reserve their integration variable and, **when you use the alternative `a = …` / `b = …` limits syntax, those two letters as well** — with a LaTeX integral they are ordinary declarations, so `\int_{a}^{b}` picks up the values you wrote above or below it. A parameter may be called `d`: it never alters the differential (`dx` or `\mathrm{d}x`) nor the operator `\frac{d}{dx}`. A parameter can use the ones declared above it: `B = 2A` follows the slider of `A` and has none of its own. A name **shadows a constant of the same name**: after `\phi = 0` that block's `\phi` is your phase, not the golden ratio — the rule reaches `e` too, so `e^x` in a block that declares `e` is no longer the exponential.

Sliders run from **−10 to 10** by default, in steps of 0.01, and stretch if the value you declared falls outside. Write another range after the value: `A = 1 {0 \leq A \leq 5}`. The ▶ button next to each slider moves it back and forth until you stop it. Graphs and systems keep the **names** in their formula panel (`A sin(αx + φ) + B`). Derivatives and integrals substitute the current values in their operator and result; moving a slider also updates the information panel and integral shading. The original rational or radical constant is retained until its slider changes.

For example, this integral has four sliders:

````markdown
```_integral
A = 1
B = 2
C = 0.8
D = 2
\int_{A}^{B}Cx^{D}\,dx
```
````

For a derivative, use a declaration such as `A = 2` above `f(x) = A*x^2` in a `_derivate` block. Its evaluated derivative changes with `A`.

Algebraic simplification retains rational coefficients and constant radicals instead of replacing them with decimal approximations. A displayed antiderivative may therefore contain fractions and square roots even when the definite integral is an integer. Numerical graph readouts and expressions outside the symbolic solver's coverage still use approximations.

</details>

<details>
<summary><a id="interacting-with-the-graph"></a><b>Interacting with the graph</b></summary>

The four graphing blocks share the same plane. `_trig` has a fixed view: dragging moves the angle instead of the view, and there is no zoom, pan or crosshair. `_vector` supports pan, zoom and reset, with an **ⓘ** panel and, on a narrow block, the `f(x)` button that brings the cards over the plane. Its arrows and points have no crosshair or rail mode.

| Action | Effect |
|---|---|
| Move the cursor | Shows a crosshair with `x` and `f(x)` in real time |
| Bring the cursor near a notable point | Shows a coordinate label `(x, y)` |
| Drag | Moves the view (pan) |
| Mouse wheel | Zoom in/out anchored at the cursor (the point under it stays put) |
| ± buttons | Zoom in/out anchored at the center of the view, so the point under the cursor does change |
| ⌖ button (rail mode, when the curve is walkable) | Walk along the curve with the keyboard, jumping between branches at asymptotes |
| In `_system`, the color button per equation | Choose which curve the crosshair/rail follows |

On an explicit curve (`y = f(x)`) the `f(x)` the crosshair reports is **evaluated from the function**, so it is the same value at any zoom and any pan. On implicit, parametric and polar curves it is still read off the traced polyline, and there the last digits do move with the view. Since 2.0.0 those readings are at least **marked** as interpolated, so they no longer claim more precision than they have — but the number itself still moves with the view.

Since 2.0.0 the readout also **shows what it knows**: an evaluated reading gets six significant figures with its trailing zeros kept; an interpolated reading gets four significant figures. The **ⓘ** panels use six significant figures for calculated values such as `f(0)`, the slope at the origin and written integral limits, trimming padding zeros. Measured values such as roots, vertices and numerical areas use up to four decimal places. Panels can also recognize integers or small rational multiples of π within a tolerance that depends on how the value was obtained. These display rules do not establish an error bound for the numerical method.

</details>

<details>
<summary><a id="block-settings"></a><b>Block settings</b></summary>

The button in the top-left corner of the plane opens the settings of that block, with a live
preview. It is available in `_graph`, `_system`, `_derivate`, `_integral`, `_limit`, `_sum`, `_taylor` and `_graph3d`.

- **Equations:** edit the block without leaving the window.
- **View:** choose the axis units, pin the view you are looking at, type exact limits and
  lock them.
- **Curves:** color, stroke, weight and the interval where each curve is drawn.
- **Parameters:** add, change and delete them.

Changes are written into the note as ordinary block text. From the same window you can export
an image or copy the code.

### Exporting an image

Press the picture button on any plane. Add a title if you want one, decide whether to include the
formula, and choose the theme, background, aspect ratio and size. The preview shows the result;
then copy it or save it as a PNG in your vault. The block in your note does not change.

<figure>
	<img src="assets/images/demo-export.png" alt="LMath export window with a preview of a titled graph and its theme, background, ratio and size options">
	<figcaption><strong>Export image.</strong> A title, a theme and a background, with a live preview.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-block-tools.png" alt="LMath block settings window on the Tools tab, with a live preview">
	<figcaption><strong>Tools.</strong> Work on the function with buttons.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-block-curves.png" alt="LMath block settings window on the Curves tab, with a live preview">
	<figcaption><strong>Curves.</strong> Style each curve and see the result at once.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-block-view.png" alt="LMath block settings window on the View tab, with a live preview">
	<figcaption><strong>View.</strong> Axis units, pinned view, exact limits and lock.</figcaption>
</figure>

</details>

<details>
<summary><a id="functions-with-many-notable-points"></a><b>Functions with many notable points</b></summary>

In periodic functions such as `sin(x)` or `tan(x)`, the roots and vertices are infinite and are not drawn individually. Instead, an **ⓘ** button appears in the corner of the graph and shows a summary when clicked.

</details>

<details>
<summary><a id="_graph3d"></a><b><code>_graph3d</code></b> <span>— three-dimensional graphs</span></summary>

One object per line; each takes its own color:

| You write | You get |
|---|---|
| `z = x^2 - y^2`, `f(x,y) = \sin x \cos y`, `x = y^2 + z^2` | A surface over two axes |
| `x^2 + y^2 + z^2 = 9` | An implicit surface |
| `((2+\cos v)\cos u, (2+\cos v)\sin u, \sin v)` | A parametric surface in `u` and `v` |
| `(\cos t, \sin t, t/4) {0 \leq t \leq 20}` | A curve in space |
| `r = 2\sin\theta` · `\rho = 3` · `\phi = \pi/4` | A surface in cylindrical (`r`, `\theta`, `z`) or spherical (`\rho`, `\theta`, `\phi`) coordinates |
| `x^2 + y^2 \leq z \leq 4` | A solid region; several lines with inequalities enclose one body together |
| `A = (1, 2, 3)` · `v = (1, 2, 3)` · `A \to B` | A point, a vector from the origin, a vector between two points |
| `line r: AB` · `segment AB` · `ray AB` · `line s: A, (1, 0, 2)` | A line through two points, or from a point and a direction |
| `(x, y, z) = (1, 2, 3) + t(1, 0, 2)` · `x = y = z` | A line in vector or symmetric form |
| `plane ABC` · `plane p: A, (0, 0, 1)` · `plane q: x + y + z = 2` | A plane through three points, from a point and a normal, or named from its equation |
| `sphere O: r = 3` · `cylinder O: r = 2, h = 3` · `cone O: r = 2, h = 3` · `frustum O: R = 2, r = 1, h = 3` | A round solid; `O` is the origin unless you place it |
| `box O: 2, 3, 4` · `prism ABC: h = 3` · `pyramid ABCD, V` · `frustum ABCD, V: h = 1` | A solid with flat faces |
| `tetrahedron O: a = 2`, `cube`, `octahedron`, `dodecahedron`, `icosahedron` | A regular polyhedron, from its edge |
| `tangent: 1, 0` · `tangent: 1, 2, 2` | The tangent plane and the normal at `x = 1`, `y = 0`, or at a point of an implicit surface |
| `normal: 1, 0` · `normal: 1, 2, 2` | Only the normal line at that point |
| `distance A, r` · `distance p, q` | The distance between points, lines and planes, with its segment drawn |
| `revolve \sqrt{x} {0 \leq x \leq 4}` · `revolve x, x^2: y = -1` | The solid made by turning a region around an axis, with its volume and lateral area. The axis is `x` unless you write another, and a single curve may cross it |
| `integral 4 - x^2 - y^2 {x^2 + y^2 \leq 4}` · `integral z {x^2 + y^2 \leq z} {z \leq 4}` | A double or triple integral over a closed region, with the solid it measures |
| `gradient: 1, 2` · `gradient: 1, 2, (3, 4)` | The gradient of the surface at a point, and the derivative in a direction |
| `constraint: x^2 + y^2 = 8` | The highest and lowest points of the surface along that curve, by Lagrange multipliers |
| `frame: \pi` | The tangent, normal and binormal vectors of a curve at `t = \pi`, with its curvature and torsion there |
| `(-y, x, z)` · `F = (2x, 2y, 2z)` | A vector field in `x`, `y` and `z`, with its divergence, its curl and its potential if it has one |
| `show: height, contours, floor` | Color by height with its scale, contour lines on the surface, and contour lines on the floor; any of the three |

````markdown
```_graph3d(-3,3:-3,3:-4,4)
z = k(x^2 - y^2)
k = 0.5 {0 \leq k \leq 1}
tangent: 1, 0
```
````

````markdown
```_graph3d
z = x y
constraint: x^2 + y^2 = 8
```
````

**Move it by hand.** Drag a point or the tip of a vector: it moves in the plane that faces you. Its arrows move it along one axis only. A cutting plane such as `z = 1` has a handle that slides it, with the section redrawn as it goes, and the point of a `tangent:` runs over the surface. **✓** saves the change to the note, rewriting only the numbers that moved, and **↶** goes back. Dragging anywhere else still rotates the figure. With the keyboard, Tab reaches each handle: the arrow keys move `x` and `y`, Page Up and Page Down move `z`, and Shift takes smaller steps.

**Surface analysis.** Click or tap a surface to open the options of that point: tangent plane, normal line, gradient, a cut through it and its level curve. With the keyboard, press Enter on the figure. Each option adds or removes one line of the block.

**Build it with buttons.** The settings button in the top-left corner opens the same window as in the other blocks, with a preview you can turn. **Tools** adds surfaces, the eight common quadrics, regions, solids, points, lines, planes, tangent planes, integrals and fields: choose one, fill in its values and press **Add**. Names that are free are chosen for you, and tools that need something, such as two objects to measure a distance, appear when the scene has it. **View** has the appearance switches and the exact limits.

The header is optional and gives the limits of `x`, `y` and, if you want, `z`. Restrictions such as `{x \geq 0}`, `{x^2 + y^2 \leq 4}` or `{z \geq x}` cut any object. In spherical coordinates `\theta` turns around the `z` axis and `\phi` is measured from it. A letter declared on its own line, such as `r = 2`, is a slider when another line uses it. Parameters and line styles work as in the other blocks. Drag to rotate, use the wheel or two fingers to zoom, and the buttons for the preset views. Where two surfaces meet, LMath draws the common curve; where a line or a curve crosses a surface, or three planes meet, it marks the point. `hide: intersections` removes them. The palette button turns the `show:` options on and off and writes them in the note, and the button below it spins the scene slowly. The spin always starts stopped, and the button is not there when the system asks for reduced motion. The **ⓘ** panel gives exact values, with their decimals next to them: the type, center and semi-axes of a quadric surface, the Cartesian equation of a surface in other coordinates, the equations of lines and planes, the area and volume of a solid, the intersection of planes, lines and quadric surfaces (a point, a line, a circle, an ellipse, a parabola or a hyperbola, or why there is none), partial derivatives, critical points, tangent planes and normal lines, the area of `z = f(x, y)` over a closed region, the length, curvature and torsion of a curve, and the lengths, angles and distances between points, vectors and planes. Integrals are worked out in the coordinates and the order that make them easiest: write the function without the extra `r` of polar coordinates, LMath adds it. A value without an exact form is marked with `≈`. The steps button shows how each result is worked out. With two or more planes, the matrix button inserts a `_matrix` block below that solves their system.

</details>

<details>
<summary><a id="_geo"></a><b><code>_geo</code></b> <span>— plane geometry</span></summary>

One object per line, in any order. Points are capital letters; lines can take a lowercase name.

| You write | You get |
|---|---|
| `A = (0, 0)` | A point. Coordinates accept fractions, roots and parameters |
| `midpoint M: AB` | The midpoint of `AB` |
| `intersection P: AC, BD` | The point where two lines meet; named lines also work: `intersection P: r, s` |
| `segment AB` · `line r: AB` · `ray AB` | A segment, a line, a ray from `A` |
| `parallel C: AB` · `perpendicular C: AB` | The parallel or perpendicular through `C`; name it with `perpendicular t: C, AB` |
| `triangle ABC` · `polygon ABCD` | A filled figure |
| `circle O: r = 3` · `circle O: d = 6` · `circle O: A` | A circle by radius, by diameter, or through `A` |
| `point A: 30°` · `point A: O, 30°` | A point on a circle, by its angle from the right |
| `chord AB` · `diameter AB` · `radius OA` · `radius` | A chord, a diameter (it adds the opposite point) or a radius |
| `arc AB` · `arc ACB` · `sector AB` · `circular segment AB` | The shorter arc, or the one through `C`; also by angles: `sector O: 0°, 60°` |
| `tangent A` · `tangents P` · `tangents PST` | The tangent at a point of the circle, or both from a point outside; `S` and `T` name where they touch |
| `intersection MN: r, O` · `intersection MN: O, Q` | Where a circle meets a line or another circle |
| `annulus O: 2, 4` | The ring between two radii |
| `inscribed angle ACB` | An inscribed angle, measured with its arc |
| `angle ABC` · `angle \theta: ABC` | The angle at `B`, lettered automatically or by you |
| `angle AOB: 60°` · `angle \theta: AOB = 48°34'23"` | An angle drawn from its measure, also in minutes and seconds, in radians, negative or beyond 360° |
| `angles AOB, BOC, COD: 2x, 3x, 4x = 90°` | Consecutive angles with an unknown; LMath solves for `x` |
| `vertical angles AOB, COD: 2x + 10, 3x - 20` | Two vertical angles, from their measure or from two equal expressions |
| `complement AOB` · `supplement AOB` · `conjugate AOB` · `opposite AOB` | The angle that completes 90°, 180° or 360°, or the vertical one |
| `protractor AOB` | A protractor over the angle |
| `triangle ABC: a = 5, b = 6, C = 60°` | A triangle solved from three of its sides and angles, with at least one side |
| `circumcenter O` · `incenter I` · `centroid G` · `orthocenter H` · `excenter E: A` | A triangle center |
| `circumcircle` · `incircle` · `excircle A` · `nine-point circle` | A notable circle |
| `altitudes` · `medians` · `bisectors` · `perpendicular bisectors` · `midsegments` · `euler line` | Notable lines; `altitude A` draws only one |
| `polygon 6: side = 4` · `hexagon: radius = 3` · `polygon 5: apothem = 2` | A regular polygon of 3 to 24 sides, from one measurement |
| `square ABCD: side = 4` · `rhombus ABCD: AB = 4, A = 60°` · `trapezoid ABCD: AB = 8, CD = 4, height = 3` | A quadrilateral from its data; also `rectangle`, `parallelogram` and `kite` |
| `center O` · `apothem` · `radius` · `central angle` | The parts of a regular polygon |
| `diagonals` · `height` · `interior angles` · `exterior angles` | Lines and angles of a polygon or quadrilateral |
| `translate ABC: (3, 1)` · `rotate ABC: O, 90°` · `dilate ABC: O, 2` | The image of a figure; a vector can also be two points, `translate ABC: AB` |
| `reflect ABC: r` · `reflect ABC: x` · `reflect ABC: O` | A reflection across a line (`r`, `AB`, or the `x` or `y` axis) or through a point |
| `congruent ABC, DEF` · `similar ABC, DEF` | Compares two figures: finds the matching vertices, the criterion and the ratio |
| `congruent ABC, DEF, GHI` · `congruent ABC, DEF: SAS` | Compares several figures with the first one, or asks for a given criterion |
| `congruent ABC to DEF` · `similar ABC to DEF: k = 3/2` | Draws a congruent or similar copy next to the figure; also by one side: `similar ABC to DEF: DE = 6` |
| `thales DE: 2/3` | A parallel to `BC` that cuts `AB` and `AC` at 2/3 of their length from `A`; `thales DE: BCA, 2/3` starts from `B` |
| `divide P: AB, 2:3` | The point that divides `AB` in the ratio 2 : 3 |

Centers, circles, lines and angles use the only figure in the block that can have them. With more than one, name it: `circumcenter O: ABC`, `diagonals: ABCD`.

````markdown
```_geo
A = (0, 0)
B = (4, 0)
C = (0, 3)
triangle ABC
midpoint M: BC
segment AM [dashed]
```
````

````markdown
```_geo
polygon 6: side = 4
center O
apothem
radius
circumcircle
```
````

````markdown
```_geo
circle O: r = 3
P = (7, 1)
tangents PST
sector O: 120°, 200°
```
````

Arcs, chords and tangents use the only circle in the block, or the only one through those points. With more than one, name its center: `tangent T: O`, `chord AB: O`. A point placed by its angle slides along the circle when you drag it and is saved in degrees. **ⓘ** gives arc lengths, sector and segment areas, chord distances, tangent lengths and the power of the point, exact with π when possible, and shows the working.

````markdown
```_geo
triangle ABC: a = 5, b = 6, C = 60°
triangle DEF: d = 10, e = 12, F = 60°
similar ABC, DEF
```
````

When two triangles are compared, the figure marks what the criterion uses: ticks on equal sides and arcs on equal angles, or the length of every side if they are similar. **ⓘ** names the criterion (SSS, SAS, ASA, AAS or HL for congruence; AA, SAS or SSS for similarity), lists the corresponding sides and angles, gives the ratio of lengths, perimeters and areas, and shows the reasoning. If the figures are not congruent or similar, the block says so and shows which ratios differ. In a right triangle, the altitude to the hypotenuse adds the geometric mean theorems.

Congruent triangles can carry an unknown: write `a = 2x` in one and `d = 24` in the other, and `congruent ABC, DEF` solves for `x`. When two triangles share a side, the panel names it as the common side, and when they are not congruent it explains why, for example because the known angle is not between the two known sides.

An angle drawn from its measure gets its type (acute, right, obtuse…), its value in degrees, in minutes and seconds and in radians, its coterminal angle and the pairs it forms with the others (consecutive, complementary, supplementary, vertical), with the operations worked out. The angle button in the top-left corner adds the complement, the supplement or the protractor without typing.

The image of a figure gets the same letters with a prime, `A'B'C'`; choose others with `rotate ABC to DEF: O, 90°`. `translate circle O: (3, 1)` moves a circle. The guides show the vector, the axis or the angle, and **ⓘ** gives the rule for any point, `(x, y) → (−y, x)`.

The button with the steps in the top-left corner plays the construction one step at a time, with the arrow keys too. The one with the mirrored triangles adds a transformation, a congruent or similar copy, or a comparison without typing.

The number of sides can be a parameter: `polygon n: side = 2` with `n = 6` gets a slider. In a quadrilateral, `AB`, `BC`, `CD` and `DA` are sides, `AC` and `BD` diagonals, and `A` to `D` angles. A square, a parallelogram, a rectangle or a rhombus can also be completed from the points you already have: `square ABCD` with `A` and `B`, or `parallelogram ABCD` with `A`, `B` and `C`.

Right angles, equal segments, equal angles and parallel sides are marked automatically, only when they are exact. Drag a point to move it: everything built on it follows, and the check button writes the change in your note. A point given by its coordinates gets new coordinates; in a figure given by its measurements, such as `a = 5, b = 6, C = 60°` or `side = 4`, the measurements change instead. The **ⓘ** panel gives the type of figure, sides, angles in degrees, diagonals, perimeter, area and line equations, in exact form when there is one, and shows the working. For a regular polygon it adds the apothem, the radius and the interior, exterior and central angles.

Two sides and an angle opposite one of them can fit two triangles: the block says so and lets you switch, and `, second` at the end of the line keeps the other one. The button in the top-left corner of the plane adds or removes centers, lines, circles and angles without typing, and offers only what the figure can have.

The plane is blank by default. Use `_geo(axes)`, `_geo(grid)` or `_geo(axes; grid)` to show a reference. Parameters and line styles work as in the other blocks; a point or a measurement that depends on a parameter moves with its slider, not by dragging.

</details>

<details>
<summary><a id="_complex"></a><b>Complex numbers (<code>_complex</code>)</b></summary>

````markdown
```_complex
z = 3 + 2i
w = 1 - i
z \cdot w
```
````

Each line is a number, an operation or an equation, and the plane shows every result as an arrow from the origin.

| You write | What you get |
|---|---|
| `z = 3 + 2i`, `z = 2∠30°`, `z = 2(\cos 30° + i \sin 30°)`, `z = 2e^{i\pi/6}` | A number, in any of its forms |
| `z + w`, `z - w`, `z \cdot w`, `\frac{z}{w}`, `z^3` | The operation, with its construction on the plane |
| <code>&#124;z&#124;</code>, `\arg z`, `\overline{z}` | Modulus, argument and conjugate |
| `roots 5: 32` | The five fifth roots, as a regular polygon on their circle |
| `powers 6: 1 + i` | The first six powers |
| `x^2 + 2x + 5 = 0` | The solutions of a polynomial equation, real and complex |

The bar over the formula switches between rectangular, polar and exponential form; `_complex(polar)` and `_complex(exponential)` start in the other two. Drag a number written as data and the results follow; the check button writes its new value in your note. The button in the top-left corner adds an operation, a conjugate, powers or roots without typing.

**ⓘ** gives the modulus, argument and conjugate and works out each step: the product term by term, the quotient with the conjugate, the powers of `i` by their remainder, and the discriminant of a quadratic. Values are exact when they can be proven, and decimals carry `≈`.

</details>

<details>
<summary><a id="_matrix"></a><b>Matrices and linear systems (<code>_matrix</code>)</b></summary>

````markdown
```_matrix
A = [2 1; 1 3]
B = [0 -1; 1 0]
A B
```
````

Spaces or commas separate the entries and `;` separates the rows. LaTeX matrices (`\begin{pmatrix} … \end{pmatrix}`) work too. Each line is a matrix, a vector, an operation or part of a system.

| You write | What you get |
|---|---|
| `A + B`, `2A - B`, `A B`, `A^3` | The operation, entry by entry |
| `\det A`, `A^{-1}`, `A^T`, `\operatorname{tr} A`, `\operatorname{rank} A` | Determinant, inverse, transpose, trace and rank |
| `ref A`, `rref A` | Row echelon and reduced row echelon form |
| `eigen A` | Eigenvalues and eigenvectors |
| `diagonalize A`, `jordan A` | `A = PDP⁻¹` or `A = PJP⁻¹`, with its eigenvectors or Jordan chains |
| `lu A`, `qr A` | `A = LU` (or `PA = LU` when rows are swapped) and `A = QR` by the Gram–Schmidt process |
| `null A`, `col A`, `row A` | A basis and the dimension of the null, column or row space |
| `cramer A, b` | The solution of `Ax = b` by Cramer's rule |
| `leastsquares A, b`, `project A, b` | The least-squares solution, the projection of `b` onto the column space and its error |
| `v = [2; 1]` and `A v` | A vector and its image |
| `A [0 2 2 1 0; 0 0 1 2 1]` | A polygon, one vertex per column, and its image |
| `x + y + z = 6`, one equation per line | The solution of the linear system by Gauss-Jordan elimination |

A 2×2 matrix is drawn as what it does to the plane: the transformed grid, the images of the unit vectors and the parallelogram whose area is the determinant. Drag the tip of a column to change the matrix; the check button writes the new values in your note, and ▶ animates the transformation. A system with two unknowns is drawn as its lines.

Everything else, such as a 3×3 matrix or a system with three unknowns, is worked out on a board. The steps button switches a 2×2 matrix between the plane and the board, and `_matrix(steps)` starts there. Select a line in the panel to see its steps. The button in the top-left corner adds an operation without typing, and **ⓘ** gives the size, type, determinant, trace, rank and inverse.

</details>

<details>
<summary><a id="_sequence"></a><b>Sequences (<code>_sequence</code>)</b></summary>

````markdown
```_sequence
a_1 = 1
a_{n+1} = \frac{a_n}{2} + 1
S_{10}
```
````

Each line is a sequence or a question about one. Write a sequence in any of these ways:

| You write | What it is |
|---|---|
| `a_n = \frac{2n+1}{n+3}` | A formula for the general term |
| `a_1 = 1` and below `a_{n+1} = \frac{a_n}{2} + 1` | A recurrence with its first term |
| `f_1 = 1, f_2 = 1` and below `f_n = f_{n-1} + f_{n-2}` | A recurrence that looks further back |
| `arithmetic: a_1 = 3, d = 4`, `geometric: a_2 = 6, a_5 = 162` | A progression, from one term and `d` or `r`, or from two terms |
| `2, 5, 8, 11, ...` | A list; LMath looks for the simplest rule that gives it |

Then ask about it:

| You write | What you get |
|---|---|
| `a_{20}` | That term |
| `S_{10}`, `S_\infty` | A partial sum, or the sum of the series if it converges |
| `a_n = 43` | Which term has that value |
| `\varepsilon = 0.1` | The band around the limit and the first term from which all of them stay inside, with a slider |

With several sequences, name the one you mean: `S_{10}(b_n)`.

The plane shows the terms as points and the limit as a dashed line. Hover a point to read it, drag the first term of a recurrence to change it, and press ▶ to see the terms appear in order. A recurrence that depends only on the previous term can also be seen as a cobweb diagram: use its button or start with `_sequence(cobweb)`.

The steps button, or `_sequence(steps)`, shows the working: the general term from the recurrence, the limit and each sum. The button in the top-left corner adds a question without typing, and **ⓘ** gives the type, the first terms, the general term, the limit, whether it increases or decreases, its bounds and its series.

</details>

<details>
<summary><a id="_algebra"></a><b>Algebra (<code>_algebra</code>)</b></summary>

````markdown
```_algebra
(x^2-9)/(x+3)
factor: 6x^2+11x-10
solve r: V = \frac{\pi r^2 h}{3}
\sqrt{x+3} = x-3
```
````

Each line is worked out on its own. Without a keyword, an expression is simplified and an equation is solved. Start the line with a keyword to ask for something else:

| You write | What it does |
|---|---|
| `simplify:` | The simplest form |
| `factor:`, `factor real:`, `factor complex:` | Factors with fractions, with roots, or with complex numbers |
| `expand:` | Multiplies everything out |
| `together:`, `apart:` | One single fraction, or partial fractions |
| `square:` | Completes the square |
| `sincos:`, `trigexpand:`, `tosum:`, `toproduct:` | Trigonometric rewrites: only sines and cosines, open the angles, products to sums, sums to products |
| `logexpand:`, `logcombine:` | Splits a logarithm or joins several |
| `solve:`, `solve r:` | Solves the equation, or solves the formula for that letter |
| `prove:` | Tells whether an equality always holds, with a counterexample if it does not |

The buttons under each result offer the other actions that make sense there. Pressing one rewrites the line in your note, and pressing the name of the current action takes it back. In a formula, press a letter to solve for it. In a narrow column the buttons move to a menu.

Next to the result, in small type, are the values where it holds, such as `x ≠ -3`. Solutions that appear while solving but do not satisfy the original equation are struck through, with the reason. A solution without an exact form is a decimal with `≈`.

Some equations hold on whole intervals, and the answer is written that way: `|x| = x` gives `x ∈ [0, +∞)`. If a polynomial has complex solutions that are not listed, the card says so.

Add a condition after a comma to keep only the solutions that meet it: `\sin x = \frac{1}{2}, 0 \le x < 2\pi`, `x^2 = 4, x \ne 2` or `x^2 = a, x > b`.

The other buttons show the steps, which end with any discarded solution and why, draw the expression before and after or both sides of the equation, list the details, copy the LaTeX and export an image. `_algebra(steps)` starts with every working open. A line that cannot be read says why and does not affect the others. A line that starts with `%` is a comment.

</details>

<details>
<summary><a id="_contour"></a><b>Level curves (<code>_contour</code>)</b></summary>

````markdown
```_contour
z = x^3 - 3x + y^2
levels: n = 12
gradient: 2, 1
```
````

The plane shows the function from above: the color gives its value, and each curve joins the points with the same value. Critical points are marked. Press the plane to see the gradient and the level curve through that point, or drag a point to move it; the check button writes it in your note.

| You write | What it does |
|---|---|
| `z = x^2 - y^2`, `f(x,y) = \sin x \cos y` | The function. A restriction such as `{x^2 + y^2 \leq 4}` cuts its domain |
| `levels: -1, 0, 1` | Exactly those level curves |
| `levels: n = 12` | About that many curves, at round values (10 by default, up to 40) |
| `gradient: 2, 1` | The gradient at a point, perpendicular to its level curve |
| `gradient: 2, 1, (1, 1)` | Also the directional derivative, in **ⓘ** |
| `constraint: x^2 + y^2 = 4` | A curve, with the maximum and minimum of the function on it |
| `show: gradient`, `hide: colors, labels` | The gradient field, the color map and the numbers on the curves. The palette button does the same |
| `A = 2` | A parameter with its slider |

**ⓘ** classifies the critical points and gives the constrained extrema. The steps button shows the working, and `_contour(steps)` starts there. `_contour(-4,4:-3,3)` sets the limits of `x` and `y`.

</details>

<details>
<summary><a id="_ode"></a><b>Differential equations (<code>_ode</code>)</b></summary>

````markdown
```_ode
y' = x - y
y(0) = 1
euler: h = 0.5, n = 8
```
````

The plane shows the slope field, one curve for each condition and the points of the numerical method. Press the plane to add the solution through that point, or drag a point to change its condition; the check button writes it in your note.

| You write | What it does |
|---|---|
| `y' = x y`, `\frac{dy}{dx} = x y`, `2x y + (x^2 + 1) y' = 0` | A first-order equation |
| `y'' + 2y' + 5y = 0` | A second-order equation |
| `x' = y` and `y' = -x`, on two lines | A system of two equations, drawn on its phase plane |
| `y(0) = 1` | An initial condition. One line for each curve |
| `y(0) = 1, y'(0) = 0`, or `y(0) = 0, y(1) = 2` | The two conditions of a second-order equation, at one point or at two |
| `euler: h = 0.5, n = 8` | A numerical method, with its step and number of steps. Also `backward`, `heun`, `trapezoid` and `rk4` |
| `k = 2` | A parameter with its slider |

LMath recognizes separable, linear, Bernoulli, homogeneous, exact and Riccati equations, linear equations with constant coefficients and Cauchy–Euler equations. **ⓘ** gives the type, the general, singular and particular solutions, the equilibrium points with their stability and the error of each method. The steps button shows the working, and `_ode(steps)` starts there. A system has a button that switches between its phase plane and its curves; `_ode(phase)` and `_ode(curves)` choose the first one.

</details>

<details>
<summary><a id="_algorithm"></a><b>Your own algorithm (<code>_algorithm</code>)</b></summary>

````markdown
```_algorithm
title: Quadratic equation
input a = 1
input b = -3
input c = 2
D = b^2 - 4a*c
x1 = (-b + sqrt(D)) / (2a)
x2 = (-b - sqrt(D)) / (2a)
check x1 * x2 = c/a
A1: x
B1: y
A2: -12
A3:A24 = A2 + 1
B2:B24 = a*A2^2 + b*A2 + c
plot A2:A24, B2:B24
```
````

An empty block offers templates and a blank sheet. Everything you do in the block is written in your note as plain text, and everything you write there appears in the block.

| You write | What it does |
|---|---|
| `title: …`, `angles: degrees` | A title, and the angle unit |
| `input a = 1 "label"` | A box you can change without opening the code |
| `D = b^2 - 4a*c`, `f(x) = x^2` | A value or a function of your own |
| `check x1 + x2 = -b/a` | Tells whether it is true |
| `A1: 3`, `A1 = B1 + 2` | A cell with a value or a formula |
| `A3:A24 = A2 + 1` | Fills a range, as when you drag a formula in Excel: `A3` is `A2 + 1`, `A4` is `A3 + 1`… `$A$1` stays fixed |
| `A2:A24 = -12 + row` | The same list in one line. `row` is 0 in the first row of the range, 1 in the next one, and so on. `col` does the same with columns |
| `plot A2:A24, B2:B24` | A chart of two columns |
| `steps` … `end` | Instructions that run in order |

Inside `steps` you can use `x = …`, `A[i] = …`, `if`, `else if`, `else`, `repeat n`, `while`, `for i = 1 to n step k`, `show a, "text"` and `stop`. Each block of instructions closes with `end`. The buttons go through the steps one at a time, or play them, with the value of each name beside them.

Formulas keep exact values, so `sqrt(8)` is `2√2`. Besides the usual functions there are `solve`, `factor`, `simplify`, `expand`, `diff`, `lookup`, `cell` and `decimal`, and the names used in Excel, such as `SUM`, `IF`, `ROUND` and `AVERAGE`.

The sheet works with the keyboard: arrows, `Enter` to edit, `Delete`, copy, paste and undo. Cells copied from Excel can be pasted. The menu next to the formula bar fills a selection and adds or removes rows and columns.

</details>

<details>
<summary><a id="_tensor"></a><b>Tensor calculus (<code>_tensor</code>)</b></summary>

````markdown
```_tensor
coords: \theta, \phi
ds^2 = R^2 d\theta^2 + R^2 \sin^2\theta d\phi^2
christoffel
ricci
scalar
check R_{ij} = \frac{1}{R^2} g_{ij}
```
````

First write the coordinates, up to four, and then the metric in one of these forms:

| You write | What it is |
|---|---|
| `ds^2 = dr^2 + r^2 d\theta^2` | The line element |
| `metric: diag(1, r^2)`, `metric: [1 0; 0 r^2]` | The matrix |
| `embed: x = r\cos\theta, y = r\sin\theta` | The metric that a surface or a system of coordinates inherits from Euclidean space |
| `functions: a(t)` | A function without a formula. Write it before using it |

These words ask for something from the metric: `inverse`, `christoffel`, `riemann`, `ricci`, `scalar`, `einstein`, `weyl`, `kretschmann`, `geodesics` and `volume`. The buttons at the end of the block add the ones you have not asked for. Components that are zero are left out, equal ones are written together, and the arrow next to a component shows its steps.

You can also use your own tensors:

| You write | What it does |
|---|---|
| `v^i = (r, 1)`, `T^{i}_{j} = [1 2; 3 4]` | Defines a tensor by its components |
| `F_{ij} = \partial_i v_j - \partial_j v_i` | Defines it with an index expression |
| `\nabla_i v^i`, `R_{ij} R^{ij}` | Works it out. A repeated index, once above and once below, is summed |
| `T_{(ij)}`, `T_{[ij]}` | Symmetric and antisymmetric parts |
| `check \nabla_k g_{ij} = 0` | Tells whether an equality holds |
| `change r, \theta: x = r\cos\theta, y = r\sin\theta` | Moves the metric and your tensors to new coordinates |

Indices go up and down with the metric when you write a tensor with them in another position. An index with the name of a coordinate, as in `v^{\theta}`, selects that component. The names `g`, `\delta`, `\Gamma`, `R`, `G` and `C` belong to the block. The sign convention of the curvature is written at the end.

</details>

<details>
<summary><a id="calculator"></a><b>Calculator</b></summary>

The command **Open or close the calculator** shows a floating window over all of Obsidian, settings included. It has no shortcut at first, so that it does not take one you already use: choose it in **Settings → Hotkeys**.

Results are exact, with their decimal beside them. `a = 3` gives a value a name, `ans` is the last result, and the arrow keys bring back earlier lines. You can switch between degrees and radians, open the keypad, drag the window by its bar, copy a result or insert it where the cursor was in the note. `Escape` closes it. The `⇆` key changes the first three columns of the keypad to algebra and calculus.

It also solves and does calculus. Everything can be typed as in the table or in LaTeX, such as `\int_0^1 x^2 dx`:

| Write | Result |
|---|---|
| `x^2 = 4`, `sin(x) = 1/2` | The solutions of the equation |
| `x^2 = 4; x > 0` | Only the solutions that meet the condition |
| `x + y = 3; x - y = 1` | The solution of the system |
| `x^2 <= 4`, `0 < x < 3` | The interval where it holds |
| `solve(a*x + b = 0; b)` | Solved for the letter you choose |
| `factor(x^2 - 5x + 6)`, `factor(360)` | Factors, or prime factors of a number |
| `expand((x + 1)^3)`, `simplify(…)` | The expanded or simplified form |
| `diff(x^3)`, `diff(x^4; x; 2)` | The derivative; the third value is the order |
| `int(x^2)`, `int(x^2; 0; 1)` | The integral, indefinite or between two limits |
| `lim(sin(x)/x; 0)`, `lim(1/x; 0+)`, `lim(1/x; inf)` | The limit, from one side or at infinity |
| `sum(1/n^2; n; 1; inf)`, `prod(n; n; 1; 5)` | A sum or a product, finite or infinite |

For whole numbers there are also:

| Write | Result |
|---|---|
| `isprime(97)`, `nextprime(100)`, `prevprime(100)` | Whether it is prime, and the primes next to it |
| `divisors(28)`, `gcd(240; 46)`, `lcm(4; 6)` | Divisors, greatest common divisor and least common multiple |
| `egcd(240; 46)` | Bézout's identity: `2 = 240·(−9) + 46·47` |
| `modinv(3; 11)`, `powmod(2; 100; 1000)` | An inverse and a power modulo a number |
| `crt(2; 3; 3; 5; 2; 7)` | The number that leaves remainder 2 by 3, 3 by 5 and 2 by 7: `23 (mod 105)` |
| `cfrac(415/93)`, `cfrac(sqrt(7))`, `cfrac(pi; 20)` | The continued fraction: `[4; 2, 6, 7]`, a period under a bar, or as many terms as you ask for |
| `convergents(pi; 4)` | Its convergents, the best approximations: `3, 22/7, 333/106, 355/113` |
| `fromcfrac(4; 2; 6; 7)` | The number with that continued fraction: `415/93` |
| `totient(36)`, `mobius(30)`, `jacobi(2; 7)`, `fibonacci(100)` | Euler's φ, the Möbius function, the Jacobi symbol and a Fibonacci number |

A letter without a value is an unknown, and `f = x^2` keeps the formula, so `diff(f)` works. In degrees, the angles of an equation are degrees, but an expression with a letter inside a trigonometric function, such as `diff(sin(x))`, uses radians, because the rules of calculus need them. When there is no exact form or the answer cannot be decided, the calculator says so.

</details>

<details>
<summary><a id="non-graphable-functions"></a><b>Non-graphable functions</b></summary>

If the function does not produce any real value (for example `sqrt(-1)` or `log(x)/log(1)`), the plane is dimmed with a label indicating the cause: *Not defined over ℝ*, *Undefined*, *Indeterminate*, among others. Zoom and pan remain active. An empty block shows the message *No function* instead of an error. `_trig` is the exception: an empty block there is a complete figure at 30°. `_vector` follows the same rule with its own words (*No vector*, *Nothing to draw*).

</details>

---

## Input syntax

The plugin normalizes different formats before evaluating them with [mathjs](https://mathjs.org/). This applies to all blocks, which share the same parser — `_trig` and `_vector` included: the first reads the angle you write with exactly this machinery, and the second reads each component of a pair with it.

| Type | Examples |
|---|---|
| Unicode | `π`, `√`, `∛`, `∜`, `×`, `÷`, `²`, `³`, `θ`, `∞`, `⌊x⌋`, `⌈x⌉` |
| LaTeX | `\frac{1}{2}`, `x^{2}`, `\sqrt{x}`, `\sqrt[3]{x}`, `\sin{x}`, `\log_{2}{x}`, `\left(x\right)`, `\int_{0}^{1} x^{2} \,dx` |
| Standard | `sin(x)`, `cos(x)`, `log(x, 2)`, `sqrt(x)`, `abs(x)` |
| Inverse | `arcsin(x)`, `sin⁻¹(x)`, `asin(x)` (and their analogues for cos, tan, csc, sec, cot) |

With a backslash, a function takes its argument in braces: `\sin{\pi x}`. Without it, in parentheses: `sin(\pi x)`. Both mean the same.

> ⚠️ **Trigonometry (degrees vs. radians):** an argument that is just a number is read in **degrees**, however it is written: `sin(30)`, `sin(30.)`, `sin(3e1)`, `sin(1/2)`, `sin(1 / 2)`. Anything else, such as `sin(x)` or `sin(1+1)`, uses **radians**. Write `30°`, `\mathrm{rad}` or an expression with `pi` to leave no doubt; see the [notation edge cases](docs/modules/algebra.md#current-notation-edge-cases). An `_trig` angle declaration uses **radians** for a bare number (`θ = 30` is 30 radians); degrees need the `°`.

> ⚠️ **Logarithms (default base):** `log(x)` written without a base means **base 10**, as it does on a calculator — `log(100)` is `2`. For the natural logarithm write `ln(x)` or `\ln x`. An explicit base is always respected: `log(x, 2)`, `\log_{2}{x}` and `log2(x)` all mean base 2.

<details>
<summary><b>More about the notation</b></summary>

**Roots of any index:** the `\sqrt[n]{x}` notation is supported for cube, fourth, fifth roots, and so on. Odd-index roots with a negative radicand return the real value (e.g. `\sqrt[3]{-8} = -2`).

**Absolute value:** `|x|`, `\left|x\right|` and `abs(x)` are all accepted.

**Inverse trigonometric functions:** `arccsc`, `arcsec` and `arccot` are not native to mathjs; the plugin implements them as real-domain wrappers.

**Component-wise parametric curves:** `x(t)=…` and `y(t)=…` on separate lines are merged into a single curve; a lone component also graphs, respecting the axis it declares.

**Unrecognized symbol:** an unknown LaTeX command (`\alpha`, `\sum`, …) does not silently degrade into a free variable: the block shows **"Unsupported symbol"**.

**Complex numbers:** the [`_complex`](#_complex) block reads them. The graphing blocks work over the real numbers: if a function produces an imaginary result, the plane shows the non-graphable function overlay.

</details>

---

## Settings

The first time you install LMath, a short guide shows the basics with live examples: edit their code, move a slider, click the curve or drag a triangle, and nothing is written to your notes. You can skip it, and it appears only once. After an update with new features, a window with what is new appears once instead. To see either one again, open **Settings → LMath** and use **Getting started** or **What’s new**, or run **Getting started** or **Show what's new** from the command palette.

The plugin adds a settings tab (**Settings → LMath**). **Every setting here applies immediately**: the blocks already on screen rebuild themselves, which also returns their zoom, their view and the angle of a `_trig` to the starting point.

<details>
<summary><b>General</b></summary>

- **Language** — language selector for the interface text: follow the system language, follow Obsidian's language, or pick one (English / Spanish / Brazilian Portuguese / German / Simplified Chinese / Hindi / Russian / Indonesian / Japanese / Korean / French / Arabic / Italian / Turkish; following Obsidian by default, which itself follows the system until you choose a language there; a followed language that LMath does not have falls back to English). The options use native names, including **简体中文**, **हिन्दी**, **Русский**, **Bahasa Indonesia**, **日本語**, **한국어**, **Français**, **العربية**, **Italiano** and **Türkçe**.
- **Font** — typeface of LMath's own text: panels, buttons, axis labels and `_trig` labels. **Default** uses Fluvent Sans Serif everywhere, numbers and axes included; or choose Obsidian's interface font, its text font, its monospace font, or **Another font** and type the name of one installed on your device. Large titles keep Fluvent Serif, editable code keeps Fluvent Mono, and rendered formulas keep their mathematical fonts.
- **Solve automatically** — when rendering, it directly shows the solved result (`y = f(x)`) without pressing the "Solve" button.
- **Show notable points** — draws the markers for roots, vertices, Y intercepts and system solutions on the plane. Turning it off leaves the plane clean; the ⓘ summary still lists them, and the crosshair and rail mode are unaffected.
- **Automatic framing** — zooms the initial view in when the curve is bounded and leaves a lot of empty plane (heart, lemniscate, astroid…); it only zooms in, never out.
- **Lock written view limits** — on by default. When a block declares limits in its header, panning and zooming stay inside them. A block can override this with `lock` or `free` in its header.
- **Axis units** — choose **Numbers** (default), **Multiples of π**, **Both**, or **Auto (π with trigonometry)** for both Cartesian axes. **Auto** uses multiples of π in blocks that contain a circular trigonometric function (`sin`, `cos`, `tan`, `sec`, `csc`, `cot` or their inverses; hyperbolic functions do not count) and numbers elsewhere. A block can choose its own unit in its [header](#_graph), for example `_graph(pi)`. **Both** automatically chooses numerical or π marks according to zoom: a preferred spacing near 3 uses numbers, while one near π uses multiples of π. Both axes use the same spacing and family; panning normally retains that choice. π and Both keep the grid at a 1:1 scale, including when Both selects numbers. Applies to `_graph`, `_system`, `_derivate`, `_integral` and the `_vector` plane. With explicit view limits, these two modes expand the initial view as needed to include the written bounds; formulas and coordinate values keep their meaning.

</details>

<details>
<summary><b>Trigonometric circle</b></summary>

Settings for `_trig`:

- **Angle unit** — degrees, radians or gradians (radians by default). Presentation only: it changes how angles are *written*, never how a block is read, so a bare number is still radians whatever you pick. Each `_trig` block also has a **θᴅ / θʀ / θɢ** chip that overrides it for that block until the note is re-rendered. It is also the unit of the angles in the ⓘ panel of `_vector`, which has no chip of its own.
- **Snap to notable angles** — whether dragging the point snaps to the multiples of 15° (on by default). Hold **`Alt`** while dragging to suspend it for that gesture, without coming back here to turn it off. There is no chip for this one; it is set here or not at all.

</details>

No setting here ever writes to your notes.

<details>
<summary><b>Screenshot of the settings tab</b></summary>

<figure>
	<img src="assets/images/demo-settings.png" alt="The LMath settings tab in Obsidian" width="600">
	<figcaption><strong>Settings → LMath.</strong> Language, font, plane and unit-circle options.</figcaption>
</figure>

</details>

---

## Known limitations

Automated tests cover mathematical behavior, camera interaction, settings and selected panel lifecycle cases. Real rendering and device behavior also need checks in Obsidian. If you find a problem, include the exact block that reproduces it in an issue.

The input reader supports a bounded notation grammar. Keep fraction/root commands
attached to their groups (`\frac{1}{2}`, `\sqrt[3]{8}`); forms such as
`\frac {1}{2}` and `\sqrt [3] {8}` are not currently read. The
[contributor limitations](docs/KNOWN-LIMITATIONS.md) distinguish additional
numerical and symbolic boundaries from supported user syntax.

<details>
<summary><b>Syntax, domains and graphs</b></summary>

- `_system` requires two or more equations; for a standalone curve (including an implicit one), use `_graph`.
- Inequalities work in `_graph` and `_system`, one per line: commas do not separate them. In a polar inequality each point has `r ≥ 0` and `θ` from 0 to 2π, unless the line bounds `θ` itself. An inequality with too many solution intervals to list, such as `\sin(x^2) > 0`, asks you to restrict the variable.
- A domain restriction bounds one variable of its own block, and `_derivate` and `_integral` do not accept one at all. In a restricted block the ⓘ summary is not offered either: it reasons over the whole function, so it would list roots that are not drawn. One interval per equation: `{0 ≤ x ≤ 2 and 0 ≤ y ≤ 2}` is not a syntax, and an implicit curve can be bounded on `x` **or** on `y`, not on both. `<` and `≤` draw the same — there is no hollow circle at an open end — and a clipped curve is cut square, with nothing marking the boundary.
- The crosshair and rail mode follow a single curve at a time and require it to be walkable as `y=f(x)`.
- The visual behavior of functions with dense asymptotes (such as `sec(10x)`) at extreme zoom-out is inherent to the periodic nature of those functions.

Literal rational powers now share the same real interpretation: `x^{2/3}`,
`x^(2/3)` and `x^\frac{2}{3}` all draw the full cusp. Fractions are reduced before
deciding the domain; decimal exponents are not inferred to be exact fractions.
This corrects the curves in notes that previously used the parenthesized or bare
fraction forms. `\sin^{-1}x`, `\sin^{-1}(x)` and `\arcsin x` are also equivalent.

</details>

<details>
<summary><b>Parameters and calculus</b></summary>

- Parameters (`A = 1`) work in every block with curves. A parameter defined from another has no slider of its own, and the ends of a range must be constants. Calculus information panels update with the current parameter values.
- Dragging a slider retraces the curve, so on a view that is already slow to pan (a dense `tan(x²)` zoomed far out) the drag will be just as slow. The drag runs at the interactive quality and refines when you let go; there is no automatic drop in quality beyond that.
- `_limit`, `_sum` and `_taylor` take real functions of one variable. A limit outside the scope of the series method is estimated from nearby values and labeled as an estimate; a series that no test decides is reported as undecided. `_taylor` stops at degree 10.
- The Tools tab writes a formula only when it can check it against the function; an inverse is written as `x = f(y)`, without isolating `y`. A value that has no short exact form is written as a decimal.
- **Draw and estimate** proposes functions that resemble the stroke. The percentage measures that resemblance: it does not prove that the drawing came from that function.
- Exponential, power and logarithmic fits use logarithms, as calculators and spreadsheets do, so their R² is the one of the transformed line. A sine is only proposed when the data show most of a period. The points of `data:` are numbers: parameters are not read there.
- Conics are read from second-degree equations in `x` and `y`, and from polar equations that reduce to one. Half a curve such as `y = \sqrt{9 - x^2}` is drawn, but its elements are not computed.
- `_graph3d` needs WebGL 2. Its surfaces are meshes, so very fine detail or a surface with many separate sheets can be missed. An integral needs a closed region, and it is given only as a decimal when no antiderivative is found; an infinite one is reported as divergent. Conditions that enclose nothing are reported as an empty region. The curve where two surfaces meet is named only when LMath finds a plane that contains it; other cuts are drawn without a name. Regions and pairs of parametric surfaces are not cut. A region is measured when all its faces are flat or when its limits can be written one after another, as in a ball or under a paraboloid.
- `_geo` builds triangles, regular polygons and the six named quadrilaterals from their data; other figures need coordinates. Two figures are compared by their sides and angles, so a comparison of decimals is checked to about nine digits. Exact values cover sums of square roots; anything else is a decimal and never gets an equality mark.
- `_complex` solves polynomial equations in one unknown; an equation with a modulus, a conjugate or an exponential of the unknown is not solved. Solutions without a short exact form are decimals. Up to 24 lines, roots or powers per block.
- `_matrix` works with numbers and parameters, up to 8×8 and 24 lines per block. A matrix with unknown entries is not solved. Eigenvectors are given only for real eigenvalues, and values without a short exact form are decimals.
- `_sequence` takes up to 16 lines per block. A list of terms never determines a single rule: LMath gives the simplest one it finds and says so. When a limit or the direction of a sequence cannot be proved, it is estimated from many terms and marked as such.
- `_algebra` works with one equation per line; use `_system` for systems and `_graph` for inequalities. Some equations are solved without showing the steps, and others only as decimals. When LMath cannot tell whether a list of solutions is complete, it says so.
- `_contour` draws one function per block. A level the function touches without crossing, such as level 0 of `(x-y)^2`, draws no curve. Near a pole the color scale leaves out the most extreme values.
- `_ode` solves first- and second-order equations and systems of two first-order equations. The derivative can only appear to the first power, and nonlinear second-order equations have no exact solution here. When no formula is found, the curves are numerical and it says so. A method takes up to 200 steps.
- `_algorithm` has up to 2,000 rows, 52 columns and 5,000 cells with content. A run stops after 50,000 instructions, and the first 1,500 steps are kept. It does not open or save Excel files; copy and paste the cells instead. Macros do not come along.
- `_tensor` takes up to four coordinates. Components that are zero at every tested point but cannot be proved zero are shown with a notice. Coordinates cannot be changed when a function without a formula is in use. Heavy metrics take a while: the Christoffel symbols and the Ricci tensor of Kerr need about ten seconds on a desktop computer.
- The symbolic integrator has textbook-level scope: when it cannot find an antiderivative, the panel falls back to the numeric value. An improper integral is given exactly when its limit can be proved, such as `\int_0^\infty x e^{-x} dx = 1`.
- Compatibility differentiation preserves recognized restrictions from the original expression: `x^2/x` produces `1` with `x ≠ 0`, including after slider updates. This is not a complete analysis of differentiability; jumps of `floor` and `ceil` are still not represented.

</details>

<details>
<summary><b><code>_trig</code></b></summary>

- In `_trig`, exact values exist only for the multiples of 15°, and only for angles that earned the right to them (written in degrees or in terms of π, or reached with the block's own controls). Everything else is shown as a decimal.
- `_trig` shows the angle you are *looking at*, not the one the note declares: dragging, animating and switching units never rewrite the block, and re-rendering the note goes back to what is written.
- The ⓘ panel of `_trig` does not follow the unit you choose: it lists degrees and radians as separate rows, and every other angle in it is given in degrees. The labels around the circle follow the unit, except on a very large plane, where they show degrees and the fraction of π together.
- Holding `Alt` frees the drag from the magnet, but nothing in the block's own interface hints at it: inside the app the modifier is only described in the settings tab.

</details>

<details>
<summary><b><code>_vector</code></b></summary>

- `_vector` computes sums, differences, rational multiples, `proj`, `perp` and `coords`. It does not evaluate vector products, divisions or powers, or irrational and free-parameter coefficients; those lines are typeset as written. A field is drawn when it has two variables and no other letters. A field with zero curl has no potential listed when it cannot be integrated here or when it circles a hole in its domain; the panel says which. Zeros that fill a curve are not listed one by one. Pan and zoom change the view; dragging does not edit a vector's tip or coordinates.
- The ⓘ panel of `_vector` relates **exactly two** vectors, or exactly two points. With three or more it lists each one on its own and says nothing about the pairs, because the block cannot know which pair you mean.
- Exact vector deductions use retained rational components, including finite decimals. Components such as `pi` or `sqrt(2)` without a rational representation remain numerical in those deductions; their formula cards keep the written expression.
- `_vector` is two-dimensional and Cartesian: a line with three components (`(1,2,3)`) is not a pair, so it is typeset as free notation rather than drawn.
- **The implicit product can still become visible in an unclassified line.** Only a line carrying a symbol LMath does not support is passed through untouched; anything else is normalized first, and a name followed by `(` gains a `∗`. It shows in a function call whose right-hand side is not a pair: `G(x,y) = -y` comes out as `G∗(x,y) = −y`.

</details>

<details>
<summary><b>Solutions of a system and the crosshair</b></summary>

- **The solutions of a system used to be read off the drawing, and that was a bad design decision.** They were the crossings of the traced polylines, clipped to the visible view, so the value depended on where the polyline's vertices happened to fall — an intersection at the origin read `(8.4e-6, 8.4e-6)` after panning — and a solution outside the view did not exist at all. It is fixed: they now come from the equations. What remains is the boundary, and it is real:
  - Supported non-polynomial systems use a numerical search over `−100 ≤ x ≤ 100` (or the corresponding y interval for transposed equations), stated in the panel. This bounded search does not guarantee finding every possible root and claims nothing outside the interval.
  - Implicit equations outside the supported polynomial and branch-solving paths can remain unresolved. A circle against `y=sin(x)` is supported through explicit branches and produces approximate intersections.
  - Above degree 8 the exact path steps aside to keep the panel from stalling. Supported numerical and branch-solving paths are then attempted; otherwise the result remains unresolved or partial.
  - With three or more equations, the panel lists only the points common to **all** of them. The markers on the plane still show where any **two** curves cross, so a marker can stand where only one pair meets.
  - The **markers on the plane** still come from the traced geometry. They can differ from the independently calculated values in the solution panel; their accuracy depends on tracing and viewport scale.
- **The same mistake was in the crosshair, and only half of it is fixed.** On explicit curves the `f(x)` is now evaluated from the function. On implicit, parametric and polar curves it is still interpolated, and `y = ±√(…)` is excluded too, since two branches have no single `y` per `x`. Since 2.0.0 those readings are at least **marked** as interpolated, so they no longer claim more precision than they have — but the number itself still moves with the view.

</details>

---

## Documentation

The [documentation index](docs/README.md) organizes the contributor guides and
module references. Start with [development setup](docs/development/setup.md) and
the [source map](docs/SOURCE-MAP.md), then follow the guide for the subsystem you
want to change.

<details>
<summary><b>Guides and references</b></summary>

| Guide | Covers |
|---|---|
| [Architecture overview](docs/Architecture-Overview.md) | How the layers fit together |
| [First contribution](docs/development/first-contribution.md) | Setup, reproduction, regression, validation and pull request |
| [Runtime flows](docs/development/runtime-flows.md) | How a note reaches computation, drawing and cleanup |
| [Source map](docs/SOURCE-MAP.md) and [glossary](docs/GLOSSARY.md) | Find components and understand their contracts |
| [Module references](docs/README.md#module-references) | Algebra, solver, exact math, CAS, engine, host, trig and vectors |
| [Testing](docs/development/testing.md) | Regression tests, fuzzer, golden outputs and manual checks |
| [Debugging](docs/development/debugging.md) | CLI tools and reproducing mathematical failures |
| [Change recipes](docs/development/change-recipes.md) | Where to implement common contributions |
| [UI and styles](docs/development/ui-and-styles.md) | CSS, themes, panels, gestures and cleanup |
| [Known limitations](docs/KNOWN-LIMITATIONS.md) | Supported scope and current capability boundaries |
| [Technical reference](docs/TECHNICAL-REFERENCE.md) | Detailed algorithms and design rationale |
| [Release history](releases/README.md) | Notes by version and historical compatibility changes |

</details>

---

## Contributing

Bug reports, feature requests and pull requests are welcome — see
[CONTRIBUTING.md](CONTRIBUTING.md) for contribution policy and the
[documentation index](docs/README.md) for setup, testing and internals.

---

## Third-party resources

LMath includes a small number of third-party assets distributed under their respective licenses.

<details>
<summary><b>Assets, licenses and attributions</b></summary>

| Asset | Author | License | Purpose |
|-------|--------|---------|---------|
| Design icons | LubrieDev | GPL-3.0 | User interface icons |
| Fluvent Sans Serif, Serif and Mono | The Fluvent Project Authors | SIL Open Font License 1.1 | User interface, title and code fonts |
| Bibata Modern Classic | Abdulkaiz Khatri | GPL-3.0 | Mouse pointers over the graph |

### Design icons

The interface icons come from the icon family of [Design](https://github.com/LubrieDev/Design), a project by the same author, published under the GNU General Public License, version 3. A subset is bundled for offline use; the SVG files are in `assets/icons/`.

### Fluvent

Fluvent is © The Fluvent Project Authors and is licensed under the SIL Open Font License, Version 1.1. Its license text is in `assets/fonts/Fluvent/OFL.txt`.

- https://github.com/LubrieDev/Fluvent
- https://openfontlicense.org

### Bibata

The mouse pointers shown over the graph come from [Bibata](https://github.com/ful1e5/Bibata_Cursor) by Abdulkaiz Khatri, published under the GNU General Public License, version 3. The images are in `assets/cursors/` and are embedded in `styles.css`.

</details>

---

## License

Copyright © 2026 Lenin. LMath is licensed under the GNU General Public License, version 3 — see [LICENSE](https://github.com/LubrieDev/lmath/blob/main/LICENSE).

Releases up to and including 2.1.0 were published under the MIT License and remain available under it.
