# Obsidian host

[Documentation index](../README.md) · [UI and styles](../development/ui-and-styles.md)

## Entry and block routing

[main.ts](../../main.ts) loads settings, initializes the active language, registers
the settings tab and font, then registers Markdown processors. The current names
are supplied by [nombresBloque.ts](../../src/host/nombresBloque.ts).

| Block | Host path |
|---|---|
| `_graph` | `MotorExperimental` in graph mode |
| `_system` | `MotorExperimental` in system mode |
| `_derivate` | `MotorExperimental` in derivative mode |
| `_integral` | `MotorExperimental` in integral mode |
| `_trig` | Trig block assembly in `host/blocks/trig.ts` |
| `_vector` | Vector block assembly in `host/blocks/vector.ts` |

`MotorExperimental` is the active adapter's historical name. The retired
`GraphEngine` is not a runtime fallback. Old `obs-*` strings still occur internally
in registration/mapping code; the current public block languages are the `_` names.

## Modules

| Area | Responsibility |
|---|---|
| [MotorExperimental.ts](../../src/host/MotorExperimental.ts) | Graphical block assembly, preprocessing and lifecycle |
| [cabeceraGraph.ts](../../src/host/cabeceraGraph.ts) | Reads `_graph(...)`, `_system(...)`, `_derivate(...)` and `_integral(...)` fence headers and routes them to their own block in reading view, recovering headers with spaces from the section text; Live Preview uses the standard block processors |
| [contexto.ts](../../src/host/contexto.ts) | Shared host contracts |
| [ajustes.ts](../../src/host/ajustes.ts) | Settings, defaults, loading and settings tab |
| [ui/](../../src/host/ui/) | Controls, panels, formula rendering, layout and editing affordances |
| [info/](../../src/host/info/) | Information-panel assembly and presentation |
| [analysis/](../../src/host/analysis/) | Adapt mathematical analysis to localized UI |
| [blocks/](../../src/host/blocks/) | Trig and vector assembly |
| [plataforma.ts](../../src/host/plataforma.ts) | Platform-specific host behavior |

The defaults in `ajustes.ts` are:

| Setting | Default |
|---|---|
| `despejarAuto` | `false` |
| `puntosNotables` | `false` |
| `encuadreAuto` | `true` |
| `unidadEjes` | `numbers` |
| `unidadAngulo` | `radians` |
| `imanTrig` | `true` |
| `idioma` | `en` |

Existing valid saved preferences take precedence over these defaults. Angle display
units do not reinterpret written input; a bare `_trig` number remains radians.

The host owns framework objects and event wiring. Arithmetic that can be tested
without Obsidian belongs in a pure module. Host helpers that do not need the
plugin, block mode or live settings getter should be plain functions in their
appropriate module rather than more adapter methods.

## Source, state, and cleanup

Additional shared helpers are
[analysis/transformaciones.ts](../../src/host/analysis/transformaciones.ts), which
chooses the automatic transformation base;
[info/infinitasPeriodicas.ts](../../src/host/info/infinitasPeriodicas.ts), which
checks whether a periodic solution set supports an infinite-family summary;
[ui/agruparPorFrame.ts](../../src/host/ui/agruparPorFrame.ts), which coalesces input
events and cancels queued work on teardown; and
[ui/iconos.ts](../../src/host/ui/iconos.ts), the shared icon definitions.
The scroller preserves the supplied LaTeX: narrow panes use horizontal overflow,
without inserting line breaks or rewriting the formula.

Interface text is defined by `i18n/textos.ts` and selected through `i18n/index.ts`.
The resource files are [en.ts](../../src/i18n/en.ts), [es.ts](../../src/i18n/es.ts),
[pt.ts](../../src/i18n/pt.ts), [de.ts](../../src/i18n/de.ts),
[zh-CN.ts](../../src/i18n/zh-CN.ts), [hi.ts](../../src/i18n/hi.ts),
[ru.ts](../../src/i18n/ru.ts), [id.ts](../../src/i18n/id.ts),
[ja.ts](../../src/i18n/ja.ts), [ko.ts](../../src/i18n/ko.ts),
[fr.ts](../../src/i18n/fr.ts), [ar.ts](../../src/i18n/ar.ts),
[it.ts](../../src/i18n/it.ts) and [tr.ts](../../src/i18n/tr.ts).
Changing a locale must retain the common text contract and settings persistence;
it must not change mathematical input semantics.

Block source is the written input. Parameter values and camera movements are view
state. The host extracts supported directives/parameters before building graph
objects and reports malformed input through the localized UI. It must not pass a
configuration line to a symbolic simplifier as though it were an equation.

Settings are read through a live getter. Mounted blocks subscribe to changes and
release their subscriptions when disposed. Camera, navigation, resize observers,
theme listeners, timers and animations also need matching lifecycle cleanup.

Source editing is explicit through [edicionBloque.ts](../../src/host/ui/edicionBloque.ts).
Looking at or dragging a graph does not rewrite a note. Avoid vault-wide scanning
for behavior that can be implemented from the current block/context.

## Verification

Pure helpers have tests in the main suite, including ranges, parameters and panel
analysis. [scroller.test.cjs](../../tests/scroller.test.cjs) checks asynchronous
formula behavior using DOM doubles. Real Markdown rendering, gestures, layout,
themes and unload behavior still need manual Obsidian verification.

[cabecera.test.cjs](../../tests/cabecera.test.cjs) covers reading-view routing and
header extraction. Check header-only edits in Live Preview and multiple graphs in
lists/callouts in Obsidian as well; the two rendering modes tokenize headers differently.

Follow the [UI matrix](../development/ui-and-styles.md) and record what was checked.
Section 15 of the [technical reference](../TECHNICAL-REFERENCE.md) contains the
detailed host presentation contracts.

