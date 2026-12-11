# Ethical, legal and social responsibility (rubric G)

Company B · IIC Reading Tools · release `v0.1.0-rc3`. For assessors, and for the team preparing the Q&A.

This page says which ethical principles and legal frameworks shaped the product, how each one shows up in the software, and where we still fall short. It is not legal advice: no lawyer has reviewed the product.

## 1. The stance we took

We design from the **social model of disability**: people are disabled by barriers in their environment, here a learning website, not by their bodies or minds. So the tools remove barriers in how a page is shown, for anyone who finds them useful, and never ask who the user "is". That follows the brief's Universal Design aim: *one common digital learning environment with flexible, configurable options*, not a separate classroom.

## 2. Principles and how the product applies them

| Principle | What it means here | Where it shows in the product | Gaps |
|---|---|---|---|
| **Dignity** | No one should have to label themselves to get help, or be singled out in front of classmates. | Features are named by **what they do** ("Text spacing", "Reading mode"), never by who they are for (persona P1, Abena, would not use a tool "for disabled students"). There is no diagnosis question, no "disability profile" and no visible marker on the page that a student uses the tools. | Presets (#20) were designed with function names ("Focus", "Easier reading") but not built, so today a student builds their own setup from separate switches. |
| **Autonomy and control** | The student decides what changes, and can undo it. | Everything is off until switched on. Each feature turns off on its own. There are per-feature and global resets with in-panel confirmation, and **Turn off on this site**. Reading speed is the student's own. Reading position is kept across changes (FR12). | The tools make no choices for the student, so there is no automatic adaptation. That is deliberate, but it means more setup at first. |
| **Content integrity** | Tools change how material is *shown*, never what it *says*, especially for assessments. | Reading mode works on a copy. Step checklists use only the author's words and order. The tools never submit forms or change answers (end-to-end tested on `quiz.html`). Anything typed is kept when sections are hidden. | Heuristics can mis-group content, for example an odd page split into sections in an odd way. Turning the feature off always restores the original. |
| **Privacy and data minimisation** | Collect nothing that isn't needed for the feature to work. | Only settings are stored, plus hostnames of sites the student turned off, locally in `chrome.storage.local`. There is no account, analytics, AI service or network call. Three permissions only (`storage`, `activeTab`, `scripting`): no access to every site. Audit: [42-privacy-and-permissions](testing/42-privacy-and-permissions.md). | Build-tool finding: one script is exposed to web pages, which lets a site detect that the extension is installed (fingerprinting). It is documented in #42, and the fix is known but not yet applied. |
| **Honesty about limits** | Don't claim to "make any website accessible" (the brief's technical qualification). | Each feature says when it can't help ("Reading mode couldn't find the main text…", "This page has little reading text…"). **Check this page** names barriers only the author can fix and says it is not a full audit. Missing captions are flagged, never faked. | Users may still over-trust the tools. The demo run-sheet tells presenters not to over-claim. |
| **Non-discrimination and bias** | No assumption that everyone in a group has the same needs (brief, NFR "Ethical design"). | Spacing, focus, sections, ruler and motion are **separate controls**, because personas with the same label need different things (P1 vs P2). Time estimates are labelled estimates at a speed the student sets, not a norm they are measured against. | The rules are tuned on English (for example step words like "first… then"). Reading mode's content scoring was built for Western news-style layouts. The default speed of 200 words per minute is an average, not right for everyone. |
| **Not shaming lecturers** | Lecturers (P5, Dr. Mensah) should get help, not blame. | Page check is plain-language, ranked top five, "how to fix" for each, and "check" rather than "fail" when unsure. | Not yet tested with lecturers. |
| **Accessibility of the tool itself** | An accessibility tool must itself be accessible. | Keyboard operable, visible focus (blue ring at 6.18:1 contrast), labelled controls with state (`aria-pressed`), live announcements, 44 px targets, respects reduced motion. See the [evaluation report](testing/evaluation-report.md#3-accessibility-evaluation-wcag-22). | **The manual screen-reader pass (#41) has not been done yet.** |

## 3. Research ethics (usability evaluation)

The [usability evaluation plan](testing/usability-evaluation-plan.md) (#44) follows the brief's rule that participation is **voluntary, accessible and based on informed consent, with no requirement to disclose diagnoses**:

- Consent is read aloud and recorded against a participant code only (U01, U02…), with no names or signatures.
- **No one is asked** about diagnoses, disabilities or medical history. Anything a participant volunteers is not written down.
- Participants may stop at any time. The list linking names to codes is deleted after the sessions, and raw notes are deleted after grading.
- No filled-in session records go into the public repository.
- If simulations are used instead of participants, they are labelled as simulations and never reported as user evidence.

## 4. Legal and standards frameworks

| Framework | What it requires (in short) | How it applies to us |
|---|---|---|
| **UN Convention on the Rights of Persons with Disabilities (CRPD)**, ratified by Ghana in 2012 | General principles of dignity, autonomy, non-discrimination and full participation (Art. 3). Accessible information and communication technology (Art. 9). Access to information in accessible formats (Art. 21). Privacy (Art. 22). Inclusive education (Art. 24). | The product supports Art. 24's inclusive-education aim: one shared learning environment rather than a separate one, with support adjusted to the student. Art. 22 shapes our no-collection design. |
| **1992 Constitution of Ghana, Article 29** (rights of disabled persons) | Protects persons with disability against discrimination and exploitation. | It supports not singling out or labelling users. |
| **Persons with Disability Act, 2006 (Act 715), Ghana** | Rights of persons with disability, including access to education and to public services and facilities. | It motivates the university's duty to make learning materials usable, which is the context for the IIC project. The plugin helps, but **does not by itself discharge** an institution's duty. Content still has to be made accessible at the source (see page check). |
| **Data Protection Act, 2012 (Act 843), Ghana** | Lawful, minimal, purpose-specific processing of personal data. Health data is sensitive. | We process no personal data and no health data. Preferences are not linked to identity. The usability study collects no identifying or health information. |
| **WCAG 2.2** (W3C) | Testable success criteria for accessible web content. | We use it (a) to evaluate the toolbar itself, and (b) as the reference for page-check guidance. Text spacing maxima match WCAG 1.4.12. We do **not** claim a page conforms because the plugin is running. |
| **Universal Design**, seven principles (Center for Universal Design, 1997) | Equitable use, flexibility in use, simple and intuitive, perceptible information, tolerance for error, low physical effort, size and space. | Equitable: same tool for everyone, no labels. Flexible: separate, combinable controls. Simple: quick switches first, detail under More settings. Tolerance for error: undo, reset and kept place. |

## 5. Social impact and risks

- **Positive:** students who struggle with dense, cluttered or moving pages get help **without having to disclose a disability**, and lecturers get a plain list of what to fix at the source.
- **Risk: shifting responsibility.** An institution could treat the plugin as a reason not to fix inaccessible content. We counter this by stating limits and by giving lecturers the page check.
- **Risk: false confidence.** A "clean" page check could be misread as "accessible". The message says it is not a full check.
- **Risk: digital divide.** The tools need desktop Chrome. Students who study mainly on phones (persona P2 sometimes does) can't use them.
- **Partly resolved:** a student who needs both companies' tools (persona P2: spacing **and** text-to-speech) gets one combined toolbar in Company A's integrated build ([`integration/classroom-access`](https://github.com/Patience3/IIC-Visual-Plugin/tree/integration/classroom-access) branch). The releases in this repository still contain Company B's tools only.
