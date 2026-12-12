---
name: release-check
description: Audit a pending OpenDoo release for upgrade and data-loss hazards before the version is bumped or tagged. Use when asked to cut a release, bump the version, prepare a tag, or check whether a change is safe to ship to existing installs.
---

# Release check

Releases reach installed apps through the updater, and people can't roll back. Audit the diff since the last tag
against the gates below, then give a verdict. [docs/releasing.md](../../../docs/releasing.md) stays the authority for
the publish itself.

## What this skill does and doesn't do

- It audits. It doesn't run `npm run version:set`, commit, tag or push unless asked separately.
- It runs only read-only git (`status`, `log`, `diff`, `show`, `tag --list`) and the tests a gate names.

## Step 1 — the range

```bash
git status --porcelain
git tag --list 'v*' --sort=-v:refname | head -1
git diff --name-status <tag>..HEAD
```

The audit covers `<tag>..HEAD`. If the working tree isn't clean, say so first: uncommitted changes are outside the
range and would ship unaudited. Don't stash or commit to fix it; ask.

State the tag and the number of changed files. Route each changed file to a gate, or dismiss it with a reason
("docs only", "test only").

## Step 2 — the gates

For each gate, run `git diff <tag>..HEAD -- <paths>`, read the change, and answer **pass**, **risk** (explain) or
**stop** (fix before tagging).

**A. Saved data (`localStorage` and the history files).** Paths: `src/state/persist.ts`, `src/state/storage.ts`,
`src/state/storageKeys.ts`, `src/state/legacy.ts`, `src/state/types.ts`, `src/agent/history.ts`,
`src-tauri/src/history.rs`. Every format an installed app may have saved must still be read
([decision 13](../../../docs/decisions.md#13-each-conversation-is-saved-under-its-own-key)): renamed or removed fields
converted on read, a schema bump with a numbered migration and a test, an unreadable conversation sent to the safety
copy, not dropped. Stop on any path that can delete saved conversations, favorites or collections. Run
`npx vitest run src/test/persist.test.ts src/test/legacy.test.ts src/test/history.test.ts`.

**B. Coming from Doable.** Paths: `src-tauri/src/legacy.rs`, `src/state/legacy.ts`, `src-tauri/windows/installer.nsi`
(`RemoveLegacyInstall`, `LEGACYNAME`). The migration from the old name
([decision 8](../../../docs/decisions.md#8-mit-license-and-the-opendoo-name)) must still move data folders, credentials
and keys. Stop if any of it was removed.

**C. Installer template.** Paths: `src-tauri/windows/**`, `src-tauri/tauri.conf.json` (`bundle`), and the versions of
`@tauri-apps/cli` in `package.json` / `package-lock.json` and `tauri` / `tauri-build` in `src-tauri/Cargo.toml`. If
the Tauri CLI moved, `installer.nsi` must have been compared with the new tauri-cli template. The latest
"Instalador (atualização de ponta a ponta)" run on `main` must have passed; if it hasn't run since the change, say so.

**D. Updater.** Paths: `src-tauri/tauri.conf.json` (`plugins.updater`), `src/update/**`,
`.github/workflows/release.yml`. The endpoint
(`https://github.com/Brunovncs/opendoo/releases/latest/download/latest.json`) and the `pubkey` stay unchanged; a
changed pubkey strands every installed app: stop. The release workflow must still publish and verify `latest.json`.

**E. What the app may do.** Paths: `src-tauri/tauri.conf.json` (`security.csp`), `src-tauri/capabilities/**`. A new
`connect-src` host, script source or permission needs a command in this release that uses it and a decision entry.
Stop on `unsafe-eval` or a remote script.

**F. Built-in tools and catalog.** Paths: `src/data/catalog.ts`, `src/bindings/served-tools.json`,
`src-tauri/src/opendoo_mcp.rs`, `src-tauri/src/tools/**`. The catalog lists exactly what Rust serves
([decision 14](../../../docs/decisions.md#14-the-catalog-lists-what-the-built-in-tools-serve)), every write has a
confirmation card, every npm server an exact version. Run `npx vitest run src/test/catalog.test.ts`.

**G. Credentials.** Paths: `src-tauri/src/cloud.rs`, `src-tauri/src/legacy.rs`, the `identifier` in
`src-tauri/tauri.conf.json`. `KEYRING_SERVICE` and the identifier must not change for the installed app (the dev
profile has its own); legacy keys must still be adopted. A change here makes saved API keys disappear: stop.

**H. Release notes.** `CHANGELOG.md` has a non-empty `## Não lançado` (or the `## X.Y.Z` it will become), written for
the person using the app and kept short (fixes folded into "Correções e melhorias de desempenho.", see
CONTRIBUTING › Changelog); `changelog/en.md` / `changelog/es.md` have the same section with the same number of items.
Run `npx vitest run src/test/changelogTranslations.test.ts` and `node scripts/version.mjs`.

## Subagents

For a large range, give each gate its own subagent on the smallest capable model: E, F, H (mechanical) to a small
model; A, B, C, D, G (can lose data or strand installs) to the session model. Pass the range, the gate text and the
paths, not your guess.

A subagent's verdict is evidence, not the verdict. Check what it cites (diff lines, test output) before accepting a
"pass"; "no changes" counts only if its command would have found changes.

## Step 3 — the verdict

A table, one row per gate: pass / risk / stop, with one line of evidence. Then one of:

- **Ready to tag**: every gate passes or has a risk the person has seen and accepted.
- **Not ready**: each stop and what would fix it.

Don't tag. The person runs the steps in [docs/releasing.md](../../../docs/releasing.md).
