# Demo run-sheet: final presentation, 18 December 2026 (#47)

For the Company B team presenting the live demonstration. The brief allows **20 minutes plus 10 minutes of Q&A**, and the live demo slot is **6 minutes**. This sheet covers that 6-minute slot, the checks beforehand and the backup plan. Slide content and timings for the other sections are at the end.

Fill in the names before the rehearsal:

| Role | Who |
|---|---|
| **Driver** (keyboard and mouse; says nothing) | _name_ |
| **Narrator** (tells the persona story and reads out the results) | _name_ |
| **Timekeeper** (holds up 2-minute and 1-minute cards) | _name_ |
| **Backup** (second laptop, logged in, same build) | _name_ |

## 1. The day before

- [ ] Download the zip from the latest release (`v0.1.0-rc3` or later), unzip it, and load it unpacked on **both** demo laptops ([user guide §1](user-guide.md#1-install-chrome-120-or-newer-on-a-computer)). Do not demo from a development build.
- [ ] Use a **separate Chrome profile** called "Demo", with no other extensions, no bookmarks bar and no signed-in accounts. Pin the IIC Reading Tools icon.
- [ ] On each laptop, run `pnpm install --frozen-lockfile`, then check that `pnpm demo` serves `http://localhost:4173/`. The demo site runs locally, so the demo needs **no internet**.
- [ ] Do one full timed run with the driver and the narrator. Aim for 5½ minutes to leave slack.
- [ ] Record a screen capture of a clean run as the **last-resort backup** (§5). Keep it on both laptops and a USB stick.

## 2. Thirty minutes before

- [ ] Start `pnpm demo` and leave its terminal open but out of sight.
- [ ] Open these tabs in this order, in the Demo profile:
  1. `localhost:4173/motion.html`
  2. `localhost:4173/` (Week 3 reading)
  3. `localhost:4173/instructions.html`
  4. `localhost:4173/alerts.html`
  5. `localhost:4173/week-5.html`
  6. `localhost:4173/quiz.html`
- [ ] Open the panel on any tab, click **Reset all settings** and confirm. Every demo should start from all features off.
- [ ] Set the room **volume low but on**. `week-5.html` plays a short tone by itself on purpose (it is a planted barrier), and `alerts.html` plays one when asked.
- [ ] Set browser zoom to 125% so the room can read the page, then check the panel still fits.
- [ ] Turn off notifications (Windows Focus Assist / macOS Do Not Disturb).
- [ ] Keyboard check: on the Week 3 tab, press **Alt+Shift+A**. The panel should open with focus on ✕. Press Escape to close it.

## 3. The six minutes

Each step: what the driver does, what the narrator says, what the room should see, and what to do if it doesn't happen. Timings are cumulative.

### 0:00–1:30 · Abena: "something on the side keeps moving" (persona P1)

| Driver | Narrator says | Room sees | If it fails |
|---|---|---|---|
| Tab 1 (`motion.html`). Click **Aa**. Press **Stop motion** (quick switch). | "Abena loses focus when things move. One switch, no settings, and nothing asks her why." | The banner, spinner and GIF stop. The video *she* plays still works. | Say: "Some sites block this; the guide lists where." Move on. |
| Tab 2 (Week 3). **More settings → Focus → Split into sections.** Then **More settings → Tools → Show progress**. | "Long readings are split into sections, and she can see how far she's got and roughly how long is left." | "Section 1 of 5" and the time left at the top of the panel. | If no sections appear, reload the tab and try again. |
| Press **Next** twice. Press Escape to close the panel. | "Even with the panel closed, she can see her progress." | A thin green bar across the top of the page with "Section 3 of 5: … · about N min left". | Skip the closed-panel point. |

### 1:30–3:00 · Yaw: "the lines blur together" (persona P2)

| Driver | Narrator says | Room sees | If it fails |
|---|---|---|---|
| Still on Week 3: **Reset all settings** (confirm). Scroll so **Paragraph 12** is at the top. | "Yaw has dyslexia. He needs space, not fewer things on the page." | | |
| **More settings → Reading → Text spacing** on. Move **Line spacing** right with the arrow keys. | "Watch paragraph 12: the spacing changes, but he does not lose his place." | The text spreads out and Paragraph 12 stays at the top (FR12). | If the place jumps, say so honestly; it is a known risk on some pages. |
| Click into the text. Press **Reading ruler** (quick switch). Press **↓** a few times. | "A ruler highlights the line he's reading. Keyboard or mouse." | A band moves line by line. | Move the mouse over the text instead. |
| Reload the page (F5). | "His settings stay on this computer only." | Spacing is still applied after the reload (FR03). | |
| Tab 3 (`instructions.html`). **More settings → Tools → Show steps as a checklist.** | "Instructions written as one paragraph become steps he can tick off. Nothing is reworded or invented." | All three samples become checklists. Tick one. | |

### 3:00–4:00 · Kwesi: "I miss the 'time almost up' sound" (persona P3)

| Driver | Narrator says | Room sees | If it fails |
|---|---|---|---|
| Tab 4 (`alerts.html`). **More settings → Tools → Show sound alerts.** Press **Play audio**. | "Kwesi is hard of hearing. When the page makes a sound, he gets a visible message." | A visible alert near the panel. | Press play on the audio player itself. |
| Point at video 2. | "When a video has no captions we say so honestly. We can't invent captions, and we don't pretend to." | A "No captions available" mark on video 2, and none on video 3. | |

### 4:00–5:00 · Dr. Mensah: "I don't know what I'm getting wrong" (persona P5, the lecturer)

| Driver | Narrator says | Room sees | If it fails |
|---|---|---|---|
| Tab 5 (`week-5.html`). A tone plays by itself; let it. **More settings → Tools → Check this page.** | "Some barriers can only be fixed by the person who made the page. This tells the lecturer what they are, in plain language. It doesn't change the page and nothing is sent anywhere." | At the top of the panel: "Page check found 5 things only the page author can fix: sound starts playing by itself; a video has no captions; …" | Read the five items out from this sheet. |

### 5:00–6:00 · Trust: nothing breaks and everything comes back

| Driver | Narrator says | Room sees | If it fails |
|---|---|---|---|
| Tab 6 (`quiz.html`). Pick a few answers, turn **Reading mode** on, then off. | "Reading tools never change or submit a quiz." | The answers are still selected and nothing is submitted. | |
| **Reset all settings** → confirm. | "One button puts every page back exactly as it was." | Everything is off and the page is unchanged. | |
| *(Only if time allows.)* Open a real site in a new tab and click the extension icon. | "It runs on any page, but only when the student asks: no permission to read every site." | The panel opens on that site. | Skip it. Don't rely on venue Wi-Fi. |

**Hard stop at 6:00.** If you are behind at 4:00, skip straight to "Check this page" and then Reset.

## 4. Things not to do on stage

- Don't open `chrome://` pages, PDFs or the Web Store: the extension can't run there by design.
- Don't demo on a site that needs a login, or on a news or social feed. Reading mode is for readings, and a feed makes it look broken.
- Don't promise text size, contrast or text-to-speech. Those are Company A's, and they are not in this build.
- Don't say the plugin "makes any website accessible". The brief explicitly warns against that claim. Say: "It removes some barriers in the browser, and names the ones only the author can fix."

## 5. When something goes wrong

1. **One feature misbehaves:** say what should have happened, turn it off, and move on. Never debug live.
2. **The panel won't open:** press Alt+Shift+A. If it still won't open, reload the tab.
3. **The demo site is down** (terminal closed): run `pnpm demo` again. It takes about 5 seconds; keep talking.
4. **The laptop fails:** switch to the backup laptop, which has the same tabs open.
5. **Everything fails:** play the recorded run (§1) and narrate over it. Say plainly that it is a recording.

## 6. The other 14 minutes (suggested owners; brief §7)

| Section | Time | Points to make | Evidence to show |
|---|---|---|---|
| Problem and motivation | 2 min | Digital exclusion in Ashesi's LMS-based learning. One shared classroom, not a separate one. | Sprint 1 stakeholder and barrier findings |
| Personas, requirements, UX | 3 min | The five personas. Features named by what they do, not who they're for. Quick switches plus detail. | [Personas](sprint-1/02-personas.md), [mockups](design/mockups.md), the FR table in the [evaluation report](testing/evaluation-report.md#7-requirements-coverage-brief-42) |
| Architecture and implementation | 4 min | MV3, least privilege, on-demand activation. One shared toolbar and preference store. Module lifecycle `init / apply / teardown`. A failing module can't take down the others. | Diagram in [release-candidate.md](release-candidate.md) |
| *Live demo* | 6 min | This sheet. | |
| Testing, evaluation, results | 3 min | 444 unit and 18 end-to-end tests in CI. Keyboard and focus checks; NVDA pass; axe scan (0 violations); 400% zoom and reduced motion. Performance (+110 ms load, honestly over target). Privacy audit. **Usability findings.** | [testing/](testing/) and CI runs |
| Lessons, limits, future work | 2 min | Company A integration still pending (#10). No captions or transcripts. Presets designed but not built. Honest "can't fix" list. | User guide §7 |

## 7. Likely Q&A questions

- **"Where is the intelligence?"** The brief says deterministic features can be more appropriate than AI. Our examples: detecting reading blocks and sections, recognising instruction steps (with no invented steps), estimating reading time from a speed the student sets, and checking a page for barriers. We chose not to send student reading to an AI service. Full reasoning: [intelligent-computing.md](design/intelligent-computing.md).
- **"How do you know it helps?"** Three participants (U01–U03) used it on real sites: reading mode, sections and spacing were called "easy to read". Be open about what they found: feature purpose wasn't always clear, and reading mode and progress covered only part of some pages. Three of the findings were fixed straight away (hints, progress measuring the wrong part, "nothing found" messages) ([evaluation report §4.2](testing/evaluation-report.md#42-sessions-with-participants-44)).
- **"What about students who need both modules?"** Yaw (P2) needs our spacing plus Company A's text-to-speech. That is why there is one toolbar and one preference store; the shared contract is ADR 0001. Integration with Company A's module is still pending.
- **"What data do you keep?"** Settings, plus the hostnames of any site the student turned off, stored locally only. No identity, no diagnosis, no browsing history, no analytics.
- **"What can't it do?"** User guide §7. Say it plainly: it is a strength, not a weakness.
- **"What did you personally build?"** Each presenter should know their own PRs and issues. Look them up beforehand with `gh pr list --author <login> --state merged`.
