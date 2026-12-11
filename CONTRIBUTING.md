# Contributing

For anything larger than a fix, open an issue first.

## Setup

See [Building](README.md#building). Run its CI checks before opening a pull request.

`npm install` runs `git config core.hooksPath .githooks` (the `prepare` script). The pre-commit hook runs in Git Bash
and checks only what is staged: oxlint on `.ts`/`.tsx`, `cargo fmt --check` on Rust, `node scripts/version.mjs` on a
version file, the typecheck on code.

`cargo test` rewrites `src/bindings/` from the Rust types. Commit the result, or CI fails.

**Dependencies.** `.npmrc` saves exact versions and, on npm 11.10 or newer, installs only versions published at least
3 days ago (`min-release-age`); older npm ignores it (`npm install -g npm@11`). An advisory exception in
`src-tauri/deny.toml` needs a reason and a date to revisit it.

## Driving the app

`npm run app:automation -- <command>` drives the dev app over the WebView2 debugging protocol (`playwright-core`):

```powershell
npm run app:automation -- launch            # builds and opens the dev app with a debugging port, then waits for it
npm run app:automation -- snapshot          # the accessibility tree, also saved to .automation/snapshot.yml
npm run app:automation -- screenshot home.png
npm run app:automation -- goto configuracoes
npm run app:automation -- axe               # accessibility violations (axe-core) in .automation/axe.json
npm run app:automation -- stop
```

`click` and `type` (by role and accessible name) need `--allow-mutations`: every button does something real. The
debugging port is set only in the environment of the process `launch` starts (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`),
never in the Tauri config. Any program can use it while it is open, so `stop` when done. `launch` uses the dev profile
(`npm run tauri:dev`), so it never touches the installed app's data or keys.

## Adding an action

Actions live in `src/data/catalog.ts`. Each needs:

- **A plain name and summary** in Brazilian Portuguese for someone who doesn't program
  ([decision 6](docs/decisions.md#6-written-for-people-who-dont-program)), plus English and Spanish in
  `src/data/catalog-text/` with the same number of `steps`, `can` and `never` items (tested).
- **Its MCP servers** in `mcps`. Prefer a built-in group or an MCP already in the catalog. A new npm server is pinned
  to an exact version, with its read-only tools in `readOnly`.
- **`steps`, `can` and `never`.** `never` is a promise: list only what the tools truly cannot do.
- **Visuals**, if the result has numbers or lists worth drawing: a parser in `src/agent/visuals/`.

Test it with at least one cloud and one local model, and name them in the pull request.

## Conventions

- **Language.** Docs in English. UI text in English, Portuguese, Spanish, French, Simplified Chinese and Japanese. Code comments in Brazilian Portuguese,
  identifiers in English.
- **Names.** PascalCase for React components and their CSS modules (`ActionCard.tsx`, `ActionCard.module.css`),
  camelCase for other TypeScript (`useLocal.ts`). Rust follows `rustfmt` and Clippy.
- **Where code goes.** `src/data` (static data) and `src/lib` (small helpers) don't import `src/state`, `src/agent` or
  the screens. `src/state` is app state with no I/O; it may import types from `src/agent`, but only
  `src/state/commands.ts` (start, resume, stop a conversation) calls the engines, and `persist.ts` reads the list of
  tools that record a change. `src/agent` runs conversations; only `src/agent/bridge.ts` calls Rust
  (`@tauri-apps/api/core`). Radix only inside `src/components/arc`, except the agent model picker. `src-tauri` runs
  every process and file operation and holds every key. oxlint enforces these boundaries, with no import cycles
  (`.oxlintrc.json`). The webview's only network call is the leaked-password range lookup (`src/lib/pwned.ts`),
  enforced by the Content-Security-Policy in `src-tauri/tauri.conf.json`: a new host the webview calls goes there.
- **Types.** `noUncheckedIndexedAccess` is on: handle a missing index or regex group (`?? ""`, a destructuring
  default, `findLastIndex`); `!` only where the index is proven in range, with a comment. `exactOptionalPropertyTypes`
  is off but ratcheted: `src/test/typeBaseline.test.ts` compares each file's error count with
  `tools/typescript/type-baseline.json` and fails on more (or fewer, to record the gain).
- **Dead code.** `npm run knip` fails on unused files, exports and dependencies. Delete them; an export used only in
  its own file loses `export`.
- **Comments** are rare: one short line, only for a why the code can't show (a platform quirk, a workaround, a
  security rule). No comments that narrate the code, restate a name or tell its history.
- **`src/components/arc/`** is vendored Arc UI: wrap it, don't edit it.
- **Decisions.** A choice that changes behavior, security or cost gets an entry in `docs/decisions.md`: what was
  decided, why, and what would change our mind.
- **Changelog.** Keep it short: one plain line per new feature or visible change, for the person using the app.
  Fixes and small improvements go in a single "Correções e melhorias de desempenho." line, unless the bug was
  well known or the change is obvious to everyone. Add it under `## Não lançado` in `CHANGELOG.md` and, translated,
  under `## Unreleased` in `changelog/en.md` and `## Sin publicar` in `changelog/es.md`; a test checks the three have
  the same versions and item counts. The app shows "What's new" in the screen's language. A step the person must take
  after updating opens with a bold sentence ending in a period (`- **Sign in to Codex again.** …`). GitHub release
  notes stay in Portuguese.

## Pull requests

One change per pull request. Say what it does, how you tested it, and which rule in
[SECURITY.md](SECURITY.md#what-must-always-hold) it touches, if any.
