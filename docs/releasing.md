# Releasing

## Steps

1. In `CHANGELOG.md`, rename `## Não lançado` to `## X.Y.Z`. That section becomes the release notes (in Portuguese);
   an empty section blocks the release. Rename `## Unreleased` in `changelog/en.md` and `## Sin publicar` in
   `changelog/es.md` the same way: the app shows "What's new" from them in the screen's language.
   The [release-check skill](../.claude/skills/release-check/SKILL.md) audits the range since the last tag first.
2. `npm run version:set X.Y.Z`, then `cargo check` in `src-tauri` so `Cargo.lock` follows.
3. Commit, `git tag -a vX.Y.Z -m vX.Y.Z`, `git push --follow-tags`.

The `Release` workflow runs the CI gates, checks that tag, versions and changelog match
(`node scripts/version.mjs check vX.Y.Z`), builds the signed installer and publishes the release with
`latest.json`. It then checks that the updater URL announces the new version with a signature.

- **Pre-release:** a tag with a hyphen (`v0.6.0-beta.1`) is published as a pre-release without `latest.json`, so
  installed apps don't see it.
- **Draft:** with the repository variable `RELEASE_DRAFT=true`, the release is created as a draft. Installs only
  get it once you publish it.
- **Manual run:** runs the gates and builds, keeping the installer as a workflow artifact.

## Updates

The app checks `https://github.com/Brunovncs/opendoo/releases/latest/download/latest.json` on launch, every
30 minutes and when the window regains focus. Installs older than 0.5.1 check
`Brunovncs/opendoo-releases` instead; that repository's latest release holds only a `latest.json` pointing to
0.5.1 here, which moves them over. Keep it until those installs are gone.

## Signing key

`TAURI_SIGNING_PRIVATE_KEY` and its password are repository secrets, passed only to the step that compiles Rust
and signs. The frontend is built in an earlier step without them. Build scripts and proc macros of Rust
dependencies still run with the key in the environment; `--locked` and `cargo deny` reduce that risk, they don't
remove it. Without the key, installed apps can't be updated: keep a backup outside the repository.

## Installer

`src-tauri/windows/` holds a custom NSIS template (based on tauri-cli 2.12.4), its UI (`opendoo-ui.nsh`) and the
English, Portuguese and Spanish strings. It installs per machine to `C:\Program Files\OpenDoo` with per-user data
in `%LOCALAPPDATA%\app.opendoo.desktop`, and removes older per-user and Doable installs while keeping their data.
Command line: `/S` silent, `/D=<folder>`, `/NS` no shortcuts.

The artwork comes from `npm run installer:art`, which Tauri runs before bundling. To build only the installer,
without updater signatures:

```powershell
npx tauri build --bundles nsis --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

When Dependabot bumps Tauri, the CI job "Instalador NSIS" builds it. If it fails, compare `installer.nsi` with the
new tauri-cli template before merging.

The "Instalador (atualização de ponta a ponta)" workflow (`installer-e2e.yml`) installs the latest release silently on
a clean Windows runner, saves a file in `%LOCALAPPDATA%\app.opendoo.desktop`, installs this commit's installer over
it and checks there is still one install in `C:\Program Files\OpenDoo`, the data and shortcuts survived and the app
opens. It runs weekly, by hand and when `src-tauri/windows/` or `tauri.conf.json` change.

## Agent versions

The "Canário dos agentes" workflow (`canary.yml`) downloads the newest version of each agent OpenDoo installs, every
6 hours, the same way the app does, and runs it without an account (`scripts/agent-cli-canary.mjs`). After two
failed runs in a row it opens an issue. To stop offering a broken version, add it to `agent-blocklist.json` on `main`:

```json
{ "schemaVersion": 1, "agents": { "codex": [{ "version": "0.175.0", "reason": "breaks --json" }] } }
```

Installed apps read that file from `main`; a managed install then picks the newest version not on the list.
