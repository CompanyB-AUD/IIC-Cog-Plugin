/**
 * The "Show steps as a checklist" module (#32, "Instructions as steps").
 *
 * WHAT IT DOES
 * Finds instructions the author wrote with EXPLICIT patterns (a numbered <ol>, "1. 2. 3." text,
 * or "First ... Then ... Finally ...") and shows them as a checklist of real checkboxes. The
 * author's own text is never edited or deleted: it is hidden while the checklist shows, and the
 * "Show original" button next to each checklist brings it back (architecture doc: fallback is
 * "Show original"). When the wording is unclear, nothing is changed (see detect.ts).
 *
 * WHY HIDE-AND-INSERT (the same idea as #30 sections)
 * Hidden author elements get `data-iic-steps-hidden="<token>"` and one Core-managed rule sets
 * them to `display: none`. The checklist is a NEW element whose id starts with `iic-`, which Core's
 * `blocksIn()` ignores, so paragraph numbering and reading position stay correct. Turning the
 * feature off, reset and teardown remove everything this module added.
 *
 * THE TOKEN
 * The attribute value changes on every start. If reading mode copies the page while we are on,
 * the copy still carries our old attribute, but it no longer matches the live rule, so it hides
 * nothing. We also delete any stale checklist that came along in the copy.
 *
 * TICKS
 * Ticked boxes are remembered in this module's memory only while the page is open. Nothing is
 * written to chrome.storage, sessionStorage, localStorage or the preferences store. A reload, or
 * turning the feature off, starts again. (Decision: Ann, 2026-12-08. Per-page progress stored on
 * disk would be a record of the pages a student visited, which AC-E2.5 forbids.)
 *
 * NOT DONE (README lists it too): content added to the page later is not noticed until the
 * feature is switched off and on; steps inside forms and editable areas are never touched;
 * links inside a step become plain text in the checklist (use "Show original" for the links).
 *
 * Nothing here touches `document` when the module is imported: the service worker or options page
 * may import the descriptors, and they have no DOM.
 */
import { defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';
import { detectInParagraph, detectNumbered, detectSequence, looksLikeStepStart, tidy, type StepList } from './detect';

export const STEPS_ID = 'b.steps';
/** Put on the AUTHOR's elements we hide. The value is the per-run token. */
export const HIDDEN_ATTR = 'data-iic-steps-hidden';
const RULES = 'steps';

export const MESSAGES = {
  found: (steps: number, sets: number) =>
    `${steps} ${steps === 1 ? 'step' : 'steps'} found in ${sets} ${sets === 1 ? 'set' : 'sets'} of instructions.`,
  none: 'No step-by-step instructions were found on this page, so nothing was changed.',
  /** Accessible name of one checklist. With several on a page each needs its own name. */
  groupLabel: (set: number, total: number) => (total === 1 ? 'Steps' : `Steps, set ${set} of ${total}`),
  showOriginal: 'Show original',
  showChecklist: 'Show checklist',
  originalShown: 'Showing the original instructions.',
  checklistShown: 'Showing the checklist.',
} as const;

/** One set of instructions found on the page. */
interface Candidate {
  /** The author's elements that make up the set, in page order. We hide these. */
  sources: Element[];
  list: StepList;
}

/** A checklist we built, with the author's elements it replaces. */
interface Built {
  wrapper: HTMLElement;
  body: HTMLElement;
  button: HTMLButtonElement;
  sources: Element[];
  showingOriginal: boolean;
}

interface Active {
  root: Element;
  token: string;
  built: Built[];
}

/** Where we never look: forms and editable text (never altered), and page furniture. */
const SKIP_ANCESTORS =
  'form, [contenteditable]:not([contenteditable="false"]), [id^="iic-"], nav, aside, footer, menu, ' +
  '[role="navigation"], [role="complementary"], [role="contentinfo"], [role="form"]';

/** Paragraphs inside these are part of something else (a table cell, a list item), not instructions. */
const NESTED_PARAGRAPH_PARENTS = 'li, td, th, blockquote, figure, dd, dt';

// ---------------------------------------------------------------------------------------------
// Finding instructions on the page (reads the page, changes nothing)
// ---------------------------------------------------------------------------------------------

/** The text of each <br>-separated line inside one element, whitespace tidied, empties dropped. */
function linesOf(el: Element): string[] {
  const copy = el.cloneNode(true) as Element; // never edit the live page to read it
  copy.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  return (copy.textContent ?? '').split('\n').map(tidy).filter((l) => l !== '');
}

/** A real <ol>: every <li> is a step. Uncertain shapes (custom start, reversed, empty items) are skipped. */
function fromOrderedList(ol: HTMLOListElement): Candidate | null {
  if (ol.closest('ol, ul') !== ol && ol.parentElement?.closest('ol, ul')) return null; // nested list
  if (ol.start !== 1 || ol.reversed) return null;
  const items = [...ol.children].filter((c): c is HTMLLIElement => c.tagName === 'LI');
  if (items.length < 2 || items.length !== ol.children.length) return null;
  const steps = items.map((li) => tidy(li.textContent ?? ''));
  if (steps.some((s) => s === '')) return null;
  return { sources: [ol], list: { lead: [], steps, trail: [] } };
}

/** One paragraph on its own: <br> lines, or numbers / first-then-finally typed in the text. */
function fromParagraph(p: Element): Candidate | null {
  const lines = linesOf(p);
  let list: StepList | null = null;
  if (lines.length >= 2) {
    list = detectNumbered(lines);
    if (!list) {
      const rest = detectNumbered(lines.slice(1)); // one lead-in line, then numbered lines
      if (rest) list = { ...rest, lead: [lines[0]!] };
    }
    list ??= detectSequence(lines);
  } else if (lines.length === 1) {
    list = detectInParagraph(lines[0]!);
  }
  return list ? { sources: [p], list } : null;
}

/** Neighbouring paragraphs that each start like a step ("Step 1: ...", "Then ..."). */
function fromParagraphRun(first: Element): Candidate | null {
  const run: Element[] = [];
  for (let el: Element | null = first; el && el.tagName === 'P'; el = el.nextElementSibling) {
    const lines = linesOf(el);
    if (lines.length !== 1 || !looksLikeStepStart(lines[0]!)) break;
    run.push(el);
  }
  if (run.length < 2) return null;
  const texts = run.map((p) => tidy(p.textContent ?? ''));
  const list = detectNumbered(texts) ?? detectSequence(texts);
  // For a run, every paragraph must BE a step: a lead or trail would mean unrelated paragraphs.
  return list && list.lead.length === 0 && list.trail.length === 0 ? { sources: run, list } : null;
}

function findCandidates(root: Element): Candidate[] {
  const found: Candidate[] = [];
  const used = new Set<Element>();
  for (const el of root.querySelectorAll<Element>('ol, p')) {
    if (used.has(el) || el.closest(SKIP_ANCESTORS)) continue;
    let candidate: Candidate | null = null;
    if (el.tagName === 'OL') {
      candidate = fromOrderedList(el as HTMLOListElement);
    } else if (!el.parentElement?.closest(NESTED_PARAGRAPH_PARENTS)) {
      candidate = fromParagraph(el) ?? fromParagraphRun(el);
    }
    if (!candidate) continue;
    for (const s of candidate.sources) used.add(s);
    found.push(candidate);
  }
  return found;
}

// ---------------------------------------------------------------------------------------------
// The module
// ---------------------------------------------------------------------------------------------

export function createSteps() {
  let ctx: ModuleContext | null = null;
  let active: Active | null = null;
  let stopListening: (() => void) | null = null;
  let starts = 0;
  /** Ticked boxes, remembered in memory only. Key: set number, step number and the step's text. */
  const ticks = new Set<string>();
  /** Which sets were showing the original when the view changed, so we can keep that. */
  const originalSets = new Set<number>();
  /** The reading we found nothing in, so the notice shows once, not on every apply(). */
  let failedOn: Element | null | undefined;

  const tickKey = (set: number, index: number, text: string) => `${set}|${index}|${text}`;

  /** Remove everything this run added. The author's elements get their original attributes back. */
  function stop(): void {
    if (active) {
      for (const b of active.built) {
        for (const s of b.sources) {
          if (s.getAttribute(HIDDEN_ATTR) === active.token) s.removeAttribute(HIDDEN_ATTR);
        }
        b.wrapper.remove();
      }
    }
    active = null;
    ctx?.style.removeRules(RULES);
  }

  /** Make one checklist element for one set of instructions. */
  function build(doc: Document, candidate: Candidate, set: number, total: number, token: string): Built {
    const wrapper = doc.createElement('div');
    wrapper.id = `iic-steps-${starts}-${set}`; // iic- prefix: Core's blocksIn() ignores it
    wrapper.setAttribute('data-iic-steps', '');
    wrapper.setAttribute('role', 'group');
    wrapper.setAttribute('aria-label', MESSAGES.groupLabel(set + 1, total));

    const button = doc.createElement('button');
    button.type = 'button';
    button.setAttribute('data-iic-steps-toggle', '');
    button.textContent = MESSAGES.showOriginal;

    const body = doc.createElement('div');
    body.setAttribute('data-iic-steps-body', '');
    const paragraph = (text: string) => {
      const p = doc.createElement('p');
      p.textContent = text;
      return p;
    };
    for (const text of candidate.list.lead) body.append(paragraph(text));

    const ol = doc.createElement('ol');
    candidate.list.steps.forEach((text, i) => {
      const li = doc.createElement('li');
      const box = doc.createElement('input');
      box.type = 'checkbox';
      box.id = `${wrapper.id}-${i}`;
      box.checked = ticks.has(tickKey(set, i, text));
      const label = doc.createElement('label');
      label.htmlFor = box.id;
      label.textContent = text; // textContent, never innerHTML: page text can never become markup
      box.addEventListener('change', () => {
        const key = tickKey(set, i, text);
        if (box.checked) ticks.add(key);
        else ticks.delete(key);
      });
      li.append(box, label);
      ol.append(li);
    });
    body.append(ol);
    for (const text of candidate.list.trail) body.append(paragraph(text));
    wrapper.append(button, body);

    const built: Built = { wrapper, body, button, sources: candidate.sources, showingOriginal: false };
    button.addEventListener('click', () => setOriginal(built, !built.showingOriginal, token));
    return built;
  }

  /** Switch one set between the checklist and the author's own text. Focus stays on the button. */
  function setOriginal(b: Built, showOriginal: boolean, token: string): void {
    b.showingOriginal = showOriginal;
    b.body.hidden = showOriginal;
    b.button.textContent = showOriginal ? MESSAGES.showChecklist : MESSAGES.showOriginal;
    for (const s of b.sources) {
      if (showOriginal) s.removeAttribute(HIDDEN_ATTR);
      else s.setAttribute(HIDDEN_ATTR, token);
    }
    ctx?.announce(showOriginal ? MESSAGES.originalShown : MESSAGES.checklistShown);
  }

  function start(): void {
    if (!ctx) return;
    const root = ctx.detect.contentRoot();
    // A copy of the page (reading view) may carry a checklist from before: remove stale ones.
    root?.querySelectorAll('[data-iic-steps]').forEach((el) => el.remove());
    const candidates = root ? findCandidates(root) : [];
    if (!root || candidates.length === 0) {
      if (failedOn !== root) ctx.notify(MESSAGES.none, 'info');
      failedOn = root;
      return;
    }
    failedOn = undefined;

    const token = `s${++starts}`;
    ctx.style.addRules(RULES, rulesFor(token));
    const doc = root.ownerDocument;
    const built = candidates.map((c, set) => {
      const b = build(doc, c, set, candidates.length, token);
      c.sources[0]!.before(b.wrapper);
      for (const s of c.sources) s.setAttribute(HIDDEN_ATTR, token);
      if (originalSets.has(set)) setOriginal(b, true, token);
      return b;
    });
    active = { root, token, built };
    const total = candidates.reduce((n, c) => n + c.list.steps.length, 0);
    ctx.announce(MESSAGES.found(total, candidates.length));
  }

  /** Reading mode opened or closed: rebuild on the new text, keeping ticks and "Show original". */
  function onViewChanged(): void {
    if (!active) return;
    originalSets.clear();
    active.built.forEach((b, i) => b.showingOriginal && originalSets.add(i));
    stop();
    start();
    originalSets.clear();
  }

  return defineModule({
    id: STEPS_ID,
    owner: 'B',
    apiVersion: 1,
    title: 'Steps',
    group: 'reading',
    settings: [{ key: 'enabled', type: 'boolean', default: false }],
    controls: [
      {
        kind: 'toggle',
        setting: 'enabled',
        label: 'Show steps as a checklist',
        description: 'Turn numbered instructions into a checklist',
      },
    ],

    init(context: ModuleContext) {
      ctx = context;
      stopListening = context.bus.on('view:changed', onViewChanged);
    },

    apply(settings: ModuleSettings) {
      if (!ctx) return;
      if (settings.enabled !== true) {
        if (active) stop();
        ticks.clear(); // turning off starts the next time from empty boxes
        failedOn = undefined;
        return;
      }
      // Idempotent: already showing steps on the current reading, so nothing to do.
      if (active && active.root.isConnected && active.root === ctx.detect.contentRoot()) return;
      if (active) stop();
      start();
    },

    teardown() {
      stopListening?.();
      stopListening = null;
      stop();
      ticks.clear();
      originalSets.clear();
      ctx = null;
    },
  });
}

/**
 * CSS for the checklist. `!important` because Core wraps rules in `@layer iic`, where a normal
 * page rule would otherwise win. Colours are inherited, never set, so Company A's colour and
 * contrast tokens keep working. Nothing here removes the browser's focus outline.
 */
function rulesFor(token: string): string {
  return `
[${HIDDEN_ATTR}="${token}"] {
  display: none !important;
}
[data-iic-steps] {
  margin: 1em 0 !important;
  padding: 0.75em 1em !important;
  border: 2px solid currentColor !important;
  border-radius: 0.5em !important;
}
[data-iic-steps] button {
  font: inherit !important;
  min-height: 2.75em !important;
  padding: 0.25em 1em !important;
  cursor: pointer !important;
}
[data-iic-steps] ol {
  margin: 0.75em 0 0 !important;
  padding-left: 1.75em !important;
}
[data-iic-steps] li {
  margin: 0.5em 0 !important;
}
[data-iic-steps] input[type="checkbox"] {
  width: 1.25em !important;
  height: 1.25em !important;
  margin: 0 0.5em 0 0 !important;
  vertical-align: middle !important;
}
`;
}

export const steps = createSteps();
