/**
 * Tests for the "Instructions as steps" module (b.steps, #32).
 *
 * They run the module through Core's REAL registry, preferences store and style service (with
 * an in-memory stand-in for chrome.storage), the same way the chunking tests do.
 *
 * What is protected here:
 *   - AC-E5.5: every step the author wrote shows up, on all three labelled samples;
 *   - the original wording and order are kept, and the original stays one button away;
 *   - when the text is unclear nothing changes;
 *   - ticks live in memory only: nothing is written to any storage;
 *   - turning off, reset and teardown put the page back exactly as it was.
 */
import {
  ModuleRegistry,
  PrefsStore,
  StyleService,
  blocksIn,
  defineModule,
  type IicModule,
  type ModuleContext,
  type StorageAreaLike,
} from '@iic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIDDEN_ATTR, MESSAGES, STEPS_ID, createSteps } from '../src/steps/steps-mode';
import { ALL_SAMPLES, SAMPLE_FIRST_THEN_FINALLY, SAMPLE_LIST, SAMPLE_NUMBERED_TEXT } from './fixtures/instruction-samples';

/** In-memory chrome.storage.local stand-in. */
class MemoryStorage implements StorageAreaLike {
  private data: Record<string, unknown> = {};
  private listeners = new Set<(v: unknown) => void>();
  async get(key: string) {
    return key in this.data ? { [key]: structuredClone(this.data[key]) } : {};
  }
  async set(items: Record<string, unknown>) {
    for (const [k, v] of Object.entries(items)) {
      this.data[k] = structuredClone(v);
      for (const l of this.listeners) l(structuredClone(v));
    }
  }
  onChanged(listener: (v: unknown) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/** Lets a test emit bus events the way reading mode does. */
function busProbe(): { module: IicModule; ctx: () => ModuleContext } {
  let captured: ModuleContext | null = null;
  const module = defineModule({
    id: 'stub.bus-probe',
    owner: 'B',
    apiVersion: 1,
    title: 'Bus probe',
    group: 'tools',
    settings: [],
    controls: [],
    init(c) {
      captured = c;
    },
    apply() {},
    teardown() {},
  });
  return { module, ctx: () => captured! };
}

async function setup(html: string) {
  document.body.innerHTML = html;
  const steps = createSteps();
  const probe = busProbe();
  const modules = [steps, probe.module];
  const prefs = new PrefsStore(new MemoryStorage(), Object.fromEntries(modules.map((m) => [m.id, m.settings])));
  await prefs.load();
  const announced: string[] = [];
  const notices: string[] = [];
  const registry = new ModuleRegistry(prefs, new StyleService(document), {
    notify: (m) => notices.push(m),
    announce: (m) => announced.push(m),
  });
  for (const m of modules) registry.register(m);
  await registry.start();
  const setEnabled = async (on: boolean) => {
    await prefs.setValue(STEPS_ID, 'enabled', on);
    await registry.applyOne(STEPS_ID);
  };
  return { steps, probe, prefs, registry, announced, notices, setEnabled };
}

const main = () => document.querySelector('main')!;
const sets = (root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>('[data-iic-steps]')];
const boxes = (root: ParentNode = document) => [...root.querySelectorAll<HTMLInputElement>('[data-iic-steps] input[type="checkbox"]')];
/** The text a student reads next to each checkbox. */
const labelTexts = (root: ParentNode = document) =>
  boxes(root).map((b) => document.querySelector<HTMLLabelElement>(`label[for="${b.id}"]`)!.textContent!.trim());
const toggleButtons = () => [...document.querySelectorAll<HTMLButtonElement>('[data-iic-steps] button')];
const styleEl = () => document.querySelector<HTMLStyleElement>(`style[data-iic-style="${STEPS_ID}/steps"]`);
const liveToken = () => /data-iic-steps-hidden="([^"]+)"/.exec(styleEl()?.textContent ?? '')?.[1] ?? null;
/** True when the AUTHOR'S own element is hidden by this module's live rule. */
const authorHidden = (el: Element) => liveToken() !== null && el.getAttribute(HIDDEN_ATTR) === liveToken();

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.querySelectorAll('style[data-iic-style]').forEach((el) => el.remove());
  document.documentElement.removeAttribute('style');
  sessionStorage.clear();
  localStorage.clear();
});

