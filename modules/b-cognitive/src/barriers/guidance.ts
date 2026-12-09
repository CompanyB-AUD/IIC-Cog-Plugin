/**
 * barriers/guidance.ts: the plain-language text and WCAG references for each barrier (#38).
 *
 * Every barrier here is one the plugin CANNOT fix for the reader. Some features (reading mode,
 * Split into sections) can make a page easier to read, but they never fix the page itself, so no
 * finding is ever described as "fixed by the plugin" (AC-E7.4).
 *
 * UI/UX reviews this wording (#38 ownership note). Keep it short, concrete and addressed to
 * the page author.
 */

/** What the check could establish. Never claims more than the DOM shows. */
export type Evidence =
  /** The page fails this WCAG success criterion as written. Used only where the markup proves it. */
  | 'fails'
  /** Probably fails the criterion, but the plugin cannot see enough to be sure. The author should check. */
  | 'check'
  /** Not a WCAG failure. Usability advice that makes the page easier to understand. */
  | 'advice';

export type BarrierKind =
  | 'autoplay-audio'
  | 'uncaptioned-video'
  | 'embedded-video-captions-unknown'
  | 'timed-content'
  | 'unmarked-headings'
  | 'no-headings'
  | 'long-instructions'
  | 'long-paragraphs';

export interface WcagReference {
  /** Success criterion number, such as "1.2.2". */
  sc: string;
  name: string;
  level: 'A' | 'AA' | 'AAA';
  url: string;
}

export interface Guidance {
  /** One line that says what is wrong, in plain words. `{n}` is replaced with the count. */
  title: (count: number) => string;
  /** Who it affects and why it matters. */
  why: string;
  /** One concrete fix the author can make (AC-E7.3). */
  fix: string;
  /** Null where no success criterion applies: the item is advice, not a failure. */
  wcag: WcagReference | null;
  /** What the plugin can and cannot do about it. Never says "fixed". */
  pluginNote: string;
  /** Fixed ranking by expected impact on the reader; higher comes first. See report.ts. */
  impact: number;
}

const UNDERSTANDING = 'https://www.w3.org/WAI/WCAG22/Understanding/';

const WCAG = {
  captions: { sc: '1.2.2', name: 'Captions (Prerecorded)', level: 'A', url: `${UNDERSTANDING}captions-prerecorded.html` },
  infoRelationships: { sc: '1.3.1', name: 'Info and Relationships', level: 'A', url: `${UNDERSTANDING}info-and-relationships.html` },
  audioControl: { sc: '1.4.2', name: 'Audio Control', level: 'A', url: `${UNDERSTANDING}audio-control.html` },
  timing: { sc: '2.2.1', name: 'Timing Adjustable', level: 'A', url: `${UNDERSTANDING}timing-adjustable.html` },
  sectionHeadings: { sc: '2.4.10', name: 'Section Headings', level: 'AAA', url: `${UNDERSTANDING}section-headings.html` },
} as const satisfies Record<string, WcagReference>;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace('{n}', String(n)));

export const NOT_FIXABLE = 'The plugin cannot fix this. Only the page author can.';

export const GUIDANCE: Record<BarrierKind, Guidance> = {
  'autoplay-audio': {
    title: (n) => plural(n, 'Sound starts playing by itself', '{n} media items start playing sound by themselves'),
    why: 'Sound that starts on its own interrupts reading, drowns out screen readers and is hard to stop for people who are easily distracted.',
    fix: 'Remove autoplay, or start the media muted and let the student press play.',
    wcag: WCAG.audioControl,
    pluginNote: NOT_FIXABLE,
    impact: 50,
  },
  'uncaptioned-video': {
    title: (n) => plural(n, 'A video has no captions', '{n} videos have no captions'),
    why: 'Students who are deaf or hard of hearing, or who are in a noisy or quiet place, miss everything that is said.',
    fix: 'Add a captions file (a <track kind="captions">) to the video, or upload captions in the video service, and check that they are accurate.',
    wcag: WCAG.captions,
    pluginNote: `${NOT_FIXABLE} If the video has no speech, captions are not needed.`,
    impact: 40,
  },
  'embedded-video-captions-unknown': {
    title: (n) => plural(n, 'An embedded video may not have captions', '{n} embedded videos may not have captions'),
    why: 'The plugin cannot look inside videos from other sites, so it cannot tell whether captions exist.',
    fix: 'Open the video on its own site, check that accurate captions (not only automatic ones) are turned on, and correct them if needed.',
    wcag: WCAG.captions,
    pluginNote: NOT_FIXABLE,
    impact: 30,
  },
  'timed-content': {
    title: () => 'This page seems to have a time limit',
    why: 'Time limits add pressure and can end the work before students who read or type more slowly have finished.',
    fix: 'Let students turn off, extend or adjust the time limit, and say before they start how long they have and what happens when time runs out.',
    wcag: WCAG.timing,
    pluginNote: 'The plugin cannot change time limits set by the course site.',
    impact: 35,
  },
  'unmarked-headings': {
    title: (n) => plural(n, 'A line looks like a heading but is not marked as one', '{n} lines look like headings but are not marked as headings'),
    why: 'Bold lines look like headings, but screen readers and reading tools cannot use them to move around the page.',
    fix: 'Use the editor’s Heading styles (Heading 2, Heading 3) for these lines instead of bold text.',
    wcag: WCAG.infoRelationships,
    pluginNote: NOT_FIXABLE,
    impact: 25,
  },
  'no-headings': {
    title: () => 'A long page has no section headings',
    why: 'Without headings, a long page is hard to scan, and students lose their place more easily.',
    fix: 'Break the page into sections and give each one a short heading that says what it is about.',
    wcag: WCAG.sectionHeadings,
    pluginNote: `${NOT_FIXABLE} Split into sections can divide the page by length, but it cannot write meaningful headings.`,
    impact: 20,
  },
  'long-instructions': {
    title: (n) => plural(n, 'Instructions are written as one long paragraph', '{n} sets of instructions are written as long paragraphs'),
    why: 'Steps, rules and deadlines buried in a block of text are easy to miss and hard to keep in mind.',
    fix: 'Put the steps in a numbered list, one action per step, and put the deadline and how to submit at the top.',
    wcag: null,
    pluginNote: NOT_FIXABLE,
    impact: 30,
  },
  'long-paragraphs': {
    title: (n) => plural(n, 'A paragraph is very long', '{n} paragraphs are very long'),
    why: 'Very long paragraphs are tiring to read and make it easy to lose your place.',
    fix: 'Split each long paragraph so it covers one idea, ideally in fewer than about 100 words.',
    wcag: null,
    pluginNote: `${NOT_FIXABLE} Reading mode and Split into sections can make it easier to read, but the text stays the same.`,
    impact: 10,
  },
};

/** Where an advice item stands with WCAG, said plainly. */
export const ADVICE_NOTE =
  'This is usability advice, not a WCAG failure. See W3C’s “Making Content Usable for People with Cognitive and Learning Disabilities”.';
