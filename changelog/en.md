# Changelog

## Unreleased

- Before opening any web page, the AI shows you the address and waits for you to allow it.
- "See my PC now" shows an overview of your computer without needing an AI, right on the first screen.
- Scripts that need an administrator run with a button, through Windows' own prompt, with no command to paste.
- Web pages and YouTube captions are now read by OpenDoo itself, with nothing to download, and addresses on your local network are refused.
- The weather forecast now comes straight from OpenDoo, with nothing to download: the 5 weather actions no longer ask for community-tool consent.
- Your conversation history is now saved in files on your computer, without the old space limit.
- Sharing a collection makes a link to the site, which shows the actions and how to install OpenDoo. Old codes still work.
- **OpenDoo no longer installs Cursor.** Cursor doesn't publish a code to check the download; the screen now takes you straight to Cursor's website, and OpenDoo finds it once installed.
- Fixes and performance improvements.

## 0.6.4

- OpenDoo now speaks French, Simplified Chinese and Japanese. Pick one in Settings.
- "Report a problem", in Settings or under an error, sends what happened straight to the people who make OpenDoo, with the diagnostics if you want.
- Once a day OpenDoo sends an anonymous signal: version, language, Windows and how many actions ran or failed. Never what you asked, the answers or your files. You can turn it off in Settings.
- Fixes and performance improvements.

## 0.6.3

- No action asks you to install Node.js anymore: OpenDoo downloads what it needs on its own, the first time.
- Setting up or updating an AI opens a window with the progress and a Cancel button. The rest of the app waits until the installation finishes.
- Fixes and performance improvements.

## 0.6.2

- "Find duplicate files" shows the copies as blocks to check and says which one stays.
- "Is this boleto real?" checks the boleto's numbers.
- "Organize my expenses" and "Subscriptions I'm paying for" show the total of each category and the charges that repeat every month.
- "Is my provider delivering what I pay for?" measures three times and compares with Anatel's rule.
- Fixes and performance improvements.

## 0.6.1

- The sidebar can be collapsed: it keeps only the logo and the icons, and each one's name shows when you hover it. Open and collapse it with the button next to the name, with the logo or with Ctrl+B. OpenDoo remembers your choice.
- New icons across the app, lighter and drawn the same way.
- Buttons, links and cards react right away when you hover them, and the sidebar's tooltips show up with almost no wait.

## 0.6.0

