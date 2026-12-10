/**
 * Step DETECTOR for "Instructions as steps" (#32).
 *
 * Pure text in, text out. It never touches the page, so it can be tested without a browser and
 * imported anywhere (service worker, options page). `steps-mode.ts` is the part that reads the page.
 *
 * THE RULE THAT DECIDES EVERYTHING (dev.md section 9): "Preserve source wording and order; only
 * convert supported explicit patterns into steps. On uncertainty, keep the original rather than
 * inventing a missing instruction."
 *
 * So every function here either:
 *   - returns a `StepList` made ONLY of the author's own words, in the author's order, or
 *   - returns `null`, which means "I am not sure; leave the page alone".
 *
 * The three explicit patterns we support (issue #32 / AC-E5.5):
 *   1. numbering on its own lines or paragraphs   "1. Read"  "2) Write"  "Step 3: Send"  "(4) Check"
 *   2. numbering typed inside one paragraph        "To submit: 1. Save it. 2. Upload it."
 *   3. first / then / finally                      "First, read. Then write. Finally, submit."
 * A real <ol> list is handled by steps-mode.ts directly: the browser already numbers it for us.
 *
 * Limitations (also listed in the README): English only; a step that itself contains something
 * shaped like "2. " can confuse pattern 2; sentence splitting is simple, so an unusual
 * abbreviation can split a sentence early.
 */

/** What the detector found. Everything is text the author wrote. */
export interface StepList {
  /** Sentences BEFORE the first step ("To submit your draft:"). Shown as a normal paragraph. */
  lead: string[];
  /** The steps, in order. A leading "1." style number is removed (the checklist draws its own). */
  steps: string[];
  /** Sentences AFTER the last step that are not part of it ("Late drafts cannot be discussed."). */
  trail: string[];
}

/** Collapse runs of whitespace to one space and trim. This is the ONLY change made to any text. */
export function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Split text into sentences: a ".", "!" or "?" followed by a space and then a capital letter,
 * a digit-free opening quote or a bracket. Common abbreviations ("e.g.", "Dr.") do not end one.
 * Lowercase after the full stop ("e.g. a ruler") never splits, so most abbreviations are safe.
 */
