# Releasing

## Steps

1. First run the [release-check skill](../.claude/skills/release-check/SKILL.md) on the range since the last tag. In
   `CHANGELOG.md`, rename `## Não lançado` to `## X.Y.Z`: it becomes the release notes (Portuguese), and an empty
   section blocks the release. Rename `## Unreleased` in `changelog/en.md` and `## Sin publicar` in `changelog/es.md`
   too; "What's new" shows them in the screen's language.
2. `npm run version:set X.Y.Z`, then `cargo check` in `src-tauri` to update `Cargo.lock`.
3. Commit, `git tag -a vX.Y.Z -m vX.Y.Z`, `git push --follow-tags`.

The `Release` workflow runs the CI gates, checks that tag, versions and changelog match
(`node scripts/version.mjs check vX.Y.Z`), builds the signed installer, publishes the release with `latest.json`, and
checks that the updater URL announces the new version with a signature.

- **Pre-release:** a tag with a hyphen (`v0.6.0-beta.1`) publishes without `latest.json`; installed apps don't see it.
- **Draft:** with the repository variable `RELEASE_DRAFT=true`, the release is a draft until you publish it.
- **Manual run:** gates and build only; the installer is kept as a workflow artifact.

## Updates

The app checks `https://github.com/Brunovncs/opendoo/releases/latest/download/latest.json` on launch, every 30 minutes
and on window focus. Installs older than 0.5.1 check `Brunovncs/opendoo-releases`, whose latest release holds only a
`latest.json` pointing to 0.5.1 here. Keep it until those installs are gone.

## Signing key

`TAURI_SIGNING_PRIVATE_KEY` and its password are repository secrets, passed only to the step that compiles Rust and
signs; the frontend is built earlier without them. Build scripts and proc macros of Rust dependencies still see the
key (`--locked` and `cargo deny` only reduce that risk). Without the key installed apps can't update: keep a backup
outside the repository.

## Installer

`src-tauri/windows/` holds a custom NSIS template (from tauri-cli 2.12.4; tauri-cli 2.13 only moved its own template
into `includes/` and added options OpenDoo doesn't use, so ours was kept), its UI (`opendoo-ui.nsh`) and the English,
Portuguese and Spanish strings. It installs per machine to `C:\Program Files\OpenDoo`, data per user in
`%LOCALAPPDATA%\app.opendoo.desktop`, and removes older per-user and Doable installs, keeping their data. Command
line: `/S` silent, `/D=<folder>`, `/NS` no shortcuts.

Tauri runs `npm run installer:art` (the artwork) before bundling. Installer only, without updater signatures:

```powershell
npx tauri build --bundles nsis --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

When Dependabot bumps Tauri, the CI job "Instalador NSIS" builds it. If it fails, compare `installer.nsi` with the
new tauri-cli template before merging.

"Instalador (atualização de ponta a ponta)" (`installer-e2e.yml`) silently installs the latest release on a clean
Windows runner, saves a file in `%LOCALAPPDATA%\app.opendoo.desktop`, installs this commit's installer over it, and
checks: one install in `C:\Program Files\OpenDoo`, data and shortcuts kept, the app opens. It runs weekly, by hand,
and when `src-tauri/windows/` or `tauri.conf.json` change.

## Agent versions

"Canário dos agentes" (`canary.yml`) downloads the newest version of each agent OpenDoo installs every 6 hours, as the
app does, and runs it without an account (`scripts/agent-cli-canary.mjs`). Two failed runs in a row open an issue. To
stop offering a broken version, add it to `agent-blocklist.json` on `main`:

```json
{ "schemaVersion": 1, "agents": { "codex": [{ "version": "0.175.0", "reason": "breaks --json" }] } }
```

Installed apps read that file from `main`; a managed install picks the newest version not listed.
