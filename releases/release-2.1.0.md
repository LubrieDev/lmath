# LMath 2.1.0 — Block settings, graph controls and vector operations

> **Release record.** This page describes version 2.1.0. For the current implementation
> and contribution workflow, use the [documentation index](../docs/README.md)
> and [release history](README.md).

This is a large update since 2.0.2. You can now adjust a graph from a settings
window, fix its limits, label the axes in multiples of π, style each curve, compute
with vectors, and use LMath in fourteen languages. It also fixes a number of
mathematical errors.

Requires Obsidian **1.13.0** or later. The six block names are unchanged and your
notes need no syntax migration.

## Before you update

A few things behave differently from 2.0.2:

- A `_system` with three or more equations lists only the points that satisfy **all**
  of them. It used to list every crossing between any two curves.
- Fractional powers written as `x^(1/3)` or `x^(2/3)` now draw their negative branch,
  like `x^{1/3}` and `\sqrt[3]{x}`. Reported by AlexBritikov in #6.
- `_vector` now computes lines such as `w = u + v`, and shows the formulas one card
  at a time instead of growing with every line.
- LMath now follows Obsidian's language. A language you had already saved is kept.

## Block settings window

A new button in the top-left corner of the plane opens the settings of that block, with
a live preview. It is available in `_graph`, `_system`, `_derivate` and `_integral`.

- **Equations:** edit them without leaving the window.
- **View:** choose the axis units, pin the view you are looking at, type exact limits
  and lock them.
- **Curves:** color, stroke, weight and the interval where each curve is drawn.
- **Parameters:** add, change and delete them.

Your changes are written into the note as ordinary block text. From the same window
you can **copy the image**, **save it as a PNG** in your vault, or **copy the code**.
The image includes the rendered formula above the graph.

## View limits and block options

Set the limits of a graph in the block header, as `x1,x2:y1,y2`:

````markdown
```_graph(-4,4:-3,2)
y = sin(x)
```
````

The view stays locked to those limits: you can zoom in and move inside them, but not
leave them. The header also accepts an axis unit and `lock` or `free`, separated by
semicolons and in any order, for example `_system(-4,4:-3,2; pi; free)` or just
`_graph(pi)`. The **Lock written view limits** setting changes the default.

Requested by marb17 in #4.

## Axes in multiples of π

The **Axis units** setting offers **Numbers** (default), **Multiples of π**, **Both**,
which switches between them as you zoom, and **Auto**, which uses π only in blocks with
a trigonometric function. Each block can override it in its header.

Suggested by marb17 in #5.

## Line styles

End an equation with a style list:

````markdown
```_system
y = x^2 [dashed, thick]
y = 2x + 1 [dotted, red]
```
````

Strokes: `solid`, `dashed`, `dotted`. Weights: `thin`, `normal`, `thick`. Colors:
`blue`, `orange`, `green`, `purple`, `red`, `cyan`.

Suggested by marb17 in #7.

## Sliders in derivatives and integrals

`_derivate` and `_integral` now accept parameters. Moving a slider updates the formula,
the graph, the information panel and, in integrals, the limits and shading. Parameters
can be declared above or below the integral.

````markdown
```_integral
A = 1
B = 2
C = 0.8
D = 2
\int_{A}^{B}Cx^{D}\,dx
```
````

## Vector operations

`_vector` computes sums, differences and rational multiples of declared vectors,
projections, and coordinates in a basis:

````markdown
```_vector
u = (3,4)
v = (1,1)
w = 2u - v
p = proj(u,v)
q = perp(u,v)
```
````

- `proj(u,v)` is the projection of `u` onto `v`, and `perp(u,v)` is what remains.
- `coords(u,(v,w))` gives the coordinates of `u` in the basis `(v,w)`.
- Projections and coordinates need rational components.
- Lengths, distances, dot products and areas keep exact forms for rational components,
  such as `√194/10`.

## Languages and font

- **Ten new languages:** Simplified Chinese, Hindi, Russian, Indonesian, Japanese,
  Korean, French, Arabic, Italian and Turkish, besides English, Spanish, Brazilian
  Portuguese and German. Corrections to the translations are welcome.
- **Divergent integrals explained in every language:** outside Spanish, the message
  replaced the reason LMath had found with a generic one that could be false, such as
  "the function is unbounded" for `\int_0^\infty \sin x\,dx`.
- **Follow the system or Obsidian:** the language setting can follow either one.
- **Font:** choose the typeface of LMath's own text, including any font installed on
  your device. Formulas keep their mathematical fonts.

## Mathematical fixes

**Systems and roots**

- Some real solutions were missing: a rational root could be listed twice while the
  irrational root next to it was lost.
- The information panels give more roots in exact form.

**Derivatives and integrals**

- Divergent integrals, singularities inside the interval and infinite limits are
  reported more accurately.
- More definite integrals show an exact value instead of only a decimal.

**Domains and presentation**

- A function that is constant except at an isolated point, such as `0/x`, is now drawn
  instead of being hidden; the curve readout reports it as undefined at that point,
  although the line passes through it. This includes `Ax^{A-1}` with
  `A=0`, which 2.0.2 reported as undefined; `Ax^{A}` with `A=0` is still reported as
  indeterminate.
- Decimal powers such as `x^0.75` are shown as roots when that stays readable.
- Simplified results are more compact, with clearer signs and brackets.
- A formula that cannot be read now shows a message instead of an empty graph.
- A parameter named `d` no longer changes the differential. `dx`, `\mathrm{d}x` and
  `\frac{d}{dx}` keep their meaning, in integrals and in derivatives.
- In `_integral`, short decimal exponents such as `x^{0.1}` are shown as the fraction
  they are, and `1^{0.7}` is simplified to `1` so the rest of the expression reduces.
- A decimal power of `x` beside a decimal power of a number in a denominator, such as
  `\frac{3(1-0.3)}{(3^{0.7}-1)x^{0.5}}`, no longer stops the expression from being
  simplified.
- A definite integral whose lower limit is 1 and whose exponent leaves radicals, such as
  `a = 1`, `d = 1.5`, no longer shows an exact value as `≈`.
- A variable written right before a LaTeX function is a product again: `a\sin(x)` was
  read as the arcsine `asin(x)`, `x\log(x)` lost its base 10 and `x\ln(x)` drew nothing.

## Stability

- **Fewer freezes.** Very large expressions no longer block Obsidian, and the system
  and implicit-curve summaries are computed in the background.
- Long formulas scroll horizontally with the mouse wheel, and `_trig` fits better in
  narrow panes, with the same tab order whenever it is mounted.
- **Android: blocks are no longer mounted twice.** In reading mode Obsidian keeps a hidden editor
  under the page, and it used to draw every block there as well. The hidden copy now waits until
  the editor is shown, which leaves the main thread about a fifth less busy when opening a note
  with nine blocks (≈ 200 ms against ≈ 258 ms).

## Known limits

- This version has not been verified on macOS. On mobile it was checked on one physical Android phone only.
- Symbolic results cover a limited set of expressions. Where an exact answer is not
  available, LMath shows an approximation or says the result is incomplete.

If something looks wrong, please open an issue with the exact block that reproduces it.
