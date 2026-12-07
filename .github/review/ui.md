---
include:
  - "src/components/**"
  - "src/pages/**"
  - "src/update/**"
  - "src/**/*.css"
  - "src/index.css"
---

## UI review

The webview is React 19 with CSS modules over a vendored copy of Arc UI (`src/components/arc/`). The look is a neutral
keyboard with one colored key ([decision 10](../../docs/decisions.md#10-visual-identity-a-neutral-keyboard-with-one-colored-key)),
and every visual change is prototyped and approved before it is coded.

Report a finding when the diff:

- Edits a file under `src/components/arc/`. It is vendored: wrap it instead.
- Introduces a color, shadow, radius or font literal where an existing CSS variable or Arc token covers it, or uses
  the vanilla accent (`#ffeaa7`) anywhere other than "Start" and "Allow".
- Adds a new layout, card style or component where an existing one (`TechDetails`, the Settings row with `Switch`,
  the Transcript step and notice, `ActiveNote`, the existing cards and buttons) already does the job.
- Writes user-facing text outside `texts({ en, "pt-BR", es })` / `tr(…)`, leaves one of the three languages missing
  or untranslated, or calls `t()` at module level instead of during render.
- Shows a command, path, version, model id or other technical detail outside "Technical details", or uses developer
  words (MCP, prompt, run, marketplace) in the main text
  ([decision 6](../../docs/decisions.md#6-written-for-people-who-dont-program)).
- Turns text or information into a keycap, or a pressable thing into plain text.
- Adds motion that doesn't stop under `prefers-reduced-motion`.
- Removes an accessible name (`aria-label`, label text) from a control, or makes an icon-only button without one.
- Puts a "never" promise in an action that the tools don't actually guarantee.

Do **not** report:

- Raw elements that implement a pattern Arc doesn't cover (a list row, a keycap, a choice tile). That is deliberate.
- Missing tests for markup, class names, layout or animation timing.
- Wording preferences in Portuguese or Spanish when the meaning matches the English.
- Inline styles that only pass a CSS variable (`style={{ "--progress": … }}`).
