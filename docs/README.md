# LMath documentation

Contributor documentation for the current 3.0.0 working source tree. Block syntax
and installation for users live in the [project README](../README.md). Version
metadata identifies the checkout; publication is a separate maintainer action.

## Contents

- [First contribution](#first-contribution)
- [Find an answer by task](#find-an-answer-by-task)
- [Guides](#guides)
- [Module references](#module-references)
- [Historical records](#historical-records)
- [Evidence and maintenance](#evidence-and-maintenance)

## First contribution

1. Follow [your first contribution](development/first-contribution.md) from setup
   to a reviewable pull request.
2. Read the [architecture overview](Architecture-Overview.md),
   [runtime flows](development/runtime-flows.md) and [glossary](GLOSSARY.md).
3. Use the [source map](SOURCE-MAP.md) and module guides to locate code and contracts.
4. Follow a [change recipe](development/change-recipes.md) and choose the
   [tests](development/testing.md). Record actual manual checks.
5. Follow [CONTRIBUTING](../CONTRIBUTING.md) for policy and review.

## Find an answer by task

| I need to… | Start here | Then inspect |
|---|---|---|
| Run the plugin locally | [Setup](development/setup.md) | [Host](modules/host.md) |
| Understand how components connect | [Runtime flows](development/runtime-flows.md) | [Source map](SOURCE-MAP.md) |
| Fix input notation or a wrong formula | [Debugging](development/debugging.md) | [Algebra](modules/algebra.md), [solver](modules/solver.md) |
| Fix a missing curve or an asymptote | [Engine](modules/engine.md) | [Tracing recipe](development/change-recipes.md#add-or-optimize-a-geometry-provider) |
| Fix a displayed solution or coordinate | [Exact mathematics](modules/math.md) | [Runtime flows](development/runtime-flows.md#follow-the-first-incorrect-result) |
| Change a control, layout or translation | [UI and styles](development/ui-and-styles.md) | [Host](modules/host.md), [localization recipe](development/change-recipes.md#change-a-setting-or-translation) |
| Extend the replacement symbolic core | [CAS](modules/cas.md) | [Transformations](development/symbolic-transformations.md), [validation](development/symbolic-validation.md) |
| Improve performance | [Performance](development/performance.md) | [Testing](development/testing.md) |
| Prepare a release | [Releasing](development/releasing.md) | [Release history](../releases/README.md) |
| Maintain or audit documentation | [Documentation maintenance](development/documentation-maintenance.md) | [Source map](SOURCE-MAP.md) |

## Guides

| Document | Use it to |
|---|---|
| [First contribution](development/first-contribution.md) | Follow a complete reproduction, regression and review workflow |
| [Runtime flows](development/runtime-flows.md) | Follow registration, input, computation, rendering, updates and cleanup |
| [Glossary](GLOSSARY.md) | Connect mathematical and Spanish code terms to their contracts |
| [Source map](SOURCE-MAP.md) | Find ownership, entry points, and renamed files |
| [Architecture overview](Architecture-Overview.md) | Understand the mathematical and graphical pipelines |
| [Mathematical capability specification (P0)](development/math-capabilities-specification.md) | Read canonical current contracts, domain/precision guarantees, limitations and test acceptance criteria |
| [Symbolic transformations](development/symbolic-transformations.md) | Look up exact input profiles, assumptions, search, calculus, resources and worker contracts |
| [Symbolic validation](development/symbolic-validation.md) | Reproduce generated properties and external exact comparisons |
| [Development setup](development/setup.md) | Build, reload, and inspect a local plugin |
| [Testing](development/testing.md) | Add a regression, select suites, and interpret results |
| [Evaluation cost and bundle size](development/performance.md) | Reproduce preparation, evaluation and tracing measurements and review compatibility evidence |
| [Debugging tools](development/debugging.md) | Reproduce a problem without drawing a canvas |
| [Change recipes](development/change-recipes.md) | Change notation, providers, controls, or translations |
| [UI and styles](development/ui-and-styles.md) | Work on CSS, asynchronous panels, gestures, and accessibility |
| [Known limitations](KNOWN-LIMITATIONS.md) | Separate current behavior from intended contracts and future work |
| [Technical reference](TECHNICAL-REFERENCE.md) | Look up detailed algorithms, budgets, and design history |
| [Release procedure](development/releasing.md) | Prepare metadata, validate the candidate, package assets and publish |
| [Documentation maintenance](development/documentation-maintenance.md) | Keep navigation, examples, contracts and evidence consistent |

## Module references

Each module guide identifies its responsibility, important contracts, callers,
tests, and common mistakes.

| Module | Responsibility |
|---|---|
| [Algebra and notation](modules/algebra.md) | Normalize input, compile it, simplify it, and write LaTeX |
| [Solver and calculus](modules/solver.md) | Isolate variables, preserve conditions, differentiate, and integrate |
| [Exact mathematics](modules/math.md) | Rational arithmetic, real roots, systems, and exact readings |
| [CAS transition](modules/cas.md) | Public facades, symbolic representation, and migration boundaries |
| [Graph engine](modules/engine.md) | Objects, numerical oracles, providers, geometry, and camera |
| [Obsidian host](modules/host.md) | Registration, settings, block lifecycle, and presentation |
| [Trigonometry](modules/trig.md) | Unit-circle input, exact values, and interaction |
| [Vectors](modules/vector.md) | Named points, vectors, notation, and geometric deductions |

## Historical records

The [release history](../releases/README.md) indexes every release note. These
notes preserve the behavior and names of their version.

## Evidence and maintenance

Known limitations can coexist with a passing suite; some compatibility tests
deliberately describe old behavior.

When changing a feature, update its module guide and any affected user example in
the same change. Keep implementation detail in the technical reference and link
to it instead of copying long algorithms into several guides. Use relative links
so documentation works on branches and local checkouts.

Documentation and its examples must work from a fresh clone using the files
included in the repository.

All maintained documentation and release notes use English prose and English
filenames. Source identifiers, literal UI labels and mathematical input remain
unchanged when they are quoted. Run `npm run test:docs` after renaming a guide.
Historical release notes describe their release, not the current feature set.
