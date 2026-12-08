---
include:
  - "src-tauri/src/**"
  - "src-tauri/build.rs"
  - "src-tauri/capabilities/**"
  - "src/bindings/**"
  - "src/agent/bridge.ts"
---

## IPC review (Tauri commands and channels)

The webview reaches Rust only through Tauri commands and channels. Their types come from Rust via `ts-rs`
([decision 15](../../docs/decisions.md#15-the-ipc-types-come-from-rust)); only `src/agent/bridge.ts` calls `invoke`.

Report a finding when the diff:

- Changes a Rust payload type without the regenerated file in `src/bindings/` (CI fails on it; say which).
- Edits a file in `src/bindings/` by hand.
- Adds a command without all three: `generate_handler!` in `src-tauri/src/lib.rs`, `COMMANDS` in
  `src-tauri/build.rs`, its `allow-…` in `src-tauri/capabilities/default.json`.
- Calls `invoke` outside `src/agent/bridge.ts`, or hand-types a command's result when a binding exists.
- Makes the UI tell failures apart by message text instead of `CmdError`'s `kind` and `cause`
  ([decision 16](../../docs/decisions.md#16-commands-that-can-be-cancelled-fail-with-a-typed-error)), or adds a
  failure as a sentence instead of a `FailCause` variant.
- Puts anything not short and safe in `reference` (shown to the person; may land in an issue).
- Starts long work without a `CancelToken` registered where "stop" reaches it, or waits without watching the token.
- Removes or renames a field that saved data or an older app version still sends, without accepting both
  ([decision 13](../../docs/decisions.md#13-each-conversation-is-saved-under-its-own-key)).
- Returns more than the webview needs from a large result (whole files, unbounded tool output) instead of the cap in
  `src-tauri/src/limits.rs`.

Do **not** report:

- Commands still returning `Result<_, String>` where the UI does nothing different per cause.
- Hand-written types in `bridge.ts` for raw JSON passed through (chat messages, tool definitions, MCP results).
- Naming style of generated TypeScript (camelCase comes from `serde(rename_all)`).
