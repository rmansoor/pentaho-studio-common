# Releasing studio-common

Versions follow [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`, with an optional pre-release
suffix (`1.2.0-rc.1`).

- **MAJOR**: an incompatible change: a removed or changed public Java class/method or `@studio/common` export the plugins use
- **MINOR**: new, backwards-compatible functionality
- **PATCH**: backwards-compatible fixes only

## Where the version lives

`VERSION`, at the root, is the single source of truth. `main` always carries the **next** version as a
snapshot (`0.2.0-SNAPSHOT`); only a release commit, tagged `vX.Y.Z`, carries a plain version.
`scripts/version.sh` copies it into `java/pom.xml` and `web/package.json` (and its lock file), and CI fails when they disagree:

```
scripts/version.sh                    # 0.2.0-SNAPSHOT
scripts/version.sh set 1.0.0-SNAPSHOT # e.g. after merging a breaking change: VERSION and the pom and package.json
scripts/version.sh check              # what CI runs
scripts/version.sh next minor         # 0.3.0-SNAPSHOT
```

## Builds

| Build | When | Result |
|---|---|---|
| Pull request | each push to a pull request | the build as a workflow artifact, kept 14 days |
| Snapshot | each push to `main` | the rolling **`snapshot`** pre-release: `studio-common-X.Y.Z-SNAPSHOT.jar` and its `.sha256`, replaced on every push |
| Snapshot package | each push to `main` | `org.pentaho.studio:studio-common:X.Y.Z-SNAPSHOT` in this repository's GitHub Packages, for Maven consumers ([docs/packages.md](docs/packages.md)) |
| Release | run by hand (below) | tag `vX.Y.Z` and a GitHub release with `studio-common-X.Y.Z.jar`, its `.sha256` and generated notes |

Every build attaches a short `build-info.md`: the commit and the Pentaho Server jars compiled against.

## Pull request labels and checks

Every pull request carries exactly one label: `bump:major`, `bump:minor`, `bump:patch`, or `bump:none` (only for
documentation changes: `docs/`, `*.md`, `LICENSES/`, `NOTICE`, `.gitignore`). The check `bump label` fails otherwise. The
label records the size of the change for the next release; `scripts/version.sh` and the release workflow still decide the
number, and nothing is tagged or released by a label.

A pull request that changes only documentation skips the build. The check `studio-common gate` always reports: green when
the build passed or was skipped for that reason, red when the build failed. Checks meant for branch protection:
`studio-common gate`, `bump label` and `headers`.

The check is a reusable workflow, so every public repo that releases with `MAJOR.MINOR.PATCH` can use the same one: copy the
caller from the header of `.github/workflows/bump-label.yml` (about ten lines, pinned to a commit of this repo) and create the four
labels in that repo. It needs no secret and also runs for pull requests from forks. Private repos do not get it.

## Release notes template

Use this for the notes of a release (the generated notes list the pull requests; the labels tell which part changes):

```
## X.Y.Z

### Breaking (bump:major, or bump:minor while MAJOR is 0)
- ...
### New (bump:minor)
- ...
### Fixes (bump:patch)
- ...
```

The 0.y.z rule: until 1.0.0, a MINOR release may break consumers, and the notes must say so under "Breaking". From 1.0.0 on,
only a MAJOR release may break. The release number is the highest label since the last tag; `bump:none` does not count.

## Cutting a release

1. Merge what goes in, and make sure `main` is green.
2. **Actions › release › Run workflow** on `main`:
   - **version**: empty releases `VERSION` without `-SNAPSHOT`; or give one, such as `1.0.0` or `1.1.0-rc.1`
   - **next**: where `main` goes afterwards: `minor` (default), `patch` or `major`
3. The workflow builds and tests that exact version, then pushes `Release X.Y.Z` (tagged `vX.Y.Z`) and
   `Next development version` to `main` in one atomic push, and publishes the release. If `main` moved
   during the run, the push is refused and nothing is published: run it again.

A pre-release (`X.Y.Z-rc.N`) is published as a GitHub pre-release, and `main` stays on `X.Y.Z-SNAPSHOT`.
The bump commits are pushed with the workflow token, so they don't start a new snapshot build; the next push does.

## The plugins

analytics-studio, studio-reporting, studio-dashboards and studio-models build against studio-common. Release
studio-common first: a plugin release uses studio-common's latest release unless told otherwise.


## Version from the bump labels, dry run and approval (CWBA-1312)
Started without a version, the release workflow takes the last release tag and raises it by the highest `bump:*` label of the
pull requests merged since (`scripts/next-version.sh`; `bump:none` never produces a version; a merged PR without exactly one
bump label stops a real release). Run it with `dry-run` checked to see the version it would release: nothing is built,
committed, tagged or published, and the `release` environment is not used. A real run checks first that the GitHub
environment `release` exists and has a required reviewer (the owner creates it), builds, and then waits at the `publish` job
until the reviewer approves. Pass `version` to release a specific version.
