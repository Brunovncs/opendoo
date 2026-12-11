# OpenDoo — notes for coding agents

A Windows app (Tauri 2: React + TypeScript in the webview, Rust for everything that touches the system) that runs
ready-made actions with an AI the person already has. Read first:

- [README.md](README.md): what it does, building, folder map.
- [CONTRIBUTING.md](CONTRIBUTING.md): checks, conventions, adding an action.
- [docs/decisions.md](docs/decisions.md): the whys. Don't contradict an entry; add a new one.
- [SECURITY.md](SECURITY.md): the guarantees a change must keep.
- [src-tauri/AGENTS.md](src-tauri/AGENTS.md): the Rust side.
- [docs/releasing.md](docs/releasing.md): tags, installer, updater. Before a release, the
  [release-check skill](.claude/skills/release-check/SKILL.md).
- Reviewing a diff: the guides in `.github/review/` ([UI](.github/review/ui.md),
  [security](.github/review/security.md), [IPC](.github/review/ipc.md)), each for the paths in its `include:`.

## Non-negotiables

- **Nothing is simulated** ([decision 2](docs/decisions.md#2-nothing-is-simulated)). No fake data, demo mode or
  mocked tool in the app. A click can send files to the Recycle Bin or spend someone's AI quota.
- **Nothing is lost** ([decision 5](docs/decisions.md#5-nothing-is-lost)). Files go to the Recycle Bin, settings
  changes can be undone, keys stay in Windows Credential Manager.
- **Only the person approves** ([decision 12](docs/decisions.md#12-a-plan-is-answered-by-marking-not-by-chatting)).
  The yes is a confirmation card or a choice block, never the model's text.
- **Everything in [SECURITY.md › What must always hold](SECURITY.md#what-must-always-hold).** Weakening one is a
  security bug, even behind a flag.
- **Content-Security-Policy.** The webview calls no host except the leaked-password range lookup. Widening the CSP in
  `src-tauri/tauri.conf.json` or the capabilities in `src-tauri/capabilities/` needs a decision entry.
- **`src/components/arc/` is vendored.** Wrap it; don't edit it.
- **UI text in six languages, next to the code**: `texts({ en, "pt-BR", es, fr, "zh-CN", ja })` in TypeScript,
  `tr!(en, pt, es, fr, zh, ja)` in Rust ([decision 31](docs/decisions.md#31-six-languages)). Prototype a visual change and get it
  approved before coding it; reuse existing components and styles.
- **Never commit, push, stash, reset or restore** unless the person asked for exactly that in the same message: the
  working tree often holds their uncommitted work.

## Verify before saying it's done

```powershell
npm run typecheck; npm run lint; npm run knip; npm test
cd src-tauri; cargo fmt --check; cargo clippy --all-targets -- -D warnings; cargo test --lib
```

Report the real output. Don't run `-- --ignored` unless asked: `#[ignore]` tests touch the real Credential Manager,
Recycle Bin or agents (spending the person's plan).

## Newer than your training data

React 19.3, TypeScript 7 (the native compiler), Vite 8, Vitest 5, motion 14, @keyline-icons/react 3.3 (lucide-react
1.88 only inside the vendored `arc/`), Tauri 2.13, oxlint 1.96, Rust 1.100 (`rust-toolchain.toml`). APIs moved: look
them up in Context7, not memory, and check `package.json` / `Cargo.toml` for the exact version.

## Traps

- **`generate_context!` embeds the frontend.** Rust won't compile without `dist/`: on a fresh clone, run
  `npm run build` first.
- **`src/bindings/` is generated** by `ts-rs` from Rust on `cargo test --lib`
  ([decision 15](docs/decisions.md#15-the-ipc-types-come-from-rust)). Don't hand-edit; CI fails on a mismatch.
- **A new Tauri command goes in three places**: `generate_handler!` in `src-tauri/src/lib.rs`, `COMMANDS` in
  `src-tauri/build.rs` and an `allow-…` permission in `src-tauri/capabilities/default.json`. Otherwise the app refuses
  it at runtime ("not allowed by ACL"); `every_command_is_allowed` catches it.
- **Call `t()` during render.** `const t = texts({...})` is module-level; call `t()` inside the component or function,
  or the text won't follow a language change.
- **The dev server listens on IPv4.** Vite binds `127.0.0.1:1420`, not `localhost`: WebView2 may wait on IPv4 while
  Node listens only on `::1`.
- **Dev profile.** `npm run tauri:dev` uses `src-tauri/tauri.dev.conf.json`; its identifier
  (`app.opendoo.desktop.dev`) keeps its data folder and Credential Manager entries apart from the installed app.
- **Driving the real app.** `npm run app:automation -- <command>` talks to the dev app over CDP (accessibility
  snapshot, screenshot, route change, axe report). Clicking and typing are real actions and need `--allow-mutations`.
  See [CONTRIBUTING.md › Driving the app](CONTRIBUTING.md#driving-the-app).
- **Tests are hermetic.** `src/test/setup.ts` fixes `TZ=UTC` and the language and drops `*_API_KEY`/`*_TOKEN`
  variables. Use a fixed date (`vi.setSystemTime`), not today's.
- **Strict indexing and import boundaries.** `noUncheckedIndexedAccess` is on, `exactOptionalPropertyTypes` is
  ratcheted per file, and oxlint forbids cross-layer imports ([CONTRIBUTING.md › Conventions](CONTRIBUTING.md#conventions)).
  Handle the missing value; don't add `!`.
- **The app tsconfig has no Node types.** A test needing `node:fs` imports it dynamically with a local interface (see
  `src/test/docLinks.test.ts`); `scripts/` holds plain `.mjs`.
- **Changelog in three files.** `CHANGELOG.md` (Portuguese) is the source; `changelog/en.md` and `changelog/es.md`
  need the same versions and item counts, or a test fails.