describe('b.steps module descriptor', () => {
  it('is a Reading-group toggle named in plain words, off by default', async () => {
    const { steps, registry } = await setup(SAMPLE_LIST.html);
    expect(registry.statusOf(STEPS_ID)).toBe('active');
    expect(steps.owner).toBe('B');
    expect(steps.group).toBe('reading');
    expect(steps.settings).toEqual([{ key: 'enabled', type: 'boolean', default: false }]);
    expect(steps.controls).toEqual([
      {
        kind: 'toggle',
        setting: 'enabled',
        label: 'Show steps as a checklist',
        description: 'Turn numbered instructions into a checklist',
      },
    ]);
    // Off by default: the page is untouched.
    expect(sets().length).toBe(0);
    expect(styleEl()).toBeNull();
  });
});

describe('AC-E5.5: finds every step the author wrote, on all three samples', () => {
  it.each(ALL_SAMPLES.map((s) => [s.label, s] as const))('%s', async (_label, sample) => {
    const { setEnabled, announced } = await setup(sample.html);
    await setEnabled(true);

    expect(sets().length).toBe(1);
    expect(labelTexts()).toEqual(sample.steps); // all of them, in order, author's words
    expect(announced.at(-1)).toBe(MESSAGES.found(sample.steps.length, 1));
  });

  it('keeps a lead-in and a closing note as plain paragraphs around the checklist', async () => {
    let s = await setup(SAMPLE_NUMBERED_TEXT.html);
    await s.setEnabled(true);
    expect(sets()[0]!.querySelector('[data-iic-steps-body] > p:first-child')!.textContent).toBe(SAMPLE_NUMBERED_TEXT.lead);

    document.body.innerHTML = '';
    s = await setup(SAMPLE_FIRST_THEN_FINALLY.html);
    await s.setEnabled(true);
    expect(sets()[0]!.querySelector('[data-iic-steps-body] > p:last-child')!.textContent).toBe(SAMPLE_FIRST_THEN_FINALLY.trail);
  });
});

describe('other explicit shapes', () => {
  it('numbered lines separated by <br> inside one paragraph', async () => {
    const { setEnabled } = await setup('<main><p>1. Read.<br>2. Write.<br>3. Send.</p></main>');
    await setEnabled(true);
    expect(labelTexts()).toEqual(['Read.', 'Write.', 'Send.']);
  });

  it('consecutive paragraphs that each start with a number', async () => {
    const { setEnabled } = await setup('<main><p>Step 1: Read.</p><p>Step 2: Write.</p><p>Step 3: Send.</p></main>');
    await setEnabled(true);
    expect(labelTexts()).toEqual(['Read.', 'Write.', 'Send.']);
    expect([...document.querySelectorAll('main > p')].every((p) => authorHidden(p))).toBe(true);
  });

  it('consecutive paragraphs: first / then / finally', async () => {
    const { setEnabled } = await setup('<main><p>First, read.</p><p>Then write.</p><p>Finally, send.</p></main>');
    await setEnabled(true);
    expect(labelTexts()).toEqual(['First, read.', 'Then write.', 'Finally, send.']);
  });

  it('two separate sets of instructions on one page', async () => {
    const { setEnabled, announced } = await setup(
      `<main><ol><li>Do A.</li><li>Do B.</li></ol><p>Some text between.</p><p>First, one. Then two. Finally, three.</p></main>`,
    );
    await setEnabled(true);
    expect(sets().length).toBe(2);
    expect(labelTexts()).toEqual(['Do A.', 'Do B.', 'First, one.', 'Then two.', 'Finally, three.']);
    expect(announced.at(-1)).toBe(MESSAGES.found(5, 2));
  });
});

