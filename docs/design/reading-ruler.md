# Reading ruler: behaviour and interface spec (#29)

Status: **Draft for team review.** This spec comes before any code, and nothing in it is implemented yet. The walking skeleton (PR #56) on `main` has the proposed contract, settings storage and a placeholder toolbar. The real toolbar (#14) and the module registry work (#22) are still open. ADR 0001 is still **Proposed**. Core's newer reading contract (PR #62: `contentRoot()`, `view:changed` and `blocksIn`) is merged into `team/core-and-integration` but has not reached `main` yet. Sections 3 and 4 are a proposal until Feature Implementation agrees them (open decision D1).

| | |
|---|---|
| Issue | [#29 Implement keyboard-operable reading ruler](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/issues/29) |
| Author | Prince (pmireku) |
| Reviewer | Michael Sylvester |
| Depends on | #22 (module registry), #14 (toolbar) |
| Needs agreement from | Feature Implementation, on line and paragraph targeting (#30 chunking). Core, on the reading contract (PR #62) and reading position (#19) |
| Related | [#12 wireframes](mockups.md), [presets spec](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/pull/60) (#20), reading mode #25, spacing #28, progress #31 |

## 1. Acceptance criteria this spec answers

From #29:

- Provide mouse and keyboard movement, and clearly document the keyboard operation.
- Keep page links and controls operable, and restore the original page on disable.
- **AC-E5.2:** the reading ruler can be moved with the keyboard alone (arrow keys), not only with the mouse.

From the Definition of Done: keyboard and screen-reader behaviour checked, with reset and reading position preserved.

The ruler is mainly for Yaw (P2): *"the lines blur together."* His persona lists "a reading ruler or line highlight" as something that would help. Abena (P1) and Mariam (P4) may use it too. The wireframe puts it among the three quick switches in the first view, labelled **Reading ruler**: "Highlight the line you are reading" (#12, open decision O4).

## 2. What the ruler is

The ruler is **a highlight band drawn over the text the reader is on**. It is a visual guide only:

- It never changes, wraps, moves or restyles the page's text. It is a separate layer drawn on top of the page.
- It never takes clicks. Links, buttons and form fields under the band work as they would without it (`pointer-events: none`).
- It never changes content, submits forms or touches quiz answers.
- It stores nothing except its own on/off setting, saved through the core.
- Turning it off removes every trace: the band, its listeners and its observers.

## 3. What the band follows (open decision D1)

The band can follow one of two units. Both use the same list of reading blocks, so the ruler, chunking (#30) and reading position (#19) all agree on what a paragraph is.

**Reading blocks:** the elements returned by Core's `blocksIn(contentRoot())` (PR #62): `h1`–`h6`, `p`, `li`, `blockquote`, `pre`, `table` and `figure`, inside the current reading only. Course menus, side panels and the plugin's own toolbar are left out. Blocks with no layout box (hidden, or in a chunk that is not shown) are skipped.

| Option | The band covers | Up / Down moves | For | Against |
|---|---|---|---|---|
| **A. Line** (proposed) | One visual line of text | One line, continuing into the next block | Matches the wireframe label "Highlight the line you are reading" and Yaw's "lines blur together". It is what readers expect a ruler to do. | Harder to build: line positions must be measured from the browser's layout and recalculated when the layout changes. |
| **B. Paragraph** | One whole block (paragraph, heading or list item) | One block | Simple, robust, and lines up exactly with chunking and position keeping. The current wireframe mock highlights a paragraph this way. | Less help inside long, dense paragraphs, which is where Yaw struggles most. |

**Proposal: option A, with option B as a fallback.**

- Inside a block, the ruler measures the lines from the text's own layout (`Range.getClientRects()` on the block's text). It never wraps text in extra elements.
- A block whose lines can't be measured sensibly is highlighted as a whole, as in option B. Examples: a table, a figure, an image or a `pre` that scrolls sideways.
- Because both options use the same blocks, a switch from A to B later changes only how the band is measured, not the rest of this spec.

## 4. Behaviour

### 4.1 Turning it on and off

| User action | Result |
|---|---|
| Turn **Reading ruler** on in the toolbar | The band appears on the first line that is fully visible near the top of the window. The page does not scroll. Polite announcement: "Reading ruler on. Use the up and down arrow keys to move it." |
| Turn it off | The band and all its listeners are removed. The page does not scroll. Announcement: "Reading ruler off." |
| Reset this feature, or Reset all (Core #18) | Same as turning it off, because its only setting goes back to off. |
| Reload or restart the browser while it is on | The ruler comes back on and starts again on the first line at the top of the window. Its position is not saved. |

### 4.2 Mouse

- When the pointer moves over the reading text, the band moves to the line under the pointer.
- Over anything outside the reading (menus, the toolbar, empty margins), the band stays where it was.
- Clicks always reach the page (section 2).
- Scrolling with the wheel, trackpad or scroll bar does not move the band off its line. The band is attached to the text, so it scrolls with it.

### 4.3 Keyboard (AC-E5.2)

| Key | Action |
|---|---|
| Down arrow | Move the band to the next line (option A) or block (option B). |
| Up arrow | Move the band to the previous line or block. |

When the ruler handles an arrow key:

- It stops the browser's own arrow-key scrolling for that key press.
- It scrolls the page only as much as it needs to keep the band in view, with a small margin.
- If the band has scrolled out of view (for example after the reader used the scroll bar), the next arrow press starts from the first line now visible, rather than jumping back.
- At the first or last line of the reading it stays put and announces "Start of reading" or "End of reading" once.

**When the ruler does not take the arrow keys** (open decision D2), so the page keeps working as it normally does:

- The ruler is off.
- The focus is in a text field, `textarea`, `select`, `contenteditable` region, or anything with `role="textbox"`.
- The focus is inside the plugin's toolbar (sliders there use the arrow keys).
- The focus is on a control that uses arrow keys itself: radio buttons, `input type="range"`, video and audio players, `role` `listbox`, `menu`, `menubar`, `tablist`, `tree`, `grid`, `slider`, `spinbutton`, `radiogroup` or `application`.
- Any modifier key is held (Ctrl, Alt, Shift or Meta), so browser and screen-reader shortcuts keep working.
- Left and Right are never used.

The ruler adds **no single-character shortcuts** and no new key for turning itself on (#12, section 7). Escape is not used, because Escape belongs to the toolbar.

**Screen readers:** in NVDA's browse mode, NVDA uses the arrow keys itself and the page never receives them. The ruler is a visual aid, so this is expected. The band is hidden from assistive technology (`aria-hidden="true"`) and is never focusable. The ruler must not change NVDA's reading cursor or announce every line. Sighted screen-reader users who want both can switch NVDA to focus mode. Section 8 checks this.

### 4.4 When the layout changes

The band must stay on the same text when the page layout changes:

| Change | Result |
|---|---|
| Spacing or line width (#28), text size (Company A), window resize, browser zoom | The lines are measured again. The band stays on the same block and on the line nearest to where it was in that block. |
| Reading mode opens or closes (#25, `view:changed`) | The band moves to the matching block in the new view, using the `data-iic-anchor` number from Core's position service. If there is no match, it goes back to the first visible line. |
| Chunking (#30) shows a different section | Hidden blocks are skipped, so the band goes to the first line of the section now shown. |
| Content added by the page later (an LMS loading a comment, say) | The block list is refreshed. The band stays where it was if its block still exists. |

The ruler never scrolls the page in these cases. Keeping the reader's place is Core's job (`position.preserve`, #19). The ruler only follows the text.

### 4.5 When the ruler can't run on this page

- If there is no reading text (`contentRoot()` returns nothing, or there are no blocks), the toolbar shows a notice: "The reading ruler couldn't find text to follow on this page." The setting stays on, so the ruler works on the next page that has text. This uses the core's notice service, not a new message type.
- If the module fails, the registry's usual failure isolation applies (AC-E3.2): the ruler stops and the other features keep running.

## 5. Appearance

- **Band:** a light tint behind the current line, with a solid 2 px line above and below it. The band must not rely on colour alone, which is why it has the lines. The band never covers text with an opaque colour, so text inside the band still has the page's own contrast.
- **Contrast:** the lines above and below the band have at least 3:1 contrast against the page background (WCAG 1.4.11). If Company A's contrast mode is on, the ruler reads `--iic-fg` and `--iic-bg` to choose its colours. It may read these tokens, but it may not set them.
- **Size:** the band is the height of the line plus a small margin, so descenders and accents are not clipped. It is as wide as the block of text, not the whole window.
- **Motion:** the band jumps between lines without animation. That keeps it predictable and avoids conflict with Stop motion (#26) or `prefers-reduced-motion`.
- **Styles** go through `ctx.style.addRules`, which keeps them inside `@layer iic` so they are removed on teardown. The band element sits in one host element whose id starts with `iic-`, so Core's `blocksIn` never counts it as a paragraph.

Settings for band colour or for dimming the rest of the page are out of scope for the Must version (D3).

## 6. Module interface (proposed)

Written against the proposed contract in `packages/core/src/contract.ts` and the additions in PR #62.

| | |
|---|---|
| id | `b.reading-ruler` |
| owner | `'B'` |
| group | `'reading'` |
| title | "Reading ruler" (says what it does, never who it is for) |
| settings | `{ key: 'enabled', type: 'boolean', default: false }` |
| controls | `{ kind: 'toggle', setting: 'enabled', label: 'Reading ruler', description: 'Highlight the line you are reading' }` |
| package | `modules/b-cognitive` (`@iic/b-cognitive`), next to reading mode (PR #59), following Core's `modules/README.md` (PR #62) |

Lifecycle:

- `init(ctx)` stores the context. It adds nothing to the page.
- `apply({ enabled })` is **idempotent**. With `enabled: true` it adds the band and its listeners once: `pointermove` and `keydown` on the document, `resize`, a `ResizeObserver` on the reading text, a `MutationObserver` for added content, and `bus.on('view:changed')`. Applying `true` again changes nothing. With `enabled: false` it removes everything.
- `teardown()` removes the band, every listener and observer, and every rule set the ruler added. The page is left as it was before the ruler was turned on, with no scroll change.

Uses from Core:

- `ctx.detect.contentRoot()` and `blocksIn()` (PR #62) to find the reading blocks.
- `ctx.bus.on('view:changed')` (PR #62) to follow reading mode.
- `ctx.style.addRules` and `removeRules` for styles.
- `ctx.announce` for the announcements in section 4.
- `ctx.notify` for the "couldn't find text" notice.

## 7. What UI/UX needs from Core and Feature Implementation

These are **requests**, not decisions. Anything that changes the shared contract goes through the agreed review (#10). Until then, implementation uses a labelled mock.

| # | Request | To | Why |
|---|---|---|---|
| R1 | Agree that the ruler follows lines inside the same reading blocks as chunking (`blocksIn`), and that hidden blocks are skipped. Confirm whether chunking hides sections with `display: none` / `hidden`, or another way. | Feature Implementation (#30) | kaanyen asked for this agreement on #29. If chunking hides sections without removing their layout box, the ruler can't tell which blocks are shown, and would need an event such as `chunk:changed`. |
| R2 | Promote PR #62 (`contentRoot()`, `view:changed`, `blocksIn`, the `modules/*` workspace entry) to `main` and sync it into `team/ui-ux`. | Core | The ruler needs these to work inside reading mode and to share blocks with chunking. Building it on today's `team/ui-ux` would duplicate Core's setup. |
| R3 | Confirm that a module may add one page element of its own (the band host), tracked and removed on teardown. The style service only handles CSS. | Core (#22) | AGENTS.md allows injected nodes that are tracked and removed. This asks Core to confirm that is fine for a module, and whether Core wants to own a shared "overlay layer" instead. |
| R4 | Expose the ruler's on/off setting to presets by its key `b.reading-ruler.enabled`. | UI/UX (#20) | The presets spec leaves the ruler out of Easier reading on purpose. Publishing the key keeps that choice open. |

## 8. Keyboard help text (user documentation)

The issue asks for the keyboard operation to be clearly documented. Proposed text for the toolbar's help and options page:

> **Reading ruler**
> Highlights the line you are reading, so the lines around it are easier to keep apart.
>
> - Turn it on with **Reading ruler** in the Reading tools.
> - Move it with your mouse, or with the **Up** and **Down arrow keys**.
> - The arrow keys move the ruler only when you aren't typing or using a control on the page. In a text box, menu or video player, the arrow keys work as usual.
> - Using a screen reader? In browse mode your screen reader keeps the arrow keys. The ruler is a visual aid only.
> - Turn it off with the same switch. The page goes back to how it was.

## 9. Test plan (for when this is implemented)

None of these have been run, because there is no code yet.

| Layer | Checks |
|---|---|
| Unit (Vitest, jsdom) | `apply(true)` twice leaves one band and one set of listeners. `apply(false)` and `teardown()` leave no band, listener, observer or rule set. Arrow keys are ignored when the focus is in each excluded control (section 4.3) or a modifier is held. The first and last lines stop and announce. Hidden blocks are skipped. No text found shows the notice. Line measurement is faked, because jsdom has no layout. |
| Extension (Playwright, Chromium, temporary profile) | Turn on from the toolbar, then Down moves the band to the next line and Up moves it back, with the band's position checked against the text's real line boxes. A link under the band can still be clicked. Typing in the demo page's notes field with the ruler on types normally. The band stays on its text after a spacing change and a window resize. Turning it off leaves no `[id^="iic-ruler"]` element and no added styles. The setting survives a browser restart (AC-E2.1). |
| Manual | Keyboard only: open the toolbar, turn the ruler on, close the toolbar, read with Up and Down, turn it off. NVDA browse mode: reading is not affected, and nothing extra is announced on each line. 200% zoom and a narrow window. Band contrast checked on the demo page with and without Company A's contrast mode. |

## 10. Open decisions

| # | Question | Proposal | Decided by |
|---|---|---|---|
| D1 | Does the band follow a line or a whole paragraph? | Line, falling back to the whole block where lines can't be measured (section 3). | UI/UX with Feature Implementation (#30) |
| D2 | Do plain Up and Down move the ruler, or only with a modifier such as Alt+Shift? | Plain arrows, outside text fields and arrow-key controls (4.3). AC-E5.2 asks for arrow keys, and a modifier would be harder to discover. Alt+Left and Alt+Right are browser back and forward, so modifiers are risky. Check in #44. | UI/UX, then check in #41/#44 |
| D3 | Band style: tint with lines, underline only, or dim the rest of the page? | Tint with lines above and below (section 5). Dimming is out of scope for the Must version. | UI/UX, then check in #11/#44 |
| D4 | Does the ruler save its position for the next visit? | No. It starts at the top of the window each time (4.1). | UI/UX |
| D5 | Where does the band start when turned on? | The first fully visible line near the top of the window. | UI/UX |

## 11. Differences from the #12 wireframe

- The [wireframe mock](toolbar-wireframe.html) highlights the second paragraph of the article when the ruler is on, while its label says "Highlight the line you are reading". This spec proposes a line (D1). Whichever the team chooses, the other document is updated to match.

## 12. Not covered here

- Code. The ruler can be prototyped against the walking skeleton on `main`, labelled as a mock. Finishing it needs #14, #22 and request R2.
- Ruler settings beyond on/off (colour, height, dimming).
- Reading position for the progress bar (#31). The ruler does not report where the reader is.
