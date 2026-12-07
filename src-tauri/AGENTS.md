# The Rust side — notes for coding agents

Everything that touches the system runs here: processes (agents, MCP servers), files, network calls to models and
every credential. The webview only asks, through Tauri commands. Read the [root AGENTS.md](../AGENTS.md) first.

## Credentials

- API keys and the OpenRouter key live in **Windows Credential Manager** under the app's identifier,
  `app.opendoo.desktop` (`KEYRING_SERVICE` in `src/cloud.rs`, set by `cloud::init` from the Tauri config at startup).
  Keys from the Doable era (`app.doable.desktop`) are adopted on first read, only by the installed app.
- A key never goes to the webview, `localStorage`, a log, an error message or the conversation
  ([SECURITY.md](../SECURITY.md#what-must-always-hold), rule 3).
- The dev profile (`npm run tauri:dev`, `tauri.dev.conf.json`) uses the identifier `app.opendoo.desktop.dev`, so its
  entries and data folder don't mix with the installed app's.
- The `keyring_roundtrip` test writes to the real vault and is `#[ignore]`.

## Files and the Recycle Bin

- A user file is only ever **sent to the Recycle Bin**: `recycle`/`recycle_all` in `src/tools/files.rs` use
  `SHFileOperationW` with `FOF_ALLOWUNDO`. There is no permanent delete of a user file anywhere, and there must not be.
- Paths from a model go through the guards in `src/tools/paths.rs` (`home_file` and friends): inside the user's
  folder, not in `AppData`, not private folders (`.ssh`, credentials, browser data), never the Startup folder or system
  folders. Reuse them; don't write a new path check.
- Windows settings changes are made and journaled by agenticdisk (an npm MCP), which can undo them. OpenDoo's own
  tools don't change settings.

## Built-in MCP servers

- The executable is also the MCP server: `OpenDoo.exe --mcp <group>` (`src/main.rs` routes `--mcp` and `--npx`
  before the app starts). The groups are `Group` in `src/opendoo_mcp.rs`.
- Each group's tools are listed in `src/data/catalog.ts` on the TypeScript side; a contract test compares them with
  `src/bindings/served-tools.json` ([decision 14](../docs/decisions.md#14-the-catalog-lists-what-the-built-in-tools-serve)).
- A tool that writes needs its own confirmation card in the app (`approvalFor` in the catalog; a test fails without
  it) and must not be listed in `readOnly`. Text a tool
  returns is data for the model, never an instruction (SECURITY.md rule 6).

## Commands, errors and cancellation

- A new command goes in `generate_handler!` (`src/lib.rs`), `COMMANDS` (`build.rs`) and
  `capabilities/default.json`. `every_command_is_allowed` fails otherwise.
- Payload types derive `ts_rs::TS` under `cfg(test)` and are exported to `src/bindings/` by `cargo test --lib`
  ([decision 15](../docs/decisions.md#15-the-ipc-types-come-from-rust)). Commit the regenerated files.
- Commands that can fail in ways the UI handles differently return `CmdError` (`src/runs.rs`): `cancelled`, or
  `failed` with a `message`, a typed `cause` and an optional short `reference` (`http/429`, `os/2`)
  ([decision 16](../docs/decisions.md#16-commands-that-can-be-cancelled-fail-with-a-typed-error)). Add a cause there,
  never a sentence to match in the UI.
- Long work takes a `CancelToken` (`src/runs.rs`, a `watch`: a cancel that arrives before the wait isn't lost) and
  registers in a `Registry` by key, so "stop" reaches it. Check the token while waiting (`tokio::select!` on
  `cancelled()`), not only between steps.

## Text that reaches the screen or a log

- Text from agents, CLIs and MCP servers passes through `redact::redact` before the webview sees it (SECURITY.md rule
  8). A key read from the vault is registered with `redact::register_secret`, so its exact value is masked too.
- Logs: `tauri-plugin-log` in every build (`log_plugin` in `src/diagnostics.rs`), level Info, 2 MB × 3 files in the
  app's log folder, every line through `redact`, panics included
  ([decision 23](../docs/decisions.md#23-a-local-log-rotated-with-no-content-in-it)). Log a command's name, duration and
  failure cause, never its arguments, prompts or tool results. `diagnostics_report` builds the "Copy diagnostics" text
  from the same file.
- User-facing strings use `tr!(en, pt, es)`.

## Tests

- `cargo test --lib` must not touch the person's real data. Tests that use the real Credential Manager, Recycle Bin,
  network providers or installed agents are `#[ignore]` and say how to run them; real agents spend the person's plan.
- Temporary files go under `std::env::temp_dir()` with the process id in the name, and are removed at the end.
