# Your first contribution

[Documentation index](../README.md) · [Contribution policy](../../CONTRIBUTING.md)

Read this once from beginning to end, then use the module and task guides for your
specific change. The shortest useful path is setup → reproduce → locate ownership
→ change → validate → submit.

## Start from a working checkout

Follow [setup](setup.md) for Node/npm, the lockfile, plugin installation and reload.
From the repository root, inspect the current work and establish a baseline:

```sh
git status --short
npm run test:docs
npm run typecheck
npm test
```

Record existing failures before changing anything. Create a branch for your work,
for example `git switch -c fix/describe-the-problem`. Keep changes that were already
present separate from your contribution. Builds and diagnostics write generated
files; see [generated artifacts](../SOURCE-MAP.md#source-and-generated-artifacts).

## Reproduce and find the owner

Save the full fence and body of a minimal failing block, plus expected output and
domain. Check a valid neighbor and an invalid input too. For a numerical failure,
record the evaluation point and runtime type. For a UI failure, record Obsidian,
OS, theme, note width and reading view versus Live Preview.

Use [runtime flows](runtime-flows.md) to find the first incorrect stage and
[source map](../SOURCE-MAP.md) to find its implementation. Choose a
[change recipe](change-recipes.md). A missing branch belongs to geometry only
after the input and oracle are correct; an incorrect displayed number may belong
to the equation-based math layer even when the plot looks correct.

Use repository search instead of reading every source file:

```sh
rg -n 'normalizarEntrada|compilarExpresion' src tests
rg -n 'derivarExpr|derivarPolinomioTexto' src tests
rg -n 'crearProveedor|actualizar\(' src/engine
```

Preserve the project's Spanish identifiers and comments; maintained documentation
uses English. UI prose belongs in the translation catalogs. Source paths are case
sensitive on some contributors' machines: use `src/CAS`, not `src/cas`.

## Add a meaningful regression

Prefer the existing test module for the behavior. The main runner executes tests
synchronously when a module is imported. This small example illustrates the API;
it already describes supported behavior, so adding it unchanged would duplicate
existing coverage:

```typescript
import { describe, test, igual } from "../runner";
import { evaluarConstante } from "../../src/CAS/api-legado";

describe("constantes · lectura de fracciones", () => {
  test("lee una fracción y rechaza una variable libre", () => {
    igual(evaluarConstante("\\frac{1}{2}"), 0.5);
    igual(evaluarConstante("x"), null);
  });
});
```

If creating `tests/modules/<name>.test.ts`, add its side-effect import to
[tests/motor.test.ts](../../tests/motor.test.ts) before the final `resumen()`.
Do not call `resumen()` from the module or pass an async callback to this runner.
DOM/lifecycle tests use Node's test runner through `test:ui`, separately.

For mathematics, justify expected values independently and test domain boundaries:
zero denominators, both signs, removed roots and parameter updates as relevant.
For a bug fix, confirm that the regression fails with the old behavior and passes
with the correction. A matching formatted string alone is insufficient.

## Validate at the appropriate boundary

Use the [test selection table](testing.md#select-the-checks). Documentation changes
need documentation/source/example checks; tracing changes need main and zoom
tests; solver transformations need the battery and fuzzer as well. UI changes
need lifecycle tests where relevant and an actual Obsidian check.

Build before copying the three plugin files to the test vault and reload before
observing the UI. Record exactly what you checked; DOM doubles do not establish
mobile gestures, fonts or theme layout. `npm run check` is the full regular gate,
and still excludes the slow solver fuzzer, battery and optional symbolic campaigns.

Update the user example, module contract, limitation or development guide affected
by your behavior change. Run `npm run test:docs` and `git diff --check` before review.

## Prepare the pull request

Inspect `git diff` and stage only the source, tests and documentation belonging to
the change. `main.js` is generated; local plugin settings, coverage, logs and
bundled diagnostics are not contribution source. There is no configured lint
script; use the existing type, documentation and test gates.

Describe the concrete trigger and resulting behavior for a reviewer who has not
seen your debugging session. Include:

- The minimal reproduction and expected behavior.
- The layer changed and why it owns the fix; any deliberate compatibility change.
- Commands and results, including seeds/corpus and manual environments where relevant.
- Documentation and expected-output changes, and checks still unavailable.

Do not regenerate goldens just to remove a failure. `npm run oro` and the
SymPy fixture's `--write` mode deliberately change expected data and require review.
Follow the [PR policy](../../CONTRIBUTING.md#pull-requests). Release publication
is a separate [maintainer workflow](releasing.md).
