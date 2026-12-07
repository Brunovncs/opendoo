# Decisions

Choices that shape OpenDoo and are not obvious from the code. Each entry says what was decided, why, and what
would change it. Add an entry when a change affects behavior, security or cost.

## 1. Desktop app on Tauri 2

React, TypeScript and Vite in the webview; Rust for everything that touches the system: processes, files,
network calls to models and credentials. The agent loop runs in TypeScript, where the conversation and approvals
already live.

**Revisit if** runs must survive a closed window. The loop would then move to Rust.

## 2. Nothing is simulated

Every action, tool and connection in the app is real. A browser preview only says "open the desktop app".

**Revisit if** a demo mode is needed. It would ship separately and clearly marked, never mixed into the app.

## 3. The person brings their own AI

OpenDoo runs actions with an AI the person already has: an agent signed in with their own account (Codex,
Antigravity, Claude Code, GitHub Copilot, Cursor, OpenCode), a local model (LM Studio, Ollama), an OpenRouter
account or an API key. OpenDoo charges nothing and runs no server.

Agents are the vendor's official, unmodified program, downloaded from the vendor on demand and never bundled.
Sign-in happens in that program; OpenDoo never reads or stores its tokens. Vendor terms as reviewed:

| Vendor | Status |
|---|---|
| Google (Antigravity) | Allowed: the terms permit a third-party UI over ACP. |
| OpenAI (Codex) | Allowed while OpenDoo is local and free. Charging requires the Sign in with ChatGPT partner program. |
| Anthropic (Claude Code) | Unclear for consumer sign-in in third-party products. The app says so and offers API billing. Never use "Claude" or "Anthropic" in a product or feature name. |
| GitHub Copilot | Allowed: ACP is offered for custom frontends. |
| Cursor | Allowed on paid plans. |
| OpenCode | Free models are limited to OpenCode's own clients, so it is offered only with a paid plan or a key. |

**Revisit if** a vendor changes its terms, or OpenDoo starts charging.

## 4. Tools are MCP servers with explicit permission

- **Built-in servers** ship in the executable (`opendoo --mcp <group>`).
- **Public npm servers** are pinned to an exact version, run with their own npm cache and data folder, and enter
  the catalog only if they need no key or account and have no install script.
- **Community servers** ask before they are installed.
- **Tools that don't declare themselves read-only** ask before every call.
- **Node.js** is checked against each server's `engines` before it starts, with a clear message when it is
  missing or too old.

**Revisit if** servers need stronger isolation than a user process.

## 5. Nothing is lost

Files go to the Recycle Bin, never deleted outright. Windows settings changes are journaled and can be undone.
API keys live in Windows Credential Manager, handled by Rust, never in the webview. The full list of guarantees
is in [SECURITY.md](../SECURITY.md).

## 6. Written for people who don't program

The app talks about the AI a person pays for (ChatGPT, Gemini, Claude), not the CLI behind it. Store, tools,
conversation and instructions replace marketplace, MCP, run and prompt. Commands, versions and paths stay under
"Technical details". Each action lists what it can do and what it never does, and "never" only promises what
OpenDoo itself guarantees.

## 7. English, Portuguese and Spanish

English is the default. UI strings sit next to the code that uses them (`texts({ en, "pt-BR", es })`), and
TypeScript requires all three. The catalog is written in Portuguese and translated by id, and a test checks the
translations are complete. Actions were written for Brazil and are translated, not localized.

**Revisit if** most users are outside Brazil. Actions would then become per-country catalogs.

## 8. MIT license and the OpenDoo name

The code is MIT. The app was called Doable until 0.3.0; installs migrate on their own: the installer removes
Doable and keeps its shortcuts, and the app moves its data folders, credentials and `localStorage` keys on
first launch.

## 9. Signed releases from this repository

A `vX.Y.Z` tag runs the CI gates, builds the signed NSIS installer and publishes the release with `latest.json`,
which the in-app updater reads. Until 0.5.0, releases lived in `Brunovncs/opendoo-releases`. 0.5.1 moved them
here, and the old repository only redirects existing installs. See [releasing.md](releasing.md).

## 10. Visual identity: a neutral keyboard with one colored key

- **Black and white** UI with one signature color, vanilla `#ffeaa7`, only on "Start" and "Allow".
- **Keycaps** for whatever can be pressed: actions, quick access, examples. Text and information never become
  keys.
- **Parallel lines** as the second brand mark: drawn once on the welcome screen, flowing on a home card while the
  AI works, still and gray on the home screen. In a conversation, one thin vanilla wave above the input says the AI
  is working. They stay behind content and stop under reduced motion.

**Revisit if** "Start" doesn't stand out in the light theme. The fix would be a darker vanilla there, not a new rule.

## 11. A reviewed catalog only

The store holds OpenDoo's own reviewed actions. Third-party submissions are out until there is a declarative
format and a review process.

## 12. A plan is answered by marking, not by chatting

When agenticdisk returns a plan, the conversation shows it as a choice block: tiles for freeing space, a list for
settings, apps and startup items. Safe items come checked; personal files, projects, software and evidence never
do. The button runs the preview and the apply directly, without a model turn, and the model learns what was
chosen with the next message. Agents (Claude Code, Codex, ACP) forward MCP results so they draw the same blocks.

The click is the yes required by [SECURITY.md](../SECURITY.md#what-must-always-hold): only the person presses it,
and the model's text still can't approve anything.

**Revisit if** an agent applies the same plan again after the person applied it from the block, or people miss
the word-for-word confirmation text the preview returns.
