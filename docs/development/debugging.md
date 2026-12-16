# Debugging without a canvas

[Documentation index](../README.md) · [Testing](testing.md)

## Trace the first stage that differs

Preserve the exact block text, including its language, braces, line breaks, `dom:`
line, parameters and restrictions. Start with the smallest reproduction, then
follow the same entry path as its consumer.

```sh
npm run trazar
node tools/.trazar.cjs _graph "y=x^2"
node tools/.trazar.cjs _system "[x+y=3/x-y=1]"
node tools/.trazar.cjs _integral "\int_{0}^{2}x^2\,dx"
```

The first command bundles [tools/trazar.ts](../../tools/trazar.ts); the following
commands execute it. `--grafica`, `--latex` and `--diagnostico` narrow the output.
The bracketed slash syntax in the system example is a CLI convenience. In an
Obsidian block, put equations on separate lines or use a LaTeX `cases` environment;
semicolons do not split equations. A slash inside the CLI brackets separates
equations, so use real newlines or `cases` if the equations themselves contain division.
On Windows pass formula arguments directly to `node`: forwarding them through
an npm script can introduce another shell's interpretation of `^` or parentheses.

The shared implementation is [src/tools/trazador.ts](../../src/tools/trazador.ts).
It exposes transformations; it does not mount the Obsidian host, inspect a camera,
or render `_trig` and `_vector`. A host-only directive must be investigated in
the host preprocessing path, not assumed to work through this CLI.

## Other diagnostics

| Build | Run | Evidence |
|---|---|---|
| `npm run sonda` | `node tools/.sonda.cjs` | CAS outputs for the built-in radical and transformation corpus |
| `npm run notacion` | `node tools/.notacion.cjs` | Notation values compared with declared examples |
| `npm run medir` | `node tools/.medir.cjs` | Explicit tracer evaluation cost and geometric redundancy |
| `npm run medir:evaluacion` | Included in the command | Deterministic normalization, compilation, evaluation and tracing timings; see [performance](performance.md) |
| `npm run medir:integral` | Included in the command | Parameterized integral diagnostics and final presentation timings |
| `npm run huella` | See below | Observable traced geometry before/after a change |

These tools have their own fixed corpora. They are diagnostics, not substitutes
for the assertion suites; inspect their printed output as well as exit status.
Source entries live in [tools/](../../tools/).

Generated hidden bundles under `tools/` and `tests/.bundle*.cjs` are ignored.
Handwritten tools and `tests/*.test.cjs` remain source files; do not name a new
handwritten tool `tools/.*.cjs`. Coverage and `tmp/` are ignored separately.

For a tracer change, capture a baseline **before** editing. PowerShell example:

```powershell
npm run huella
node tools/.huella.cjs --registrar > huella-antes.json
# After the change, rebuild the diagnostic:
npm run huella
Get-Content huella-antes.json | node tools/.huella.cjs
```

The fingerprint compares visible coverage, branches, asymptotes and notable
points. Faster code that loses an asymptote is not equivalent. Keep the baseline
with the experiment; do not regenerate it from the changed implementation and
then treat equality as evidence.

## Distinguish values from their printed form

[compilarExpresion](../../src/algebra/evaluador.ts) accepts normalized text and
returns an evaluator with an `unknown` result. Parsing can throw; evaluation
errors return `NaN`. mathjs may also return an object or `undefined`.

Record `typeof value` alongside `String(value)`. A Complex object can print `-2`
while still being rejected by [crearFuncionReal](../../src/engine/fields/funcionRealMathjs.ts),
which converts non-numbers to `NaN`. Conversely, a finite number can still be
mathematically wrong because input normalization already changed the expression.

For user text the relevant mathematical entry sequence is:

```text
normalizarEntrada → insertarProductoImplicito → compilarExpresion
```

Do not normalize an already normalized intermediate a second time merely to
probe it: conventions such as logarithm bases are applied at the input boundary.
Check the numerical oracle separately, and only claim a UI symptom after following
the block path or reproducing it in Obsidian.

## Useful failure record

Include the exact input, caller/API, normalized expression, evaluation point,
actual value **and type**, expected mathematical value/domain, and relevant
LaTeX. Add the environment, command and seed if generated. Mark a suspected cause
as a hypothesis until tracing or an isolated experiment establishes it.
