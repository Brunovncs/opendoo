---
include:
  - "SECURITY.md"
  - "src-tauri/**"
  - "src/agent/**"
  - "src/data/catalog.ts"
  - "src/lib/pwned.ts"
  - "src/state/**"
  - "agent-blocklist.json"
  - ".github/workflows/**"
---

## Security review

OpenDoo runs AI agents and MCP servers on people's own computers. Judge the diff against
[SECURITY.md › What must always hold](../../SECURITY.md#what-must-always-hold): breaking one of those rules is a
security bug, even if it needs an unusual setup.

Report a finding when the diff:

- Lets a write, delete, move, install or settings change run without the person's confirmation in OpenDoo, lets the
  model's text count as approval, or makes one "yes" cover more than the listed items.
- Deletes a user file for good, or adds a file operation that skips `recycle`/`recycle_all` and the path guards in
  `src-tauri/src/tools/paths.rs` (home folder only; no `AppData`, private, Startup or system folders).
- Moves a key out of Windows Credential Manager, sends one to the webview, or writes one to `localStorage`, a log, an
  error or the conversation. Logs carry a command's name, duration and cause, never arguments, prompts or tool results.
- Shows text from an agent, CLI or MCP server without `redact::redact`.
- Widens the Content-Security-Policy in `src-tauri/tauri.conf.json` (a new `connect-src` host, `unsafe-eval`, a remote
  script) or the permissions in `src-tauri/capabilities/` beyond the command being added.
- Adds an npm MCP server or agent version without an exact version, from a URL, with an install script, or needing a
  key or account to be in the catalog ([decision 4](../../docs/decisions.md#4-tools-are-mcp-servers-with-explicit-permission)).
- Downloads and runs code without checking the vendor's published hash, or from a host outside the allow-list in
  `src-tauri/src/agent_install.rs`.
- Gives an action tools it doesn't need, or lets tool-result text widen what the action may do.
- Lets the updater install an unsigned build or point anywhere but this repository's releases.
- In a workflow: a permission beyond what the job needs, an action not pinned by full commit SHA, a secret passed to a
  step that runs third-party code, or `pull_request_target` with a checkout of the pull request.
- Turns on remote debugging (`--remote-debugging-port`) outside `scripts/automation.mjs`.

Do **not** report:

- Agents (Codex, Claude Code and others) using their own built-in tools: a known limit in SECURITY.md.
- Community MCP servers being third-party code: they are installed only after the person agrees.
- `#[ignore]` tests that use the real vault or Recycle Bin on purpose.
- Read-only tools running without confirmation.