describe('the checklist is accessible and keyboard friendly', () => {
  it('uses real checkboxes with labels, inside a labelled group, in an ordered list', async () => {
    const { setEnabled } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    const group = sets()[0]!;
    expect(group.id.startsWith('iic-steps-')).toBe(true); // Core ignores iic- ids when it numbers paragraphs
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Steps'); // only one set on the page
    expect(group.querySelector('ol')).not.toBeNull();
    for (const box of boxes()) {
      expect(box.id.startsWith('iic-steps-')).toBe(true);
      expect(document.querySelector(`label[for="${box.id}"]`)).not.toBeNull();
    }
    expect(new Set(boxes().map((b) => b.id)).size).toBe(boxes().length); // unique ids
  });

  it('gives each checklist its own name when a page has several (a real Chrome check showed identical names)', async () => {
    const { setEnabled } = await setup(
      '<main><ol><li>Do A.</li><li>Do B.</li></ol><p>Text.</p><p>First, one. Then two. Finally, three.</p></main>',
    );
    await setEnabled(true);
    expect(sets().map((g) => g.getAttribute('aria-label'))).toEqual(['Steps, set 1 of 2', 'Steps, set 2 of 2']);
  });

  it('adds no key handlers to the page (no page-wide key interception)', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    const addWin = vi.spyOn(window, 'addEventListener');
    const { setEnabled } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    const keyListeners = [...add.mock.calls, ...addWin.mock.calls].filter(([type]) => String(type).startsWith('key'));
    expect(keyListeners).toEqual([]);
  });

  it('does not change what Core counts as paragraphs, so reading position stays correct', async () => {
    const { setEnabled } = await setup(SAMPLE_LIST.html);
    const before = blocksIn(main()).length;
    await setEnabled(true);
    expect(blocksIn(main()).length).toBe(before);
  });
});

describe('"Show original" keeps access to the author\'s own text', () => {
  it('hides the author\'s text while the checklist shows, and puts it back on request', async () => {
    const { setEnabled, announced } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    const ol = main().querySelector('ol:not([data-iic-steps] ol)')!;
    expect(authorHidden(ol)).toBe(true);

    const button = toggleButtons()[0]!;
    expect(button.type).toBe('button');
    expect(button.textContent).toBe(MESSAGES.showOriginal);

    button.click();
    expect(authorHidden(ol)).toBe(false);
    expect(sets()[0]!.querySelector<HTMLElement>('[data-iic-steps-body]')!.hidden).toBe(true);
    expect(button.textContent).toBe(MESSAGES.showChecklist);
    expect(announced.at(-1)).toBe(MESSAGES.originalShown);

    button.click();
    expect(authorHidden(ol)).toBe(true);
    expect(sets()[0]!.querySelector<HTMLElement>('[data-iic-steps-body]')!.hidden).toBe(false);
    expect(button.textContent).toBe(MESSAGES.showOriginal);
    expect(announced.at(-1)).toBe(MESSAGES.checklistShown);
  });

  it('leaves keyboard focus on the button the student pressed', async () => {
    const { setEnabled } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    const button = toggleButtons()[0]!;
    button.focus();
    button.click();
    expect(document.activeElement).toBe(button);
  });

  it('the author\'s text is never edited: same words, same order, same markup', async () => {
    document.body.innerHTML = SAMPLE_FIRST_THEN_FINALLY.html;
    const authorMarkup = main().querySelector('p')!.outerHTML.replace(` ${HIDDEN_ATTR}="s1"`, '');
    const s = await setup(SAMPLE_FIRST_THEN_FINALLY.html);
    await s.setEnabled(true);
    const p = main().querySelector('p:not([data-iic-steps] p)')!;
    expect(p.outerHTML.replace(/ data-iic-steps-hidden="[^"]*"/, '')).toBe(authorMarkup);
  });
});

describe('ticks are kept in memory while the page is open, and nowhere else', () => {
  const tick = (i: number) => boxes()[i]!.click();

  it('ticks stay when the reading view opens and closes (view:changed)', async () => {
    const { setEnabled, probe } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    tick(0);
    tick(2);

    // What reading mode does: a copy of the reading. A real clone also carries our stale checklist.
    const view = document.createElement('div');
    view.setAttribute('data-iic-reading-view', '');
    view.innerHTML = main().innerHTML;
    document.body.append(view);
    probe.ctx().bus.emit('view:changed', { root: view });

    expect(sets(view).length).toBe(1); // stale copy replaced, not duplicated
    expect(sets(main()).length).toBe(0); // the original page carries nothing of ours any more
    expect(boxes(view).map((b) => b.checked)).toEqual([true, false, true, false]);

    view.remove();
    probe.ctx().bus.emit('view:changed', { root: null });
    expect(boxes(main()).map((b) => b.checked)).toEqual([true, false, true, false]);
  });

  it('applying again does not rebuild the checklist or lose ticks', async () => {
    const { setEnabled, registry } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    tick(1);
    const before = document.body.innerHTML;
    await registry.applyAll();
    await registry.applyAll();
    expect(boxes()[1]!.checked).toBe(true);
    expect(document.querySelectorAll('style[data-iic-style]').length).toBe(1);
    expect(sets().length).toBe(1);
    expect(before).toContain('data-iic-steps');
  });

  it('applying again keeps the very same checklist element (no rebuild)', async () => {
    const { setEnabled, registry } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    const first = sets()[0];
    await registry.applyAll();
    expect(sets()[0]).toBe(first);
  });

  it('turning the feature off clears the ticks; turning it on again starts fresh', async () => {
    const { setEnabled } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    tick(0);
    await setEnabled(false);
    await setEnabled(true);
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false, false]);
  });

  it('writes nothing to sessionStorage, localStorage or the preferences store', async () => {
    const { setEnabled, prefs } = await setup(SAMPLE_LIST.html);
    await setEnabled(true);
    tick(0);
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.length).toBe(0);
    expect(JSON.stringify(prefs.getModule(STEPS_ID))).toBe('{"enabled":true}');
  });
});

