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
| `vitest run` (whole workspace) | 20 files, **273 tests passed** (208 before this change, 65 new) |
| `tsc -p modules/b-cognitive/tsconfig.json` and `extension` | No errors |

The 65 new tests, by file:

| File | Tests | Covers |
|---|---|---|
| `steps-detect.test.ts` | 35 | sentence splitting; each pattern; every "keep the original" case; the two hand-written samples; nothing invented or lost |
| `steps-mode.test.ts` | 29 | descriptor; AC-E5.5 on all three samples; other shapes; accessibility; Show original; ticks in memory only; unclear text and forms untouched; off, reset and teardown restore the page exactly |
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

## Not tested yet (do not claim these)

- The three **real** demo instruction samples (do not exist yet, #23). AC-E5.5 is therefore not demonstrated.
- The built extension in Chrome: toggle in the real toolbar, checklist look and layout, Tab order, visible focus.
- NVDA (or any screen reader): the group label, checkbox labels, the announcements.
- Real reading mode (#25) copy in the browser, and reading position when toggling on a long page.
- Combination with Sections (known problem above), Focus spotlight, Company A modules (#24).
- Dynamic pages, iframes, shadow DOM, non-English pages.
- Node 24; ESLint and Prettier (#40); Playwright end-to-end.
- Any user evaluation. Whether the checklist helps readers is an assumption, not a finding.
