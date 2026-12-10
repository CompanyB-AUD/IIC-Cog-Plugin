/**
 * Tests for the step DETECTOR (src/steps/detect.ts). It is pure text-in, text-out: no DOM.
 *
 * What these tests protect (issue #32, dev.md section 9):
 *   - find the steps the author wrote, in the author's order, with the author's words;
 *   - when unsure, return null so the page keeps its original text ("never invent a step").
 */
import { describe, expect, it } from 'vitest';
import { detectInParagraph, detectNumbered, detectSequence, splitSentences } from '../src/steps/detect';
import { ALL_SAMPLES, SAMPLE_FIRST_THEN_FINALLY, SAMPLE_NUMBERED_TEXT } from './fixtures/instruction-samples';

describe('splitSentences', () => {
  it('splits at a full stop, question mark or exclamation followed by a capital letter', () => {
    expect(splitSentences('Do this. Then do that! Really? Yes.')).toEqual(['Do this.', 'Then do that!', 'Really?', 'Yes.']);
  });

  it('does not split inside "e.g." or before a lowercase word', () => {
    expect(splitSentences('Use a tool, e.g. a ruler. Then measure.')).toEqual(['Use a tool, e.g. a ruler.', 'Then measure.']);
  });

  it('collapses runs of whitespace but changes no words', () => {
    expect(splitSentences('  One   two.\n\nThree  four. ')).toEqual(['One two.', 'Three four.']);
  });
});

describe('detectNumbered (one numbered line or paragraph per step)', () => {
  it('finds steps and removes only the leading number', () => {
    expect(detectNumbered(['1. Read the brief.', '2. Pick a topic.', '3. Draft two questions.'])).toEqual({
      lead: [],
      steps: ['Read the brief.', 'Pick a topic.', 'Draft two questions.'],
      trail: [],
    });
  });

  it.each([
    ['1)', ['1) Read.', '2) Write.']],
    ['Step 1:', ['Step 1: Read.', 'Step 2: Write.']],
    ['Step 1.', ['Step 1. Read.', 'Step 2. Write.']],
    ['(1)', ['(1) Read.', '(2) Write.']],
  ])('accepts the marker style %s', (_name, units) => {
    expect(detectNumbered(units)?.steps).toEqual(['Read.', 'Write.']);
  });

  it('keeps the original when the numbers do not start at 1', () => {
    expect(detectNumbered(['2. Read.', '3. Write.'])).toBeNull();
  });

  it('keeps the original when a number is skipped or repeated', () => {
    expect(detectNumbered(['1. Read.', '3. Write.'])).toBeNull();
    expect(detectNumbered(['1. Read.', '1. Write.'])).toBeNull();
  });

  it('keeps the original when there is only one numbered line', () => {
    expect(detectNumbered(['1. Read the whole brief.'])).toBeNull();
  });

  it('keeps the original when a line in the run is not numbered (unsure what it is)', () => {
    expect(detectNumbered(['1. Read.', 'Remember to breathe.', '2. Write.'])).toBeNull();
  });

  it('does not treat decimals or quantities as step numbers', () => {
    expect(detectNumbered(['1.5 hours of reading', '2.5 hours of writing'])).toBeNull();
    expect(detectNumbered(['1 apple a day', '2 apples a day'])).toBeNull();
  });

  it('keeps the original when a marker has no text after it', () => {
    expect(detectNumbered(['1.', '2. Write.'])).toBeNull();
  });
});

describe('detectInParagraph, numbers typed inside one paragraph', () => {
  it('splits "1. ... 2. ..." and keeps the lead-in sentence as a lead', () => {
    const r = detectInParagraph('Do this: 1. Read it. 2. Write it. 3. Send it.');
    expect(r).toEqual({ lead: ['Do this:'], steps: ['Read it.', 'Write it.', 'Send it.'], trail: [] });
  });

  it('works with no lead-in', () => {
    expect(detectInParagraph('1. Read it. 2. Write it.')?.steps).toEqual(['Read it.', 'Write it.']);
  });

  it('keeps the original when the numbers are not consecutive from 1', () => {
    expect(detectInParagraph('See pages 2. 3. Both matter.')).toBeNull();
    expect(detectInParagraph('Chapter 1. Then chapter 3. Done.')).toBeNull();
  });

  it('keeps the original when a step stops mid-sentence (we may have misread the numbers)', () => {
    expect(detectInParagraph('Do the steps: 1. Read the brief and 2. write it.')).toBeNull();
  });

  it('keeps the original when the text before "1." is not an introduction', () => {
    expect(detectInParagraph('Take 1. Read it. 2. Write it.')).toBeNull();
  });

  it('keeps the original for ordinary prose that mentions a number', () => {
    expect(detectInParagraph('Version 2. Then it was released. Many people liked it.')).toBeNull();
  });
});

