# Test record: reading progress and adjustable time estimates (#31)

Status: **work in progress, not accepted.** This file records what was actually run. It is not
acceptance of #31: the three-tester ±20 % check, screen-reader and keyboard checks, and Sprint
Review demonstration are still to do (section 7). Do not treat the automated checks below as
evidence of reading-time accuracy for real people.

| | |
|---|---|
| Issue | [#31](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/issues/31) (Must, Sprint 3) |
| Branch | `feat/31-reading-progress`, based on `origin/team/ui-ux` |
| Code | `modules/b-cognitive/src/progress/` (calculation and module), `packages/core/src/ui/toolbar.tsx` + `toolbar.css.ts` (strip), `extension/src/content.ts` (wiring) |
| Contract | proposed `apiVersion: 1` (ADR 0001; Company A not yet agreed). Adds `ChunkProgress`, `ProgressSnapshot`, `'chunk:changed'` and `'progress:changed'` to `packages/core/src/contract.ts` |
| Integration | Real registry, preferences, style service, chunking (#30) and toolbar. No mocks in the progress path. |
| Evaluation | **Not run.** Protocol and blank record in section 6. |

## 1. What was built

- A `b.progress` module with two settings: `showProgress` (boolean, default off) and `wpm`
  (number, 100–400, step 25, default 200).
- A compact strip under the toolbar header showing the current section label, a native
  `<progress>` bar, the estimated time left, and Previous/Next when sections are active.
- One word count: the module calls `planChunks(blocksIn(contentRoot()))` from #30 rather than
  counting words again.
- Progress follows `chunk:changed` while sections are active, window scrolling otherwise, and
  `view:changed` into Reading Mode. If no readable text is found, no strip is shown.
- Labels are deliberately approximate: “about N min left”, “Done”. No claim about comprehension
  or an individual's ability.
- No preference-schema bump is needed: the module is added to the descriptor map, and
  `migrate()` fills its defaults into existing `iic.prefs` saves. Reset sets the module back to
  off / 200 wpm.

## 2. Automated checks run

Environment: Windows 10, Node **24.20.0**, pnpm 10.28.0 (via corepack), Chrome/Chromium bundled with
Playwright 1.63.0. Commands were run with the uncommitted changes in this branch present.

| Check | Command | Result |
|---|---|---|
| Typecheck (strict) | `pnpm typecheck` | **Pass** — `packages/core`, `modules/b-cognitive`, `extension` |
| Unit/component tests | `pnpm test` | **Pass** — 20 files, **242 tests** (includes 25 new progress tests) |
| Production build | `pnpm build` | **Pass** — content script 128.69 kB / **45.02 kB gzip** (budget 150 kB gzip) |
| Progress browser journey | `pnpm exec playwright test tests/e2e/progress.spec.ts` | **Pass** — 1 test, ~2 s |
| Full browser suite | `pnpm exec playwright test` | **Pass** — 7 tests, 16.0 s (Chrome/Chromium against the built extension) |

New automated coverage:

| File | Covers |
|---|---|
| `modules/b-cognitive/test/progress-estimate.test.ts` | speed clamping, minute rounding, “Done” wording, section/scroll snapshots, invalid input, ±20 % arithmetic across 100–400 wpm |
| `modules/b-cognitive/test/progress-mode.test.ts` | off by default, 2,000+ word reading with 9 labelled sections, Next/Previous updates, speed re-estimate, Reading Mode view change, teardown and page restoration |
| `packages/core/test/toolbar.test.ts` | strip text/bar value/aria value text, Next/Previous actions, disabled ends, no strip when off |
| `tests/e2e/progress.spec.ts` | built extension on `demo-site/long-reading.html`: bar moves on Next and returns on Previous, speed slider changes the estimate, settings and speed survive a reload, toggles remove the strip |

Test-only maintenance: three older browser specs (`tests/e2e/chunking.spec.ts` and two in
`core-flow.spec.ts`) needed updates after the #66 toolbar regrouped controls behind “More
settings”: they now expand the disclosure and use the current “Reset” confirmation label. No
application behaviour was changed for them.

## 3. AC-E5.3 evidence (2,000+ words, labelled sections, bar moves)

- `demo-site/long-reading.html` is a synthetic **2,034-word** reading: 8 `h2` sections plus an
  introduction. It was added because the existing demo page is about 800 words.
- Unit test `updates the progress bar as chunk navigation moves through a 2,000+ word reading`
  asserts 9 sections, every snapshot has a non-empty section label, percentages never go backwards,
  and the last section shows the bar at 100 % with time still left for that section.
- Playwright test on the built extension asserts `Section 1 of 9` is shown, Next changes it to
  `Section 2 of 9: …` and raises the bar value, and Previous returns to the same value.
- Section labels come from #30's heading-based plan; a generated label is used only when a heading
  has no text.

## 4. AC-E5.4 evidence (estimate within ±20 % at the chosen speed)

Only the **arithmetic** has been checked, not human reading time. The estimate is

```
wordsRemaining = totalWords - wordsBeforeCurrentSection   (the current section is still to read)
minutesLeft    = round(wordsRemaining / chosenWpm)        (at least 1 while words remain)
```

For a 2,000-word reading at every supported speed (100–400 wpm in steps of 25), the unit test
compares `minutesLeft` with `totalWords / wpm`; the largest error is under 20 % (integer-minute
rounding keeps it much lower). This proves the formula matches the chosen speed. It does **not**
prove that a person's actual pace matches the speed they chose.

## 5. Keyboard, focus, reset and reading position

| Check | Result |
|---|---|
| Controls are native | `button` toggles, `input type="range"` speed, native `<progress>`; no custom widgets |
| Keyboard operation | Covered by the built-extension journey (focus + `End` changes speed). Full keyboard-only journey not yet run. |
| Reset / teardown | Unit test: `registry.stopAll()` emits a null snapshot and restores `document.body` exactly; no `[data-iic-chunk-hidden]` or style elements remain |
| Saved preferences | Playwright: after a reload, `showProgress`, sections and 400 wpm are still applied; the strip returns |
| Repeated apply | Progress publishes a new snapshot; it does not add page nodes, so repeated application cannot duplicate anything |
| Reading position | Progress adds no layout to the host page. Turning sections on/off is handled by Core's position service; this task did not add a separate scroll. Not manually re-checked at 200 % zoom. |
| Screen reader | **Not run.** The strip is a labelled `region`; the bar's `aria-valuetext` names the section and time left (or the percentage in scroll mode), and Previous/Next are native buttons. NVDA confirmation is still needed. |

## 6. Three-tester protocol for AC-E5.4 (not yet run)

Use the [consent sheet](usability-consent.md). Do not ask about diagnoses or disabilities. Record
only a tester code, never a name.

1. Open `http://localhost:4173/long-reading.html` in the built extension.
2. Open Reading tools → More settings. Turn on **Split into sections** and **Show progress**.
3. Let the tester choose their usual **Reading speed** on the slider (or measure it first on a short
   warm-up and let them confirm). Record the chosen wpm.
4. Start a timer when the tester begins at Section 1. They read normally, using **Next** only when
   they finish a section. Stop the timer when they finish reading the last section. (The strip
   shows Section 9 of 9 and the time still needed for that section; it does not flip to “Done”
   because there is no completed-last-section event.)
5. Record the estimate shown at the start (minutes) and the actual elapsed time. Compute
   `error = |actual − estimate| / actual × 100`.
6. A run meets the source target when the error is **within 20 %**. Report all three runs, including
   misses, and say that one demo reading cannot establish a person's reading speed generally.

| Tester code | Simulation? | Chosen wpm | Estimated min | Actual min | Error % | Within ±20 %? | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

## 7. Not tested yet (do not claim these)

- The three-tester reading-time evaluation above. No participant has been tested.
- NVDA or another screen reader: section labels, the progress value and live announcements.
- Full keyboard-only journey through the toolbar, speed slider and Previous/Next at 200 % zoom.
- Combined use with Company A's text size and contrast controls.
- Reading Mode plus sections plus progress on a real LMS page.
- Pages that scroll inside their own container: scroll progress reads 0 % there.
- Performance timing of progress updates on the 5,000-word performance page.

## 8. Limitations recorded in the product

- The estimate is `words remaining ÷ chosen speed`. It ignores re-reading, skimming, looking away and
  comprehension; it counts headings and notices as words.
- Progress is position in the text, not evidence of understanding.
- While sections are active the bar follows section changes, not reading inside a section. The bar
  shows the extent of the section being displayed, so it reads 100 % on the last section while the
  time estimate correctly still covers that section. There is no separate “finished the last
  section” event, so the bar is a location indicator rather than a completion counter.
- The strip is the progress feature's presentation. With **Show progress** off, section navigation
  remains available in More settings, but no strip is shown.
- The strip lives inside the toolbar, so it is visible only while the toolbar is open.
- Long section labels are shortened by #30 (80-character heading limit), not by this module.

## 9. Shared decisions still needed

- `ChunkProgress`, `ProgressSnapshot`, `'chunk:changed'` and `'progress:changed'` extend the
  PROPOSED contract. `ChunkProgress` mirrors `ChunkPosition` in #30's navigation module.
  `ModuleRegistry.on()` became public so the content entry can receive `progress:changed`; modules
  still use their own `ctx.bus.on()`. UI/UX, Feature Implementation and Core should confirm the
  shapes before the contract is frozen (#10/D4).
- The demo fixture `demo-site/long-reading.html` is synthetic and was added for #30/#31 evidence;
  Core (#23) should adopt or replace it as the shared 2,000-word demo reading.
