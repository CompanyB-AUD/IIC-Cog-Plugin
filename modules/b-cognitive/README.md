# @iic/b-cognitive — Company B cognitive-accessibility module

Status: **#25 reading mode**, **#30 reading sections**, and **#27 focus aids** are integrated with the shared Core contract. **#32 instructions as steps** is implemented on its branch and awaiting review (see `src/steps/README.md`); it is not accepted until the checks in `docs/testing/32-instructions-as-steps.md` are done.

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

## Instructions as steps (`b.steps`, #32)

Turns explicit numbered instructions (an `<ol>`, `1. 2. 3.` text, or "First … Then … Finally …") into a checklist of real checkboxes, with a **Show original** button. When the wording is unclear it changes nothing. Ticks are kept in memory only. Details and limits: `src/steps/README.md`.

## Pinned libraries

`@mozilla/readability` 0.6.0 (Apache-2.0) and `dompurify` 3.5.0 (MPL-2.0 OR Apache-2.0).

## Evidence so far

208 tests pass across the integrated branch. Coverage includes Reading Mode's anchors, sanitiser/XSS, restoration and failure cleanup; section planning, navigation and teardown; and focus-mode keyboard guards, dynamic content, view changes and cleanup.

## NOT verified

- Real-browser layout and scrolling. jsdom has no layout, so position keeping is tested with faked rectangles only.
- Keyboard and NVDA checks, performance, and Node 24 (tested on Node 22). The built-extension enable/disable and viewport-position flows have Playwright coverage.
- The 100-character minimum is a guess; revisit with real pages.
- Only the one demo page has a checklist. Pages with iframes, shadow DOM or content that loads late are untested.
- Reading sections deliberately navigate to a new location; the registry preserves position when enabling or disabling them.

## Shared-contract follow-up

- Company A still needs to agree the proposed apiVersion 1 contract.
- Real-browser combinations with Company A modules still need end-to-end testing.
- Confirm the `iic-` id prefix for plugin UI.
