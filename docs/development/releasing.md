# Preparing and publishing a release

[Documentation index](../README.md) · [Contribution policy](../../CONTRIBUTING.md#releases) · [Release history](../../releases/README.md)

This is the repeatable maintainer procedure. Historical validation reports describe
their captured trees; they do not replace checking the candidate being published.

## Prepare a reviewable candidate

1. Review the source, tests and documentation in the candidate commit. Separate
   intentional compatibility changes from refactoring and name them in release notes.
2. Set the same version in [manifest.json](../../manifest.json),
   [package.json](../../package.json), and the lockfile's root `version` and
   `packages[""].version`. Use npm when changing dependencies so the lockfile
   remains reproducible. Do not change dependency package versions by hand.
3. Add `versions.json[version] = manifest.minAppVersion`. The value is the minimum
   Obsidian version, not the plugin version. Change the minimum only when the runtime
   actually requires it and update the setup/user instructions accordingly.
4. Write `releases/release-<version>.md` in English. Include user-visible changes,
   migration steps, known limitations and validation actually performed. Link it
   from [release history](../../releases/README.md). Update the documentation's
   scope/version labels and current feature descriptions.
5. From a fresh installation of the lockfile, run:

   ```sh
   npm ci
   npm run check
   git diff --check
   ```

   For solver or mathematical transformation changes, also run `npm run bateria`
   and `npm run fuzz`; inspect `UNSOUND`, `error` and `vacuo`, not only the exit code.
   Add optional symbolic/differential checks according to [testing](testing.md).
6. Test the built plugin in an isolated Obsidian vault. Cover affected blocks,
   reading view and Live Preview, valid/invalid input, current sliders, reset,
   reload and cleanup. Use the [UI matrix](ui-and-styles.md#manual-verification-matrix)
   for layout/input changes. State which devices and languages were checked.

`npm run check` ends with the production build, which writes `main.js`.
`npm run build:analyze` reports the same build configuration in memory and does
not write that release asset. `npm run test:docs` verifies local links/headings,
document navigation and release metadata; it does not test downloadable assets.

## Package from the release commit

Build from the reviewed commit, with its lockfile. The installation assets are:

| Asset | Source |
|---|---|
| `main.js` | `npm run build`, bundled from root `main.ts` with `obsidian` external |
| `manifest.json` | Reviewed metadata for this version |
| `styles.css` | Reviewed plugin stylesheet |

The `.woff2` fonts are embedded in the bundle. TypeScript, `node_modules`, a test
vault's `data.json`, coverage and temporary reports are not installation assets.
The optional `tmp/cas-worker/simbolico.js` is not deployed by the current host.

Before uploading, compare the asset manifest with the candidate version and
load **these exact files** in the test vault. Keep a local digest of the assets
and validation record when preparing the release; a size report from an earlier
tree is historical evidence. The ignored status of `main.js` does not remove the
need to build and attach it to a release.

## Publish and verify

After maintainer review, publish the corresponding tag and GitHub release with
all three assets and the prepared notes. A published release triggers
[attest.yml](../../.github/workflows/attest.yml). A manual workflow run can attest
an already published tag.

That workflow downloads the uploaded `main.js` and `styles.css` and generates
attestations for them. It does **not** build the plugin, upload assets, execute
tests, attest `manifest.json`, or verify that an uploaded bundle matches its
source. Build/commit consistency is part of the maintainer's preparation.

Verify that the release has all three downloadable assets, the manifest has the
intended version/minimum, and the attestation workflow succeeds. Check manual
installation from the downloaded files. Release metadata in a checkout alone
does not establish that publication happened.
