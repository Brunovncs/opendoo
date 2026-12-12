# Security

OpenDoo runs AI agents and MCP servers on people's computers; a bug here can cost someone their files or accounts.

## Reporting a vulnerability

Report it privately through [GitHub's advisory form](https://github.com/Brunovncs/opendoo/security/advisories/new),
not a public issue, with the version (Settings → Updates), what an attacker can do and how to reproduce it. You'll
hear back within a week. Only the latest release gets fixes; updates install from inside the app.

## What must always hold

Breaking any of these is a security bug, even with an unusual setup:

1. **Nothing changes without a yes.** A tool that writes, deletes, moves, installs or changes settings runs only after
   the person confirms it in OpenDoo (the agenticdisk preview token or a built-in tool's confirmation). The model's
   text can never approve a change. In OpenDoo's own loop, Rust runs a tool outside its read-only lists only with a
   single-use grant for that exact call ([decision 40](docs/decisions.md#40-rust-runs-a-change-only-with-the-grant-of-that-call)).
2. **Files go to the Recycle Bin.** No OpenDoo tool deletes a user file for good.
3. **Secrets stay in the OS vault.** API keys and the OpenRouter key live in Windows Credential Manager under
   `app.opendoo.desktop`, never in `localStorage`, logs or the conversation.
4. **The password check never sees the password.** Only the first 5 characters of the SHA-1 hash leave the computer;
   the model gets only the leak count.
5. **MCP servers are pinned.** Every npm server in the catalog has an exact version; nothing installs from a URL or a
   version range. The Node.js that runs them is pinned too, checked against the SHA-256 recorded in
   `src-tauri/src/node_runtime.rs` before it's unpacked.
6. **Text from tools is data.** Instructions in a web page, file or tool result don't widen what the action may do.
   Each action offers only its own tools.
7. **Signed updates only.** The updater installs only builds signed with the release key.
8. **Errors are redacted.** Agent and MCP server text passes through `src-tauri/src/redact.rs` before it is shown, so
   keys and tokens don't reach screenshots or issues.
9. **The log holds no content.** The local log (`%LOCALAPPDATA%\app.opendoo.desktop\logs`, 2 MB × 3 files) records a
   run's command, duration and failure cause, never prompts, answers, files or tool results. Every line goes through
   `redact`; keys read from the vault are masked by exact value. The diagnostics report comes from this log and is
   copied, or sent with a problem report, only when the person asks.

## Known limits

- The installer isn't Authenticode-signed yet; SmartScreen warns on first run.
- Connected agents (Codex, Claude Code and others) keep their own permissions and rules. OpenDoo passes them its MCP
  servers and the action's instructions but can't stop them using their own built-in tools.
- Community MCP servers are third-party code. OpenDoo asks before installing one and runs the pinned version.
- Every web page the AI opens is shown first, address included, and OpenDoo's page reader refuses the local network
  and this computer at every redirect. In the one turn a person approves, Codex and Claude Code can open other public
  addresses too, because they have no per-call question
  ([decision 33](docs/decisions.md#33-opening-a-web-page-asks-every-time-and-an-agents-permission-lasts-one-turn),
  [decision 39](docs/decisions.md#39-web-pages-are-read-by-opendoo-not-by-a-community-server)).
- The grant Rust checks is requested by the webview: it stops a wrong list or a forgotten check, not a compromised
  webview, which the Content-Security-Policy guards.
