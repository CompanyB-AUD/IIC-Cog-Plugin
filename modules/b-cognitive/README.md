# @iic/b-cognitive — Company B cognitive-accessibility module

Status: **#25 reading mode**, **#30 reading sections**, **#27 focus aids**, **#31 reading progress** and **#32 instructions as steps** are integrated with the shared Core contract.

Written against the PROPOSED module contract (ADR 0001, PR #57). Company A has not agreed it yet.

## Reading mode (`b.reading-mode`)

Turning it on shows the page's main text as one clean column and hides the rest. Turning it off removes everything we added and returns the reader to the same paragraph.

Pipeline (`src/reading-mode/`):

1. `anchors.ts`: number the original page's blocks (headings, paragraphs, list items…) in document order.
2. `extract.ts`: deep-clone the page, stamp the same numbers on the CLONE (unwrapping accordion buttons inside headings), run Mozilla Readability on the clone, tidy headings on an inert copy (`headings.ts`: restore levels, exactly one h1), then sanitise with DOMPurify **last**. The live page is never modified, and nothing edits the markup after the sanitiser.
3. `reading-view.ts`: build an `<article data-iic-reading-view>` and measure/scroll reading position. Fixed/sticky bars and menu landmarks are ignored when finding the reader's place (`page-chrome.ts`).
4. `reading-mode.ts`: the module (states: off / fallback / reading), position keeping, keyboard focus kept and restored, announcements. `document` is looked up when the module runs, so importing the package needs no DOM.
5. `styles.ts`: CSS for the view and for the fallback.

If no main text is found (or under 100 characters), the module says so in plain language and hides page-level menus and side panels instead (AC-E4.4). The fallback never hides a `<header>` that holds a heading.

## Reading sections (`b.chunking`)

Turning it on splits the active readable content into labelled sections and shows one section at a time. The toolbar's Previous section and Next section actions move without wrapping and announce the new section. Heading structure is preferred; readings without useful headings fall back to groups of top-level blocks.

The feature uses Core's `blocksIn()` numbering and follows `view:changed`, so it moves from the original page into Reading Mode and removes its markers from the old view. Per-run marker tokens keep attributes copied by Reading Mode inert. Turning the feature off or tearing the extension down removes every marker it owns and its Core-managed rule set.

## Reading progress (`b.progress`)

Turning it on adds a compact strip under the toolbar header: the current section, a progress bar and an estimated time left. A reading-speed slider (100–400 words per minute, default 200) changes the estimate. The strip is labelled with the section's heading and says "about N min left"; it reports position in the text, never comprehension.

The module reuses `planChunks()` (#30) so there is one word count across chunking and progress. When sections are active it follows `chunk:changed`; otherwise it follows window scrolling. Time left is `(total words − words before the current section) ÷ chosen speed`, so the section being read is still counted. It follows `view:changed` into Reading Mode and emits `progress:changed` for the Core toolbar. It is off by default, adds nothing to the host page itself, and teardown removes its listeners and emits a null snapshot.

## Instructions as steps (`b.steps`, #32)

Turns explicit numbered instructions (an `<ol>`, `1. 2. 3.` text, or "First … Then … Finally …") into a checklist of real checkboxes, with a **Show original** button. When the wording is unclear it changes nothing. Ticks are kept in memory only. Details and limits: `src/steps/README.md`.

## Pinned libraries

`@mozilla/readability` 0.6.0 (Apache-2.0) and `dompurify` 3.5.0 (MPL-2.0 OR Apache-2.0).

## Evidence so far

242 tests pass across the integrated branch. Coverage includes Reading Mode's anchors, sanitiser/XSS, restoration and failure cleanup; section planning, navigation and teardown; progress word/time calculations, speed changes, section updates, the 2,000-word reading and cleanup; and focus-mode keyboard guards, dynamic content, view changes and cleanup. The built extension is exercised by Playwright on `demo-site/index.html` and `demo-site/long-reading.html`.

## NOT verified

- Real-browser layout and scrolling. jsdom has no layout, so position keeping and scroll progress are tested with faked rectangles only.
- Keyboard and NVDA checks, and performance budgets (the runs recorded here used Node 24.20.0). The built-extension enable/disable and viewport-position flows have Playwright coverage.
- The 100-character minimum is a guess; revisit with real pages.
- Only the demo pages have synthetic content. Pages with iframes, shadow DOM or content that loads late are untested.
- Reading sections deliberately navigate to a new location; the registry preserves position when enabling or disabling them.
- The ±20% reading-time target (AC-E5.4) has **not** been checked with three testers. Only the arithmetic is unit-tested. A tester protocol and the recording template are in [`docs/testing/31-reading-progress.md`](../../docs/testing/31-reading-progress.md).
- The progress strip has not been checked with NVDA or another screen reader; its controls are native and its bar carries an accessible value text.
- Scroll progress assumes the window scrolls the reading (not a page with its own inner scroll box) and counts every reading block, including headings and notices.

## Shared-contract follow-up

- Company A still needs to agree the proposed apiVersion 1 contract.
- Real-browser combinations with Company A modules still need end-to-end testing.
- Confirm the `iic-` id prefix for plugin UI.

## Reading ruler (`b.reading-ruler`, #29)

Built to `docs/design/reading-ruler.md`, using its proposals for D1–D5. It highlights the line being read: a light tint with a 2 px line above and below, drawn over the page. It never changes the text, never takes clicks and is hidden from screen readers.

- **Turn it on** with **Reading ruler**, a quick switch in Reading tools.
- **Move it** with the mouse, or with the **Up** and **Down arrow keys**.
- **The arrow keys stay with the page** when you are typing, or using a control that needs arrows (menus, sliders, video, radio buttons). They also stay with the toolbar while it has focus, and with any shortcut that uses Ctrl, Alt, Shift or Meta. Click into the reading to use the ruler again.
- **Screen readers in browse mode keep the arrow keys.** The ruler is a visual aid only.
- **Tables, figures and preformatted text** are highlighted as a whole block.
- **It follows** reading mode, spacing changes, window resizing and sections. Its position is never saved.
- **Turning it off removes everything**: the band, its styles, listeners and observers.
