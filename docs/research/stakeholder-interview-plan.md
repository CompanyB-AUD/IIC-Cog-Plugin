# Stakeholder interview plan (#11)

Status: **Draft plan. No interviews have been run, and nothing here is a finding.** This document says how the interviews will be done. Results go in a separate findings report once the interviews happen ([findings template](stakeholder-findings-template.md)).

| | |
|---|---|
| Issue | [#11 Validate stakeholder barriers and persona assumptions](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/issues/11) |
| Epic | #8 Accessibility, quality and evaluation |
| Lead | Prince (pmireku), UI/UX |
| Reviewer | Chelsea Owusu-Pokuaah |
| Sprint | Sprint 1 (overdue). Revised: ethics/recruitment on 7 December, interviews on 8–10 December, and findings handoff on 11 December 2026 |
| Materials | [Question set](stakeholder-interview-questions.md) · [Consent sheet](stakeholder-interview-consent.md) · [Findings template](stakeholder-findings-template.md) |
| Checks | The [personas](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/blob/sprint-1/docs/sprint-1/02-personas.md) and [stakeholders and barriers](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/blob/sprint-1/docs/sprint-1/01-stakeholders-and-barriers.md) (Sprint 1 docs, on the `sprint-1` branch) |
| Feeds | #44 usability evaluation (depends on #11), the #12 wireframe hypotheses, #20 presets, #29 reading ruler |

## 1. Acceptance criteria this plan answers

From #11:

1. **Plan 3–5 voluntary stakeholder interviews** covering students with differing needs and a teaching or support stakeholder. *Sections 3 and 5.*
2. **Use accessible informed consent, do not require diagnoses, and keep participant information out of public issues.** *Section 4 and the [consent sheet](stakeholder-interview-consent.md).*
3. **Record anonymised evidence, limitations and changes to the five proposed personas, and distinguish assumptions from findings.** *Sections 7 and 8 and the [findings template](stakeholder-findings-template.md).*

For kaanyen's first check-in: the interview plan is this document, the consent approach is section 4 and the consent sheet, and the question set is [stakeholder-interview-questions.md](stakeholder-interview-questions.md).

**How this differs from #44:** #11 *talks* to people about how they study and what gets in their way, to check whether the personas and barriers are right. #44 *watches* students use the built extension. #11 comes first, so #44's tasks and questions rest on checked personas instead of guesses. Neither replaces the other.

## 2. What we want to learn

Every row comes from something the Sprint 1 docs state without evidence. Each one is an **assumption until the interviews say otherwise**.

### 2.1 Barriers

| # | Assumption | Source |
|---|---|---|
| A1 | Visual clutter on course pages (banners, sidebars, moving content) makes it hard to focus on the reading. | B-C1, P1 |
| A2 | Dense text with tight spacing and long lines makes readings slow or tiring. | B-C2, P2 |
| A3 | Students lose their place in long readings, or start again after an interruption. | B-C3, B-C5, P1 |
| A4 | Not knowing how long a reading will take, or how much is left, is a real problem. | P1, #31 |
| A5 | Multi-step instructions written as one paragraph cause mistakes or rereading. | B-C4, P2, P4 |
| A6 | Recorded lectures without captions or transcripts are a barrier, and students review recordings more than they watch live. | B-H2, B-H3, P3 |
| A7 | Students sometimes have to study without sound (shared rooms, no headphones). | P4 |
| A8 | Lecturers want to fix accessibility problems in their materials but don't know which ones they cause. | P5, E7 |

### 2.2 Persona assumptions marked in the personas doc

| # | Assumption | Persona |
|---|---|---|
| A9 | Students would rather pick a named preset ("Focus") than adjust individual settings. | P1 |
| A10 | A searchable transcript is as valuable as live captions, because students review more than they watch live. | P3 |
| A11 | Lecturers would use a one-click page check if it gives three to five clear, ranked actions instead of a full audit. | P5 |

### 2.3 Design and ethics assumptions

| # | Assumption | Source |
|---|---|---|
| A12 | Students would avoid a tool labelled as being for disabled students, so features must be named by what they do. | P1, B-P5, AC-E2.4 |
| A13 | Students who use accommodations often don't want classmates to know. A tool that looks like everyone's tool helps. | P2, support staff row in 1.2 |
| A14 | Too many options become a barrier themselves. A few quick switches first, details behind "More settings". | B-P4, #12 O4 |
| A15 | "Reading tools" is a launcher label that works for everyone, without mentioning a disability. | #12 O6 |
| A16 | A reading ruler helps some readers and distracts others, so it stays a separate switch and is not in a preset. | #20 presets spec, #29 |
| A17 | Students mostly study in Chrome on a laptop, so a Chrome extension reaches them. | All student personas |

The interviews can't prove or disprove any of these with 3–5 people. They show whether an assumption **holds up, looks wrong, or is unclear**, and they bring up barriers we missed.

## 3. Participants

### 3.1 Who and how many

**3–5 voluntary interviews.** At least one student and at least one teaching or support stakeholder.

| Slot | Who | Why |
|---|---|---|
| I01–I03 | 2–3 **Ashesi students**, in a mix of study situations (3.2) | Primary users. Checks A1–A7, A9, A10 and A12–A17. |
| I04 | 1 **lecturer or teaching assistant** who uploads course materials | Content author. Checks A8 and A11, and B-H3, B-C3 and B-C4 from the author's side. |
| I05 (optional) | 1 **student support or accessibility coordination** staff member | Hears from many students, so can speak to patterns without anyone disclosing their own needs. Checks A12 and A13. |

**Minimum to meet the issue: 3 interviews, including 2 students and 1 staff member.** If only students can be reached, record the missing staff view as a limitation, and don't fill it from the persona.

Not eligible: members of Company A or B. Classmates on other teams are acceptable if no one else volunteers. Record that as a limitation.

People who take part in #11 may also take part in #44 later. Record this as "also in #44: yes/no" against the code only, so the analysis can note it.

### 3.2 A mix of study situations, never conditions

Aim for students in **different everyday study situations**, described the same way as in #44:

- finds long readings tiring, or loses their place
- gets distracted by busy pages
- reads mostly in a second language
- often watches lectures without sound, or relies on captions
- none of the above (the Universal Design check)

Students choose any situations that apply to them **only if they want to**. That choice is used only to balance the mix. It is never recorded next to anything that could identify them.

### 3.3 Recruitment

- **Students:** an open invitation, for example in a class group: "We're building a browser tool to make course pages easier to read. Could you spare 20 minutes to tell us how you study? Any student welcome." No one is approached because of a known or assumed disability.
- **Staff:** a short email to a lecturer or teaching assistant on a course the team doesn't take, and, optionally, to student support. Ask through the course lecturer if there is no direct contact.
- No payment. If snacks or similar are offered, they go to everyone equally, whether or not the person finishes.

## 4. Ethics and privacy

**Open question, to settle before any interview:** ask the course lecturer whether Ashesi needs an ethics review, or any other approval, for interviews with students and staff in a course project. **No interview runs until the answer is recorded in #11**, without personal details. #44 asks the same question (its section 4, E1), so **ask once for both** and record the answer in both issues.

The rules below match the #44 plan, so participants get the same promises in both studies.

| Rule | How |
|---|---|
| Voluntary | People can skip any question or stop at any time, with no reason needed and no consequence. |
| Informed consent | Send the [consent sheet](stakeholder-interview-consent.md) when booking. Read its key points out loud at the start. Record verbal consent as "yes" against the participant code, with no signature or name. |
| No diagnosis | Never ask about diagnoses, disabilities, health or medical history, in recruitment or the interview. Questions ask about **study situations and experiences**. If someone volunteers this, don't write it down. |
| No recordings | No audio, video or screen recording. Written notes only. |
| Codes, not names | Participants are I01–I05. The list linking names to codes exists only to arrange interviews; **delete it once interviews are done**. It never goes into the repository, issues, the project board or chat groups. |
| The repository is public | **Raw notes never go into the repository.** Keep them in a private team folder that only the interviewer and note-taker can open. Only combined, anonymised findings go into the findings report. |
| Nothing identifying | No quotes that could identify someone (a course code, a hometown, an unusual detail, a job title that only one person holds). Paraphrase if in doubt. Staff are described only as "a lecturer" or "a support staff member". |
| Data removal | Participants can ask for their notes to be removed until the findings report is published. |
| Deletion | Raw notes are deleted when the project is graded, or earlier if the lecturer's guidance says so. |

**Small numbers make people easier to identify.** With only one support staff member, anything they say could be traced back to them. Report the staff view in general terms, and check with them before quoting even a paraphrase.

## 5. Interview format

| | Students | Staff |
|---|---|---|
| Length | **20 minutes**, booked in 30-minute slots | **25 minutes**, booked in 30-minute slots |
| Style | Semi-structured: the questions are a guide, and follow-ups are allowed | Same |
| Where | A quiet room, or a video call with cameras optional and recording off | Same |
| People | One interviewer (UI/UX) and one note-taker, ideally from Core or Feature Implementation, so each team hears users directly | Same |
| Materials | The [question set](stakeholder-interview-questions.md), and, for part D only, the [toolbar wireframe](../design/toolbar-wireframe.html) open on the interviewer's laptop | Question set only |

**Ask about experience, not opinion of our idea.** Parts A–C ask what people actually do and what gets in their way, before they see anything we've made. The wireframe is shown only in part D, at the end, so it doesn't steer earlier answers.

**The wireframe is not the extension.** Part D asks only about wording and the first screen (A14, A15). It is not a usability test. That is #44's job.

## 6. Roles and schedule

These revised dates replace the missed 30 November–4 December schedule. #11 was planned for Sprint 1, so the delay and any remaining shortfall must be recorded in the findings.

| Date (2026) | Activity | Who |
|---|---|---|
| 7 Dec | Record that the original checkpoint was missed. Share the revised plan, ask the course lecturer the ethics question for #11 and #44, and send invitations only after the answer permits the study. | Prince |
| 7 Dec | Set up the private notes folder (shared with #44, E4). | Prince, Chelsea |
| 8 Dec | Pilot one interview with a team member who hasn't worked on the personas. Fix unclear questions. Pilot notes aren't counted. | Prince + note-taker |
| 8–10 Dec | Run the interviews, once the ethics answer is recorded. | Prince + note-taker |
| 11 Dec | Analyse the interviews, review the anonymised findings, propose persona changes, and hand the findings to Chelsea before #44 participant sessions begin. | Prince + note-taker + reviewer |
| 17 Dec | Publish the reviewed findings. Participants may request removal of their notes until publication, giving the final interview at least seven days. | Prince |

**If the ethics answer or volunteers don't arrive in time:** run what is possible, record the shortfall in #11, and tell #44 which assumptions are still unchecked. Don't fill gaps with the team's own views and call them findings.

## 7. Analysis

Done by the interviewer and note-taker together, within a day of the last interview.

1. **Assumption table.** For each assumption A1–A17, mark it **Supported**, **Not supported**, **Mixed** or **Not discussed**, with the count of interviews behind it ("3 of 4 students"). One person agreeing is not "Supported".
2. **New barriers.** Anything people raised that the Sprint 1 barrier list doesn't have. Each gets a short description and whether a browser plugin could help (✅ / 🟡 / ❌, as in the barriers doc).
3. **Persona changes.** For each persona, list what changes and why, with the assumption number. Keep the persona's *Assumption* label on anything still unchecked.
4. **Effect on the product.** Anything that should change a design decision (for example #12 O4, O6, #20 P2, #29 D1–D3) becomes a comment on that issue, or a new issue if it's new work. No participant details go in either.
5. **Limitations.** Number of interviews, who was missing, whether classmates took part, and that 3–5 people can't represent all Ashesi students.

## 8. Outputs

| Output | Where | Public? |
|---|---|---|
| This plan, question set and consent sheet | `docs/research/` (this PR) | Yes |
| Raw notes, name–code list | Private team folder only | **No, never** |
| Findings report from the [template](stakeholder-findings-template.md) | `docs/research/stakeholder-findings.md` (later PR) | Yes, anonymised and combined only |
| Persona and barrier updates | A later PR to the personas and barriers docs (open question Q2) | Yes |
| Ethics answer | A comment on #11 and #44, with no personal details | Yes |

## 9. Open questions

| # | Question | Proposal | Decided by |
|---|---|---|---|
| Q1 | Does Ashesi need an ethics review for these interviews? | Ask the course lecturer on 7 Dec, together with #44's E1. Block interviews until the answer is recorded. | Course lecturer |
| Q2 | The personas and barriers docs live on the `sprint-1` branch, not `main` or `team/ui-ux`. Where do the updated versions go? | Copy them into `docs/research/` on `team/ui-ux` with the changes, and link back to the Sprint 1 originals. | Team, at the check-in |
| Q3 | Can we reach a student support staff member (I05)? | Try. If not, run 4 interviews and record the gap. | Prince |
| Q4 | Should Company A take part, since P2 also needs their text-to-speech? | Share the findings with Company A through the weekly joint meeting. Don't add their questions without asking them. | Team + Company A (#10) |
| Q5 | Who takes notes? | Someone from Core or Feature Implementation, as in #44. | Team, at the check-in |
