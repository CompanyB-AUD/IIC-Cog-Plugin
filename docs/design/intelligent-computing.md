# Intelligent computing: what we built, and why it is not AI (rubric C, 4 marks)

For assessors and for the Q&A. The brief says "*Intelligent computing does not necessarily mean that every plugin must use a large language model. A well-implemented deterministic accessibility feature may be more appropriate than unnecessary AI. Teams must justify their technology choices.*" This page gives that justification.

## 1. The decision

Every feature in release `v0.1.0-rc3` uses **deterministic, local content analysis**. The extension reads the page's structure and text, infers something useful from it, and changes only how the page is *shown*. Nothing is sent to a server, and the same page always gives the same result.

This is a change from the Sprint 1 plan. [Document 3, E5](../sprint-1/03-mvp-scope-and-epics.md#4-epics-in-detail) planned a hybrid: deterministic Must features, plus two **Should** AI features ("Simplify passage" and "Key points", #33) that were off by default and opt-in. We built every deterministic Must feature first, as planned. The AI features were **not built** in the time available. The reasons in §3 are why we did not rush them in at the end.

## 2. Where the "intelligence" is

Each feature has to decide something about a page it has never seen before, and get it right without a person marking the page up for it.

| Feature | What it has to work out | How | What it never does |
|---|---|---|---|
| **Reading mode** (#25) | Which part of an unknown page is the main reading | Mozilla Readability's content scoring, run on a **copy** of the page. The result is sanitised (DOMPurify allow-list) before it is shown. | Changes or loses the original page. If it isn't confident, it falls back to "hide distractions" and says so. |
| **Split into sections** (#30) | Where natural section breaks are | It splits at the shallowest heading level that repeats. A heading with nothing under it joins the next section. Without headings, it falls back to a fixed number of blocks. It never splits inside a list, table or quote. | Invents a heading. Generated labels are marked as generated. |
| **Instructions as steps** (#32) | Whether a paragraph is really a set of steps | Three explicit patterns: separate numbered lines, numbering inside one paragraph, and "first… then… finally". | Rewords, reorders or invents a step. When unsure it returns "not sure" and leaves the page alone. |
| **Check this page** (#38) | Which barriers on the page only the author can fix | Rules over the page's structure: video without a caption track, unmuted autoplay, a time limit (meta refresh, `role="timer"`, wording), lines styled like headings but not marked as headings, very long paragraphs and instruction blocks. Results are ranked into a top five. | Claims a WCAG failure it cannot prove. Uncertain items are "check", not "fails". A clean result is explicitly *not* a full audit. |
| **Progress and time left** (#31) | How far through the reading the student is, and how long is left | Word counts of the reading's blocks against the scroll position or current section, at a reading speed the **student sets** (default 200 words per minute). | Judges the student. The time is labelled as an estimate, and the speed is theirs to change. |
| **Reading ruler** (#29) | Where each visual *line* of text is | The browser's layout boxes for text (`Range.getClientRects`), grouped into lines and re-measured when the page reflows. | Moves focus or takes keys while the student is typing. |
| **Spotlight and position keeping** (#27, #19) | Which paragraph the student is reading, and what is page furniture | The block at the reading line. Elements pinned with `position: fixed` or `sticky` are treated as page furniture and ignored. | Scrolls the student away from their place when a setting changes. |

The behaviour of each of these is checked by unit tests over real and edge-case HTML: 66 for step detection, 36 for page check, 36 for sections, 24 for progress and 12 for the ruler. The test counts are in the [evaluation report](../testing/evaluation-report.md#2-functional-testing).

## 3. Why deterministic was the right choice here

1. **Privacy and consent.** An AI service would need students' course readings and, through them, a record of what they study and when. We could not verify any provider's retention, and the brief asks us to "collect only necessary personal information". Deterministic analysis needs no data to leave the laptop.
2. **Content integrity.** Students use the tools on assignment instructions and quizzes. A language model that rephrases "submit **two** drafts" as "submit a draft" causes real harm. Our rule is to **only reorganise the author's own words, never rewrite them**. That is easy to guarantee with deterministic code and hard to guarantee with generated text.
3. **Reliability.** Students study on mobile data and patchy Wi-Fi (persona P3, Kwesi). Every feature works offline, at the same speed every time, with nothing to fail.
4. **We could evaluate it.** In five weeks we can test rules against planted ground truth: for example, `week-5.html` has known barriers and the page check must find exactly those. We could not properly evaluate a model's simplification of Ghanaian academic English in the same time.
5. **Security.** An API key cannot safely ship inside an extension, and remote code is not allowed in Manifest V3. A safe AI feature needs a server we would have to run and secure.

## 4. Limits we state openly

- The rules are tuned on English text. For example, "first… then… finally" is English-only.
- Reading mode is built for articles. It does poorly on feeds and web apps, and says so.
- Page check looks for a small, named set of barriers. It is not a WCAG audit.
- Reading-time estimates assume an average speed until the student sets their own.

## 5. If AI is added later (#33)

These are the conditions agreed in Sprint 1, and they still stand:
- Off by default, with a plain explanation of what is sent and where.
- Only text the student selects is sent. Never the whole page automatically.
- The output is labelled "AI-generated, check against the original" and shown **next to** the original, never replacing it.
- The provider's real retention policy is documented, with no promise we cannot verify.
- Every deterministic feature keeps working when the service is off or offline.
