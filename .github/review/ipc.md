---
include:
  - "src-tauri/src/**"
  - "src-tauri/build.rs"
  - "src-tauri/capabilities/**"
  - "src/bindings/**"
  - "src/agent/bridge.ts"
---

## IPC review (Tauri commands and channels)

The webview talks to Rust only through Tauri commands and channels. Their types come from Rust via `ts-rs`
([decision 15](../../docs/decisions.md#15-the-ipc-types-come-from-rust)), and `src/agent/bridge.ts` is the one place
that calls `invoke`.

Report a finding when the diff:

- Changes a payload type in Rust without the regenerated file in `src/bindings/` (CI fails on it, but say which).
- Edits a file in `src/bindings/` by hand.
- Adds a command without all three of: `generate_handler!` in `src-tauri/src/lib.rs`, `COMMANDS` in
  `src-tauri/build.rs`, and its `allow-…` in `src-tauri/capabilities/default.json`.
- Calls `invoke` outside `src/agent/bridge.ts`, or types a command's result by hand when a binding exists.
- Makes the UI tell failures apart by matching message text instead of `CmdError`'s `kind` and `cause`
  ([decision 16](../../docs/decisions.md#16-commands-that-can-be-cancelled-fail-with-a-typed-error)), or adds a new
  failure as a sentence instead of a `FailCause` variant.
- Puts something that isn't short and safe in `reference` (it is shown to the person and may land in an issue).
- Starts long work without a `CancelToken` registered where "stop" reaches it, or waits without watching the token.
- Removes or renames a field that saved data or an older app version still sends, without accepting both
  ([decision 13](../../docs/decisions.md#13-each-conversation-is-saved-under-its-own-key)).
- Returns more than the webview needs from a large result (whole files, unbounded tool output) instead of the capped
  size in `src-tauri/src/limits.rs`.

Do **not** report:

- Commands that still return `Result<_, String>` where the UI has nothing to do differently per cause.
- The hand-written types in `bridge.ts` for raw JSON passed through (chat messages, tool definitions, MCP results).
- Naming style of generated TypeScript (camelCase comes from `serde(rename_all)`).
