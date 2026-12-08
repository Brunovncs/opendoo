---
include:
  - "src/components/**"
  - "src/pages/**"
  - "src/update/**"
  - "src/**/*.css"
  - "src/index.css"
---

## UI review

React 19 with CSS modules over a vendored Arc UI (`src/components/arc/`). The look is a neutral keyboard with one
colored key ([decision 10](../../docs/decisions.md#10-visual-identity-a-neutral-keyboard-with-one-colored-key)); a
visual change is prototyped and approved before it is coded.

Report a finding when the diff:

- Edits a file under `src/components/arc/` (vendored: wrap it).
- Adds a color, shadow, radius or font literal that a CSS variable or Arc token covers, or uses the vanilla accent
  (`#ffeaa7`) outside "Start" and "Allow".
- Adds a layout, card style or component where an existing one does the job (`TechDetails`, the Settings row with
  `Switch`, the Transcript step and notice, `ActiveNote`, the existing cards and buttons).
- Writes user-facing text outside `texts({ en, "pt-BR", es })` / `tr(…)`, leaves a language missing or untranslated,
  or calls `t()` at module level instead of during render.
- Shows a command, path, version, model id or other technical detail outside "Technical details", or uses developer
  words (MCP, prompt, run, marketplace) in the main text
  ([decision 6](../../docs/decisions.md#6-written-for-people-who-dont-program)).
- Turns text or information into a keycap, or something pressable into plain text.
- Adds motion that doesn't stop under `prefers-reduced-motion`.
- Removes a control's accessible name (`aria-label`, label text), or adds an icon-only button without one.
- Promises "never" in an action the tools don't guarantee.

Do **not** report:

- Raw elements for a pattern Arc doesn't cover (a list row, a keycap, a choice tile). That is deliberate.
- Missing tests for markup, class names, layout or animation timing.
- Portuguese or Spanish wording preferences when the meaning matches the English.
- Inline styles that only pass a CSS variable (`style={{ "--progress": … }}`).
