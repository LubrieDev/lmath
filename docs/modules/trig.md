# Trigonometric circle

[Documentation index](../README.md) · [Host](host.md)

## Responsibility and flow

`_trig` presents angles and their trigonometric values on a unit circle. It shares
constant evaluation and host controls with the plugin, but does not run angles
through the general equation solver or graph tracer.

| File | Responsibility |
|---|---|
| [bloqueTrig.ts](../../src/trig/bloqueTrig.ts) | Read block lines and evaluate written angles |
| [modeloTrig.ts](../../src/trig/modeloTrig.ts) | Angle model and unit conversion |
| [exactosTrig.ts](../../src/trig/exactosTrig.ts) | Exact-value table and symbolic provenance |
| [interaccionTrig.ts](../../src/trig/interaccionTrig.ts) | Drag/slider arithmetic |
| [renderTrig.ts](../../src/trig/renderTrig.ts) | Circle drawing and the positions of its labels |
| [host/ui/panelTrig.ts](../../src/host/ui/panelTrig.ts) | Unit bar, angle card, ratio rows, slider and foot strip |
| [host/ui/rotulos.ts](../../src/host/ui/rotulos.ts) | Typeset labels over the canvas, shared with `_geo` |
| [host/info/trig.ts](../../src/host/info/trig.ts) | Information sections |
| [host/blocks/trig.ts](../../src/host/blocks/trig.ts) | Obsidian assembly and cleanup |

## Input and display

````markdown
```_trig
30°
\pi/4
```
````

A bare angle value is in radians; the degree sign is explicit. Display-unit
selection changes presentation, not the meaning of the written input. Angle
evaluation uses the shared constant evaluator and must reject non-finite values.

Preserve the distinction between an exact angle written by the user and an
approximate value obtained during interaction. Do not mark a value exact solely
because it is numerically close to one of the table entries.

## Changes and verification

Use [trig.test.ts](../../tests/modules/trig.test.ts) for parsing, exact values and
interaction arithmetic. Keep new arithmetic there instead of embedding it in a
DOM handler. For UI changes check dragging, switching display units, information
panels and cleanup in Obsidian; a panel should remain open while the angle moves.

An empty block uses the default angle. Invalid angles produce a localized warning;
on a narrow block the panel opens initially to expose it. The panel refreshes on
every frame of a drag: exact forms are typeset once and kept, and decimals are text.
The slider moves to a strip at the foot when the card is hidden.

For the detailed exact-value and interaction contracts, see section 13 of the
[technical reference](../TECHNICAL-REFERENCE.md).

