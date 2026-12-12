# Decisions

Choices not obvious from the code: what was decided, why, and what would change it. Add one when a change affects
behavior, security or cost.

## 1. Desktop app on Tauri 2

React, TypeScript and Vite in the webview; Rust for anything touching the system (processes, files, model calls,
credentials). The agent loop runs in TypeScript, next to the conversation and approvals.

**Revisit if** runs must survive a closed window: the loop would move to Rust.

## 2. Nothing is simulated

Every action, tool and connection is real. A browser preview only says "open the desktop app".

**Revisit if** a demo mode is needed: shipped separately, clearly marked.

## 3. The person brings their own AI

OpenDoo uses an AI the person has: a signed-in agent (Codex, Antigravity, Claude Code, GitHub Copilot, Cursor,
OpenCode), a local model (LM Studio, Ollama), OpenRouter or an API key. It charges nothing and runs no server. Agents
are the vendor's unmodified program, downloaded on demand, never bundled; sign-in happens there and OpenDoo never
touches their tokens. Vendor terms as reviewed:

| Vendor | Status |
|---|---|
| Google (Antigravity) | Allowed: third-party UI over ACP. |
| OpenAI (Codex) | Allowed while local and free. Charging needs the Sign in with ChatGPT partner program. |
| Anthropic (Claude Code) | Unclear for consumer sign-in in third-party products; the app says so and offers API billing. Never "Claude" or "Anthropic" in a product or feature name. |
| GitHub Copilot | Allowed: ACP is offered for custom frontends. |
| Cursor | Allowed on paid plans. |
| OpenCode | Free models are for its own clients: offered only with a paid plan or a key. |

**Revisit if** a vendor changes its terms, or OpenDoo starts charging.

## 4. Tools are MCP servers with explicit permission

