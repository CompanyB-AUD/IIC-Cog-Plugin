# Test record: Hide distractions and Spotlight (#27)

Status: **work in progress, not accepted.** This file records what was actually run. Do not read
it as acceptance of #27: keyboard, screen-reader and user checks are still to do (see the end).

| | |
|---|---|
| Issue | #27 (Should, Sprint 3) |
| Branch | `feat/27-hide-distractions-spotlight`, from `origin/team/feature-implementation` (commit `f79e53a`) |
| Code | `modules/b-cognitive/src/focus/` |
| Contract | proposed `apiVersion: 1` (ADR 0001, Company A not yet agreed) |
| Integration | Real registry, preferences and style service from `packages/core`. **Mocked or placeholder:** `position.preserve` (core placeholder, #19), `detect.mainContent` (core's simple query). |

## Automated checks run

Run in a scratch copy of this branch with `modules/*` added to `pnpm-workspace.yaml` and to the
Vitest `include` (those two edits are Core's ask and are **not** part of this branch). Node 22.23.5
(the project targets Node 24: not run on 24). Vitest, jsdom, TypeScript strict.

| Check | Result |
|---|---|
| `vitest run` (whole workspace) | 6 files, **92 tests passed** (19 core, 73 for this feature) |
| `tsc -p modules/b-cognitive/tsconfig.json` | No errors |

The 73 feature tests, by file:

| File | Tests | Covers |
|---|---|---|
| `focus-blocks.test.ts` | 8 | which blocks the spotlight can land on (innermost only, no empty, hidden, plugin UI or form fields) |
| `focus-navigation.test.ts` | 29 | stepping, first-visible search, typing guard, which keys count and which are ignored |
| `focus-modes.test.ts` | 35 | descriptors, both toggles through the real registry, key handling, scroll following, reduced motion, dynamic content, listener cleanup, page restored exactly, reading position, failure on pages with no text |
| `focus-no-dom-import.test.ts` | 1 | the package can be imported without a DOM (service worker, options page) |

Tests were written before the code. Three deliberate breaks were made to the code to check the tests can fail:

| Break | Caught by |
|---|---|
| typing guard removed | 2 tests (module and navigation) |
| keydown listener not removed on stop | the "removes every listener" test (a first version of the tests did **not** catch this; the test was added) |
| scroll listener not removed on stop | the same test |

## Real-browser check of the CSS (Chrome 156.0.8078.100, built-in browser, 1 Dec 2026)

The module's exact CSS strings were injected inside `@layer iic` into a blank page with an unlayered
"LMS" stylesheet that sets `opacity: 1 !important`. Computed opacity was read.

| Observation | Result |
|---|---|
| `:has()` and `:is(body > header)` are accepted by the browser | yes |
| Layered `!important` beats the page's unlayered `!important` | yes |
| Hide distractions: top banner, `nav`, `aside`, page `footer` | 0.35 |
| Hide distractions: header and footer **inside** the article, plugin UI | 1 (untouched) |
| Spotlight: headings, paragraphs, list items (innermost) | 0.55 after the 120 ms transition |
| Spotlight: the current block, the parent `<li>` of an inner paragraph, the form field, plugin UI | 1 |
| Moving `data-iic-spotlight-current` moves the full-strength block | yes |
| Contrast of black text on white at 0.55 | 4.74:1 |

This checked the CSS only. It did **not** run the module, the extension, real scrolling or real key presses.

## Not tested yet (do not claim these)

- The module loaded in the built extension (needs Core's module registration and workspace change).
- Alt+Shift+Arrow with real key presses in Chrome, including scroll-into-view and scroll following.
- NVDA (or any screen reader): that "Part n of N" is announced once and in a useful way.
- Keyboard-only journey through the toolbar toggles and the spotlight keys; visible focus.
- Reading position when toggling on a real long page. Dimming does not reflow, so none is expected to
  move, but the core's real `position.preserve` (#19) is not on this branch.
- Combination with reading mode (#25): spotlight inside the reading view needs `contentRoot()` (#62).
- Combination with Company A's contrast and text-size features (#24).
- Dynamic pages, iframes, shadow DOM, non-English pages, the 5,000-word performance page.
- Node 24; ESLint and Prettier (not set up yet, #40); Playwright end-to-end.
- Any user evaluation. Whether the dimming strengths suit readers is an assumption, not a finding.