- The next step at the end of an analysis says what the other action adds and has a "Start now" button. After the click, the same card shows the progress and, at the end, the verdict of the other conversation, with the way to it. A conversation started this way has a link back at the top.
- Long processor and graphics card names in "Check my PC" are no longer cut off: the model shows in full, and the maker goes to the label.
- With Gemini, blocks, charts and lists show up again: "Free up space in my folders" showed only a paragraph, without the block to check.
- Blocks no longer spill out of the card with long file names. Each large file shows the folder it's in, to tell apart two files with the same name, and very small ones show up as "< 1 MB".
- The largest files no longer include parts of programs kept in your folders, such as the DLLs of a Python environment or the packages of a project. Sending one of them to the Recycle Bin broke the program.
- Gemini and the other agents like it get OpenDoo's tools as read-only until you confirm a change. Before, an "Allow everything" on a read also allowed sending files to the Recycle Bin.
- Gemini no longer asks permission just to read: measuring folders, looking at the disk and the other reads in the actions go straight through. Changes still ask for your yes.
- "Find a lost file" searches your whole user folder and the Recycle Bin, by name, type and time period, ignoring accents and capital letters. Each file found has the Show in folder and Open buttons.
- "Organize my Downloads" became blocks: each file type shows up with its size and the folder it goes to, one button puts away what you checked and another undoes it. Nothing is deleted or overwritten.
- "Back up before formatting" shows your folders to check, whether they fit on the destination drive, the connected disks and what lives outside the folders, such as browser passwords and WhatsApp. One button copies what you checked.
- Internet: the path from your PC to websites shows where the connection stops (Wi-Fi, router, provider or DNS), Wi-Fi becomes a panel with signal, band and link speed, and the measured speed shows up on the same scale as your plan.
- "Check my PC" shows a summary of the machine (SSD or HD, how long it has been on) and a button for the action that fixes what it found. Blue screens and shutdowns show up on a timeline, with the error codes explained.
- The security checkup shows a protection scoreboard and what couldn't be checked without administrator rights. Drivers become a table with the age of each one, and the apps that came with Windows separate what nobody asked for from what you might use.
- When there are steps only you can do, like restarting the router, they show up as a list to check, with the "Yes, it worked" and "It didn't work" buttons.
- OpenDoo opens in the language chosen in the installer again, and the messages that come from the app itself follow the screen's language. Since 0.4.0 that choice was ignored.
- Stopping a conversation right at the start, while the AI is still getting ready, now really stops it.
- A cleanup or tidy-up already done no longer offers the button again after reopening the app with a full history.
- Long conversations no longer slow the app down while the AI writes: each conversation is saved on its own. A conversation that can't be read is left out alone, without taking the others with it.
- An action's tools get ready faster, sending many files to the Recycle Bin at once is faster too, and searching My actions and the Store no longer cares about accents.
- Opening OpenDoo again brings the window that's already open to the front, instead of opening another one. F5, Ctrl+R and F12 no longer reload the window in the middle of a conversation.
- When something goes wrong, the conversation says why in plain words and shows the button that fixes it: sign in again, choose another model, add credits, use another AI or try again.
- When the provider is overloaded or the internet is unstable, OpenDoo tries again on its own, up to twice, and shows the wait in the conversation.
- An answer cut off halfway, interrupted or blocked by the provider is flagged, and what it asked to do doesn't run. With local AI, the warning suggests giving the conversation more memory.
- An agent that goes minutes without a sign of life, or keeps repeating the same failing step, is stopped with the reason, instead of leaving the conversation stuck.
- You can write while the AI works: the message waits for the current answer to end. With a confirmation card open, writing answers "don't allow" and sends what you wrote. Only a click approves.
- With OpenDoo in the background, a Windows notification tells you when a conversation needs your confirmation or finishes, and clicking it opens the conversation. You can turn it off in Settings.
- When your Claude plan runs out, OpenDoo tells you what time it comes back and offers to use another AI.
- With your own API key, the month's estimated spending shows up, based on OpenRouter's public prices and always marked as estimated.
- If an agent can't resume a conversation, it gets a summary of what was already said, instead of starting from scratch.
- "Copy diagnostics", in Settings and on errors, builds a report without passwords or keys to ask for help. OpenDoo keeps a log only on your computer, without the content of your conversations.
- Agent versions with a known defect are skipped when installing, and an agent you installed in one of them gets a warning.
- OpenDoo doesn't restart to update in the middle of a conversation, and warns you if an update didn't finish. An older version opened after a newer one doesn't write over your history.
- Technical details show how much of the conversation's memory is used, and long conversations with cloud AIs are summarized to fit too. A community tool the models don't accept is left out with a warning, instead of breaking the conversation.

## 0.5.5

- "Free up space in my folders" also became blocks: old installers in Downloads and your largest files show up at the size they take, and a button sends what you checked to the Recycle Bin. Only installers (.exe and .msi) come checked.

## 0.5.4

- When you ask to free up space, OpenDoo shows blocks sized by each thing that can go: what is safe comes already checked, what costs a new download is left for you to choose, and your files never come checked. A button frees what you checked, with no need to type anything.
- Privacy, programs that open with Windows, apps that came preinstalled and the other tweaks become a list to check and apply all at once. What applies to all of them shows up only once, and only what calls for care gets a badge.
- When it finishes, the conversation sums up in one line what was done, such as "Freed 12.1 GB · 8 changes made", and shows the command to run what was left as a script.
- With Claude Code, ChatGPT (Codex) and the other agents, charts, lists and blocks show up the same way as with the other models, instead of plain text.

## 0.5.3

- After updating, OpenDoo shows what's new in the new version, and in all the ones you skipped.
- The update notice became a bar at the top of the window: it shows the new version, what's new before downloading, the download progress and the button to restart.
- Installing Gemini no longer stops at "The vendor's server asked to wait a little": when GitHub limits requests (common on mobile or company internet, where many people share the same address), OpenDoo downloads from the release page, checking the same hash.
- When an AI's sign-in expires (ChatGPT showed "failed to refresh token: 401 Unauthorized"), the conversation says so in plain language and shows the "Sign in again" button. The AI stays disconnected until you sign in again, even if its program still says it is connected.

## 0.5.2

