---
name: release-check
description: Audit a pending OpenDoo release for upgrade and data-loss hazards before the version is bumped or tagged. Use when asked to cut a release, bump the version, prepare a tag, or check whether a change is safe to ship to people who already have the app installed.
---

# Release check

Whatever ships reaches installed apps through the updater, and a mistake there is paid by people who can't roll back:
a `localStorage` format the new version can't read, an installer that leaves two copies, an updater pointed at the
wrong place, a key that can no longer be found in Credential Manager. Audit the diff since the last tag against the
gates below, then give a verdict. This runs before [docs/releasing.md](../../../docs/releasing.md), which stays the
authority for the publish itself.

## What this skill does and doesn't do

- It audits. It does not run `npm run version:set`, commit, tag or push unless the person asks for that separately.
- It runs only read-only git (`status`, `log`, `diff`, `show`, `tag --list`) and the narrow tests a gate names.

## Step 1 — the range

```bash
git status --porcelain
git tag --list 'v*' --sort=-v:refname | head -1
git diff --name-status <tag>..HEAD
```

The audit covers the commit range `<tag>..HEAD`. If the working tree is not clean, say so first: uncommitted changes
are not in the range, and whatever gets committed before the tag is unaudited. Don't stash or commit to fix it; ask.

State the tag and the number of changed files. Route every changed file to a gate below, or dismiss it with a reason
("docs only", "test only").

## Step 2 — the gates

Each gate: run its `git diff <tag>..HEAD -- <paths>`, read what changed, and answer **pass**, **risk** (explain) or
**stop** (must be fixed before tagging).

**A. Saved data (`localStorage`).** Paths: `src/state/persist.ts`, `src/state/storage.ts`, `src/state/storageKeys.ts`,
`src/state/legacy.ts`, `src/state/types.ts`. Every format an installed app may have saved must still be read
([decision 13](../../../docs/decisions.md#13-each-conversation-is-saved-under-its-own-key)): renamed or removed fields
are converted on read, a schema bump has a numbered migration with a test, and a conversation that can't be read goes
to the safety copy instead of being dropped. Stop on any path that can delete saved conversations, favorites or
collections. Run `npx vitest run src/test/persist.test.ts src/test/legacy.test.ts`.

**B. Coming from Doable.** Paths: `src-tauri/src/legacy.rs`, `src/state/legacy.ts`, `src-tauri/windows/installer.nsi`
(`RemoveLegacyInstall`, `LEGACYNAME`). The migration from the old name
([decision 8](../../../docs/decisions.md#8-mit-license-and-the-opendoo-name)) must still move data folders, credentials
and keys. Stop if any of it was removed.

**C. Installer template.** Paths: `src-tauri/windows/**`, `src-tauri/tauri.conf.json` (`bundle`), and the versions of
`@tauri-apps/cli` in `package.json` / `package-lock.json` and `tauri` / `tauri-build` in `src-tauri/Cargo.toml`. If
the Tauri CLI moved, `installer.nsi` must have been compared with the new tauri-cli template. Check that the latest
"Instalador (atualização de ponta a ponta)" workflow run on `main` passed; if it didn't run since the change, say so.

**D. Updater.** Paths: `src-tauri/tauri.conf.json` (`plugins.updater`), `src/update/**`,
`.github/workflows/release.yml`. The endpoint must stay
`https://github.com/Brunovncs/opendoo/releases/latest/download/latest.json` and the `pubkey` unchanged. A changed
pubkey strands every installed app: stop. The release workflow must still publish `latest.json` and verify it.

**E. What the app may do.** Paths: `src-tauri/tauri.conf.json` (`security.csp`), `src-tauri/capabilities/**`. Any new
host in `connect-src`, new script source or new permission must be needed by a command in this release and have a
decision entry. Stop on `unsafe-eval` or a remote script.

**F. Built-in tools and catalog.** Paths: `src/data/catalog.ts`, `src/bindings/served-tools.json`,
`src-tauri/src/opendoo_mcp.rs`, `src-tauri/src/tools/**`. The catalog lists exactly what Rust serves
([decision 14](../../../docs/decisions.md#14-the-catalog-lists-what-the-built-in-tools-serve)), every write has a
confirmation card, and every npm server has an exact version. Run `npx vitest run src/test/catalog.test.ts`.

**G. Credentials.** Paths: `src-tauri/src/cloud.rs`, `src-tauri/src/legacy.rs`, the `identifier` in
`src-tauri/tauri.conf.json`. `KEYRING_SERVICE` and the identifier must not change for the installed app (the dev
profile has its own); legacy keys must still be adopted. A change here makes saved API keys disappear: stop.

**H. Release notes.** `CHANGELOG.md` must have a non-empty `## Não lançado` (or the `## X.Y.Z` it will become), written
for the person using the app, and `changelog/en.md` / `changelog/es.md` must have the same section with the same number
of items. Run `npx vitest run src/test/changelogTranslations.test.ts` and `node scripts/version.mjs`.

## Subagents

Give each gate to its own subagent when the range is large, with the smallest model that can do it: mechanical diffs
and file inventories (gates E, F, H) to a small model; gates that can lose data or strand installs (A, B, C, D, G) to
the session model. Give each one the range, the gate text and the paths, not your guess about the answer.

A subagent's verdict is evidence, not the verdict. Check the evidence it cites (the diff lines, the test output) before
accepting a "pass"; a "no changes" only counts if its command would have found changes.

## Step 3 — the verdict

A table with one row per gate: pass / risk / stop, and one line of evidence each. Then one of:

- **Ready to tag**: every gate passes or carries an accepted risk the person has seen.
- **Not ready**: list each stop and what would fix it.

Don't tag. The person runs the steps in [docs/releasing.md](../../../docs/releasing.md).
