# Focus aids: Hide distractions and Spotlight (#27)

Module id `b.focus`, group `focus`, owner Company B. Two independent toggles in the toolbar.
Status: implemented against the **proposed** module contract (ADR 0001, not yet agreed with
Company A, #10). It uses only parts of the contract that already exist on
`team/feature-implementation`.

## What the user gets

| Control | Label and description (from `docs/design/mockups.md` section 3) | Setting |
|---|---|---|
| Hide distractions | "Dim sidebars and banners and keep the page" | `hideDistractions` (default off) |
| Spotlight | "Keeps the paragraph you are reading clear and greys out the rest. Press the Up and Down arrow keys to move to the next paragraph." | `spotlight` (default off) |

**Hide distractions** dims menus, sidebars, footers and the site banner to 35% strength. Nothing is
removed, so nothing moves. A dimmed area returns to full strength when the pointer is over it or
keyboard focus is inside it, so a menu you need is still one hover or one Tab away.

**Spotlight** keeps one block of text (a paragraph, heading, list item, table cell and so on) at full
strength and dims the other blocks to 55%. It starts on the first block on screen.

| Key | Action |
|---|---|
| Alt+Shift+ArrowDown | Spotlight the next block, scroll it to the middle of the window |
| Alt+Shift+ArrowUp | Spotlight the previous block |

- Stops at the first and last block instead of wrapping.
- Announces "Part 4 of 31" to screen readers (polite).
- Ignored while typing in a field, a text area, a select or an editable region.
- Needs both Alt and Shift so it never replaces Alt+Arrow (browser history) or Shift+Arrow (selection).
- No single-letter shortcut, and **Escape is not used**: on the host page Escape belongs to the page.
- Mouse and touch users: when the spotlighted block scrolls off the screen, the spotlight moves to
  what is now at the top. While it is still visible it stays put, so a key press is never undone.
- Respects `prefers-reduced-motion` (no gliding scroll, no fade).

## What it changes on the page, and how it is undone

| Change | Removed by |
|---|---|
| One `<style data-iic-style="b.focus/hide-distractions">` | turning the toggle off, `teardown()`, reset |
| One `<style data-iic-style="b.focus/spotlight">` | turning the toggle off, `teardown()`, reset |
| `data-iic-spotlight-root` on the reading area (one element) | spotlight off, `teardown()` |
| `data-iic-spotlight-current` on one block at a time | spotlight off, `teardown()` |
| a `keydown` listener on `document`, a `scroll` listener on `window` | spotlight off, `teardown()` |

It never edits text, never wraps text in new elements and never touches form fields, labels or
inputs (a quiz must not be altered by a reading aid). The tests check that the page's HTML is
byte-identical after turning each feature on and off, and after `teardown()`.

## How it works (files)

| File | Role |
|---|---|
| `blocks.ts` | Pure. Finds the innermost readable blocks, in reading order, skipping empty, hidden and plugin UI |
| `navigation.ts` | Pure. Step between blocks, find the first visible block (binary search), typing guard, key matching |
| `styles.ts` | The two CSS strings, written as `!important` declarations (the core wraps them in `@layer iic`, ADR 0001 D6) |
| `spotlight.ts` | The controller: current block, keyboard, scroll following, start/stop |
| `focus-modes.ts` | The module: descriptors and the `init` / `apply` / `teardown` lifecycle |
| `index.ts` | Public exports for this folder |

Why dim with `opacity`? It removes nothing and moves nothing, so the reading position cannot shift,
and undoing it is removing one rule. The price is contrast, described below.

## Known limits (also in `docs/testing/27-focus-modes.md`)

- **Contrast.** Dimmed text is lighter than normal. Black on white at the spotlight's 55% is about
  4.7:1 (WCAG 2.2 AA asks 4.5:1), but text that is already mid-grey will fall below 4.5:1 when dimmed.
  Hide distractions at 35% is lower still. This is by design (the dimmed part is what the reader is
  not reading) but it is a real trade-off and has had no user testing yet.
- **Company A contrast settings.** Dimming is not yet coordinated with Company A's contrast mode
  (`--iic-contrast-mode`). Needs a decision in #10/#24.
- **Reading area.** The spotlight works inside `ctx.detect.contentRoot()` and follows
  `view:changed`, so it moves between the page's main reading and Reading Mode. A page with no
  such area, or no text blocks in it, gets a notice and the spotlight stays off.
- **Single-page apps** that replace the reading area while the spotlight is on will lose the root
  marker. Turn the spotlight off and on again. Not handled automatically.
- **What is dimmed.** Text blocks only. Images, video, tables as a whole and form controls are not
  dimmed. A list item that holds its own sentence AND a nested list keeps that sentence at full strength.
- **Key combination.** Alt+Shift+Arrow is not known to clash with Chrome, but it has not been checked
  against NVDA, JAWS or common LMS shortcuts (ADR 0001 D8 asks for that check).
- **`:has()`.** The spotlight rule needs `:has()` (Chrome 105+). Other Chromium browsers older than
  that get no spotlight dimming.
- **Duplicated selectors.** The distraction selectors mirror the minimal fallback in Reading Mode.
  Consolidating those selectors is follow-up work; changing them here must be checked against both modes.
