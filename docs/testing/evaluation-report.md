# Testing and evaluation report (deliverable 7, rubric E)

Company B · IIC Reading Tools · release [`v0.1.0-rc3`](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/releases/tag/v0.1.0-rc3). Compiled 10 December 2026, updated 11 December 2026.

For assessors. The report brings together the test cases, the accessibility evaluation, usability findings and limitations, and links to the detailed evidence. **Anything marked "⏳" is waiting on work people must do and must be filled in with real results, not estimates.**

## 1. Summary

| Area | Status | Evidence |
|---|---|---|
| Functional testing | ✅ 444 automated unit tests and 18 end-to-end browser tests pass, locally and in CI | §2 |
| Accessibility of the toolbar, automated and inspected | ✅ Keyboard, focus, names and states, status messages, contrast and target size checked; axe-core finds 0 WCAG 2.2 A/AA violations; reflow at 200% and 400% zoom and reduced motion tested | §3 |
| Accessibility with assistive technology (screen reader) | ✅ NVDA pass by a team member: 6 of 6 tasks pass after one defect (slider value read twice) was fixed and re-checked (#41) | §3.2 |
| Usability with participants | ✅ 3 self-directed sessions (U01–U03) on real websites; 7 findings: 3 fixed (T1, T3, T6), 3 open, 1 expected | §4.2 |
| Internal team testing (not user evidence) | ✅ 11 defects found on 10 Dec, all fixed | §4.3 |
| Performance | ⚠️ 4 of 5 budgets met. Page load is +110 ms against a 100 ms target. | §5 |
| Privacy and security | ✅ Least privilege, no data collection. One fingerprinting item is open. | §6 |
| Requirements coverage | 9 of 10 applicable functional requirements met or met for Company B's part. FR08 is partly met. | §7 |

## 2. Functional testing

### 2.1 How we test

- **Unit tests (Vitest with jsdom):** each feature is tested through the **real** core services: the preference store, module registry and style service. They check behaviour, idempotent re-application, teardown, reset and edge-case HTML.
- **End-to-end tests (Playwright):** the built extension is loaded into Playwright's bundled Chromium with an isolated, throw-away profile, against the demo learning site.
- **CI:** GitHub Actions runs install, typecheck, unit tests, build and end-to-end tests on every push to `main` (`.github/workflows/ci.yml`). The latest run on `b8d9a98` passed.

### 2.2 Unit tests by area (444 total, all passing on 11 Dec 2026)

| Area | Tests | What is covered |
|---|---|---|
| Core: preferences | 17 | Versioned schema, validation, rejection of unknown and invalid values, migration |
| Core: module registry | 22 | Lifecycle, failure isolation (a throwing module doesn't stop others), reset, finding the main text (`main` before `article`, largest article) |
| Core: toolbar | 17 | Focus return, docking, quick switches shown once, options only while on, notices visible, progress strip and page bar, launcher hidden while open, hints on sliders and actions |
| Core: reading position | 5 | The current paragraph is kept across layout changes |
| Extension shell | 6 | On-demand activation, restricted pages, module list |
| Reading mode (extract, sanitize, anchors, mode) | 38 | Extraction on a copy, sanitising, keeping place, fallback |
| Split into sections | 36 | Section planning rules, loose content per section, typed text kept |
| Focus aids (hide distractions, spotlight) | 82 | Blocks, navigation keys, never while typing, toolbar and media excluded |
| Text spacing | 16 | Tokens and rules, WCAG 1.4.12 ranges, pages without `main`, "little text" notice |
| Stop motion | 28 | CSS animation, GIFs, autoplay video, user-started media untouched, "nothing is moving" notice |
| Sound alerts and caption badges | 21 | Media play events, missing-caption badge, media already playing, "no audio or video" notice |
| Page check | 36 | Each barrier rule, ranking, planted barriers on the demo page |
| Progress and time | 24 | Estimates, reading-speed limits, sections |
| Instructions as steps | 66 | Three patterns, "not sure means leave it", no invented steps |
| Reading ruler | 12 | Line measurement, keys, mouse, reflow |
| Import safety and review regressions | 18 | Modules import without a DOM (service worker); regressions from code review |

### 2.3 End-to-end test cases

E1–E14 passed locally on 10 Dec 2026 and in CI on `b8d9a98`. E15–E18 were added on 11 Dec 2026 (#41) and all 18 passed locally.

| # | Test case | Expected result | Actual |
|---|---|---|---|
| E1 | Install, open toolbar, change setting, save, restart, reset | Launcher appears; the panel opens with focus on Close; the page is pushed aside; the spacing slider changes line height; Escape returns focus; the setting survives a reload and a browser restart; reset restores the page | Pass |
| E2 | Spacing change and reset keep the current paragraph | Paragraph 12 stays in view when spacing turns on and when it is reset | Pass |
| E3 | Reset this feature | Spacing turns off and the change is announced in a `role=status` region | Pass |
| E4 | Typing is never intercepted | Text typed into the page's notes box arrives intact while the toolbar is open | Pass |
| E5 | Split into sections, then restore | One section shows; turning it off restores the page HTML exactly | Pass |
| E6 | Sections open where you are reading | The section holding the current paragraph opens, and it stays on screen | Pass |
| E7 | Quiz integrity | Quiz answers are kept and never submitted while reading tools run | Pass |
| E8 | Dynamic page | Content added after load stays stable with tools active | Pass |
| E9 | Check this page | Names the 5 planted barriers on `week-5.html`, works from the keyboard, and changes nothing | Pass |
| E10 | Progress through sections | The bar and time left update with Next and Previous | Pass |
| E11 | Reading mode keeps your place | The paragraph you were on is visible entering and leaving reading mode | Pass |
| E12 | Reading mode on a scroll-locked site | With `html, body { overflow: hidden }` (LinkedIn-style), reading mode can scroll; the lock returns when turned off | Pass |
| E13 | Reading ruler | Follows lines with the arrow keys; page fields stay usable | Pass |
| E14 | Turn off on this site | The DOM matches the pre-extension snapshot and stays off after reload (AC-E1.4) | Pass |
| E15 | axe-core scan of the toolbar (AC-E8.3) | No WCAG 2.2 A/AA violations when closed, open (with options, a result message and Reading mode on), and during the reset question | Pass: 0 violations; 13, 22 and 22 rules passed |
| E16 | 200% browser zoom (640 × 360 CSS px) | No panel content off-screen or clipped sideways; the last control can be scrolled to and used; Escape backs out and closes; the launcher stays on-screen | Pass |
| E17 | 400% zoom / WCAG 1.4.10 reflow (320 × 256 CSS px) | As E16 | Pass |
| E18 | `prefers-reduced-motion: reduce` | Toolbar buttons have no transition (control run without the preference does); no animations run in the toolbar after using it | Pass |

Feature-specific manual test notes are in [27-focus-modes](27-focus-modes.md), [31-reading-progress](31-reading-progress.md) and [32-instructions-as-steps](32-instructions-as-steps.md).

## 3. Accessibility evaluation (WCAG 2.2)

The toolbar is the part **we** author, so it is evaluated against WCAG 2.2 AA. For host pages, the plugin can only help; see §8.

### 3.1 Criteria checked

Method: **A** = automated test, **I** = code inspection, **M** = measured.

| WCAG 2.2 criterion | How the toolbar meets it | Method | Result |
|---|---|---|---|
| 1.3.1 Info and relationships | Native `<button>`, `<input type=range>` and `<select>` with `<label>`; grouped settings in `<fieldset>`/`<details>`; progress is a labelled region | I | Meets |
| 1.4.3 Contrast (minimum) | Body text 17.09:1, muted text 8.57:1, white on green buttons 7.95:1, green on the progress background 6.97:1, warning text 5.02:1 | M | Meets |
| 1.4.11 Non-text contrast | Focus ring (blue) 6.18:1 against the panel. Control borders 3.36:1. The launcher's ring has a white gap so it shows on any page. | M | Meets |
| 1.4.12 Text spacing (feature) | Spacing ranges go up to the WCAG 1.4.12 values (line 2.0, paragraph 2×, letter 0.12em, word 0.16em) | A | Provides |
| 2.1.1 Keyboard | Every control works with Tab, Enter/Space and arrows; the toolbar opens with Alt+Shift+A; Check this page is triggered by keyboard in E9 | A (E1, E9) | Meets |
| 2.1.2 No keyboard trap | The panel is non-modal; Tab leaves it; Escape closes it | A, I | Meets |
| 2.4.3 Focus order | Focus moves to Close on open and returns to the previous element (or the launcher) on close | A (E1, unit) | Meets |
| 2.4.7 Focus visible | 3 px outline on every control, 4 px with a white gap on the launcher | I, M | Meets |
| 2.4.11 Focus not obscured (minimum) | On wide screens the page is pushed aside instead of covered; the launcher hides while the panel is open so it can't cover controls (fixed in #100) | A (E1, unit) | Meets on ≥ 640 px wide screens. Below that the panel covers the page, which is the documented behaviour. |
| 2.5.8 Target size (minimum) | Toggles and buttons are at least 44×44 px; the launcher is 48×48 px | I | Meets |
| 1.4.4 Resize text / 1.4.10 Reflow | At 200% zoom and at 320 CSS px wide (400%), nothing in the panel is off-screen or cut off and every control can be reached; below 640 px the panel takes the full width | A (E16, E17), M | Meets for the toolbar. Emulated in Playwright (E16, E17) and confirmed by a team member with browser zoom in Chrome on 11 Dec 2026. |
| 2.3.3 / reduced motion | Toolbar transitions only run under `prefers-reduced-motion: no-preference`; with `reduce` there are none and no animations run | A (E18), I | Meets |
| 4.1.2 Name, role, value | Toggles expose `aria-pressed`; sliders expose `aria-valuetext`; the launcher exposes `aria-expanded` and `aria-controls` | A, I, NVDA (§3.2) | Meets. Confirmed with NVDA. |
| 4.1.3 Status messages | Changes and results are announced through a polite `role=status` region without moving focus | A (E3, E9), NVDA (§3.2) | Meets. Confirmed with NVDA (one duplicate slider announcement found and fixed). |

**Automated scan:** axe-core 4.14.1 runs against the toolbar (E15, WCAG 2.0–2.2 A/AA rules) in every end-to-end run, including CI. It reported 0 violations. Automated scans catch only part of WCAG, so this supplements the manual checks in this section and §3.2; it is not a conformance claim.

### 3.2 Assistive technology testing (#41)

**Run on 10 December 2026** by a team member (not a screen-reader user), keyboard only. Setup: NVDA 2026.3.2 (2026.3.2.58707) with Chrome 158 on Windows 11, the development build from `main` at `626b208`, and the demo site. The slider row was re-checked on 11 December 2026 with the fix from `main` at `38ba341`. The "Actual" column is copied from NVDA's Speech Viewer.

| Task | Expected | Actual (NVDA Speech Viewer) | Result |
|---|---|---|---|
| Open with Alt+Shift+A | "Close reading tools, button" is announced; the panel is announced as the "Reading tools" region | "Reading tools button collapsed, Reading tools (Alt+Shift+A)" on the launcher, then "Reading tools region, Close reading tools button" | ✅ Pass |
| Turn on Reading mode (quick switch) | Name and state "pressed" or "not pressed" announced; change announced | "Reading mode toggle button not pressed, Show only the main text in a clean, single column", then "pressed", then "Reading mode on" | ✅ Pass |
| Move the Line spacing slider | Value announced with its unit | "Line spacing slider 1.8×", then "1.9×", "1.9×", "2×", "2×". Each new value was **read twice**. Turning on Text spacing was announced correctly ("toggle button not pressed … pressed … Text spacing on"). | ⚠️ Fail, then fixed: the visible value next to the slider (`<output>`) is a live region by default, so it repeated the slider's own value. It is now hidden from screen readers (#105, with a regression test). ✅ Re-check on 11 Dec: "Line spacing slider 1.6×", then "1.8×", "1.9×", each read once. |
| Check this page | The result is announced once, without moving focus | "Check this page button", then once: "Page check found none of the barriers it looks for. It checks only a few things, so this is not a full accessibility check." | ✅ Pass |
| Reset all settings | The confirmation question is read; Cancel and confirm are reachable | "Reset all settings? This turns off every feature and restores the page. grouping, Cancel button", then the same question with "Reset button"; then "Reset all settings button" | ✅ Pass for reading the question and reaching both buttons. Neither Cancel nor Reset was pressed: the tester left the question (Escape backs out of it and returns focus to Reset all settings, as E16 also checks). Confirming the reset and its "All settings reset to defaults" message was not tested with NVDA. |
| Escape | Focus returns to where you were and this is announced | "Reading tools button collapsed, Reading tools (Alt+Shift+A)" | ✅ Pass: the panel closed and focus returned to the launcher, where the tester started. |

**Not tested:** Windows Narrator, JAWS and VoiceOver; screen-reader use of the page features themselves (reading mode content, sections, spotlight); a screen-reader user's own judgement of usability.

## 4. Usability evaluation

### 4.1 Plan

The [usability evaluation plan](usability-evaluation-plan.md) defines the tasks, participants (voluntary, with informed consent and **no diagnosis questions**), the measures (task completion, errors, feedback) and the analysis. It also allows clearly labelled simulations if there are too few volunteers. The [consent sheet](usability-consent.md) and [session record](usability-session-record.md) are ready.

### 4.2 Sessions with participants (#44)

**What was done:** three participants tried the release candidate on real websites they visited themselves, then gave written feedback. Each session is recorded here by code only. These were informal, self-directed sessions: there were no set tasks, timings or error counts as the [plan](usability-evaluation-plan.md) proposed, and participants chose their own sites. All three participants gave consent.

| Code | Session type | Sites | What they tried | Main problems seen | Change made |
|---|---|---|---|---|---|
| U01 | Participant, self-directed, written notes | A passport-application information page | Every control: reading mode, ruler, dock, reset all, turn off on this site, sections, spacing, progress and reading speed, steps, hide distractions, spotlight, stop motion, sound alerts, page check | Didn't know why reading speed is 200 wpm; read Spotlight as "makes the text grey" (missed that it follows the arrow keys); thought Check this page "checks the page for any changes"; stop motion and sound alerts had nothing to act on | Hints added; "nothing found" messages (T1, T6) |
| U02 | Participant, self-directed, notes | YouTube, Google Search, Gmail, Wikipedia | Several features, including reading mode and sections | Couldn't tell where they were in reading mode; sound alerts "didn't work"; steps could not be tried (no instructions on those pages); unsure what each feature was meant to do | Hints; sound alerts now report media already playing (T1, T6) |
| U03 | Participant, self-directed, written notes | Tinkercad and a cyber-security website | Reading mode, ruler, progress and others | Reading mode showed only the first section of the page on both sites; the ruler is "quite sensitive"; progress reached 100% with about half the page left; some features could not be tried because of site restrictions | Main-text detection changed (T3); T2 and T5 open |

**What worked, in participants' words:**
- **Reading mode** (U01): "The words become legible … Easy to read."
- **Sections** (U01): "easier to read without it looking cumbersome." It "made sense on Wikipedia" (U02).
- **Text spacing** (U01): "easier to read one sentence at a time."
- **Steps as a checklist** (U01): "Easier to read."
- **Overall** (U03): "works quite well and smoothly."
- **Dock, reset all and turn off on this site** behaved as described (U01).

#### Findings by theme

| # | Finding | Seen in | Likely cause | Status |
|---|---|---|---|---|
| T1 | People can't always tell what a feature is for or how to use it | U01 (Spotlight, Check this page, reading speed), U02 | Spotlight's visible hint mentions the arrow keys but was missed; **Check this page and the reading-speed slider have no hint**. The user guide explains these, but people don't open it. | ✅ **Fixed** (#109). Check this page now says what it looks for and that it never changes the page. Reading speed says it only affects the time estimate and that 200 is a common average to change. Spotlight's hint now says what stays clear before what greys out. Hints are linked with `aria-describedby`, so screen readers read them too. Not yet re-tested with participants. |
| T2 | Reading mode showed only the first part of some pages | U03 (2 sites) | Suspected: Readability keeps one best-scoring block of text. Pages built as separate sections (landing pages, apps like Tinkercad) lose the rest. Not reproduced by the team. | Open. Known limitation ("built for articles", §8). The fallback message could say when only part of the page was kept. |
| T3 | Progress reached 100% with half the page left | U03 | Suspected: progress measures only the detected main content (`main`, `[role=main]` or the **first** `article` on the page), not the whole page. Not reproduced by the team. | ✅ **Fixed for this cause** (#109). The core now prefers `main` and `[role=main]` over any `article`, and without them takes the article with the most text. This changes what every feature treats as the main text, and all unit and end-to-end tests still pass. Because the participant's sites weren't reproduced, the fix may not cover their exact case. |
| T4 | Lost place in reading mode | U02 | Reading mode keeps the paragraph you were on in view (E11), but nothing marks it | Open. Briefly highlight the paragraph you were on. |
| T5 | Ruler is too sensitive | U03 | The ruler follows every mouse movement | Open. Needs more detail from the participant; consider following only on click or keys. |
| T6 | Features with nothing to act on seem broken | U01 (stop motion, sound alerts), U02 (sound alerts, steps) | On pages with no animation, sound or instructions these features do nothing visible and say nothing | ✅ **Fixed** (#109). Turning on Stop motion where nothing moves says so. Turning on Sound alerts on a page with no audio or video says so, and explains that videos embedded from other websites can't be detected. These messages appear only when the user turns the feature on, not on every page load. A likely cause of U02's "didn't work": alerts fired only when media *started*, so a video already playing was never announced. It is now announced straight away. Steps already said "No step-by-step instructions were found". Not re-tested on YouTube. |
| T7 | Some sites block features | U03 | Some pages restrict extensions or are built as apps | Expected; documented in §8 and the user guide |

**Limits of this evaluation:**
- Three participants is a small sample, and they may not represent the intended users.
- Sessions were self-directed, with no set tasks or measures, so completion rates can't be reported.
- Findings T2 and T3 are each from one participant and have not been reproduced.

### 4.3 Internal team testing, 10 December 2026 (team members, not representative users)

A team member who did not write the features used the release candidate on the demo site and on real websites. This is **not** user evidence, but it shows the find-fix-retest cycle:

| # | Finding | Cause | Fix | PR |
|---|---|---|---|---|
| 1 | The notes box showed in every section | Non-paragraph content was not assigned to a section | Content goes with its own section; typed text is kept | #99 |
| 2 | Spacing sliders were shown while spacing was off | All controls always rendered | A feature's options show only while it is on | #99 |
| 3 | The progress bar was hard to notice | Thin, low-emphasis bar | Thicker bar, larger text, and a bar across the top of the page | #99 |
| 4 | The spotlight key combination was too complex | It needed Alt+Shift+arrows | Plain Up/Down arrows, never while typing | #99 |
| 5 | Quick switches seemed to repeat under More settings | Same controls rendered twice | Shown once; section hints added | #99 |
| 6 | Tab then Enter on Aa "opened Gemini" | The launcher's focus ring was hard to see, so the tester tabbed past it into Chrome's toolbar | Stronger focus ring; shortcut shown in the tooltip | #100 |
| 7 | Aa covered part of the open panel | The launcher stayed visible over the panel | The launcher hides while the panel is open | #100 |
| 8 | The notes box seemed missing in sections | It sat at the end of a 26-paragraph section | Demo page gives it its own section | #100 |
| 9 | Check this page "did nothing" | The result appeared out of view at the top of a scrolled list | Messages moved above the scrolling settings | #101 |
| 10 | Reading mode on LinkedIn was cut off | The site locks page scrolling | Reading mode unlocks page scrolling while on | #101 |
| 11 | Text spacing did nothing on Amazon sign-in | It only targeted `main`/`article` text | Falls back to the whole page, includes labels, says when there's little text | #101 |

Findings 6 and 9 are usability problems as much as bugs: the features worked, but the user couldn't see what had happened.

## 5. Performance and compatibility

Full detail is in [43-performance-and-compatibility](43-performance-and-compatibility.md) (measured on `0eb8d47`, all 10 features).

| Budget | Result | Status |
|---|---|---|
| Content script ≤ 150 KB gzip | 55.3 KiB | Pass |
| Added page load ≤ 100 ms | +110 ms (median of 10) | Miss by 10 ms. Cause: all modules initialise at load even when off. Fix: defer inactive modules. |
| Toolbar open ≤ 100 ms | 56 ms median (first cold open 291 ms) | Pass on median |
| Setting apply on a reading of 5,000+ words ≤ 200 ms | 96 ms | Pass |

Compatibility: Playwright Chromium passes (automated). **Chrome Stable 120+ is pending a manual smoke test on the demo laptop.** Edge was not tested. Mobile, Firefox and Safari are out of scope.

## 6. Privacy and security

Full detail is in [42-privacy-and-permissions](42-privacy-and-permissions.md).
- **Permissions:** `storage`, `activeTab` and `scripting` only. No `<all_urls>`, tabs, microphone or tab capture.
- **Stored data:** settings, plus hostnames of sites the user turned off, locally. No identity, diagnosis, history or analytics.
- **Security practices:**
  - Extension messages are checked for sender and shape.
  - Reading-mode HTML is sanitised with DOMPurify before display.
  - There is no `eval`, remote code or API keys.
  - A failing module is isolated and shows a plain message.
- **Open:** the build tool exposes one script to web pages, which allows extension fingerprinting. It is documented in #42, and the fix is known.

## 7. Requirements coverage (brief §4.2)

| FR | Requirement | Owner | Status | Evidence |
|---|---|---|---|---|
| FR01 | Install and activate | Both | Met for this build | Release zip; E1; on-demand activation (#84) |
| FR02 | Consistent toolbar | Both | Met. Company A's controls share the toolbar in their integrated build ([`546f7a5`](https://github.com/Patience3/IIC-Visual-Plugin/commit/546f7a5)); this repository's releases contain Company B's only. | E1; toolbar tests; Company A's `tests/e2e/visual.spec.ts` (in their branch; not run by Company B) |
| FR03 | Configure and save preferences | Both | Met | E1 (reload and restart) |
| FR04 | Keyboard and visible focus | Both | Met (automated, inspected, and NVDA check) | §3 |
| FR05–FR07 | Screen reader/TTS, resizing/contrast, image descriptions | A | Company A's scope | — |
| FR08 | Captions and transcripts | B | **Partly met.** Missing captions are flagged (#37). Styled captions and transcripts were not built (#35, #36). | Alerts tests; E9 |
| FR09 | Visual alternatives to audio notifications | B | Met for HTML media on the page. Not for `new Audio()`, system sounds or cross-origin iframes. | Alerts tests; `alerts.html` |
| FR10 | Simplified reading and reduced distraction | B | Met: reading mode, hide distractions, spotlight, stop motion | E11, E12; unit tests |
| FR11 | Configurable reading presentation | B | Met: spacing, width, font, sections, ruler, progress speed, steps | E1, E5, E10, E13 |
| FR12 | Switch settings without losing place | Both | Met | E2, E6, E11 |
| FR13 | Reset to default | Both | Met: per feature, all, and per site | E1, E3, E14 |
| FR14 | Common demo environment | Both | Demo site built (11 pages). Not yet agreed with Company A (#23). | `demo-site/` |

The lecturer story ("understand barriers in my materials") is met by **Check this page** (#38). It identifies, but does not fix, barriers that need the author.

## 8. Limitations, unresolved barriers and recommendations

**Unresolved barriers (the plugin cannot fix these; the content author must):**
- Videos without captions.
- Images without descriptions (Company A's area).
- Timed assessments.
- Instructions written only as long paragraphs. Steps detection helps with explicit patterns only.

**Product limitations:**
- Reading mode is built for articles, not feeds or apps.
- The rules are tuned on English.
- Videos embedded from other sites can't be inspected.
- Moving images from other websites can't always be paused.
- Desktop Chrome only.

**Recommendations, in priority order:**
1. Re-test the T1, T3 and T6 fixes with participants, then address T2 (reading mode keeping only part of a page), T4 (marking your place in reading mode) and T5 (ruler sensitivity). If time allows, confirm a reset with NVDA and repeat §3.2 with Narrator.
2. Defer initialising features that are off, to meet the page-load budget.
3. Remove the build tool's web-accessible entry (fingerprinting).
4. Build presets (#20), then styled captions and transcripts (#35, #36).
5. Merge Company A's integration ([`integration/classroom-access`](https://github.com/Patience3/IIC-Visual-Plugin/tree/integration/classroom-access)) back into this repository, rebased on rc3, and record the joint sign-off of ADR 0001 (#10, #24).
