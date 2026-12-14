# go-release-kit

A drop-in release pipeline for Go CLI projects: GoReleaser v2, eight distribution channels, Cosign signing, SBOMs, and GitHub Actions CI — as a set of template files you copy into your repo and fill in.


## Features

- **8 distribution channels**: GitHub Releases, Homebrew Cask, Scoop, Winget, AUR, npm, Docker (GHCR), nfpms (deb/rpm/apk)
- **Cosign signing**: checksums, all artifacts, Docker images
- **SBOM**: SPDX JSON for archives and source
- **Docker tags**: `:1.4.2`, the floating `:1.4` and `:latest`, each a multi-platform (amd64 + arm64) image; a prerelease gets only its own version tag and never moves `:1.4` or `:latest`
- **Conditional secret guards**: Homebrew/Scoop/Winget/AUR gracefully skip if secrets are absent; npm needs none, it publishes over trusted publishing
- **Release verification** checks the packed launcher before npm publication, then verifies the published checksum digest and Cosign bundle, `go install` and the Docker image.
- **Snapshot builds in CI**: every PR validates the full release pipeline
- **Conventional commits**: enforced by pre-commit hook, drives changelog groups
- **PGO infrastructure**: ready for profile-guided optimization
- **Version embedding**: 4 ldflags (version, commit, date, builtBy) with clean defaults

## Files included

| File | Purpose |
|---|---|
| `.goreleaser.yaml` | GoReleaser v2 config with all distribution channels |
| `npm/` | `npm i -g` distribution: a launcher plus a staging script driven by `dist/artifacts.json` ([details](npm/README.md)) |
| `templates/.github/workflows/ci.yml` | CI: test, lint, security, build, goreleaser check |
| `templates/.github/workflows/release.yml` | Release: tag-triggered with Cosign signing + post-release verify |
| `.github/workflows/lint.yml`, `.github/dependabot.yml` | The kit's own CI, not templates: actionlint + zizmor over the templates, weekly action-pin updates |
| `Makefile` | Local dev: build, test, lint, release, PGO |
| `.pre-commit-config.yaml` | Pre-commit hooks + conventional commit enforcement |
| `.golangci.yml` | Linter config (errcheck, govet, staticcheck, unused) |
| `.yamllint.yaml` | YAML lint rules |
| `Dockerfile.goreleaser` | Runtime-only Docker image for GoReleaser |
| `SECURITY.md` | Security policy template |
| `release.config.json` | release-kit config for tag/changelog automation |

## Quick start

1. Copy the files into your Go project:

   ```sh
   git clone https://github.com/entro314-labs/go-release-kit
   cd go-release-kit
   cp -R templates/.github /path/to/your-project/
   cp -R .goreleaser.yaml .golangci.yml .yamllint.yaml \
         .pre-commit-config.yaml Makefile Dockerfile.goreleaser \
         SECURITY.md release.config.json npm /path/to/your-project/
   ```

   The workflow templates live under `templates/.github/` rather than `.github/` so
   that they never run in this repository, which has no Go module to test and must
   not start goreleaser when the kit itself is tagged. `.github/` holds only the
   kit's own CI (actionlint + zizmor over the templates, and Dependabot for their
   action pins).

2. Replace the placeholders in every copied file:

   | Placeholder | Description | Example |
   |---|---|---|
   | `__PROJECT_NAME__` | Binary/project name — must also be the GitHub repository name: goreleaser publishes to `__ORG__/__PROJECT_NAME__`, and the Homebrew, Scoop and AUR recipes download from it | `git-herd` |
   | `__PROJECT_DESCRIPTION__` | One-line description | `A concurrent Git repository management tool` |
   | `__MAIN_PACKAGE__` | Go main package path | `.` or `./cmd/git-herd` |
   | `__MAIN_PACKAGE_SUFFIX__` | Path after module for `go install`, with its leading slash | `` (empty for root) or `/cmd/git-herd` |
   | `__ORG__` | GitHub org/user | `entro314-labs` |

   One-liner (run from your project root, adjust values first):

   ```sh
   grep -rl '__PROJECT_NAME__\|__ORG__\|__MAIN_PACKAGE' --exclude-dir=.git . | xargs perl -pi -e \
     's/__PROJECT_NAME__/git-herd/g; s/__PROJECT_DESCRIPTION__/A concurrent Git repository management tool/g; s/__MAIN_PACKAGE_SUFFIX__/\/cmd\/git-herd/g; s/__MAIN_PACKAGE__/.\/cmd\/git-herd/g; s/__ORG__/entro314-labs/g'
   ```

3. Add the version variables to your main package (see below).