- Answers that are easier to read: the AI opens with a summary, puts in a table what has the same data, and what needs your attention shows up in a list with colored badges ("Fix", "Update", "Can ignore"). Links to websites become buttons that open the browser.
- Confirmation cards show each change with a short title, the effect and notes such as "Needs restart" or "Needs administrator". Commands and technical text are tucked away in "Technical details", and the list of changes is no longer repeated in the text of the answer.
- Requests that only read get the "Only looks" badge. The buttons got shorter: "Allow the next identical ones" and "Allow everything".
- Community tools ask for permission in a single card, saying what each one is for.
- In agents, web searches become a group ("Searched the web 10 times"), without quotes or codes, behind-the-scenes steps disappear and technical errors in English become "didn't respond".
- While the AI works in a conversation, a thin vanilla wave runs above the text field, in place of the lines that ran below it. The lines that showed up when allowing a change are gone.
- Keys and buttons got cleaner borders and shadows.

## 0.5.1

- New versions and automatic updates now come from OpenDoo's main repository on GitHub, together with the code.

## 0.5.0

- New home: "Pick up where you left off" shows the conversation waiting for you, and you can allow right there when the change is small. Quick access became keys, and the numbers 1 to 9 start the actions.
- The Store starts with the problem: say what is happening or pick one of the common problems. It also brings the popular actions and ready-made kits.
- My actions became a keyboard: drag an action to the first row to put it in quick access.
- Settings moved down to the foot of the sidebar. The slogan left the bar and the welcome screen, which now gets straight to the point: connecting the AI you already use.

## 0.4.1

- OpenDoo got a color, vanilla. It only shows up where something happens: the buttons to start an action and to allow a change, which now look like keys.
- Actions become keys that sink when pressed. Allowing a change can make a key click; turn it on in Settings.
- The default accent color is now neutral. Anyone who had already chosen another color keeps it.
- Parallel lines: they draw themselves on the welcome screen, run while the AI works and become a check mark when you allow a change.
- The update notice shows keys being pressed while it downloads, and the installer got animated lines during installation.

## 0.4.0

- Doable is now called OpenDoo. The icon stays the same. The update removes the installed Doable and brings along the history, settings, installed tools and API keys. Collection codes generated before still work.
- The app and the installer exist in English, Portuguese and Spanish. The installer starts by choosing the language, and the app opens in it.
- The dark theme is the default.
- The code is open, under the MIT license.

## 0.3.0

- Nothing is simulated. The demo actions now really run, with OpenDoo's own tools for the PC, network, files, documents, printers, links and reminders. The fictional MCPs left the catalog.
- New action "Check the drivers": shows devices with problems, forgotten drivers from uninstalled programs and the age of the video, network, audio and Bluetooth drivers. For the old ones, it looks for the version on the manufacturer's site.
- Real OpenRouter: sign in with your account, see your credit, choose the model and set a monthly spending limit. API keys (Anthropic, OpenAI, Google) also work, kept in Windows Credential Manager.
- The store got a "Recommended" section, with the most useful actions for everyday life.
- Collections are shared through a code: whoever receives it pastes it in "Import collection".
- The usage menu for your AI opens in the app (before, it failed for lack of permission).
- Errors coming from agents and MCPs hide keys and tokens before showing up on screen.
- Opened in the browser, OpenDoo says it needs the app.
- Confirming a list of changes allows only what is in it. Before, a "yes" let the agent do anything for the rest of the conversation. In Codex the read-only mode is never turned off, and Claude Code no longer gets PowerShell and file writing as a side effect.
- New "Allow the next identical requests in this conversation": organizing 200 files no longer asks for 200 confirmations. "Allow everything" now lasts until the end of the conversation, and not just until the next message.
- Installed agents ask before opening pages and before reading folders with passwords and keys (.ssh, credentials, browser data). Community tools also ask for permission in agents.
- "Check a link" no longer visits the site: it analyzes the address, swapped letters, URL shorteners and the age of the domain. Visiting became a separate step, with confirmation and no access to the home network.
- Copying files skips private folders and never writes to the Windows Startup folder or to system folders. A large copy no longer freezes the other tools.
- OneDrive files that are only in the cloud show up again in searches and duplicates, without being downloaded.
- Spreadsheets and statements bring totals calculated over all rows, and the AI no longer adds up a cut-off excerpt by hand.
- The disk cleanup confirmation shows up in Portuguese, and only the preview OpenDoo itself generated is valid.
- 10 new actions: Is this boleto real?, Is my provider delivering what I pay for?, Understand a contract, What is this program?, Can my PC handle this game?, Remember car tax, license and registration, Back up before formatting, Subscriptions I'm paying for, Storm alert and Check a link before clicking.
- "Slow Wi-Fi" measures the real signal, band and channel. "Can my PC handle it?" reads the graphics card.
- The recommended actions and the ones that already come in the library run without installing anything. The ones that need Node.js say so on the action page.
- The disk cleanup says clearly what is deleted for good and asks before touching the Recycle Bin, Downloads and windows.old.
- Errors show up in plain Portuguese, without codes.
- Data saved with a defect no longer wipes favorites, collections and history: the rest is kept and a backup copy is saved. With storage full, old conversations are trimmed instead of no longer being saved.
- The conversation no longer pulls the screen down when you scrolled up to read. The app got lighter while the AI writes.
- "Start over" also deletes the API keys from Credential Manager.
- With the OpenRouter spending cap, the conversation stops as soon as the cap is reached.
- Fonts come with the app, without calling Google every time it opens.
- An error on a screen shows a page to reload, instead of leaving the window blank.

