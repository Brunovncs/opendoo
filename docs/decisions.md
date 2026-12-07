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
translations are complete. Actions were written for Brazil. Translations adapt examples, search regions and
sources where they can, but some actions (boletos, IPVA, Anatel) stay Brazilian. The same goes for "What's new":
`CHANGELOG.md` is written in Portuguese, `changelog/en.md` and `changelog/es.md` translate it item by item (a test
checks versions and counts), and the GitHub release notes stay in Portuguese.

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

When agenticdisk or one of OpenDoo's file tools (free up space, tidy Downloads, backup) returns a plan, the
conversation shows it as a choice block: tiles for freeing space, a list for
settings, apps and startup items. Safe items come checked; personal files, projects, software and evidence never
do. The button runs the preview and the apply directly, without a model turn, and the model learns what was
chosen with the next message. Agents (Claude Code, Codex, ACP) forward MCP results so they draw the same blocks.

The click is the yes required by [SECURITY.md](../SECURITY.md#what-must-always-hold): only the person presses it,
and the model's text still can't approve anything.

**Revisit if** an agent applies the same plan again after the person applied it from the block, or people miss
the word-for-word confirmation text the preview returns.

## 13. Each conversation is saved under its own key

`opendoo:v2` keeps settings, favorites and the order of the conversations (`runIds`); each conversation lives in
`opendoo:v2:run:<id>`. While the AI streams, a save rewrites only the conversation that changed, not the whole
history. Up to 0.5.5 everything sat inside `opendoo:v2` under `runs`: reading accepts both formats and the first
save moves to the new one. A conversation that can't be read is left out alone and goes into the safety copy with
the rest, as [decision 5](#5-nothing-is-lost) requires. Choice blocks saved before name their source the old way
(`mcpId` and `plan`) and are converted on read. Conversations stored under their own key but missing from the index
(an older version saved over `opendoo:v2`) are read back too, so the next save doesn't delete them.

Every key OpenDoo uses is listed in `src/state/storageKeys.ts`, and a test fails if a literal key shows up anywhere
else. `opendoo:v2` carries `schema: N` (now 2); reading runs the numbered migrations in `src/state/storage.ts` up to the
current number. A number higher than the app knows (an older version opened after a newer one) opens the data but
never saves over it, and the storage warning says so.

**Revisit if** the history outgrows localStorage even with trimming. The next step would be a file in the app's
data folder, written by Rust.

## 14. The catalog lists what the built-in tools serve

Each built-in MCP in `src/data/catalog.ts` lists exactly the tools its Rust group serves, with a label for each and
the reads in `readOnly`; a write without its own confirmation card in `approvalFor` is a failing test. A contract
test compares the catalog with `src/bindings/served-tools.json`, generated from the Rust catalog, so a tool added
on one side can't go unnoticed on the other.

**Revisit if** the built-in tools become a separate binary with its own release cycle. The list would then come
from `tools/list` at startup.

## 15. The IPC types come from Rust

The payloads of the Tauri commands and channels (agent, chat and install events, outcomes, requests, statuses) are
derived with `ts-rs` in the tests and written to `src/bindings` by `cargo test --lib bindings`, together with
`served-tools.json`. `src/agent/bridge.ts` re-exports them under the names the rest of the app already uses and
only writes by hand what Rust passes through as raw JSON (chat messages, tool definitions, MCP results). A field
renamed in Rust without running the tests shows up in the diff of `src/bindings`, not as `undefined` at runtime.
CI runs the tests and then fails if `src/bindings` differs from what is committed, so a forgotten run can't merge.

**Revisit if** the TypeScript side needs types that `ts-rs` can't express. Those would be written by hand in
`bridge.ts`, next to the raw JSON ones.

## 16. Commands that can be cancelled fail with a typed error

Agent sign-in, install and runs, and the OpenRouter sign-in, reject with `CmdError`:
`{ kind: "cancelled" }` or `{ kind: "failed", message }`. A cancel is never told apart by matching a translated
sentence. An expired agent sign-in is not a command error: it comes back as `signInAgain` in the run's outcome.
`isCancelled` and `errorText` in `bridge.ts` accept both the object and the plain text the other commands still
return.

**Revisit if** more commands need to tell failures apart in the UI. The next variant goes into `CmdError`, not into
the message text.

## 17. The real app is driven only through the dev profile

Automated checks of the real app (`npm run app:automation`) connect over the WebView2 debugging protocol. The port is
opened only in the environment of the dev app the script starts (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`), never in the
Tauri config, so an installed OpenDoo never listens on it. Reading the screen, taking screenshots, changing route and
running axe are free; clicking and typing need `--allow-mutations`, because every button in OpenDoo does something real
([decision 2](#2-nothing-is-simulated)).

**Revisit if** the automation needs to run in CI. It would then need its own throwaway Windows profile and a fake model,
like the agent canary.

## 18. Errors carry a cause, and the screen offers the fix

Rust classifies each failure (`FailCause`: auth, credits, rate limit, plan limit, stalled, cut off, interrupted…) and
the screen picks the sentence and the button from the cause, not from the message text; text matching is left for raw
CLI and MCP output. The fix is a button that already exists elsewhere (connect again, choose another model, use
another AI, settings, the provider's credits page, try again), shown only on the last error of a stopped conversation.
"Try again" sends a hidden "continue from where you stopped" to the same AI. The short reference (`http/429`) and the
diagnostics copy button sit in the technical details. An answer that was cut off, interrupted or filtered never runs
the tool calls it carried.

**Revisit if** people hit an error whose cause is `unknown` often. That cause gets its own variant in Rust.

## 19. Writing while the AI works never approves anything

With a confirmation card open, text typed in the conversation answers the card as "don't allow" and reaches the AI as
what the person wrote instead ([decision 12](#12-a-plan-is-answered-by-marking-not-by-chatting) and SECURITY.md: only a
click approves). While the AI is answering, messages wait in a queue kept in memory and go together, as one message,
when the answer ends; cancelling the conversation discards them. A field to fill in still blocks the box.

**Revisit if** people expect their queued message to interrupt the answer. That would be a cancel plus a follow-up.

## 20. Windows notifications only when OpenDoo is in the background

A notification goes out when a conversation asks for confirmation or input, or finishes or fails, and only if the
window isn't focused. The title is the card's or the conversation's title and the body a fixed sentence: never file
contents or tool results. Clicking it opens the conversation; without notification permission the taskbar button
flashes. A switch in Settings turns it off.

**Revisit if** Windows drops toast clicks often (it reports them only while the toast is on screen). The fallback would
be opening the conversation when the window regains focus.

## 21. Spending with your own API key is an estimate, and says so

The providers behind a personal API key don't report cost per answer, so OpenDoo multiplies the tokens by OpenRouter's
public price for the same model and shows "≈ US$ 0.42 this month (estimated)". A model it can't match shows nothing,
never a guess ([decision 2](#2-nothing-is-simulated)). An agent plan read as used up in the last 10 minutes blocks a
new conversation with the time it comes back; an older reading only warns.

**Revisit if** the public prices drift from what the providers charge. The estimate would then need the provider's own
price list.

## 22. One window, and a reload stops what it was following

A second OpenDoo only brings the open window to the front (`tauri-plugin-single-instance`); `OpenDoo.exe --mcp` and
`--npx`, which the agents start, leave before that check. When the page starts loading again, every agent run, chat,
sign-in and install is stopped: nobody is listening to them any more. The MCP servers stay, and the new page finds them
with `mcp_running`. The window only navigates inside the app, and the installed build turns off WebView2's browser keys
(F5, Ctrl+R, Ctrl+F, F12, zoom); copy, paste and undo stay.

**Revisit if** people miss Ctrl+plus zoom. It would come back as an app setting, not as the browser's key.

## 23. A local log, rotated, with no content in it

The installed app keeps a log in its own folder (`%LOCALAPPDATA%\app.opendoo.desktop\logs`), Info level, 2 MB × 3
files. Every line goes through `redact`, and keys read from the vault are masked by their exact value. Of a run or a
chat it records only the command, how long it took and the failure cause; never prompts, answers, file contents or tool
results. "Copy diagnostics" builds a report from versions, the system, the agents found and the end of the log. Nothing
is sent anywhere.

**Revisit if** a support case needs more than the cause. Add a field to the cause, not text to the log.

## 24. Known-bad agent versions are skipped, never forced

`agent-blocklist.json` in this repository lists agent versions with a known defect and why. A managed install picks
the newest version not on the list (npm and GitHub releases list the older ones; Cursor can't, so it fails with the
reason). An agent the person installed is only marked `blocked`, with the reason. The list is read with a short timeout
and cached; without the network nothing is blocked.

**Revisit if** a defect is dangerous rather than annoying. That would need refusing to run the version, which this
list doesn't do.

## 25. OpenDoo stops an agent that went quiet or keeps repeating a failure

An agent with no output for 5 minutes (15 with a tool still open, never while a confirmation card waits) is stopped with
the cause `stalled` and the step it was on. The same tool failing four times with the same input stops the run too. A
chat with a cloud provider is retried at most twice, and only before the answer starts, for rate limits, outages,
network errors and timeouts (2 s and 6 s, or the provider's `Retry-After` up to 30 s); keys, credits, missing models and
moderation are never retried. Local AI isn't retried: a runtime that isn't running won't start by waiting.

**Revisit if** long silent tools (big installs, backups) get stopped. The limit with a tool open would grow, or the tool
would report progress.

## 26. Icons from Keyline; the sidebar can collapse to icons

The app draws its icons with `@keyline-icons/react` (MIT, one 24 px grid with a 2 px keyline, the same props as
Lucide). The components vendored in `src/components/arc/` keep `lucide-react`, which they import themselves: a few
of their glyphs (a dialog's close, a select's chevron) stay Lucide, close enough on the same grid. The sidebar can
collapse to 72 px with the logo on top and only the icons; each name moves to a tooltip and stays in the link for
screen readers. It opens from the logo, the button beside the name, or Ctrl+B, and the choice is a setting
(`sidebarCollapsed`). Below 760 px it changes nothing: the bottom bar stays.

Hover feedback comes in fast and leaves at the normal pace: while the pointer is on a control, `src/index.css` shortens
the duration tokens for it and what's inside it (40/60/90 ms instead of 120/160/240), and they come back when it leaves.
The sidebar's tooltips are `Hint`, which wraps Radix itself with the Arc tooltip's look (60 ms before showing): the Arc
`Tooltip` waits 250 ms and can't be changed. `Hint.tsx` is the second file, after `ModelPicker.tsx`, allowed to import
Radix outside `arc/`.

**Revisit if** the leftover Lucide glyphs in `arc/` stand out. They would be swapped by wrapping those components,
never by editing them.
