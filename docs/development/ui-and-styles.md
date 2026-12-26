# UI, styles, and lifecycle

[Documentation index](../README.md) · [Host module](../modules/host.md)

## Ownership

| File or area | Responsibility |
|---|---|
| [styles.css](../../styles.css) | Block layout, panels, buttons, menus, text and theme-derived CSS tokens |
| [engine/rendering/paleta.ts](../../src/engine/rendering/paleta.ts) | Canvas palette for axes, grid, curves and drawing |
| [host/ui/reparto.ts](../../src/host/ui/reparto.ts) | Shared layout sizes and placement |
| [host/ui/controles.ts](../../src/host/ui/controles.ts) | Shared controls, tooltips and accessible labels |
| [host/ui/scrollerLatex.ts](../../src/host/ui/scrollerLatex.ts) | Formula rendering and its asynchronous lifecycle |
| [host/ui/botonFormula.ts](../../src/host/ui/botonFormula.ts) | Formula view on constrained layouts |
| [host/fuentes.ts](../../src/host/fuentes.ts) | Registration and cleanup of the three Fluvent faces in each window |
| [i18n/textos.ts](../../src/i18n/textos.ts) | UI text contract |

The frame's `--lmath-*` tokens derive from Obsidian theme variables. The canvas
uses a separate light/dark palette because its layers need predictable contrast.
Changing only CSS will not change canvas ink. Keep selectors scoped to LMath;
global element rules can affect the rest of a note and other plugins.

Preserve intentional CSS fallbacks, including the plain value preceding a
`color-mix` declaration. Consult the existing layout helpers before introducing
another size constant for a button or floating panel.

## Interface languages

The language selector offers English (`en`, default), Español (`es`), Português
(`pt`, Brazilian Portuguese), Deutsch (`de`), 简体中文 (`zh-CN`, Simplified Chinese),
हिन्दी (`hi`, Hindi), Русский (`ru`, Russian), Bahasa Indonesia (`id`, Indonesian),
日本語 (`ja`, Japanese), 한국어 (`ko`, Korean), Français (`fr`, French), العربية
(`ar`, Arabic), Italiano (`it`, Italian), and Türkçe (`tr`, Turkish).
The choice is saved in plugin settings and applies immediately, rebuilding visible
blocks and resetting their temporary view state through the existing settings lifecycle.

Arabic prose is rendered with bidi (`dir="auto"`) on translated text containers, not by
mirroring the layout: the plane, panels, controls and their order stay as they are, while
each Arabic text run aligns and orders itself right-to-left. Keep new prose inside those
containers rather than setting `dir="rtl"` on a block root.

Each language implements [Textos](../../src/i18n/textos.ts), including settings,
accessible labels, analysis panels and diagnostics. Core diagnostic keys remain in
canonical Spanish and are translated at the host boundary. Math commands, variables,
written numbers and `$…$` delimiters retain their meaning when changing language.
Translations do not change the parser or localize input decimal separators.

[i18n tests](../../tests/modules/i18n.test.ts) check catalog completeness,
function arity, interpolations, LaTeX and diagnostic mapping. The
[source checks](../../tests/i18n-source.test.cjs) compare parameter names, template
expressions and each file's exported resource/map before bundling. Run both with `npm run test:i18n`. Settings tests check
selection, notification, translated labels and persistence for all fourteen languages. Also check
Chinese, Japanese and Korean glyphs, Hindi vowel marks/conjuncts, and Arabic shaping/bidi in
Obsidian, especially in narrow panels: Node tests do not validate font fallback, shaping or
right-to-left layout on a device.

## Lifecycle and asynchronous work

Panels can finish rendering after the user changes view or closes a note. Each
render must respect ownership of its current container and release resources if
it fails or becomes obsolete. Timers, animation frames, observers, listeners and
settings subscriptions need matching cleanup.