## 0.2.0

- 18 new actions with real MCPs:
  - On the internet: Search the internet, Check if a news story is true, News about a topic, Summarize a YouTube video, Is it worth buying?, Can I trust this store?, An error popped up. Now what?, What to cook with what I have and Plan a sightseeing itinerary.
  - On Windows: Less tracking in Windows, Remove programs that came with the PC, PC security checkup, Make the PC better for gaming, Can I delete this folder? and Undo a change.
  - Day to day: Find a lost file, What to pack and Good day for an outdoor activity?
- Internet search through DuckDuckGo, without signing up. It is a community MCP, so OpenDoo asks for permission before installing it.
- "Find a lost file" uses the official file server in read-only mode: it sees names, sizes and dates, and can't move or delete anything.
- Actions that need a link, a question or a city now ask for it in a box right at the start, also with the local AI.
- The conversation shows what the agent is doing in Portuguese ("Searching the internet") instead of the tool's technical name.
- Documents and Desktop are found even when they are inside OneDrive.
- Three new collections: Internet without fear, Windows in order and Everyday help.
- OpenDoo checks Node.js before running an MCP. If it is missing or older than the MCP asks for, the conversation says which version to install. "Organize my Downloads" and "Find a lost file" ask for Node.js 24 or newer.
- The disk cleanup and the other agenticdisk actions show visual blocks: what can be freed, what takes up the disk and what the preview will change.
- Answers format code blocks, tables, quotes and dividers, without stray backticks on the screen.
- The conversation stays centered and shows less technical detail: no turn counts, tokens or tool names.
- More blocks: blue screens per month, services that fail at startup, antivirus, outdated video driver, privacy, apps that came with Windows, what opens with Windows, "can I delete this folder?" and the history of changes. The names agenticdisk sends in English show up in Portuguese.
- The marketplace first shows what touches your computer, then internet and day to day, and last the demo actions. Ratings and install counts are gone.
- Weather forecast in a block: one day per line, with the weather, the rain and the week's temperature range.
- DuckDuckGo search results in a list, with each one's site. When DuckDuckGo refuses the search, the conversation says so instead of trying again several times.
- The local AI no longer gets stuck repeating the same read until the turn limit: OpenDoo returns the previous result and asks for the answer.

## 0.1.1

- Simpler welcome: subscribe to OpenDoo or connect ChatGPT. The other ways are under "Or connect your own agent".
- Actions show visual blocks in the conversation: PC meters, the disk breakdown, lists and verdicts. With the local AI, the numbers are your computer's.
- "See if my passwords leaked" really checks the password in a protected box, without it leaving the computer.
- "Check if a message is a scam" asks for the message in its own box.
- The window no longer scrolls along with the sidebar: only the content has a scroll bar.
- New icon: the D with a check mark, like a key.
- OpenDoo now lives in C:\Program Files\OpenDoo, and your settings stay in your user folder. The old installation, in AppData, goes away on its own.
- New installer: at the end, choose whether OpenDoo goes to the Start menu and the desktop, and whether it opens now. Reinstalling updates in place and remembers those choices.
- When uninstalling, choose between keeping your data or removing everything.
- The program is now called OpenDoo.exe (before, app.exe); the update replaces the file and the shortcuts on its own.
- MCPs close together with OpenDoo even when it is forcibly closed, as when updating.

## 0.1.0

- Real local AI in the desktop app with LM Studio or Ollama: reasoning, tools and statistics visible in the conversation.
- Public MCPs installed and really used by the agent (agenticdisk, Filesystem, Fetch, Open-Meteo), always with confirmation before changing anything.
- Native tools to read the PC: overview, startup, blue screens and crashes, large folders and network.
- Signed automatic update, with a notice in the sidebar.
- Marketplace, chat and the other run modes are still simulated.
