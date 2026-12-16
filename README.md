# LMath

LMath is an [Obsidian](https://obsidian.md) plugin for graphing functions, systems of equations, derivatives and integrals directly inside your notes: each graphing block shows the formula rendered in LaTeX (MathJax) on the left, and an interactive Cartesian plane (pan, zoom, crosshair, rail mode) on the right. The `_trig` block shares that frame but not the plane: it draws the unit circle in a fixed view, with no camera, and puts its controls where the formula would be. The `_vector` block shares the frame too, with one card per line and a plane for its vectors and points.

## Why

LMath brings mathematical graphing directly into your Obsidian notes. Write an equation where you are already working and immediately see its graph, derivative, integral, system solution, trigonometric representation, or vectors without leaving the note.

It is designed to keep mathematical exploration and mathematical writing in the same place.

## Contents

- [Available blocks](#available-blocks) · [Features](#features) · [Cover](#cover) · [Gallery](#gallery)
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
| ` ```_trig ` | The **unit circle**: you write one or more angles and see where they fall, with their sine, cosine and tangent as segments and their **exact** values (`P(30°) = (√3/2, 1/2)`). |
| ` ```_vector ` | **Vector notation**: one card per line, typeset as what it is — `v = (3,2)` gets the arrow of `\vec{v}`, `A = (1,2)` does not, `F(x,y) = (-y,x)` is a field. Vectors and points with numbers are also drawn on a plane, with an **ⓘ** panel for what follows from them. |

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
- Parameters declared above the formula (`A = 1`) and moved with a slider, in a view of the panel that the formula's own bar switches to.
- A unit circle block (`_trig`) with exact values on the 24 notable angles, a draggable point with snapping, and sine, cosine and tangent drawn as the segments they are.
- A vector notation block (`_vector`) where the case of the first letter decides the typography, with `AB` resolving to the vector between two declared points and a plane labelled with the same MathJax letters as the cards.
- A symbolic math engine (`src/math/`) that answers questions from the equations rather than from the drawing — exact rational arithmetic, Sturm sequences for real roots, polynomial elimination.

</details>

---

## Cover

<figure>
	<img src="assets/images/demo-heart.png" alt="LMath tracing a heart-shaped implicit curve on a Cartesian plane">
	<figcaption><strong>Cover.</strong> Heart-shaped implicit curve traced on a Cartesian plane, with the formula rendered in the side panel.</figcaption>
</figure>

---

## Gallery

<details>
<summary><b>Show the gallery (13 screenshots)</b></summary>

<figure>
	<img src="assets/images/demo-explicit.png" alt="LMath graphing an explicit function with the rendered formula and the curve on the plane">
	<figcaption><strong>Explicit function.</strong> Rendered in the panel and traced on the plane with axes and interactive markers.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-system.png" alt="LMath solving a system of equations and showing its curves and intersections on the plane">
	<figcaption><strong>Systems of equations.</strong> Traced with differently colored curves and intersections computed from the equations.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-derivative.png" alt="LMath showing the symbolic derivative and its linear graph in a split view">
	<figcaption><strong>Derivatives.</strong> Symbolic derivative shown in a split view, with the operator and the result displayed separately.</figcaption>
</figure>

<figure>
	<img src="assets/images/demo-integral.png" alt="LMath showing a definite integral with a shaded region and an evaluated antiderivative">
	<figcaption><strong>Definite integrals.</strong> Shaded region, evaluated antiderivative when available, signed area in the panel.</figcaption>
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

Headers work in every block with a plane: `_graph`, `_system`, `_derivate` and `_integral`. They override the corresponding settings for that block only.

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

**Two rules for degrees vs. radians.** The angle a block *declares* is read in **radians** when it is a bare number — `θ = 30` is 30 radians (it lands at 1718.9°, not at 30°) — and degrees need the `°`. Inside a **trigonometric function**, the plugin keeps its usual convention: a literal argument is read in **degrees**, so `sin(30)` is `0.5` here exactly as in `_graph`. Both rules can meet in one line: `θ = sin(30)` is 0.5 radians, because `sin(30)` is the sine of 30 degrees.

Drag the point — the grabbable part is the rim of the circle, not the middle — or use the slider, the arrow keys (the plane has to be focused) or the ▶ button. Dragging snaps to the notable angles by default; hold **`Alt`** to place the point anywhere without going to the settings to turn snapping off.

**Naming a ratio turns its trace on.** If the expression is exactly a call to `sin`, `cos` or `tan` on a constant angle, the block opens with that component already drawn:

````markdown
```_trig
sin(30)
```
````

It chooses a trace, it does not change the angle: `sin(30)` still evaluates to `0.5`, so the block draws 0.5 radians with the sine lit. The call has to be the whole expression — `2sin(30)` and `sin(30)+cos(30)` light nothing — and `asin`, `sinh`, `cot` and `sec` do not count, because they have no trace on the figure. It is only the starting state: once you touch a toggle, the selection is yours.

On a notable angle — any multiple of 15° — the coordinates and the ratios are given in **exact** form rather than as decimals, but only if the angle earned it: either the block wrote it in degrees or in terms of π, or you reached it with the block's own controls. A decimal typed by hand stays a decimal, so `θ = 0.5236` never claims to be π/6.

**On a narrow block it has two faces**: the `f(x)` button in the bottom-left corner swaps the circle for the formula panel, which takes exactly the space the circle occupied. What does **not** swap is the strip at the foot: the sine/cosine/tangent boxes, the θ reading and the slider are the block's controls and stay usable. Only the **ⓘ** steps aside while the formula is showing, and it returns with the circle.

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
- **a name with arguments → a vector field.** `F(x,y) = (-y, x)` is typeset as the function call it is and is **not drawn**: it is not one vector, it is infinitely many. The genre earns the card its typography and nothing else.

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

**The plane is always there, and says when it is empty.** The initial view frames the vectors and points. Drag to pan, use the wheel or zoom buttons to inspect them, and use the home button to restore the initial view. Keyboard navigation and touch pan/pinch use the shared camera controls. When no line has numeric components, the plane is dimmed with a reason instead of sitting empty: *No vector* on an empty block, *Nothing to draw* when what you wrote is not an arrow (a field, a gradient, a combination that cannot be resolved). Those lines are still typeset in their cards.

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

</details>

<details>
<summary><a id="parameters-with-sliders"></a><b>Parameters with sliders</b></summary>

In `_graph`, `_system`, `_derivate` and `_integral`, declare a value on its own line and use its name in the formula. A **sliders button** joins the bar above the formula panel; it switches the panel to one slider per parameter, and moving one redraws the curve without moving your view:

````markdown
```_graph
A = 1
\alpha = 1
\phi = 0
B = 2
f(x) = A\sin (\alpha x + \phi) + B
```
````

A line is a declaration when it is **a name, an `=`, and a constant** — `A = 1`, `\alpha = 2\pi`, `k = \frac{1}{2}`. Anything else stays what it always was: `y = 2` is still the horizontal line, and `x` and `y` cannot be parameters. Graphs and systems also reserve `r`, `t` and `\theta` for polar and parametric curves. Calculus blocks allow `r`; integrals reserve their integration variable and, **when you use the alternative `a = …` / `b = …` limits syntax, those two letters as well** — with a LaTeX integral they are ordinary declarations, so `\int_{a}^{b}` picks up the values you wrote above or below it. A parameter may be called `d`: it never alters the differential (`dx` or `\mathrm{d}x`) nor the operator `\frac{d}{dx}`. A parameter cannot be defined from another (`B = 2A` is not read as a declaration), and a name **shadows a constant of the same name**: after `\phi = 0` that block's `\phi` is your phase, not the golden ratio — the rule reaches `e` too, so `e^x` in a block that declares `e` is no longer the exponential.

Sliders run from **−10 to 10** by default, in steps of 0.01, and stretch if the value you declared falls outside. Graphs and systems keep the **names** in their formula panel (`A sin(αx + φ) + B`). Derivatives and integrals substitute the current values in their operator and result; moving a slider also updates the information panel and integral shading. The original rational or radical constant is retained until its slider changes.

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
preview. It is available in `_graph`, `_system`, `_derivate` and `_integral`.

- **Equations:** edit the block without leaving the window.
- **View:** choose the axis units, pin the view you are looking at, type exact limits and
  lock them.
- **Curves:** color, stroke, weight and the interval where each curve is drawn.
- **Parameters:** add, change and delete them.

Changes are written into the note as ordinary block text. From the same window you can copy
the image, save it as a PNG in your vault, or copy the code. The image includes the rendered
formula above the graph.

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
<summary><a id="non-graphable-functions"></a><b>Non-graphable functions</b></summary>

If the function does not produce any real value (for example `sqrt(-1)` or `log(x)/log(1)`), the plane is dimmed with a label indicating the cause: *Not defined over ℝ*, *Undefined*, *Indeterminate*, among others. Zoom and pan remain active. An empty block shows the message *No function* instead of an error. `_trig` is the exception: an empty block there is a complete figure at 30°. `_vector` follows the same rule with its own words (*No vector*, *Nothing to draw*).

</details>

---

## Input syntax

The plugin normalizes different formats before evaluating them with [mathjs](https://mathjs.org/). This applies to all six blocks, which share the same parser — `_trig` and `_vector` included: the first reads the angle you write with exactly this machinery, and the second reads each component of a pair with it.

| Type | Examples |
|---|---|
| Unicode | `π`, `√`, `∛`, `∜`, `×`, `÷`, `²`, `³`, `θ`, `∞`, `⌊x⌋`, `⌈x⌉` |
| LaTeX | `\frac{1}{2}`, `x^{2}`, `\sqrt{x}`, `\sqrt[3]{x}`, `\sin{x}`, `\log_{2}{x}`, `\left(x\right)`, `\int_{0}^{1} x^{2} \,dx` |
| Standard | `sin(x)`, `cos(x)`, `log(x, 2)`, `sqrt(x)`, `abs(x)` |
| Inverse | `arcsin(x)`, `sin⁻¹(x)`, `asin(x)` (and their analogues for cos, tan, csc, sec, cot) |

> ⚠️ **Trigonometry (degrees vs. radians):** simple numeric arguments such as `sin(30)` and `sin(1/2)` are interpreted in **degrees**; symbolic arguments such as `sin(x)` use **radians**. The current heuristic has spelling limits: `sin(1 / 2)` and `sin(1e2)` use radians, and nested calls can bypass the inner conversion. Prefer explicit degrees (`30°`) or `pi` expressions for unambiguous intent; see the [notation edge cases](docs/modules/algebra.md#current-notation-edge-cases). An `_trig` angle declaration uses **radians** for a bare number (`θ = 30` is 30 radians); degrees need the `°`.

> ⚠️ **Logarithms (default base):** `log(x)` written without a base means **base 10**, as it does on a calculator — `log(100)` is `2`. For the natural logarithm write `ln(x)` or `\ln x`. An explicit base is always respected: `log(x, 2)`, `\log_{2}{x}` and `log2(x)` all mean base 2.

<details>
<summary><b>More about the notation</b></summary>

**Roots of any index:** the `\sqrt[n]{x}` notation is supported for cube, fourth, fifth roots, and so on. Odd-index roots with a negative radicand return the real value (e.g. `\sqrt[3]{-8} = -2`).

**Absolute value:** `|x|`, `\left|x\right|` and `abs(x)` are all accepted.

**Inverse trigonometric functions:** `arccsc`, `arcsec` and `arccot` are not native to mathjs; the plugin implements them as real-domain wrappers.

**Component-wise parametric curves:** `x(t)=…` and `y(t)=…` on separate lines are merged into a single curve; a lone component also graphs, respecting the axis it declares.

**Unrecognized symbol:** an unknown LaTeX command (`\alpha`, `\sum`, …) does not silently degrade into a free variable: the block shows **"Unsupported symbol"**.

**Complex numbers:** not supported. If the function produces an imaginary result, the plane will show the non-graphable function overlay.

</details>

---

## Settings

The plugin adds a settings tab (**Settings → LMath**). **Every setting here applies immediately**: the blocks already on screen rebuild themselves, which also returns their zoom, their view and the angle of a `_trig` to the starting point.

<details>
<summary><b>General</b></summary>

- **Language** — language selector for the interface text: follow the system language, follow Obsidian's language, or pick one (English / Spanish / Brazilian Portuguese / German / Simplified Chinese / Hindi / Russian / Indonesian / Japanese / Korean / French / Arabic / Italian / Turkish; following Obsidian by default, which itself follows the system until you choose a language there; a followed language that LMath does not have falls back to English). The options use native names, including **简体中文**, **हिन्दी**, **Русский**, **Bahasa Indonesia**, **日本語**, **한국어**, **Français**, **العربية**, **Italiano** and **Türkçe**.
- **Font** — typeface of LMath's own text: panels, buttons, axis labels and `_trig` labels. **Default** keeps Lora for the interface, a monospace face on the axes and a sans-serif in `_trig`; or choose Obsidian's interface font, its text font, its monospace font, or **Another font** and type the name of one installed on your device. Rendered formulas keep their mathematical fonts, and editable code stays monospaced.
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
- Regions and inequalities are not graphed. The LaTeX inequality operators (`\ge`, `\le`, `\geq`, `\leq`) are accepted **only inside a domain restriction** (`{0 \leq x \leq 2\pi}`); written on their own, `y \le x` is still reported as an *Unsupported symbol*.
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

- Parameters (`A = 1`) work in `_graph`, `_system`, `_derivate` and `_integral`. A parameter cannot be defined from another, there is no syntax for the slider's range (−10 to 10, stretched to fit the value you wrote), nothing animates a parameter. Calculus information panels update with the current parameter values.
- Dragging a slider retraces the curve, so on a view that is already slow to pan (a dense `tan(x²)` zoomed far out) the drag will be just as slow. The drag runs at the interactive quality and refines when you let go; there is no automatic drop in quality beyond that.
- The symbolic integrator has textbook-level scope: when it cannot find an antiderivative, the panel falls back to the numeric value. Improper integrals (limits at `±∞`) are labeled, not evaluated.
- Compatibility differentiation preserves recognized restrictions from the original expression: `x^2/x` produces `1` with `x ≠ 0`, including after slider updates. This is not a complete analysis of differentiability; jumps of `floor` and `ceil` are still not represented.

</details>

<details>
<summary><b><code>_trig</code></b></summary>

- In `_trig`, exact values exist only for the multiples of 15°, and only for angles that earned the right to them (written in degrees or in terms of π, or reached with the block's own controls). Everything else is shown as a decimal.
- `_trig` shows the angle you are *looking at*, not the one the note declares: dragging, animating and switching units never rewrite the block, and re-rendering the note goes back to what is written.
- The ⓘ panel of `_trig` does not follow the unit chip: it lists degrees and radians as separate rows, and every other angle in it is given in degrees. The rim labels only follow the chip when the plane is too small for two lines; with room for two they always show degrees over the fraction of π, whatever the chip says.
- Holding `Alt` frees the drag from the magnet, but nothing in the block's own interface hints at it: inside the app the modifier is only described in the settings tab.

</details>

<details>
<summary><b><code>_vector</code></b></summary>

- `_vector` computes sums, differences, rational multiples, `proj`, `perp` and `coords`. It does not evaluate vector products, divisions or powers, or irrational and free-parameter coefficients; those lines are typeset as written. There are no arrows for a field `F(x,y)`. Pan and zoom change the view; dragging does not edit a vector's tip or coordinates.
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
| Material Symbols | Google LLC | Apache License 2.0 | User interface icons |
| Lora | The Lora Project Authors | SIL Open Font License 1.1 | User interface font |

### Material Symbols

Material Symbols is © Google LLC and is licensed under the Apache License, Version 2.0.

- https://fonts.google.com/icons
- https://www.apache.org/licenses/LICENSE-2.0

No modifications were made to the icon glyphs themselves; a subset is bundled with the plugin for offline use.

### Lora

Lora is © The Lora Project Authors and is licensed under the SIL Open Font License, Version 1.1.

- https://fonts.google.com/specimen/Lora
- https://openfontlicense.org

Lora is used for the interface text and also as the source of three glyph outlines: the `D`, `R` and `G` in the **θᴅ / θʀ / θɢ** chip of `_trig` are the letters of Lora Italic, taken from the font and converted to path data rather than redrawn, so the chip uses the same letterforms as the rest of the interface. The θ itself is drawn by hand, since Lora carries no Greek. Both live in `assets/icons/custom/` next to the code that draws them.

</details>

---

## License

MIT — see [LICENSE](https://github.com/LubrieDev/lmath/blob/main/LICENSE).