4. Configure repository secrets for the channels you want (see below). Channels without secrets skip gracefully.

5. Validate: `make release-check` (runs `goreleaser check`) and `make release-snapshot` for a full local dry run.

## Version variables in main.go

Your main package needs these four variables:

```go
var (
    version = "dev"
    commit  = "none"
    date    = "unknown"
    builtBy = "unknown"
)

func buildVersion() string {
    if version == "dev" {
        return "dev (built from source)"
    }
    return fmt.Sprintf("%s (commit: %s, built: %s, by: %s)", version, commit, date, builtBy)
}
```

## Required secrets

| Secret | Required | Purpose |
|---|---|---|
| `GITHUB_TOKEN` | Auto | GitHub release, GHCR push |
| `HOMEBREW_TAP_TOKEN` | Optional | PAT for homebrew-tap repo write |
| `SCOOP_TAP_TOKEN` | Optional | PAT for scoop-bucket repo write |
| `NPM_TOKEN` | Optional | Fallback for the npm channel, which otherwise publishes over trusted publishing (see [First release](#first-release)): a granular token with publish access, which npm stops honouring for direct publishes in January 2027 |
| `WINGET_TOKEN` | Optional | PAT for winget-pkgs fork/PR |
| `AUR_KEY` | Optional | SSH private key for AUR git push |
| `CODECOV_TOKEN` | Optional | Coverage upload |

## Cutting a release

The pipeline is tag-triggered, so something has to decide the version and create the tag.
`make tag` does that with [release-kit](https://github.com/entro314-labs/release-kit):

```sh
npm i -g @entro314labs/release-kit   # once
make tag                             # infer the bump, roll CHANGELOG.md, commit, tag, push
```

It reads the conventional commits since the last tag — `feat:` is a minor, `fix:` a patch,
`!` or a `BREAKING CHANGE:` footer a major — and prints what it inferred and why before doing
anything. A Go module has no version file, so `release.config.json` sets `versionFile: null`
and the version is read from the latest tag. The very first release therefore has no tag
to count from: pass it explicitly once (`release-kit 0.1.0`), and `make tag` infers every
release after it.

`make tag` stops at the pushed tag on purpose. Everything after it — building eight
distribution channels, Cosign signing, the GitHub release — is this pipeline's job, which is
why `steps` ends at `push` and `publish` is `null`.

### First release

- **GHCR**: a package first pushed by this workflow from a public repository is linked to it and
  comes out public (seen on the first live run). One pushed from a private repository, or
  first created with a PAT, starts private, so the verify job's anonymous `docker pull` fails
  after everything else has published. Make it public once — the package's page → Package
  settings → Danger Zone → Change visibility → Public (it cannot be made private again) — and
  re-run the failed job.
- **npm**: the publish authenticates over trusted publishing, so the package's settings on
  npmjs.com have to name this workflow: Packages → the package → Settings → Trusted publishing →
  GitHub Actions, with your organization or user, the repository, `release.yml` as the workflow
  filename, and `npm publish` ticked under allowed actions (a configuration made since September
  2026 allows only `npm stage publish` by default). Those settings belong to a package that already
  exists, so a new package's first version is published with `NPM_TOKEN`, which the workflow falls
  back to whenever the OIDC exchange fails; register the publisher after it and delete the token.
  A new configuration expires 48 hours after it is created unless it publishes once in that time.
  The `id-token: write` the exchange needs is already granted to the release job.

### Who writes the release notes

By default **GoReleaser does**, from its `changelog.groups` config in `.goreleaser.yaml`,
and nothing needs to change. release-kit maintains `CHANGELOG.md` in the repository, which
is a different artefact for a different reader.

If you would rather they be the same text, read them off the tag: release-kit writes the
notes into the annotated tag, which is the one thing that reaches the workflow's fresh
checkout (a `notesFile` is written locally after the release commit and never leaves the
machine). A signed tag appends its signature block, so that is stripped first:

```yaml
- name: Read the release notes off the tag
  run: |
    git tag -l --format='%(contents)' "$GITHUB_REF_NAME" \
      | sed '/^-----BEGIN [A-Z ]*SIGNATURE-----$/,$d' > dist-notes.md
- uses: goreleaser/goreleaser-action@v7
  with:
    args: release --clean --release-notes=dist-notes.md
```

`--release-notes` makes GoReleaser skip its own changelog generation. Do not do half of
this: with both enabled, the notes in the GitHub release and the notes in `CHANGELOG.md` are
generated by different code from the same commits, and they drift.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Note that the `__PLACEHOLDER__` tokens are intentional — pull requests should keep them.

## License

[MIT](LICENSE)
