# OpenDoo — notes for coding agents

A Windows app (Tauri 2: React + TypeScript in the webview, Rust for everything that touches the system) that runs
ready-made actions with an AI the person already has. Read these before changing anything:

- [README.md](README.md): what the app does, how it's built, the folder map.
- [CONTRIBUTING.md](CONTRIBUTING.md): checks, conventions, how to add an action.
- [docs/decisions.md](docs/decisions.md): why things are the way they are. Don't contradict an entry; add a new one.
- [SECURITY.md](SECURITY.md): the guarantees a change must keep.
- [src-tauri/AGENTS.md](src-tauri/AGENTS.md): the Rust side (credentials, Recycle Bin, MCP groups, cancellation,
  logs).
- [docs/releasing.md](docs/releasing.md): tags, installer, updater. Before a release, the
  [release-check skill](.claude/skills/release-check/SKILL.md).
- When reviewing a diff: the guides in `.github/review/` ([UI](.github/review/ui.md),
  [security](.github/review/security.md), [IPC](.github/review/ipc.md)), each for the paths in its `include:`.

## Non-negotiables

- **Nothing is simulated** ([decision 2](docs/decisions.md#2-nothing-is-simulated)). No fake data, demo mode or
  mocked tool in the app. Every action is real: a click can send files to the Recycle Bin or spend someone's AI quota.
- **Nothing is lost** ([decision 5](docs/decisions.md#5-nothing-is-lost)). Files go to the Recycle Bin, settings
  changes can be undone, keys stay in Windows Credential Manager.
- **Only the person approves** ([decision 12](docs/decisions.md#12-a-plan-is-answered-by-marking-not-by-chatting)).
  A confirmation card or a choice block is the yes; the model's text never approves anything.
- **Everything in [SECURITY.md › What must always hold](SECURITY.md#what-must-always-hold).** A change that weakens one
  of those rules is a security bug, even behind a flag.
- **Content-Security-Policy.** The webview calls no host except the leaked-password range lookup. Don't widen the CSP
  in `src-tauri/tauri.conf.json` or the capabilities in `src-tauri/capabilities/` without a decision entry.
- **`src/components/arc/` is vendored.** Don't edit it; wrap it.
- **UI text in three languages, next to the code**: `texts({ en, "pt-BR", es })` in TypeScript, `tr!(en, pt, es)` in
  Rust ([decision 7](docs/decisions.md#7-english-portuguese-and-spanish)). A visual change is prototyped and approved
  before it is coded; reuse existing components and styles.
- **Never commit, push, stash, reset or restore** unless the person asked for exactly that in the same message. The
  working tree often holds their uncommitted work.

## Verify before saying it's done

```powershell
npm run typecheck; npm run lint; npm run knip; npm test
cd src-tauri; cargo fmt --check; cargo clippy --all-targets -- -D warnings; cargo test --lib
```

Report the real output. Tests marked `#[ignore]` touch the real Credential Manager, the real Recycle Bin or real
agents (spending the person's plan): don't run `-- --ignored` without being asked.

## Newer than your training data

React 19.3, TypeScript 7 (the native compiler), Vite 8, Vitest 5, motion 14, @keyline-icons/react 3.3 (lucide-react
1.70 only inside the vendored `arc/`), Tauri 2.12, oxlint 1.90, Rust 1.100 (`rust-toolchain.toml`). APIs moved. Don't trust memory: look the API up in the current docs (Context7)
before using it, and check `package.json` / `Cargo.toml` for the exact version.

## Traps

- **`generate_context!` embeds the frontend.** Rust doesn't compile until `dist/` exists: run `npm run build` first on
  a fresh clone.
- **`src/bindings/` is generated.** The IPC types come from Rust via `ts-rs` and are rewritten by
  `cargo test --lib` ([decision 15](docs/decisions.md#15-the-ipc-types-come-from-rust)). Don't edit them by hand;
  CI fails if they differ from what Rust generates.
- **A new Tauri command goes in three places**: `generate_handler!` in `src-tauri/src/lib.rs`, `COMMANDS` in
  `src-tauri/build.rs` and an `allow-…` permission in `src-tauri/capabilities/default.json`. Otherwise the app refuses
  it at runtime ("not allowed by ACL"); the `every_command_is_allowed` test catches it.
- **Call `t()` during render.** `const t = texts({...})` sits at module level; `t()` must run inside the component or
  function, or the text won't follow a language change.
- **The dev server listens on IPv4.** Vite binds `127.0.0.1:1420`, not `localhost`: WebView2 may wait on IPv4 while
  Node listens only on `::1`.
- **Dev profile.** `npm run tauri:dev` runs with `src-tauri/tauri.dev.conf.json`, whose identifier
  (`app.opendoo.desktop.dev`) keeps its data folder and Credential Manager entries apart from the installed app.
- **Driving the real app.** `npm run app:automation -- <command>` talks to the dev app over CDP (accessibility snapshot,
  screenshot, route change, axe report). Clicking and typing need `--allow-mutations`, because they are real actions.
  See [CONTRIBUTING.md › Driving the app](CONTRIBUTING.md#driving-the-app).
- **Tests are hermetic.** `src/test/setup.ts` fixes `TZ=UTC` and the language, and drops `*_API_KEY`/`*_TOKEN`
  variables. Use a fixed date (`vi.setSystemTime`) instead of today's.
- **Strict indexing and import boundaries.** `noUncheckedIndexedAccess` is on, `exactOptionalPropertyTypes` is
  ratcheted per file, and oxlint forbids imports across layers (see
  [CONTRIBUTING.md › Conventions](CONTRIBUTING.md#conventions)). Handle the missing value instead of adding `!`.
- **The app tsconfig has no Node types.** A test that needs `node:fs` imports it dynamically with a local interface
  (see `src/test/docLinks.test.ts`); scripts in `scripts/` are plain `.mjs`.
- **Changelog in three files.** `CHANGELOG.md` (Portuguese) is the source; `changelog/en.md` and `changelog/es.md`
  must have the same versions and the same number of items, or a test fails.
