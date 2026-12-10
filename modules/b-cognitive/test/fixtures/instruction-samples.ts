/**
 * THREE LABELLED INSTRUCTION SAMPLES for "Instructions as steps" (#32, AC-E5.5).
 *
 * AC-E5.5 says: "On the demo assignment page, 'Instructions as steps' finds every step the
 * author wrote. Target: all steps on all three demo instruction samples."
 *
 * The shared demo site (#23) does not have those three samples yet, so these are OURS:
 * written by the Feature Implementation team, synthetic, not real course material. When #23
 * adds its own samples they can be moved over as they are. Until then a pass here does NOT
 * prove AC-E5.5 on the real demo page (the PR says so too).
 *
 * `steps` is the GROUND TRUTH. It was written by reading each sample, NOT by running the
 * detector, so the tests can fail. Each step is exactly what the student should see in the
 * checklist: the author's words, in the author's order, minus only a leading "1." style number
 * (the checklist draws its own numbers).
 */

export interface InstructionSample {
  /** Which explicit pattern the author used. */
  label: string;
  /** The markup as the author wrote it. */
  html: string;
  /** Text before the first step that stays as a normal paragraph ("" when there is none). */
  lead: string;
  /** Every step, in order. */
  steps: string[];
  /** Text after the last step that is not part of it ("" when there is none). */
  trail: string;
}

/** Sample 1: a real numbered list (<ol>), the clearest explicit numbering. */
export const SAMPLE_LIST: InstructionSample = {
  label: 'numbered list (<ol>)',
  html: `<main>
    <h1>Assignment 1</h1>
    <p>Before Thursday, complete these tasks:</p>
    <ol>
      <li>Choose one topic from the list.</li>
      <li>Write two possible research questions.</li>
      <li>For each question, write two sentences about the data you would collect.</li>
      <li>Bring both drafts to the tutorial.</li>
    </ol>
  </main>`,
  lead: '',
  steps: [
    'Choose one topic from the list.',
    'Write two possible research questions.',
    'For each question, write two sentences about the data you would collect.',
    'Bring both drafts to the tutorial.',
  ],
  trail: '',
};

/** Sample 2: numbers typed inside ONE paragraph ("1. ... 2. ..."), with a lead-in sentence. */
export const SAMPLE_NUMBERED_TEXT: InstructionSample = {
  label: 'numbers typed in one paragraph',
  html: `<main>
    <h1>Submitting your draft</h1>
    <p>To submit your draft: 1. Save it as a PDF. 2. Name the file with your student number. 3. Upload it on the course page. 4. Check that the confirmation email arrives.</p>
  </main>`,
  lead: 'To submit your draft:',
  steps: [
    'Save it as a PDF.',
    'Name the file with your student number.',
    'Upload it on the course page.',
    'Check that the confirmation email arrives.',
  ],
  trail: '',
};

/** Sample 3: "First ... Then ... Next ... Finally ..." in one paragraph, with a closing note. */
export const SAMPLE_FIRST_THEN_FINALLY: InstructionSample = {
  label: 'first / then / finally',
  html: `<main>
    <h1>Preparing for the tutorial</h1>
    <p>First, read the brief carefully. Then choose a topic you care about. Next, draft two research questions. Finally, bring your drafts to Thursday's tutorial. Late drafts cannot be discussed.</p>
  </main>`,
  lead: '',
  steps: [
    'First, read the brief carefully.',
    'Then choose a topic you care about.',
    'Next, draft two research questions.',
    "Finally, bring your drafts to Thursday's tutorial.",
  ],
  trail: 'Late drafts cannot be discussed.',
};

export const ALL_SAMPLES: InstructionSample[] = [SAMPLE_LIST, SAMPLE_NUMBERED_TEXT, SAMPLE_FIRST_THEN_FINALLY];
