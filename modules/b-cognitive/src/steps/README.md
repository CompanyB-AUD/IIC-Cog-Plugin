# Instructions as steps (#32)

Module id `b.steps`, group `reading`, owner Company B. One toggle in the toolbar.
Status: implemented against the **proposed** module contract (ADR 0001, not yet agreed with
Company A, #10).

## What the user gets

| Control | Label and description (from `docs/design/mockups.md`) | Setting |
|---|---|---|
| Show steps as a checklist | "Turn numbered instructions into a checklist" | `enabled` (default off) |

Instructions the author wrote with an **explicit pattern** become a checklist of real checkboxes.
Next to each checklist is a **Show original** button that brings the author's own text back
(and **Show checklist** to return). The author's text is only hidden, never edited or deleted.

## What counts as an explicit pattern

| Pattern | Example | Handled by |
|---|---|---|
| A real numbered list | `<ol><li>…</li><li>…</li></ol>` | `steps-mode.ts` (the browser already numbers it) |
| Numbers on their own lines or paragraphs | `1. Read` / `2) Write` / `Step 3: Send` / `(4) Check`, one per line (`<br>`) or per paragraph | `detect.ts` `detectNumbered` |
| Numbers typed inside one paragraph | `To submit: 1. Save it. 2. Upload it.` | `detect.ts` `detectInParagraph` |
| First / then / finally | `First, read. Then write. Finally, submit.` in one paragraph, or one per paragraph | `detect.ts` `detectSequence` |

## The rule: when unsure, keep the original (dev.md section 9)

The detector returns the author's own words in the author's order, or nothing. It returns nothing when:
numbers do not count 1, 2, 3 without a gap; only one numbered item; a line in a numbered run has no number;
`First` has no closing `Finally`/`Lastly` (or the reverse); a list starts at another number or is reversed;
a step stops mid-sentence; the text sits inside a form, an editable area, navigation, a sidebar or a footer.
In that case the page is not changed and the toolbar says "No step-by-step instructions were found".

Words are changed in only one way: runs of spaces are collapsed. A leading `1.` / `Step 1:` is dropped
(the checklist draws its own number). `First,` / `Then` / `Finally,` stay exactly as written.
A sentence between two step words with no step word of its own is kept with the step before it.
Text before the first step and after the last one stays as ordinary paragraphs around the checklist.

## How it works

1. `findCandidates` reads the active reading (`ctx.detect.contentRoot()`) and finds sets of instructions.
2. Each set gets a new `<div id="iic-steps-…" data-iic-steps role="group">`, placed before the author's text.
   The `iic-` id means Core's `blocksIn()` ignores it, so reading-position numbering does not change.
3. The author's elements get `data-iic-steps-hidden="<token>"`, hidden by one Core-managed rule.
   The token changes every run, so a copy made by reading mode cannot be hidden by an old attribute.
   Stale checklists that came along in a copy are removed.
4. `view:changed` (reading mode opens or closes) rebuilds the checklist on the new text.
5. Turning the feature off, reset and teardown remove everything added and restore the page exactly.

## Ticks: memory only

Ticked boxes are remembered while the page is open (they survive opening and closing reading mode).
They are **not** written to `chrome.storage`, `sessionStorage`, `localStorage` or the preference store.
A reload, or turning the feature off, starts with empty boxes. (Decision: Ann, 8 Dec 2026. Storing
progress per page would be a record of visited pages, which AC-E2.5 rules out.)

## Keyboard and screen readers

Native checkboxes and a native button: Tab moves, Space ticks or presses. The module adds **no** key
handlers. Announcements: "4 steps found in 1 set of instructions.", "Showing the original instructions.",
"Showing the checklist." Colours are inherited from the page, so Company A's colour and contrast tokens apply.
**Not yet checked with a real screen reader** (see `docs/testing/32-instructions-as-steps.md`).

## Known limits (honest list)

- English markers only (`First`, `Then`, `Next`, `Finally`, `Lastly`, `Step 1`).
- Instructions not written in one of the patterns above are not found. That is deliberate.
- Links and formatting inside a step show as plain text in the checklist. Use **Show original** for them.
- Content added to the page after the feature is switched on is not noticed until it is switched off and on.
- A step that itself contains `2. ` can confuse the typed-numbers pattern; the guards then keep the original.
- **With "Split into sections" on, the checklist stays visible even when its section is hidden**, because
  sections only hide the blocks Core counts and the checklist (an `iic-` element) is not one. Needs a
  follow-up in `chunking` (hide a checklist whose source is hidden). Not fixed here: `b.chunking` is #30.
- Focus spotlight does not step onto checklist items (it skips `iic-` elements by design).
- A numbered list that is not instructions (for example "Three checks" in the demo reading) is also
  turned into a checklist, because it is an explicit numbered list. **Show original** undoes it.
