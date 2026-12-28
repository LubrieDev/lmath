# LMath 3.0.1 — Older iPhones and a smaller download

> **Release record.** This page describes version 3.0.1. For the current implementation
> and contribution workflow, use the [documentation index](../docs/README.md)
> and [release history](README.md).

This release fixes what Obsidian's automated review found in 3.0.0, plus equations with infinitely many solutions.
Your blocks need no changes.

Requires Obsidian **1.13.0** or later.

## Fixed

- **iPhone and iPad before iOS 16.4:** the code used a kind of text search that those versions do not support, which could
  keep LMath from loading. It is gone from the whole plugin. This was not tested on a real device, so reports are
  welcome.
- **Obsidian Sync Standard:** `main.js` went from 6.6 MB to 4.6 MB, under the 5 MB per file that this plan
  can sync.
- **Themes and snippets:** the fixed styles of the block toolbar and its menu are now in `styles.css`, so they can be
  changed from CSS.
- **Equations with infinitely many solutions:** `\frac{\sin{8x}}{e^{x}}=0` gave a long list of values. It now gives the
  whole family, `x = 45k/2` in degrees, also with other factors that are never zero.
- **Calculator:** these answers now say that `k` is an integer (`k ∈ ℤ`), and no longer leave out conditions such as
  `k ≥ 0` in `\sin(x^2)=0`. Long answers now wrap between solutions.
- **Translations:** thirty terms were corrected after checking them against Wikidata and Obsidian's own translations, in
  Arabic, Chinese, French, German, Hindi, Italian, Japanese, Korean, Russian and Turkish. Hindi had the most mistakes, such
  as the names of inflection points and level curves. No native speaker has reviewed them, so corrections are welcome.

## Changed

- **Fluvent 1.108:** LMath's own typeface has many more characters, such as `č`, `ğ` and `œ`, and its Serif has a more
  open `e` and smoother curves.

After updating, the what's new window opens once with these fixes, in all fourteen languages. If you skipped 3.0.0, it
also shows what that version added. The new **What’s new** button in the LMath settings opens it again.

## Internal changes

- The background calculations now reuse the code of `main.js` instead of carrying a second copy of it.
- Most of the review's warnings are fixed too, mainly unnecessary type annotations.
- New tests keep the old text searches and files over 5 MB from coming back.
