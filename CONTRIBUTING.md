# Contributing

For anything larger than a fix, open an issue first so we can agree on the approach before you spend time on it.

## Setup

See [Building](README.md#building) in the README. Before opening a pull request, run the same checks as CI:

```powershell
npm run typecheck; npm run lint; npm run knip; npm test; npm run build
cd src-tauri; cargo fmt --check; cargo clippy --locked --all-targets -- -D warnings; cargo test --locked --lib
```

`npm install` also points git at the versioned hooks (`git config core.hooksPath .githooks`, through the `prepare`
script). The pre-commit hook checks only what the commit touches: oxlint on staged `.ts`/`.tsx`, `cargo fmt --check`
when Rust is staged, `node scripts/version.mjs` when a version file is staged, and the typecheck when code is staged.
It runs in Git Bash on Windows.

`cargo test` rewrites `src/bindings/` from the Rust types. Commit what it changes: CI fails when the committed files
differ from what Rust generates.

**Dependencies.** `.npmrc` saves exact versions and, from npm 11.10 on, installs only versions published at least 3
days ago (`min-release-age`); older npm ignores that line. `npm install -g npm@11` gets a version that honors it. In
`src-tauri/deny.toml`, an advisory exception needs a reason and a date to revisit it.

## Driving the app

`npm run app:automation -- <command>` drives the desktop app over the WebView2 debugging protocol, with
`playwright-core`. It is for checking a change in the real app, by hand or by a coding agent:

```powershell
npm run app:automation -- launch            # builds and opens the dev app with a debugging port, then waits for it
npm run app:automation -- snapshot          # the accessibility tree, also saved to .automation/snapshot.yml
npm run app:automation -- screenshot home.png
npm run app:automation -- goto configuracoes
npm run app:automation -- axe               # accessibility violations (axe-core) in .automation/axe.json
npm run app:automation -- stop
```

`click` and `type` (by role and accessible name) also exist but need `--allow-mutations`: in OpenDoo every button does
something real, like sending files to the Recycle Bin or spending an AI's quota. The debugging port is set only in the
environment of the process `launch` starts (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`), never in the Tauri config. While
it is open any program on the computer can use it, so `stop` when you're done. `launch` uses `npm run tauri:dev`, the
dev profile, so the automation never touches the data or keys of the installed app.

## Adding an action

Actions live in `src/data/catalog.ts`. Each one needs:

- **A plain name and summary** in Brazilian Portuguese, written for someone who doesn't program (see
  [docs/decisions.md](docs/decisions.md#6-written-for-people-who-dont-program)), plus its English and Spanish text
  in `src/data/catalog-text/`, with the same number of `steps`, `can` and `never` items. A test checks this.
- **The MCP servers it uses**, listed in `mcps`. Prefer a built-in group or an MCP already in the catalog. A new
  npm server must be pinned to an exact version, and its read-only tools listed in `readOnly`.
- **`steps`, `can` and `never`.** `never` is a promise to the person, so only list what the tools truly cannot do.
- **Visuals**, if the result has numbers or lists worth drawing: add a parser in `src/agent/visuals/`.

Then run the action with at least one cloud model and one local model, and say which ones in the pull request.

## Conventions

- **Language.** Docs are in English. UI text exists in English, Portuguese and Spanish. Code comments are in
  Brazilian Portuguese, and identifiers in English.
- **Names.** React components and their CSS modules use PascalCase (`ActionCard.tsx`, `ActionCard.module.css`).
  Other TypeScript files use camelCase (`useLocal.ts`). Rust follows `rustfmt` and Clippy.
- **Where code goes.** `src/data` is static data and `src/lib` small helpers; neither imports `src/state`,
  `src/agent` or the screens. `src/state` is app state with no I/O: it may import types from `src/agent`, but only
  `src/state/commands.ts`, which starts, resumes and stops conversations, calls the engines (and `persist.ts` reads
  the list of tools that record a change). `src/agent` runs the conversations, and only `src/agent/bridge.ts` calls
  Rust (`@tauri-apps/api/core`). Radix is used only inside `src/components/arc` (the agent model picker is the one
  exception). `src-tauri` runs every process and file operation and holds every key. oxlint enforces these
  boundaries (`.oxlintrc.json`), with no import cycles. The webview makes no network call
  except the leaked-password range lookup (`src/lib/pwned.ts`), and the Content-Security-Policy in
  `src-tauri/tauri.conf.json` enforces that: a new host the webview calls has to be added there.
- **Types.** `noUncheckedIndexedAccess` is on: an index or a regex group can be missing, so handle it (`?? ""`,
  destructuring with a default, `findLastIndex`); `!` only where the index is proven in range, with a comment.
  `exactOptionalPropertyTypes` is off but ratcheted: `src/test/typeBaseline.test.ts` counts its errors per file against
  `tools/typescript/type-baseline.json` and fails if a file gets more (or fewer, to record the gain).
- **Dead code.** `npm run knip` fails on unused files, exports and dependencies. Remove what nobody uses; an export
  used only in its own file loses `export`.
- **Comments** explain why, not what.
- **`src/components/arc/`** is vendored Arc UI. Don't edit it. Wrap it instead.
- **Decisions.** A choice that changes behavior, security or cost gets an entry in `docs/decisions.md`: what was
  decided, why, and what would change our mind.
- **Changelog.** Add a line under `## Não lançado` in `CHANGELOG.md` that describes what changed for the person
  using the app, and the same line translated under `## Unreleased` in `changelog/en.md` and `## Sin publicar` in
  `changelog/es.md`. A test checks that the three files have the same versions and the same number of items; the
  app shows "What's new" in the screen's language. A step the person must take after updating starts with a bold
  sentence ending in a period (`- **Sign in to Codex again.** …`). The GitHub release notes stay in Portuguese.

## Pull requests

Keep each pull request to one change. Say what it does, how you tested it, and which rule in
[SECURITY.md](SECURITY.md#what-must-always-hold) it touches, if any.
