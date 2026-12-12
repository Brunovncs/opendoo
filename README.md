<h1><picture><source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.png"><img src="docs/brand/logo-light.png" alt="OpenDoo" width="210"></picture></h1>

**Make AI actually do things.**
OpenDoo is a Windows app of ready-made actions (*Why is my PC slow?*, *Is this message a scam?*, *Free up disk
space*, *Check my drivers*) that the AI you already pay for carries out on your computer. OpenDoo gives it the right
tools, draws what it finds and asks before anything changes.

[![Download for Windows](https://img.shields.io/github/v/release/Brunovncs/opendoo?label=Windows&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI%2BPHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0wIDBoMTEuNHYxMS40SDB6TTEyLjYgMEgyNHYxMS40SDEyLjZ6TTAgMTIuNmgxMS40VjI0SDB6TTEyLjYgMTIuNkgyNFYyNEgxMi42eiIvPjwvc3ZnPg%3D%3D&style=for-the-badge&color=ffeaa7)](https://github.com/Brunovncs/opendoo/releases/latest)

In English, Portuguese and Spanish.

## Features

- **One button per task.** 51 reviewed actions for the computer, internet, files, security, money, home, travel and
  shopping, each limited to the tools it may use.
- **The AI you already have.** Codex (ChatGPT), Antigravity (Gemini), Claude Code, GitHub Copilot, Cursor and
  OpenCode with your own account; a local model in LM Studio or Ollama; OpenRouter; or an Anthropic, OpenAI or
  Google API key.
- **Real tools.** Built-in MCP servers for the PC, network, files, documents, printers, links, web pages,
  weather (Open-Meteo) and reminders, plus pinned public ones: [agenticdisk](https://www.npmjs.com/package/agenticdisk),
  the official [filesystem server](https://github.com/modelcontextprotocol/servers) and DuckDuckGo search.
- **Nothing changes without a yes.** Every change is previewed, and approving a list allows only that list. Removed
  files go to the Recycle Bin. Windows settings changed through agenticdisk are journaled and can be undone; caches
  and temporary files it clears are deleted for good, and the preview says so.
- **Pictures, not logs.** Disk breakdowns, memory meters, driver ages and more, drawn from what the tools return.
- **Your secrets stay put.** API keys live in Windows Credential Manager. The leaked-password check never shows the
  password to the AI: only the first 5 characters of its SHA-1 hash go to
  [Have I Been Pwned](https://haveibeenpwned.com/API/v3#PwnedPasswords).
- **Plan usage.** Click your AI in the sidebar to see what is left of its 5-hour and weekly limits (Claude Code,
  Codex, Antigravity).
- **Collections.** Your own categories of actions, shared as a code.
- **Automatic updates**, signed and applied in the app.

## How it works

```mermaid
flowchart LR
  A[Action<br/>steps + allowed tools] --> R{Runner}
  R -->|ACP or CLI| X[Your agent<br/>Codex, Antigravity, Claude Code...]
  R -->|chat API| M[Model loop<br/>local, OpenRouter or API key]
  X --> T[MCP servers over stdio<br/>built-in + pinned npm]
  M --> T
  T -->|change requested| C[Confirmation in OpenDoo]
```

An action is a prompt, its steps and the MCP servers it may use. OpenDoo hands it to your agent (passing the MCP
servers through ACP or the agent's CLI) or runs its own tool-calling loop against a model. Read-only tools run at
once; anything that writes waits for you. Design decisions: [docs/decisions.md](docs/decisions.md).

## Install

Run `OpenDoo_<version>_x64-setup.exe` from the [latest release](https://github.com/Brunovncs/opendoo/releases/latest).

- **Windows 10 and 11, x64.** Installs to `C:\Program Files\OpenDoo`, data in `%LOCALAPPDATA%\app.opendoo.desktop`.
- **SmartScreen** warns on first run (the installer isn't code-signed yet): More info, then Run anyway.
- **Nothing else to install.** Actions that use public MCP servers run on a pinned Node.js that OpenDoo downloads
  into its own folder the first time; a Node.js already on the computer isn't used or changed.
- **An AI.** The first screen helps you connect one.

## Building

```powershell
npm install
npm run tauri:dev        # the desktop app, with hot reload, under a separate dev profile
```

Needs [Node.js](https://nodejs.org) 22 or newer, [rustup](https://rustup.rs) (installs the Rust pinned in
`rust-toolchain.toml`) and the Visual Studio Build Tools with the C++ workload. The dev profile
(`src-tauri/tauri.dev.conf.json`) keeps its data and Credential Manager entries apart from an installed OpenDoo.
Coding agents: [AGENTS.md](AGENTS.md). CI runs:

```powershell
npm run typecheck; npm run lint; npm run knip; npm test; npm run build
cd src-tauri; cargo fmt --check; cargo clippy --locked --all-targets -- -D warnings; cargo test --locked --lib
```

`npm run dev` serves only the frontend (`http://127.0.0.1:1420`), which just asks you to open the app. Releases:
[docs/releasing.md](docs/releasing.md).

| Path | What |
|---|---|
| `src/data/` | Catalog (actions, MCP servers, collections), agents, connection modes, prompts |
| `src/agent/` | Bridge to Rust, model loop (`runner.ts`), agent runner, tool routing, result visuals |
| `src/state/` | App state: reducer, run state machines, commands, spending cap; settings in `localStorage`, each conversation in a file (`src/agent/history.ts`) |
| `src/pages/`, `src/components/` | Screens. `components/arc/` is vendored [Arc UI](https://uiarc.dev) (MIT, see its `LICENSE`), not edited |
| `src-tauri/src/` | Agents over ACP and CLIs, MCP client, built-in tools, local and cloud model clients |

## Privacy

No server, no account. Fonts and icons ship with the app. What leaves your computer depends on what
you use:

- Conversations: the AI you connected, under its provider's terms.
- Web search: DuckDuckGo. Fetched pages: their own sites. Forecasts: Open-Meteo.
- Link check: the link's own site (scripts not run) and [rdap.org](https://rdap.org) for the registration date.
- Speed test: Cloudflare (`speed.cloudflare.com`).
- Leaked-password check: 5 characters of a hash to Have I Been Pwned.
- Public MCP servers: npm, the first time an action needs them.
- Installing an agent: the vendor's official program from npm (Claude Code, Codex, GitHub Copilot, OpenCode) or GitHub
  releases (Antigravity). Cursor is installed by the person from cursor.com.
- Updates, and the list of agent versions with known problems (`agent-blocklist.json` in this repository, read
  before installing or checking an agent): GitHub.
- Cost estimate for your own API key: OpenRouter's public model prices, no account or key.

A local log (`%LOCALAPPDATA%\app.opendoo.desktop\logs`) records what ran, how long it took and why it failed, never
what you wrote or what the AI answered. It is never sent; "Copy diagnostics" copies a report for you to paste into an
issue.

## Reporting a problem

Open an [issue](https://github.com/Brunovncs/opendoo/issues/new/choose): which action, which AI, what you expected.
Report security problems privately, as in [SECURITY.md](SECURITY.md). To contribute, see
[CONTRIBUTING.md](CONTRIBUTING.md).

## License and trademarks

[MIT License](LICENSE).

OpenDoo is not affiliated with OpenAI, Google, Anthropic, GitHub, Microsoft, Cursor or OpenRouter. Their names and
logos identify the services you can connect, under their own terms. What each vendor allows:
[docs/decisions.md](docs/decisions.md#3-the-person-brings-their-own-ai).
