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
[SECURITY.md › What must always hold](../../SECURITY.md#what-must-always-hold): a change that breaks one of those rules
is a security bug even if it needs an unusual setup.

Report a finding when the diff:

- Lets a write, delete, move, install or settings change run without the person's confirmation in OpenDoo, lets the
  model's text count as approval, or widens what one approval allows (a "yes" that covers more than the listed items).
- Deletes a user file for good, or adds a file operation that doesn't go through `recycle`/`recycle_all` and the path
  guards in `src-tauri/src/tools/paths.rs` (home folder only, no `AppData`, no private folders, no Startup or system
  folders).
- Moves a key out of Windows Credential Manager, sends one to the webview, or writes one to `localStorage`, a log, an
  error or the conversation. Logs may carry a command's name, duration and cause, never arguments, prompts or tool
  results.
- Shows text from an agent, CLI or MCP server without passing it through `redact::redact`.
- Widens the Content-Security-Policy in `src-tauri/tauri.conf.json` (a new host in `connect-src`, `unsafe-eval`, a
  remote script) or the permissions in `src-tauri/capabilities/` beyond the command being added.
- Adds an npm MCP server or agent version without an exact version, from a URL, with an install script, or that needs
  a key or account to be in the catalog ([decision 4](../../docs/decisions.md#4-tools-are-mcp-servers-with-explicit-permission)).
- Downloads and runs code without checking the hash the vendor publishes, or from a host outside the allow-list in
  `src-tauri/src/agent_install.rs`.
- Gives an action tools it doesn't need, or lets text from a tool result widen what the action may do.
- Changes the updater so it could install an unsigned build, or points it somewhere other than this repository's
  releases.
- In a workflow: adds a permission beyond what the job needs, an action not pinned by full commit SHA, a secret passed
  to a step that runs third-party code, or `pull_request_target` with a checkout of the pull request.
- Turns on remote debugging (`--remote-debugging-port`) anywhere other than `scripts/automation.mjs`.

Do **not** report:

- Agents (Codex, Claude Code and others) using their own built-in tools. That is a known limit in SECURITY.md.
- Community MCP servers being third-party code. They are installed only after the person agrees.
- Tests marked `#[ignore]` that use the real vault or Recycle Bin on purpose.
- Read-only tools running without confirmation.
