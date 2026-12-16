# Common contribution recipes

[Documentation index](../README.md) · [Source map](../SOURCE-MAP.md)

## Fix or extend input notation

1. Reproduce the exact spelling through the production input sequence, not just
   through mathjs or the replacement CAS reader.
2. Inspect [algebra/parser.ts](../../src/algebra/parser.ts) and
   [productoImplicito.ts](../../src/engine/parsing/productoImplicito.ts). Normalizing
   a command and recognizing it as a function are separate responsibilities.
3. Check its LaTeX presentation and numerical meaning, including invalid inputs.
4. Add a regression to [parser-latex.test.ts](../../tests/modules/parser-latex.test.ts)
   or [evaluador.test.ts](../../tests/modules/evaluador.test.ts), with related
   spellings and domain boundaries.
5. If the replacement reader is affected, update
   [lector.test.ts](../../tests/modules/lector.test.ts) and explicitly explain any
   change in the declared divergences.

Use the [algebra guide](../modules/algebra.md) for the relevant contracts. Do not
silently enable the new reader to fix a single input: that changes all notes.

## Change a symbolic transformation

Start with the [solver guide](../modules/solver.md). Identify where the expression
and its domain restrictions travel together. Test a valid case, an out-of-domain
case, and a case where the operation must return a partial result or `null`.

Compare original and transformed values as well as domain membership. For an
operation that squares, cancels a factor, or takes an inverse, document why the
result neither gains nor loses solutions. Run the main suite, fuzzer, and battery;
review golden changes before regenerating them.

## Add or optimize a geometry provider

Implement [ProveedorGeometria](../../src/engine/contracts/proveedor.ts) and select
it in [composicion.ts](../../src/engine/app/composicion.ts) only for the object
family it supports. Keep parser strings and Obsidian objects outside its numerical
algorithm. Use the existing object, viewport and geometry contracts.

Capture a [tracer fingerprint](debugging.md) before changing a tracer. Test gaps,
poles, branches, repeated pans, zoom scales and exhausted budgets. Run main and
zoom suites, then compare the fingerprint and view the result in Obsidian. A
lower vertex count alone does not establish a correct optimization.

## Add a block directive

Keep block configuration separate from mathematical expression parsing. The
existing example is [limitesVista.ts](../../src/engine/parsing/limitesVista.ts),
consumed by [MotorExperimental.ts](../../src/host/MotorExperimental.ts) before
the graph source reaches the engine.

Define valid syntax, duplicate handling, invalid values, ordering, and whether the
directive describes the view or changes the function's domain. Return a structured
error for the host to localize. Test the parser independently, then check the
error presentation and reset behavior in a real block.

## Change a setting or translation

Start with [host/ajustes.ts](../../src/host/ajustes.ts). Preserve the behavior of
older saved data when introducing a default. Blocks read current settings through
a getter and subscribe to changes; avoid capturing an obsolete snapshot.

User-facing strings belong to [i18n/textos.ts](../../src/i18n/textos.ts) and all
fourteen language resources. `t()` supplies the active texts. Keep mathematical values
separate from translated prose. Type check, then inspect the control and an
already mounted block after switching language or changing settings.

## Work on a panel, control, or style

Follow [UI and styles](ui-and-styles.md). Reuse shared host helpers for labels,
tooltips and layout. Keep arithmetic in pure modules, event ownership in the host,
and cleanup attached to the block lifecycle. Run UI tests for asynchronous panel
changes and describe the visual/input devices checked manually.

## Update documentation

The documentation index is [docs/README.md](../README.md). Put a new explanation
where its reader will look: module contract, development task, or user example.
Link it from that index and the appropriate module guide. Verify each file link
and command against the files included in the repository.

Document supported behavior and limitations against the implementation and its
tests. State which layer a contract applies to.
