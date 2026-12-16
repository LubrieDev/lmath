# Certified symbolic validation

[Testing](testing.md) · [Transformation contracts](symbolic-transformations.md)

The E17 increment validates the opt-in library. It does not activate production
consumers or certify the legacy solver by inheriting these results. Recorded
measurements below were executed on 2026-10-04; they are snapshots of this checkout.

## Generated properties and reduction

[propiedades-simbolicas.test.ts](../../tests/modules/propiedades-simbolicas.test.ts)
uses a [typed test model](../../tests/referencia/generador-simbolico.ts), independent
BigInt fraction arithmetic and a strict partial evaluator. Its domain treats
`0^0`, division by zero, undefined children of sums/products and negative powers
of zero as undefined, even in products with a zero factor. The model contains
rational literals, real symbols, sums, products and integer powers; it does not
evaluate general functions or fractional/complex powers.

The regular main suite uses four fixed uint32 seeds (23, 12648430, 305419896,
3735928559), with 24 trees per seed for each of six properties. It checks
normalization/domain preservation, completed-normalization idempotence, bounded
search with both diversity settings, tampered trajectory endpoints, safe
cancelled/truncated returns, and exact polynomial extraction. Every generated
normalization/search trajectory is independently rechecked. Fifteen exact point
assignments per domain check are regression evidence, not a symbolic proof of
equivalence. Search truncation is never required to be idempotent or optimal.

Additional families cover 64 withdrawn nonzero hypotheses, 128 exact decimal
readings across two profiles, and 64 substitutions with nested shadowing and
dependent bounds. Failures report the seed, case index and a reduced test model.
Reduction preserves the failing predicate and tries smaller subtrees/deletions;
it does not guarantee a globally minimal counterexample. A known `0^0` failure
checks the reducer itself. Exceptions, failed properties and invalid fuzz
arguments produce a failing exit status; there is no silent skip count.

```sh
npm run fuzz:symbolic -- 3735928559 512
```

This larger run executes 3072 generated property trials plus the fixed families.
The default standalone command uses seed 23 and 256 trees per property. Inputs
remain bounded at three generated levels; this is not arbitrary-depth fuzzing.

## External exact comparison

[oraculoSimbolico.py](../../tools/oraculoSimbolico.py) generates
[sympy-exacto.json](../../tests/referencia/sympy-exacto.json) using SymPy 1.14.0,
seed 3607, without reading LMath's implementation or results. The 160 cases
contain 32 each of polynomial division, monic GCD, square-free factorization,
rational cancellation and polynomial definite integration.

The shared domain is `Q[t]`, with ascending exact rational coefficients. Comparison
uses all coefficients or exact integral values, not agreement at sampled points.
GCDs and denominators are made monic; SymPy's square-free factor leaders are moved
into the scalar content before comparing. Factor order is irrelevant; full
irreducible factorization is not requested. Integrals use positive bounds `[1,3]`
and integer powers with rational coefficients, so there is no principal/real-root
or logarithm-base convention to reconcile in this corpus.

SymPy cancellation removes common factors as rational-field algebra. LMath must
additionally retain the original denominator exclusions. Each fraction case
checks its known cancelled rational root and rejects a certificate whose
exclusions were removed. External cancelled expressions are never imported as
unrestricted partial-function replacements. The main suite also checks the local
symbolic certificates for every exact provider/calculus result.

This matches the documented [SymPy polynomial operations](https://docs.sympy.org/latest/modules/polys/reference.html)
and keeps [symbol assumptions](https://docs.sympy.org/latest/guides/assumptions.html)
explicit. External agreement is differential regression evidence, not a universal
oracle or a proof-assistant certificate. There is no external comparison for
complex branches, arbitrary assumptions, binders, transcendental calculus,
measured floats, general multivariate algebra or unsupported notation.

The main suite uses the checked-in fixture and requires no Python installation.
For a fresh independent reproduction:

```sh
python -m pip install --target tmp/e17/python sympy==1.14.0
npm run test:differential
```

`LMATH_PYTHON` can select another Python executable. The command fails on missing
dependencies, timeouts, exceptions, fixture differences or LMath mismatches. It
does not overwrite the fixture. Explicit regeneration after review uses
`node tools/diferencialSimbolico.cjs --write`. Fresh reproduction records the
version, seed, case count and fixture SHA256 in ignored `tmp/e17/diferencial.json`.
Python/SymPy are isolated test dependencies; the plugin runtime remains unchanged.

## Coverage and remaining gates

`npm run test:coverage` runs the main, zoom, UI, tooling and worker suites, remapping
their V8 counters to TypeScript. The worker test adapter saves a mapped copy of
the same opt-in browser bundle and loads it separately from the Node messaging
bridge. Counter snapshots precede completed responses because forced worker
termination may otherwise discard them. Blocked/cancelled work can still lose
its counters; worker thread evidence does not validate a native browser worker.

The include set is all non-declaration `src/**/*.ts` plus `main.ts`, including
unexecuted sources as zero coverage. Reports remain under ignored `coverage/`;
unmapped VM doubles, real Obsidian layout and physical memory are outside this
report. Coverage measures executed paths, not mathematical correctness. No
percentage threshold or proof of complete branch coverage is claimed.

The E17 capture on Node v24.16.0 passed 1558 main assertions, 12 zoom checks
and 35 Node tests (UI/tooling/worker, including 12 worker checks). Separate fresh
commands also passed types, the 160-case SymPy reproduction and the 3072-trial
extended property run. No failed, cancelled or skipped tests were reported.

| Source scope | Files | Lines covered | Functions covered | Branches covered |
|---|---:|---:|---:|---:|
| All included sources | 208 | 38050/45499 (83.62%) | 1960/2056 (95.33%) | 12113/13777 (87.92%) |
| `CAS/transformar` | 24 | 3098/3234 (95.79%) | 260/261 (99.62%) | 2265/2499 (90.64%) |
| `CAS/presentacion` | 2 | 211/214 (98.60%) | 14/14 (100%) | 136/153 (88.89%) |
| `CAS/transformar/ejecucion` (subset of transformar) | 4 | 251/253 (99.21%) | 21/21 (100%) | 136/147 (92.52%) |

The tiny worker entry alone has 12/12 lines, 1/1 functions and 4/4 branches;
this is not 100% coverage of the calculation running inside that worker.
There are still 234 unexecuted branches and one unexecuted function in
`CAS/transformar`. The largest branch gaps include 35 in
[algebraReal.ts](../../src/CAS/transformar/calculo/algebraReal.ts), 34 in
[condiciones.ts](../../src/CAS/transformar/condiciones.ts), 23 in
[calculo.ts](../../src/CAS/transformar/calculo/calculo.ts), and 17 in
[exactos/verificar.ts](../../src/CAS/transformar/exactos/verificar.ts). Their
respective branch coverage is 89.94%, 89.20%, 88.66% and 79.26%. These gaps remain
visible; passing generated families does not establish those paths as correct.

Raw logs and the scoped summary are in ignored `tmp/e17/coverage-final.log` and
`tmp/e17/cobertura.json`; the normal report remains in `coverage/`. The in-memory
production bundle check returned 2850781 bytes and zero emitted bytes from
`CAS/transformar` or `CAS/presentacion`; `main.js` retained its pre-run digest.
No production activation, Obsidian UI validation or commit was performed in E17.
Consumer/provenance migration, native Obsidian worker lifecycle/performance and
production presentation checks remain E18 gates.