describe('when the text is unclear, nothing changes', () => {
  it('leaves ordinary prose alone and says so once', async () => {
    const html = '<main><p>First, it matters. It also matters for other reasons.</p><p>Version 2. Then it was released.</p></main>';
    const { setEnabled, registry, notices } = await setup(html);
    const original = document.body.innerHTML;
    await setEnabled(true);
    await registry.applyAll();
    await registry.applyAll();
    expect(document.body.innerHTML).toBe(original);
    expect(notices).toEqual([MESSAGES.none]);
  });

  it('never touches a list inside a form, and keeps typed answers', async () => {
    const html = '<main><form><ol><li>Answer A</li><li>Answer B</li></ol><input name="q" value="my draft"></form></main>';
    const { setEnabled } = await setup(html);
    const original = document.body.innerHTML;
    await setEnabled(true);
    expect(document.body.innerHTML).toBe(original);
    expect(document.querySelector<HTMLInputElement>('input[name="q"]')!.value).toBe('my draft');
  });

  it('ignores an editable area', async () => {
    const html = '<main><div contenteditable="true"><ol><li>One</li><li>Two</li></ol></div></main>';
    const { setEnabled } = await setup(html);
    const original = document.body.innerHTML;
    await setEnabled(true);
    expect(document.body.innerHTML).toBe(original);
  });

  it('leaves a list that starts at another number or counts backwards (we cannot be sure)', async () => {
    const { setEnabled } = await setup('<main><ol start="3"><li>A.</li><li>B.</li></ol><ol reversed><li>C.</li><li>D.</li></ol></main>');
    const original = document.body.innerHTML;
    await setEnabled(true);
    expect(document.body.innerHTML).toBe(original);
  });

  it('shows step text as plain text, never as markup', async () => {
    const { setEnabled } = await setup('<main><ol><li>Type &lt;b&gt;bold&lt;/b&gt; here.</li><li>Then stop.</li></ol></main>');
    await setEnabled(true);
    expect(labelTexts()[0]).toBe('Type <b>bold</b> here.');
    expect(document.querySelectorAll('[data-iic-steps] b').length).toBe(0);
  });

  it('a one-item list is not a set of steps', async () => {
    const { setEnabled } = await setup('<main><ol><li>Only one.</li></ol></main>');
    await setEnabled(true);
    expect(sets().length).toBe(0);
  });
});

describe('turning off, reset and teardown put the page back exactly', () => {
  it.each(ALL_SAMPLES.map((s) => [s.label, s] as const))('%s', async (_label, sample) => {
    document.body.innerHTML = sample.html;
    const original = document.body.innerHTML;

    let s = await setup(sample.html);
    await s.setEnabled(true);
    toggleButtons()[0]!.click(); // even after "Show original"
    await s.setEnabled(false);
    expect(document.body.innerHTML).toBe(original);
    expect(styleEl()).toBeNull();

    s = await setup(sample.html);
    await s.setEnabled(true);
    await s.prefs.resetModule(STEPS_ID);
    await s.registry.applyOne(STEPS_ID);
    expect(document.body.innerHTML).toBe(original);

    s = await setup(sample.html);
    await s.setEnabled(true);
    await s.registry.stopAll();
    expect(document.body.innerHTML).toBe(original);
    expect(styleEl()).toBeNull();
  });
});