describe('detectSequence (first / then / finally)', () => {
  it('finds the steps and keeps each sentence word for word, including "First,"', () => {
    const r = detectSequence(splitSentences('First, read the brief. Then write a draft. Finally, submit it.'));
    expect(r).toEqual({ lead: [], steps: ['First, read the brief.', 'Then write a draft.', 'Finally, submit it.'], trail: [] });
  });

  it.each([
    ['Firstly, a. Secondly, b. Lastly, c.', 3],
    ['First, a. Second, b. Third, c. Finally, d.', 4],
    ['First, a. After that, b. Afterwards, c. Finally, d.', 4],
    ['First, a. Finally, b.', 2],
  ])('accepts %s', (text, count) => {
    expect(detectSequence(splitSentences(text))?.steps).toHaveLength(count);
  });

  it('keeps text before "First" as a lead and text after the last step as a trail', () => {
    const r = detectSequence(splitSentences('Here is the plan. First, a. Then, b. Finally, c. Ask if unsure.'));
    expect(r?.lead).toEqual(['Here is the plan.']);
    expect(r?.steps).toEqual(['First, a.', 'Then, b.', 'Finally, c.']);
    expect(r?.trail).toEqual(['Ask if unsure.']);
  });

  it('adds an unmarked sentence between two steps to the step before it', () => {
    const r = detectSequence(splitSentences('First, read. Take notes as you go. Then write. Finally, submit.'));
    expect(r?.steps).toEqual(['First, read. Take notes as you go.', 'Then write.', 'Finally, submit.']);
  });

  it('works when each step is its own paragraph', () => {
    const r = detectSequence(['First, read.', 'Then write.', 'Finally, submit.']);
    expect(r?.steps).toEqual(['First, read.', 'Then write.', 'Finally, submit.']);
  });

  it('keeps the original when there is no closing "Finally" (unsure where it ends)', () => {
    expect(detectSequence(splitSentences('First, we review the theory. Then we discuss it.'))).toBeNull();
  });

  it('keeps the original when there is no opening "First"', () => {
    expect(detectSequence(splitSentences('Then we review it. Finally, we stop.'))).toBeNull();
  });

  it('keeps the original for prose that merely uses the words', () => {
    expect(detectSequence(splitSentences('First, it matters. It also matters for other reasons.'))).toBeNull();
    expect(detectSequence(splitSentences('They first read it, then they left, and finally they slept.'))).toBeNull();
  });

  it('does not start a step in the middle of a sentence', () => {
    expect(detectSequence(['Read first. Write later. Submit finally.'])).toBeNull();
  });
});

describe('the three instruction samples (ground truth written by hand)', () => {
  it('numbered text and first/then/finally samples give exactly the expected lead, steps and trail', () => {
    const numbered = detectInParagraph(textOf(SAMPLE_NUMBERED_TEXT.html, 'p'));
    expect(numbered).toEqual({ lead: [SAMPLE_NUMBERED_TEXT.lead], steps: SAMPLE_NUMBERED_TEXT.steps, trail: [] });

    const seq = detectInParagraph(textOf(SAMPLE_FIRST_THEN_FINALLY.html, 'p'));
    expect(seq).toEqual({ lead: [], steps: SAMPLE_FIRST_THEN_FINALLY.steps, trail: [SAMPLE_FIRST_THEN_FINALLY.trail] });
  });

  it('every sample has at least two steps (a sanity check on the ground truth itself)', () => {
    for (const s of ALL_SAMPLES) expect(s.steps.length).toBeGreaterThanOrEqual(2);
  });

  it('invents nothing and loses nothing: lead + steps + trail rebuild the sentence text', () => {
    const text = textOf(SAMPLE_FIRST_THEN_FINALLY.html, 'p');
    const r = detectInParagraph(text)!;
    expect([...r.lead, ...r.steps, ...r.trail].join(' ')).toBe(text);
  });
});

/** Visible text of the first <tag> in a snippet, whitespace collapsed (what the detector is given). */
function textOf(html: string, tag: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.querySelector(tag)!.textContent!.replace(/\s+/g, ' ').trim();
}
