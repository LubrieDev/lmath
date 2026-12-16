# Maintaining documentation

[Documentation index](../README.md) · [Change recipes](change-recipes.md#update-documentation)

Documentation is part of a behavior change. A contributor should be able to find
the current implementation and reproduce a claim without private vaults, logs or
temporary plans.

## Put each explanation where readers expect it

| Content | Canonical home |
|---|---|
| Installation, block syntax and user examples | [Project README](../../README.md) |
| Contribution/review policy | [CONTRIBUTING](../../CONTRIBUTING.md) |
| Reading paths and complete guide navigation | [Documentation index](../README.md) |
| Component ownership and artifact locations | [Source map](../SOURCE-MAP.md) |
| Layer relationships and a block's execution | [Architecture](../Architecture-Overview.md), [runtime flows](runtime-flows.md) |
| Module API, result contract, caller, tests and limitations | [Module guides](../README.md#module-references) |
| Development task or repeatable procedure | `docs/development/` |
| Detailed algorithms, budgets and design rationale | [Technical reference](../TECHNICAL-REFERENCE.md) |
| Capability boundary | [Known limitations](../KNOWN-LIMITATIONS.md), with a link from the relevant guide |
| Dated release behavior | [Release notes](../../releases/README.md) |
| Dated audit/measurement | Development evidence reports; identify date, tree and environment |

Link to the full contract instead of copying an algorithm into several pages.
Preserve existing heading anchors where possible. When a file moves, update
incoming links and the source map in the same change. Local comparison drafts
must identify themselves and point to the canonical guide.

## Review a behavioral claim

Check the caller as well as the helper. Input may be separated, substituted,
normalized or classified before a helper receives it. A standalone call is not
necessarily an Obsidian block reproduction. For each claim, identify:

- The active entry point and the implementation reached through its facade.
- Accepted input, output/status and failure behavior, including domain conditions.
- Callers and shared helpers affected by the change.
- Independent expected values, existing tests and manual checks still needed.
- Runtime activation: production, opt-in library, planned work or historical behavior.

For a module guide, include its responsibility, important files, contracts,
dependencies, callers and verification. A type declaration alone does not prove
that a feature has a producer or renderer. Similarly, a new CAS module appearing
in a test does not prove that production notes use it.

## Keep commands and examples reproducible

Use relative Markdown links to repository files and headings; preserve path case.
Use a four-backtick outer fence when showing a Markdown note with a three-backtick
block. Mark shell examples `sh` or `powershell`, and TypeScript examples
`typescript`. Quote formula arguments directly when invoking Node on Windows.

Check each `npm run` command in [package.json](../../package.json), whether it
builds a CLI or also executes it, which artifacts it writes, and whether it changes
expectations. `npm run oro` and differential `--write` are regeneration commands.
Examples with view headers or parameters require the host path; the CLI tracer
does not implement that preparation.

Keep maintained prose and filenames in English. Preserve Spanish identifiers,
literal input, translated UI labels and historical quotations. Third-party font
license/readme text is upstream material and should retain its license wording.
The root temporary symbolic plan remains a labeled local record, not a source of
current public contracts.

## Separate measurements from promises

Record the command, date, source scope, runtime version, seed/corpus and units.
Explain whether a count measures assertions, Node tests, files, emitted bytes or
source coverage. Keep historical figures labeled; do not replace them with a
current total from a different workload.

Private screenshots and logs can supplement a record but must not be required to
understand it. A passing suite is evidence for its cases. DOM doubles do not
establish browser layout, fonts or physical touch; an attestation does not build
or test release source.

## Validate navigation and content

From the repository root:

```sh
npm run test:docs
node --test tests/docs.test.cjs
git diff --check
```

The documentation gate checks local Markdown/HTML links in public Markdown,
linked headings, filenames, documented npm scripts, reachable guides and aligned
release metadata. It runs without building `main.js` or network access. It does
not validate external URLs, interpret every code path quoted in backticks, execute
examples, check mathematical truth, or verify publication.

[Gate regression tests](../../tests/docs.test.cjs) exercise isolated repositories:
orphan cycles, newly linked pages, commands in code fences, heading anchors,
private/missing dependencies and mismatched metadata. Run them when changing the gate.

After the gate passes, review changed paths against `rg --files`, compare claims
with source/tests and run the relevant examples. Check each new page is linked
from the documentation or release index. Document unavailable manual checks in
the PR.