[scroller.test.cjs](../../tests/scroller.test.cjs) exercises delayed rendering,
failure and cleanup with controlled DOM doubles. A synchronous math suite cannot
detect these races. Follow existing cancellation/lifecycle patterns instead of
adding an untracked delayed callback.

Formula size notifications are grouped into one measurement on the next
animation frame. Measuring and changing the observed card during the same
`ResizeObserver` delivery can cause layout feedback in narrow panes. Cancel the
pending measurement when replacing or unloading the card, including callbacks
that arrive after disposal.

## Interaction conventions

Use `ponerTooltip` and `ponerEtiquetaAccesible` from the controls helper. Controls
with slider/group semantics need their own ARIA behavior preserved; do not
replace it with a generic label. Tooltips are positioned above the control.

Menus dismiss on outside clicks; information panels remain available while the
user interacts with the plane and close through their own control. A listener on
`document` affects every block in the note, so keep its ownership and cleanup
explicit. The edit-source chip is shared through
[edicionBloque.ts](../../src/host/ui/edicionBloque.ts).

### Pointers

The planes use the Bibata pointers in [assets/cursors/](../../assets/cursors/), embedded in section 10 of
`styles.css` as the `--lmath-puntero-*` tokens. Use those tokens, never a literal `cursor` value: they fall back
to the system pointers outside the plane. The canvas shows what a click would do through a class
(`lmath-sobre-elegible`, `lmath-sobre-punto`), not through an inline style.

Pan, zoom, parameter interaction and view toggles are temporary view state. They
must not rewrite the note. The source-edit control opens the editor so the user
can deliberately change the written block.

An explicit expression that cannot compile shows a localized syntax diagnostic,
including when it is the original expression of a derivative. Parametric tuples
must keep their own classification. In a narrow `_trig` block with invalid input,
the formula panel opens initially so its warning is visible; the user can still
switch back to the circle.

## Manual verification matrix

The scroller preserves the LaTeX supplied by the mathematical presentation layer.
A long expression stays on one line at its normal font size, with a horizontal
scrollbar and edge fades. Pane resizing must not insert a `split` environment,
move an operator to a new row or trigger another Markdown render. Explicit
systems and other multiline environments retain their own rows.

Resize measurements update card height, overflow and fades. Asynchronous rendering
uses ownership/version guards so replacing or unloading a view cannot install
stale cards; failed rendering releases its resources. Overflow areas can receive
keyboard focus for native arrow-key scrolling. Tall expressions retain vertical
scrolling as well. Explicit `split` input remains readable as one equation when
pasted into a block; it is not generated by the scroller.

The ordinary mouse wheel moves a wide formula horizontally, including when it
also overflows vertically. Shift+wheel and horizontal trackpad gestures also work.
Vertical overflow remains accessible through the scrollbar, touch and Up/Down
keys after focusing the formula. Without horizontal overflow, wheel scrolling
retains its native vertical behavior. Ctrl/Command-modified wheel events remain
available for zoom. Line/page wheel units are normalized, and opposite diagonal
trackpad deltas do not cancel each other. Algebraic compaction reduces avoidable
nesting, but scrolling remains necessary when flattening would lose domain conditions.

| Situation | Observe |
|---|---|
| Light and dark themes | Frame, text, grid, curve, selected and disabled controls remain readable |
| Narrow pane and wide pane | Formula/card layout, labels, overflow and floating controls |
| Mouse and keyboard | Pan, wheel zoom, slider keys, focus, reset, tooltips |
| Touch, when available | Drag, pinch, cancellation, edit chip and formula view |
| Two blocks in one note | One block's menus and listeners do not close or manipulate the other |
| Rapid re-render or note closure | No late card, stale callback, duplicate listener or animation |
| Empty or invalid input | Explicit feedback rather than a misleading blank drawing |
| All languages | Long labels fit; math values retain the same meaning |

Record which environments were actually checked. Do not mark mobile or theme
behavior verified because the Node tests passed.

