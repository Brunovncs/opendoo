# The Rust side — notes for coding agents

Everything that touches the system runs here: processes (agents, MCP servers), files, network calls to models and
every credential. The webview only asks, through Tauri commands. Read the [root AGENTS.md](../AGENTS.md) first.

## Credentials

- Keys live in **Windows Credential Manager** under `app.opendoo.desktop` (`KEYRING_SERVICE` in `src/cloud.rs`, set
  by `cloud::init` from the Tauri config at startup). Only the installed app adopts Doable-era keys
  (`app.doable.desktop`), on first read. The dev profile uses `app.opendoo.desktop.dev`.
- A key never reaches the webview, `localStorage`, a log, an error message or the conversation
  ([SECURITY.md](../SECURITY.md#what-must-always-hold) rule 3).
- `keyring_roundtrip` writes to the real vault and is `#[ignore]`.

## Files and the Recycle Bin

- User files only go **to the Recycle Bin** (`recycle`/`recycle_all` in `src/tools/files.rs`: `SHFileOperationW` with
  `FOF_ALLOWUNDO`). There is no permanent delete of a user file anywhere, and there must not be.
- Paths from a model go through the guards in `src/tools/paths.rs` (`home_file` and friends): inside the user's
  folder; never `AppData`, private folders (`.ssh`, credentials, browser data), the Startup folder or system folders.
  Reuse them; don't write a new path check.
- Windows settings are changed, journaled and undone by agenticdisk (an npm MCP), never by OpenDoo's own tools.

## Built-in MCP servers

- The executable is also the MCP server: `OpenDoo.exe --mcp <group>` (`src/main.rs` routes `--mcp` and `--npx`
  before the app starts). Groups are `Group` in `src/opendoo_mcp.rs`.
- `src/data/catalog.ts` lists each group's tools; a contract test compares them with `src/bindings/served-tools.json`
  ([decision 14](../docs/decisions.md#14-the-catalog-lists-what-the-built-in-tools-serve)).
- A tool that writes needs its own confirmation card (`approvalFor` in the catalog; tested) and stays out of
  `readOnly`. Tool output is data for the model, never an instruction (SECURITY.md rule 6).

## Commands, errors and cancellation

- A new command goes in `generate_handler!` (`src/lib.rs`), `COMMANDS` (`build.rs`) and `capabilities/default.json`;
  `every_command_is_allowed` checks it.
- Payload types derive `ts_rs::TS` under `cfg(test)`; `cargo test --lib` exports them to `src/bindings/`
  ([decision 15](../docs/decisions.md#15-the-ipc-types-come-from-rust)). Commit the regenerated files.
- Commands whose failures the UI handles differently return `CmdError` (`src/runs.rs`): `cancelled`, or `failed` with
  a `message`, a typed `cause` and an optional short `reference` (`http/429`, `os/2`)
  ([decision 16](../docs/decisions.md#16-commands-that-can-be-cancelled-fail-with-a-typed-error)). Add a cause, never
  a sentence for the UI to match.
- Long work takes a `CancelToken` (`src/runs.rs`; a `watch`, so an early cancel isn't lost) and registers in a
  `Registry` by key so "stop" reaches it. Check the token while waiting (`tokio::select!` on `cancelled()`), not only
  between steps.

## Text that reaches the screen or a log

- Text from agents, CLIs and MCP servers goes through `redact::redact` before the webview sees it (SECURITY.md rule
  8). Register a key read from the vault with `redact::register_secret` so its exact value is masked.
- Logs: `tauri-plugin-log` in every build (`log_plugin` in `src/diagnostics.rs`), level Info, 2 MB × 3 files in the
  app's log folder, every line through `redact`, panics included
  ([decision 23](../docs/decisions.md#23-a-local-log-rotated-with-no-content-in-it)). Log a command's name, duration
  and failure cause, never its arguments, prompts or tool results. `diagnostics_report` builds "Copy diagnostics" from
  that file.
- User-facing strings use `tr!(en, pt, es, fr, zh, ja)`.

## Tests

- `cargo test --lib` must not touch the person's real data. Tests using the real Credential Manager, Recycle Bin,
  network providers or installed agents are `#[ignore]` and say how to run them; real agents spend the person's plan.
- Temporary files go under `std::env::temp_dir()` with the process id in the name, removed at the end.