Built-in servers ship in the executable (`opendoo --mcp <group>`). Public npm servers are pinned to an exact version,
with their own npm cache and data folder, and enter the catalog only with no key, account or install script.
Community servers ask before install; tools not declared read-only ask before every call. They run on OpenDoo's own
Node.js ([decision 30](#30-opendoo-brings-its-own-nodejs)), which must cover each server's `engines`.

**Revisit if** servers need stronger isolation than a user process.

## 5. Nothing is lost

Files go to the Recycle Bin, Windows settings changes are journaled and undoable, API keys live in Windows Credential
Manager (Rust only). Full list: [SECURITY.md](../SECURITY.md).

## 6. Written for people who don't program

The app names the AI people pay for (ChatGPT, Gemini, Claude), not the CLI, and says store, tools, conversation and
instructions, not marketplace, MCP, run and prompt. Commands, versions and paths go under "Technical details". Each
action's "never" promises only what OpenDoo itself guarantees.

## 7. English, Portuguese and Spanish

English is the default. UI strings sit next to their code (`texts({ en, "pt-BR", es })`), all three required by
TypeScript. The catalog is written in Portuguese and translated by id. Actions were written for Brazil; some (boletos,
IPVA, Anatel) stay Brazilian. `CHANGELOG.md` is Portuguese; `changelog/en.md` and `changelog/es.md` translate it item
by item. Tests check both. GitHub release notes stay Portuguese.

**Revisit if** most users are outside Brazil: per-country catalogs.

## 8. MIT license and the OpenDoo name

MIT. The app was Doable until 0.3.0: the installer removes it keeping its shortcuts, and the first launch moves its
data folders, credentials and `localStorage` keys.

## 9. Signed releases from this repository

A `vX.Y.Z` tag runs the CI gates, builds the signed NSIS installer and publishes it with `latest.json` for the
updater. `Brunovncs/opendoo-releases` (up to 0.5.0) only redirects old installs. See [releasing.md](releasing.md).

## 10. Visual identity: a neutral keyboard with one colored key

Black and white, with vanilla `#ffeaa7` only on "Start" and "Allow". Keycaps only for what can be pressed. Parallel
lines as the second mark, behind content and still under reduced motion; a thin vanilla wave above the input while
the AI works.

**Revisit if** "Start" doesn't stand out in the light theme: a darker vanilla there, not a new rule.

## 11. A reviewed catalog only

The store holds only OpenDoo's reviewed actions; no third-party submissions without a declarative format and review.

## 12. A plan is answered by marking, not by chatting

A plan from agenticdisk or an OpenDoo file tool shows as a choice block (tiles for space, a list for settings, apps and
startup items). Safe items come checked; personal files, projects, software and evidence never do. For duplicates,
Rust keeps the oldest copy outside Downloads and the Desktop. The model is told not to list the plan or ask its
questions; the button runs preview and apply with no model turn, and the model learns the choice with the next
message. Agents forward MCP results, so they draw the same blocks. The click is the yes
[SECURITY.md](../SECURITY.md#what-must-always-hold) requires; the model's text approves nothing.

**Revisit if** an agent reapplies a plan applied from the block, or people miss the preview's confirmation text.

## 13. Each conversation is saved under its own key

`opendoo:v2` holds settings, favorites and order (`runIds`); each conversation lives in `opendoo:v2:run:<id>`, so a
save while streaming rewrites only that one. Reading also accepts the 0.5.5 format (`runs` inside `opendoo:v2`), old
choice blocks (`mcpId`, `plan`) and conversations missing from the index; an unreadable one goes to the safety copy
([decision 5](#5-nothing-is-lost)). Keys live in `src/state/storageKeys.ts` (a test rejects literals elsewhere).
`schema: N` (now 2) drives the migrations in `src/state/storage.ts`; a newer schema opens but is never saved over.

**Revisit if** history outgrows localStorage even with trimming: a file in the data folder, written by Rust. Done in
[decision 41](#41-conversations-are-saved-in-files): the keys and the format stay; only where a conversation lives
changed.

## 14. The catalog lists what the built-in tools serve

Each built-in MCP in `src/data/catalog.ts` lists exactly the tools its Rust group serves, reads in `readOnly`; a write
without a card in `approvalFor` fails a test. A contract test checks it against `src/bindings/served-tools.json`.

**Revisit if** the built-in tools get their own release cycle: read `tools/list` at startup.

## 15. The IPC types come from Rust

`cargo test --lib bindings` writes the command and channel payloads (via `ts-rs`) and `served-tools.json` to
`src/bindings`. `src/agent/bridge.ts` re-exports them and hand-writes only raw JSON (chat messages, tool definitions,
MCP results). CI fails if `src/bindings` differs from what is committed, so a Rust rename can't become `undefined` at
runtime.

**Revisit if** TypeScript needs types `ts-rs` can't express: hand-write them in `bridge.ts`.

## 16. Commands that can be cancelled fail with a typed error

Agent sign-in, install and runs, and OpenRouter sign-in, reject with `CmdError` (`{ kind: "cancelled" }` or
`{ kind: "failed", message }`), never a translated sentence to match. An expired agent sign-in is `signInAgain` in the
run's outcome. `isCancelled` and `errorText` in `bridge.ts` also accept plain-text errors.

**Revisit if** more failures need telling apart: a new `CmdError` variant, not message text.

## 17. The real app is driven only through the dev profile

`npm run app:automation` uses the WebView2 debugging port, opened only via `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` in
the dev app it starts, never in the Tauri config, so an installed OpenDoo never listens. Clicking and typing need
`--allow-mutations` ([decision 2](#2-nothing-is-simulated)).

**Revisit if** it must run in CI: it would need a throwaway Windows profile and a fake model, like the agent canary.

## 18. Errors carry a cause, and the screen offers the fix

Rust classifies each failure (`FailCause`: auth, credits, rate limit, stalled, cut off…); the screen picks text and
button from the cause, not the message. The fix is an existing button, only on the last error of a stopped
conversation; "Try again" sends a hidden "continue from where you stopped". The reference (`http/429`) sits in
technical details. A cut-off, interrupted or filtered answer never runs its tool calls.

**Revisit if** `unknown` causes are common: give that cause its own variant.

## 19. Writing while the AI works never approves anything

With a confirmation card open, typed text answers it "don't allow" and reaches the AI as a message
([decision 12](#12-a-plan-is-answered-by-marking-not-by-chatting)). While the AI answers, messages queue in memory and
go as one when it ends; cancelling discards them. A field to fill in still blocks the box.

**Revisit if** people expect a queued message to interrupt: a cancel plus a follow-up.

## 20. Windows notifications only when OpenDoo is in the background

Sent when a conversation needs confirmation or input, finishes or fails, and the window isn't focused. Body is a fixed
sentence, never file contents or tool results. Clicking opens the conversation; without permission the taskbar button
flashes. A Settings switch turns it off.

**Revisit if** Windows often drops toast clicks: open the conversation when the window regains focus.

## 21. Spending with your own API key is an estimate, and says so

Providers don't report per-answer cost for a personal key, so OpenDoo multiplies tokens by OpenRouter's public price:
"≈ US$ 0.42 this month (estimated)". An unmatched model shows nothing ([decision 2](#2-nothing-is-simulated)). An agent
plan read as used up in the last 10 minutes blocks a new conversation until it comes back; an older reading only warns.

**Revisit if** public prices drift from what providers charge: use the provider's own price list.

## 22. One window, and a reload stops what it was following

A second OpenDoo only focuses the first (`tauri-plugin-single-instance`); `--mcp` and `--npx` exit before that check. A
reload stops every agent run, chat, sign-in and install; MCP servers stay, found again with `mcp_running`. The
installed build disables WebView2's browser keys (F5, Ctrl+R, Ctrl+F, F12, zoom) but keeps copy, paste and undo.

**Revisit if** people miss Ctrl+plus zoom: an app setting, not the browser's key.

## 23. A local log, rotated, with no content in it

The installed app logs to `%LOCALAPPDATA%\app.opendoo.desktop\logs`, Info level, 2 MB × 3 files, every line through
`redact` and vault keys masked by value. Runs and chats log only command, duration and failure cause, never content.
"Copy diagnostics" adds versions, system and agents to the log's tail. Nothing is sent anywhere.

**Revisit if** support needs more than the cause: add a field to the cause, not text to the log.

## 24. Known-bad agent versions are skipped, never forced

`agent-blocklist.json` in this repository lists defective agent versions and why. A managed install picks the newest
unlisted version (Cursor can't list older ones, so it fails with the reason); a person-installed agent is only marked
`blocked`. The list is cached with a short timeout; offline, nothing is blocked.

**Revisit if** a defect is dangerous, not just annoying: that needs refusing to run it, which this list doesn't do.

## 25. OpenDoo stops an agent that went quiet or keeps repeating a failure

An agent silent for 5 minutes (15 with a tool open, never while a card waits) stops as `stalled`. The same tool
failing four times with the same input stops the run. A cloud chat is retried at most twice, before the answer
starts, for rate limits, outages, network errors and timeouts (2 s, 6 s, or `Retry-After` up to 30 s), never for
keys, credits, missing models or moderation. Local AI isn't retried: a runtime that isn't running won't start by
waiting.

**Revisit if** long silent tools (big installs, backups) get stopped: raise that limit or report progress.

## 26. Icons from Keyline; the sidebar can collapse to icons

Icons come from `@keyline-icons/react` (MIT, Lucide's grid and props); vendored `src/components/arc/` keeps
`lucide-react`. The sidebar collapses to 72 px of icons (names in tooltips and the link) via the logo, the button by
the name or Ctrl+B, saved as `sidebarCollapsed`; below 760 px the bottom bar stays.

Hover comes in fast and leaves at normal pace: `src/index.css` shortens duration tokens under the pointer (40/60/90 ms
instead of 120/160/240). Sidebar tooltips are `Hint` (Radix, Arc look, 60 ms) because Arc's `Tooltip` waits a fixed
250 ms. `Hint.tsx` and `ModelPicker.tsx` are the only files allowed to import Radix outside `arc/`.

**Revisit if** the leftover Lucide glyphs stand out: wrap those components, never edit them.

## 27. The model judges, OpenDoo calculates

When an answer can be computed, Rust computes it and the model explains: model arithmetic looks right when wrong, and a
local model on a cut-off excerpt sums only what it saw. The model keeps judgment (categories, what a page says,
wording).

- **Statements and spreadsheets.** `doc_read` groups rows by description (`por_descricao`): the biggest, the recurring
  (two or more months, within 15%) and, given `categorias`, each category's sum and the remainder.
- **Boletos.** `boleto_check` checks the typeable line by Febraban rules (including the 2025-02-22 factor reset)
  against what is printed.
- **Internet.** `net_checkup` runs the standard tests in one call; `net_speedtest` measures up to three times, as a %
  of the contract beside Anatel's rule (40% each, 80% average); the action still checks gov.br.
- **Setup.** Actions start with their MCPs running; community ones are asked about once, before the first turn, so
  the model doesn't spend turns on `mcp_list_installed`.

**Revisit if** a model needs a number the tools don't return: add a tool field, not a step asking it to calculate.

## 28. A confirmed change releases only paths written in full

With an agent, confirming "Proposed changes" lets a later permission request through without a card only if it is the
same kind of change as one item and every path it touches is in that item between backticks (or is a file of the item
inside a folder of the item). The verb counts only outside backticks; a loose name ("Pictures") or unquoted path
releases nothing, so a sloppy agent is asked again. The card shows names
([decision 6](#6-written-for-people-who-dont-program)), full paths under "Technical details".

**Revisit if** agents keep omitting backticks and people answer two cards for one change: a stronger prompt or a
structured proposal, never looser matching.

## 29. Installing an AI holds the screen until it ends

"Set up" and "Update" open a dialog with the progress and Cancel; Escape and clicks outside don't close it, so the
person can't pick another AI or leave the page mid-download. The dialog closes when the install ends: on success with
the new status already checked, on failure showing the error with "Try again". If the screen still goes away, the
install is cancelled: one nobody can see or stop is the bug this replaces (switching AIs left a download running, and
"Set up" again failed with "already setting up").

**Revisit if** installs get long enough that people want to keep using the app meanwhile: track installs outside the
screen and show them in the shell, not a second dialog.

## 30. OpenDoo brings its own Node.js

npm MCP servers run on one pinned Node.js (`node_runtime.rs`: version and SHA-256 per architecture, from
nodejs.org/dist), unpacked into `%LOCALAPPDATA%\<app>\runtime\node` with the agents' install code. Nothing asks the
person: it downloads when an AI is ready (or at start, if missing), one download shared by whoever asks. An action that
arrives first shows one step with the progress; if it fails, one error, the npm tools aren't used, and the next action
tries again. Agents get the same copy through `--npx --node <dir>`, and since they wait only seconds for their MCP
servers (Antigravity: 10), OpenDoo downloads a package the first time itself, as a visible step, before handing it
over (`mcp_cached`). A Node.js already on the computer is never used:
an old or odd one used to break actions, and asking a non-developer to install one was the worst step in the app.

Not bundled in the installer: every update downloads the whole installer, so each would carry the extra ~35 MB.
Bumping Node is changing the version, hashes and sizes together; a test checks the catalog's `node:` against it.

**Revisit if** the npm servers are rewritten as built-in tools, or a server needs a Node.js the pin can't cover.

## 31. Six languages

French, Simplified Chinese and Japanese join English, Portuguese and Spanish, the languages the site already speaks.
This replaces the "three" of [7](#7-english-portuguese-and-spanish); the rest of 7 holds. `texts()` and `tr!` take
all six, in the order en, pt-BR, es, fr, zh-CN, ja; the catalog has `fr`, `zh` and `ja` files next to `en` and `es`,
and the same test checks them. The changelog stays in Portuguese, English and Spanish: the new languages show the
English one. The installer asks among all six.

The translations were written without a native speaker. **Revisit if** someone fluent finds them off: fix the
words, not this entry.

## 32. An anonymous daily signal, and reports from the app

Without it there was no way to know whether anyone kept using OpenDoo after installing it, or what broke. Once a UTC
day, Rust (`usage.rs`, never the webview: the CSP stays as it was) sends the site a random install id made on the first
run, the version, the language, the Windows version and how many actions ran and failed by `FailCause` name since the
last signal. Never a name, prompt, answer, file, path or key. It is on by default and has a switch in Settings; turning
it off drops the counts kept so far. Debug builds send nothing. The site stores no IP.

"Report a problem" (Settings, and under every error) sends the person's words, an optional e-mail and, if they leave
the box checked, the diagnostics report, only when they press Send. Both go to `opendoo-site`'s worker and show in its
`/admin/`.

**Revisit if** the counts are never looked at: then the signal is cost without use, and goes.

## 33. Opening a web page asks every time, and an agent's permission lasts one turn

A page read by the AI (a PDF, an e-mail, a site) can carry instructions; an address the AI then fetches can carry what
it read to someone else's server, or reach a machine on the local network. So the catalog has a third kind of tool,
`asks`: it only reads, but it contacts an address the AI chooses. The web-fetch tools are `asks`, never `readOnly`.

- **OpenDoo's own loop.** Every fetch shows a card with the whole address (`approvalFor`), without "allow all" or "the
  same again", and without the "explain first" rule that changes have ([decision 12](#12-a-plan-is-answered-by-marking-not-by-chatting)).
- **Agents.** Before a card is confirmed they get only the reads: ACP agents open npm servers through
  `--npx --read-only` (`npx_filter.rs`, which hides and refuses the rest), Codex through `enabled_tools`, Claude Code
  through `--allowedTools`; Rust intersects with its own list. To open a page, the agent lists it under "Proposed
  changes" with the address between backticks. ACP still asks for each fetch in the approved turn and lets through only
  an address the person saw ([decision 28](#28-a-confirmed-change-releases-only-paths-written-in-full)).
- **One turn.** `grant` and `elevated` apply to the turn the card approved and are dropped after it, also from saved
  conversations. Claude Code never gets `Bash`, `PowerShell`, `Write`, `Edit` or `WebFetch` whole: only
  `Bash(<the denied command>)` or `Edit(//c/<the denied file>)`, rebuilt from the call it denied; a rule that doesn't
  match makes it ask again.
- **npm servers.** Only the packages and versions in `NPM_PACKAGES` (`mcp.rs`) start, with an exact version and
  `npm_config_ignore_scripts`; a contract test keeps the catalog equal to it. `--npx` takes only the Node.js OpenDoo
  downloaded and checked ([decision 30](#30-opendoo-brings-its-own-nodejs)).

Known gap: in the approved turn, Codex and Claude Code can fetch addresses beyond the ones listed, since they have no
per-call question. **Revisit when** the approval is checked in Rust (a token issued by the card) or fetching moves into a
built-in tool that refuses private addresses. Fetching moved in [decision 39](#39-web-pages-are-read-by-opendoo-not-by-a-community-server):
the local network is refused in every path; a public address in the approved turn is still open.

## 34. A blocked agent version doesn't run

This replaces the part of [24](#24-known-bad-agent-versions-are-skipped-never-forced) that only marked a
person-installed agent and blocked nothing offline. A run checks the agent's version against the list and stops with
the `blocked` cause, whose fix is Connect. The list is the one in the app (`agent-blocklist.json`, built in) plus the
last one downloaded, kept in the runtime folder, so offline the last known list still holds. The copy OpenDoo
downloaded and checked is preferred over one found in `PATH`.

**Revisit if** checking the version before every run makes starting slow: cache it by the program's modification time,
as the scan already does.

## 35. OpenDoo installs an agent only with a checksum from its maker

npm packages carry a sha512 and GitHub releases a sha256; Cursor publishes neither for its agent, only a community
JSON with the download link. OpenDoo no longer installs Cursor: the person installs it from cursor.com and OpenDoo finds
it, as with any agent already on the computer ([decision 3](#3-the-person-brings-their-own-ai)).

**Revisit if** Cursor publishes a hash or signs the package.

## 36. A script that needs an administrator runs through Windows' own prompt

Some agenticdisk changes come back as a `.ps1` to run as administrator. Asking a person to paste
`powershell -ExecutionPolicy Bypass -File …` into an elevated terminal contradicts the promise that nobody copies
commands. "Run as administrator" (`admin_script_run`, `src-tauri/src/elevate.rs`) runs it instead, with three yeses:
the button in OpenDoo, the Windows UAC prompt and the script's own question before each step.

- Only a `.ps1` straight inside agenticdisk's `scripts` folder, with a plain name; the webview passes a path, never a
  command. The block reads the script once (`admin_script_read`, shown under "See the script") and the run sends that
  SHA-256 back: a file changed in between is refused. The checked bytes are copied to the app's `elevated` folder and
  that copy runs, from the full path of Windows PowerShell, in a visible window that waits for Enter at the end.
- Saying no to UAC changes nothing and says so. The command stays under "See the script" for whoever prefers to run it.

The case against: it's one click less to run, as administrator, a script a community tool wrote. The person already
ran that same script as administrator before; what changes is the terminal, not the trust, and the hash keeps it the
script they could read.

**Revisit if** agenticdisk's changes move into Rust, or a script ever needs to run without a window.

## 37. The PC overview works without an AI

The first screen used to demand an AI before showing anything, and every action, even one that only reads the PC,
stopped at "Connect an AI". "See my PC now" (Welcome, Home without an AI, and the blocked-action card) calls the
built-in `pc_overview`, `pc_startup` and `pc_stability` directly (`src/agent/pcNow.ts`) and draws them with the same
blocks as the actions. It's real data ([decision 2](#2-nothing-is-simulated)) and only reads; the next-action keys are
left out, since without an AI they would stop at the same card. The invitation to connect an AI comes after, about what
showed up.

Only OpenDoo's own read-only tools run this way. A community tool still needs its consent, and anything that changes
the PC still needs an AI and a confirmation.

**Revisit if** more built-in readings (network, disk) prove useful without an AI: they can join the same screen.

## 38. A collection is shared as a link to the site

`opendoo-colecao:<base64>` looked like a scam in a chat and opened nowhere. "Share" now copies
`https://opendoo.app/<language>/c/#<base64url of {name, actions}>`
(`src/lib/collectionLink.ts`). The list rides after the "#", which browsers never send, so the site's server never
sees it; the page draws it from the action list it already has and shows how to install OpenDoo. "Import collection"
takes the link, the old code and the Doable one; ids this version lacks are dropped.

The link is only text the app writes: the app opens nothing and calls no host
([CSP](../AGENTS.md#non-negotiables) unchanged). The collection's name is the sender's text: the page shows it in
quotes as "Name given by the sender", capped at 60 characters, since it sits on OpenDoo's domain.

**Revisit if** the site moves to another domain (old links then need a redirect), or if opening the link should open
the app directly, which needs a registered `opendoo://` scheme.

## 39. Web pages are read by OpenDoo, not by a community server

`mcp-fetch-server` (npm) read pages for 17 actions. Only the card kept it from the router or this computer, it needed
Node.js and a third-party package, and it carried the "not reviewed" consent. Reading moved into the built-in group
`web` (`OpenDoo.exe --mcp web`, `src-tauri/src/tools/web.rs`), under the same catalog id `web-fetch`, so actions and
consents keep working:

- `web_read {url, formato: texto | markdown | bruto, inicio}` goes through `link::fetch`, the code behind `link_visit`:
  DNS checked and pinned, local and private addresses refused at every redirect, at most 5 redirects, 20 s and 2 MB,
  text types only. The main text comes from `dom_smoothie` (a Readability port, MIT, no `unsafe`), which also drops
  text hidden by inline styles; that is cleanup, not a boundary.
- `youtube_transcript {url, idioma, inicio}` talks only to `www.youtube.com`, and the caption address it follows must
  be on that host.
- Each call returns at most 12,000 characters; `proximo_inicio` says where to continue.
- Both are `write` in Rust (left out by `--read-only`) and `asks` in the catalog, so each address still shows a card
  ([decision 33](#33-opening-a-web-page-asks-every-time-and-an-agents-permission-lasts-one-turn)).

Captions come from YouTube's internal player API (the Android client), which YouTube can change without notice.
**Revisit if** captions stop coming: update the client in `web.rs`, or retire the video action.

## 40. Rust runs a change only with the grant of that call

`mcp_call` used to run any tool the webview named; every check lived in TypeScript. Now each running server keeps the
list of tools that only read, taken from Rust's own lists (`read_only_tools` of a built-in group, `NPM_PACKAGES`),
never from what the server announces. Any other tool runs only with a grant (`approval.rs`):

- The webview asks `approval_grant` right after the person's yes (a card in the loop, a choice block confirmed with
  marks) and passes the grant to `mcp_call`.
- A grant is 32 random bytes bound to the SHA-256 of server, tool and arguments, valid once and for 2 minutes. Another
  file, tool or server, a second use or a late one is refused with "a change only runs after you allow it".
- A tool missing from the lists counts as a change, so a wrong catalog fails closed.

The grant is asked for by the webview itself: this stops a wrong list or a path that forgot to ask, not a compromised
webview, which the CSP guards ([AGENTS.md](../AGENTS.md#non-negotiables)). ACP needs no grant: Rust already decides
what passes alone (`acp_passes_alone`) and answers only permission requests it created. Codex and Claude Code start
their MCP servers themselves and never go through `mcp_call`, so decision 33's gap for them stays.

**Revisit if** the person's yes can be shown by Rust itself (a native prompt), which would also cover a compromised
webview.

## 41. Conversations are saved in files

`localStorage` holds about 5 MB; full, it forced the history to be cut. Each conversation is now a file,
`%LOCALAPPDATA%\<identifier>\history\runs\<id>.json` (`src-tauri/src/history.rs`), written to a `.tmp` beside it
and renamed, so a crash leaves the previous version, never half of one. Settings, favorites and the index (`opendoo:v2`)
stay in `localStorage`: they are small, and the old version still reads them.

- `RunFiles` (`src/agent/history.ts`) answers like `localStorage`: `persist.ts` and `load()` didn't change, nor did
  decision 13's keys and format. Reads come from memory, which mirrors the disk; writes go to Rust in order, and one
  that failed is sent again and shows the "couldn't save" warning.
- `openHistory` runs before the first screen. A conversation found only in `localStorage` (the first launch of this
  version, or one made after going back to an older version) is written, read back and compared; with any difference
  or error, the app stays on `localStorage`, as before.
- The `localStorage` copy stays, so going back a version loses nothing. Deleting a conversation deletes both copies,
  so it doesn't return. If `localStorage` fills up, the copies already in files go first.
- Before the updater's installer closes the app, `saveNow` writes what is pending. Closing the window still saves on
  `beforeunload`, as before: waiting for the disk there would need the window-event permission.

**Revisit** one release after this ships: delete the `localStorage` copies once they are in files.

## 42. What else moves into Rust, and what stays on npm

After [decision 39](#39-web-pages-are-read-by-opendoo-not-by-a-community-server), four npm servers remain:

| Server | Actions | Verdict |
|---|---|---|
| `open-meteo-mcp-server` (weather) | 5 | **Done**: the built-in `weather` group (`src-tauri/src/tools/weather.rs`) keeps the catalog id `open-meteo` and the tool names `geocoding`, `weather_forecast` and `air_quality`, so prompts and `fromOpenMeteo.ts` stay as they are. It talks only to three fixed `*.open-meteo.com` hosts, sends only allow-listed query keys with plain values, and returns Open-Meteo's JSON as it comes. The institute-specific forecasts (`metno_forecast`...) are gone: same data, and fewer tools for the model. |
| DuckDuckGo search | 17 | **Stays, for now.** A Rust port of the same path was written (session code from the search page, then `links.duckduckgo.com/d.js` and `duckduckgo.com/news.js`) but not shipped: on the day it was tried, DuckDuckGo refused automated searches from the test PC, the pinned npm package included, so it couldn't be seen working. Getting past that refusal would mean dodging bot detection, which OpenDoo won't do. The lasting fix is a search source with a real API, which is a product choice (a key, a quota, a privacy policy). Until then the package stays pinned and `blockedSearch` tells the person when DuckDuckGo refuses. |
| `@modelcontextprotocol/server-filesystem` | 1 | Into the built-in `files` group when that action is next touched. |
| `agenticdisk` (disk, settings, undo) | 11 | **Stays.** Plans, preview tokens, a journal that undoes settings and admin scripts: rewriting it is a second product, not a port. It stays pinned and behind its own preview and grant. |

Node.js stays as long as `agenticdisk` is in the catalog; the others only shrink what runs on it.

**Revisit when** a search source with an API is chosen, DuckDuckGo blocks the package for good, or `agenticdisk` stops being maintained.