export function splitSentences(text: string): string[] {
  const clean = tidy(text);
  if (clean === '') return [];
  // (?<=[.!?])           the previous character ends a sentence...
  // (?<!\b(?:e\.g|...)\.) ...unless that full stop belongs to a known abbreviation
  // \s+(?=[A-Z“"‘'(])    then whitespace, then something that starts a new sentence
  return clean.split(/(?<=[.!?])(?<!\b(?:e\.g|i\.e|Dr|Mr|Mrs|Ms|Prof|vs)\.)\s+(?=[A-Z“"‘'(])/);
}

// ---------------------------------------------------------------------------------------------
// Pattern 1: one numbered line or paragraph per step
// ---------------------------------------------------------------------------------------------

/**
 * Number markers at the START of a line. Each pattern captures (1) the number, (2) the text after.
 *   "Step 1: Read"   "Step 1. Read"   "Step 1 Read"
 *   "(1) Read"
 *   "1. Read"   "1) Read"
 * A marker must be followed by whitespace and then text. That is why "1.5 hours" and
 * "1 apple a day" are NOT markers: "1.5" has no space after the dot, and "1 apple" has no dot.
 */
const LINE_MARKERS: RegExp[] = [
  /^step\s+(\d{1,3})\s*[.:)]?\s+(\S.*)$/is,
  /^\((\d{1,3})\)\s+(\S.*)$/s,
  /^(\d{1,3})[.)]\s+(\S.*)$/s,
];

/** Read the marker at the start of one line. Returns the number and the text after it, or null. */
function readLineMarker(line: string): { n: number; text: string } | null {
  const clean = tidy(line);
  for (const re of LINE_MARKERS) {
    const m = re.exec(clean);
    if (m) return { n: Number(m[1]), text: m[2]! };
  }
  return null;
}

/**
 * Units are lines or paragraphs, ALL of which must carry a number, counting 1, 2, 3 ... with no
 * gap. One unmarked unit, a gap, a repeat or a single step means we are not sure: return null.
 */
export function detectNumbered(units: string[]): StepList | null {
  if (units.length < 2) return null;
  const steps: string[] = [];
  for (let i = 0; i < units.length; i++) {
    const marker = readLineMarker(units[i]!);
    if (!marker || marker.n !== i + 1) return null; // unmarked, not starting at 1, skipped or repeated
    steps.push(marker.text);
  }
  return { lead: [], steps, trail: [] };
}

// ---------------------------------------------------------------------------------------------
// Pattern 2: numbers typed inside ONE paragraph
// ---------------------------------------------------------------------------------------------

/**
 * A marker INSIDE running text: start of text or a space, optional "Step ", then a number and
 * "." / ")" / ":" and a space. The /g flag lets us find all of them in one pass.
 */
const INLINE_MARKER = /(?:^|\s)(?:step\s+)?\(?(\d{1,3})[.):]\s+(?=\S)/gi;

/** Text that may end a step or a lead-in. A step that stops mid-thought is a sign we misread. */
const ENDS_CLEANLY = /[.!?;:)”"']$/;

function detectInlineNumbered(text: string): StepList | null {
  const clean = tidy(text);
  const found = [...clean.matchAll(INLINE_MARKER)].map((m) => ({
    n: Number(m[1]),
    start: m.index!,
    end: m.index! + m[0].length,
  }));

  // Walk the markers and keep the run that counts 1, 2, 3 ... Anything else that merely looks
  // like a number ("page 7. ") is ordinary text inside a step.
  const run: typeof found = [];
  for (const marker of found) {
    if (marker.n === run.length + 1) run.push(marker);
  }
  if (run.length < 2) return null; // need at least two steps to be a list

  const lead = clean.slice(0, run[0]!.start).trim();
  // The text before "1." must be empty or end like a sentence/introduction ("... do this:").
  // Otherwise "Take 1. Then 2. Done." would be misread as two steps.
  if (lead !== '' && !ENDS_CLEANLY.test(lead)) return null;

  const steps: string[] = [];
  for (let i = 0; i < run.length; i++) {
    const stepEnd = i + 1 < run.length ? run[i + 1]!.start : clean.length;
    const text = clean.slice(run[i]!.end, stepEnd).trim();
    if (text === '') return null;
    // Every step except the last must end cleanly, again to avoid cutting a sentence in half.
    if (i + 1 < run.length && !ENDS_CLEANLY.test(text)) return null;
    steps.push(text);
  }
  return { lead: lead === '' ? [] : [lead], steps, trail: [] };
}

// ---------------------------------------------------------------------------------------------
// Pattern 3: first / then / finally
// ---------------------------------------------------------------------------------------------

/** A unit that STARTS with one of these words begins a step. They must be the first word. */
const OPENER = /^first(?:ly)?\b/i;
const MIDDLE = /^(?:then|next|after that|afterwards?|second(?:ly)?|third(?:ly)?|fourth(?:ly)?)\b/i;
const CLOSER = /^(?:finally|lastly|last of all)\b/i;

/**
 * Units are sentences (one paragraph) or whole paragraphs. We need BOTH an opening "First" and a
 * closing "Finally"/"Lastly": with only one of them we cannot tell where the instructions begin
 * or end, so we keep the original.
 *
 *  - Units before "First" become the lead; units after the closing step's own sentence become the trail.
 *  - A sentence between two markers that has no marker of its own belongs to the step before it
 *    ("First, read. Take notes as you go." is one step), joined with a space, words unchanged.
 */
export function detectSequence(units: string[]): StepList | null {
  const clean = units.map(tidy).filter((u) => u !== '');
  const open = clean.findIndex((u) => OPENER.test(u));
  if (open < 0) return null;
  const close = clean.findIndex((u, i) => i > open && CLOSER.test(u));
  if (close < 0) return null;

  const steps: string[] = [];
  for (let i = open; i <= close; i++) {
    const unit = clean[i]!;
    const startsStep = i === open || i === close || OPENER.test(unit) || MIDDLE.test(unit);
    if (startsStep) steps.push(unit);
    else steps[steps.length - 1] = `${steps[steps.length - 1]} ${unit}`;
  }
  return { lead: clean.slice(0, open), steps, trail: clean.slice(close + 1) };
}

// ---------------------------------------------------------------------------------------------
// One paragraph, any supported pattern
// ---------------------------------------------------------------------------------------------

/** Try numbers typed in the paragraph first (most explicit), then first / then / finally. */
export function detectInParagraph(text: string): StepList | null {
  return detectInlineNumbered(text) ?? detectSequence(splitSentences(text));
}

/**
 * True when a paragraph STARTS like a step: a number marker, or "First/Then/Next/Finally ...".
 * steps-mode.ts uses this to gather a run of neighbouring paragraphs that look like steps
 * before it asks the detectors above to confirm the whole run.
 */
export function looksLikeStepStart(text: string): boolean {
  const clean = tidy(text);
  return readLineMarker(clean) !== null || OPENER.test(clean) || MIDDLE.test(clean) || CLOSER.test(clean);
}
