# Test record: Instructions as steps (#32)

Status: **work in progress, not accepted.** This file records what was actually run. Do not read it as
acceptance of #32: keyboard, screen-reader and demo-page checks are still to do (see the end).

| | |
|---|---|
| Issue | #32 (Should, Sprint 3; milestone date 3 Dec 2026 has passed) |
| Branch | `feat/32-instructions-as-steps`, from `origin/team/feature-implementation` (commit `b958aee`) |
| Code | `modules/b-cognitive/src/steps/` |
| Contract | proposed `apiVersion: 1` (ADR 0001, Company A not yet agreed) |
| Integration | Real registry, preferences and style service from `packages/core`; real `view:changed` events. **Not real:** reading mode's actual copy (a stand-in copy with a stale checklist is used), `position.preserve` layout (jsdom has no layout). |

## Blocked-by note

#32 is blocked by #23 (shared demo site), which has no assignee and no instruction samples yet. The
three samples used here are **ours** (`modules/b-cognitive/test/fixtures/instruction-samples.ts`),
labelled as such, with the expected steps written by hand before the code. **A pass here is not
a pass of AC-E5.5 on the real demo page.** They can move into #23 as they are.

## Automated checks run

Run in a scratch copy of this branch (Node 22; the project targets Node 24: not run on 24).
Vitest, jsdom, TypeScript strict.

| Check | Result |
|---|---|
| `vitest run` (whole workspace) | 20 files, **274 tests passed** (208 before this change, 66 new) |
| `tsc -p modules/b-cognitive/tsconfig.json` and `extension` | No errors |

The 65 new tests, by file:

| File | Tests | Covers |
|---|---|---|
| `steps-detect.test.ts` | 35 | sentence splitting; each pattern; every "keep the original" case; the two hand-written samples; nothing invented or lost |
| `steps-mode.test.ts` | 30 | descriptor; AC-E5.5 on all three samples; other shapes; accessibility; Show original; ticks in memory only; unclear text and forms untouched; off, reset and teardown restore the page exactly |
| `steps-no-dom-import.test.ts` | 1 | the package can be imported without a DOM |

Tests were written before the code (first run: all failed to load). Sixteen deliberate breaks were then made to
the code to check the tests can fail. Five were **not** caught the first time; tests were added and all 16 are now caught.

| Break | Caught by |
|---|---|
| numbers need not count 1, 2, 3 | detector tests |
| "Finally" no longer required | detector and sample tests |
| mid-sentence step guard removed | added test |
| text-before-"1." guard removed | added test |
| ticks not restored after reading mode | ticks test |
| wrapper left on the page after off | restore tests |
| forms no longer skipped | form test |
| wrapper id without `iic-` prefix | accessibility and position tests |
| ticks not cleared when switched off | ticks test |
| Show original keeps hiding the original | Show original test |
| stale checklist in a copy not removed | view:changed test |
| ticks written to sessionStorage | storage test |
| hidden attribute left on the author's text | restore tests |
| list `start` / `reversed` ignored | added test |
| step text inserted as markup | added test |
| apply() rebuilds every time | added test |

## Found while testing (not fixed here)

With **Split into sections** (`b.chunking`) on, a checklist stays visible even when its section is hidden.
Checked with a throwaway test: the author's paragraph gets Sections' hidden attribute, the checklist does not.
Follow-up for #30's module, or a decision for the team.

## Real-browser check (Chrome, 8 Dec 2026, Ann's own Chrome via the Claude in Chrome extension)

The module's own code (bundled with a minimal stand-in for Core's context: same `@layer iic` wrapping, **not** Core's
real registry or toolbar) was run on a test page that held the three samples, a quiz form with a list, and plain prose.
The page was example.com with its content replaced, so it is **not** the demo site and **not** the built extension.

| Observation | Result |
|---|---|
| Steps found | 12 steps in 3 sets, exact author wording. The list inside the quiz form and the plain prose were left alone. |
| Look | Bordered box, button above, numbered list of native checkboxes. First look was dark because the host page asked for a dark colour scheme; with a light scheme the checkboxes and focus ring are clear. |
| Tab order (real key presses) | links, then the Show original button, then each checkbox in order |
| Space on a focused checkbox | ticks it; the focus ring is visible |
| Shift+Tab then Enter on the button | the author's list reappears, the checklist hides, focus stays on the button (now "Show checklist"), announcement logged |
| Browser accessibility tree | `group "Steps"`, `button`, and each `checkbox` named with the step text |
| **Found:** all three groups were named just "Steps" | **Fixed** (now "Steps, set 2 of 3"; test added; a deliberate break of the fix is caught) |

This is **not** a screen-reader test. The accessibility tree is what Chrome exposes to assistive technology; it is
not what NVDA says.

## NVDA check (8 Dec 2026, Ann's laptop, Windows, Chrome, NVDA with Speech Viewer)

Ann pressed the keys herself and pasted the Speech Viewer text (unrelated speech from other apps was left out of this
record). The page was a stand-in test page, `nvda-check-32.html`, opened from disk in Chrome. It contains the **current**
steps module with a minimal stand-in for Core's module context. It is **not** the built extension and not the real
toolbar toggle. NVDA and Chrome version numbers were not recorded.

An earlier run the same day used an older bundle (every group was just "Steps") and showed none of the announcements.
That run is superseded by this one.

| What | Heard in NVDA | Result |
|---|---|---|
| Turning the feature on | "12 steps found in 3 sets of instructions." | OK |
| Group names | "Steps, set 1 of 3", "Steps, set 2 of 3", "Steps, set 3 of 3", each followed by "grouping" and "Show original button" | OK (the group-name fix works with NVDA) |
| List and checkboxes | "list with 4 items", then each step text as a checkbox name, "check box not checked" | OK |
| Ticking with Space | "checked" | OK (ticking one box) |
| Show original / Show checklist | "Showing the original instructions." then "Showing the checklist." | OK |
| Turning off | Original list read again ("list with 4 items", "tutorial link") | OK |

**Not confirmed by this run:**
- Focus staying on the Show original button after Enter (not visible in the text).
- Unticking a box (only ticking was heard).
- The real toolbar toggle, the built extension, real reading mode (#25), and any screen reader other than NVDA.

## Not tested yet (do not claim these)

- The three **real** demo instruction samples (do not exist yet, #23). AC-E5.5 is therefore not demonstrated.
- The built extension in Chrome: the toggle in the real toolbar (Core's real registry and UI/UX's toolbar were not in the browser check above).
- NVDA: done on a stand-in page (see the NVDA section). Still not confirmed: focus after Show original, unticking, the built extension's real toolbar toggle. No other screen reader tried.
- Real reading mode (#25) copy in the browser, and reading position when toggling on a long page.
- Combination with Sections (known problem above), Focus spotlight, Company A modules (#24).
- Dynamic pages, iframes, shadow DOM, non-English pages.
- Node 24; ESLint and Prettier (#40); Playwright end-to-end.
- Any user evaluation. Whether the checklist helps readers is an assumption, not a finding.
