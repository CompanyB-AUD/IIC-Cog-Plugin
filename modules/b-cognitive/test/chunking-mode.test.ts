import {
  ModuleRegistry,
  PrefsStore,
  READING_ANCHOR,
  StyleService,
  blocksIn,
  defineModule,
  type IicModule,
  type ModuleContext,
  type StorageAreaLike,
} from '@iic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHUNKING_ID, HIDDEN_ATTR, MESSAGES, createChunking } from '../src/chunking/chunking-mode';

/** In-memory chrome.storage.local stand-in (copies values like the real one). */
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

const PAGE = `
  <nav><ul><li>Courses</li><li>Grades</li></ul></nav>
  <main>
    <h1>Week 3</h1><p>Intro text.</p>
    <h2>Background</h2><p>First background paragraph.</p><p>Second background paragraph.</p>
    <h2>Method</h2><p>Method text with <a href="#ref">a reference</a>.</p>
    <form><label>Your answer <input name="q" value="my draft"></label></form>
    <ul><li>Step one</li><li>Step two</li></ul>
    <h2>Task</h2><p>Task text.</p>
  </main>`;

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

async function setup(html = PAGE) {
  document.body.innerHTML = html;
  const chunking = createChunking();
  const probe = busProbe();
  const modules = [chunking, probe.module];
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
    await prefs.setValue(CHUNKING_ID, 'enabled', on);
    await registry.applyOne(CHUNKING_ID);
  };
  const action = (id: 'next' | 'previous') => registry.runAction(CHUNKING_ID, id);
  return { chunking, probe, prefs, registry, announced, notices, setEnabled, action };
}

const main = () => document.querySelector('main')!;
const styleEl = () => document.querySelector<HTMLStyleElement>(`style[data-iic-style="${CHUNKING_ID}/sections"]`);
/** The token in the live rule; only attributes with this value hide anything. */
const liveToken = () => /data-iic-chunk-hidden="([^"]+)"/.exec(styleEl()?.textContent ?? '')?.[1] ?? null;
const isHidden = (el: Element) => liveToken() !== null && el.getAttribute(HIDDEN_ATTR) === liveToken();
const shownText = (root: Element) =>
  blocksIn(root)
    .filter((b) => !isHidden(b) && !b.closest(`[${HIDDEN_ATTR}="${liveToken()}"]`))
    .map((b) => b.textContent!.trim());

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  // Core's style service writes into <head>; clear it so tests stay independent.
  document.querySelectorAll('style[data-iic-style]').forEach((el) => el.remove());
  document.documentElement.removeAttribute('style');
});

describe('b.chunking module', () => {
  it('registers through the core registry with a toggle and Previous/Next actions', async () => {
    const { chunking, registry } = await setup();
    expect(registry.statusOf(CHUNKING_ID)).toBe('active');
    expect(chunking.controls.map((c) => (c.kind === 'action' ? c.id : c.kind))).toEqual(['toggle', 'previous', 'next']);
    expect(styleEl()).toBeNull(); // off by default: nothing added to the page
  });

  it('shows only the first section when turned on, and announces it', async () => {
    const { setEnabled, announced } = await setup();
    await setEnabled(true);

    expect(shownText(main())).toEqual(['Week 3', 'Intro text.']);
    expect(styleEl()?.textContent).toContain('display: none !important');
    expect(announced.at(-1)).toBe('Section 1 of 4: Week 3');
    // The course menu outside the reading is never touched.
    expect(document.querySelectorAll(`nav [${HIDDEN_ATTR}]`).length).toBe(0);
  });

  it('moves with Next and Previous, stopping at both ends', async () => {
    const { setEnabled, action, announced } = await setup();
    await setEnabled(true);

    await action('next');
    expect(shownText(main())).toEqual(['Background', 'First background paragraph.', 'Second background paragraph.']);
    expect(announced.at(-1)).toBe('Section 2 of 4: Background');

    await action('next');
    await action('next');
    expect(shownText(main())).toEqual(['Task', 'Task text.']);
    await action('next');
    expect(announced.at(-1)).toBe(MESSAGES.lastSection);
    expect(shownText(main())).toEqual(['Task', 'Task text.']);

    await action('previous');
    expect(announced.at(-1)).toBe('Section 3 of 4: Method');
    await action('previous');
    await action('previous');
    await action('previous');
    expect(announced.at(-1)).toBe(MESSAGES.firstSection);
  });

  it('keeps a whole list together and never changes form fields', async () => {
    const { setEnabled, action } = await setup();
    await setEnabled(true);
    await action('next');
    await action('next');

    expect(shownText(main())).toEqual(['Method', 'Method text with a reference.', 'Step one', 'Step two']);
    const input = document.querySelector<HTMLInputElement>('input[name="q"]')!;
    expect(input.value).toBe('my draft');
    expect(input.hasAttribute(HIDDEN_ATTR)).toBe(false);
  });

  it('shows a form, video or note only with the section it sits in, keeping what was typed', async () => {
    const { setEnabled, action } = await setup();
    const form = document.querySelector('form')!;
    const input = document.querySelector<HTMLInputElement>('input[name="q"]')!;
    const hiddenNow = (el: Element) => isHidden(el);
    await setEnabled(true); // section 1 (Week 3): the form belongs to Method, so it is hidden
    expect(hiddenNow(form)).toBe(true);
    await action('next');
    await action('next'); // Method
    expect(hiddenNow(form)).toBe(false);
    input.value = 'typed in section 3';
    await action('next'); // Task
    expect(hiddenNow(form)).toBe(true);
    await action('previous');
    expect(input.value).toBe('typed in section 3');
    await setEnabled(false);
    expect(form.hasAttribute(HIDDEN_ATTR)).toBe(false);
  });

  it('asks to turn the feature on when Next is pressed while it is off', async () => {
    const { action, announced } = await setup();
    await action('next');
    expect(announced.at(-1)).toBe(MESSAGES.turnOnFirst);
    expect(document.querySelectorAll(`[${HIDDEN_ATTR}]`).length).toBe(0);
  });

  it('opens on the section that holds keyboard focus', async () => {
    const { setEnabled } = await setup();
    document.querySelector<HTMLAnchorElement>('a[href="#ref"]')!.focus();
    await setEnabled(true);
    expect(shownText(main())[0]).toBe('Method');
  });

  it('is idempotent: applying again changes nothing', async () => {
    const { setEnabled, registry } = await setup();
    await setEnabled(true);
    const before = document.body.innerHTML;
    await registry.applyAll();
    await registry.applyAll();
    expect(document.body.innerHTML).toBe(before);
    expect(document.querySelectorAll('style[data-iic-style]').length).toBe(1);
  });

  it('turning off, reset and teardown each leave the page exactly as it was', async () => {
    document.body.innerHTML = PAGE;
    const original = document.body.innerHTML;

    let s = await setup();
    await s.setEnabled(true);
    await s.action('next');
    await s.setEnabled(false);
    expect(document.body.innerHTML).toBe(original);
    expect(styleEl()).toBeNull();

    s = await setup();
    await s.setEnabled(true);
    await s.prefs.resetModule(CHUNKING_ID);
    await s.registry.applyOne(CHUNKING_ID);
    expect(document.body.innerHTML).toBe(original);

    s = await setup();
    await s.setEnabled(true);
    await s.registry.stopAll();
    expect(document.body.innerHTML).toBe(original);
  });

  it('follows reading mode: re-splits the reading view and keeps the same section', async () => {
    const { setEnabled, action, probe } = await setup();
    await setEnabled(true);
    await action('next');
    await action('next'); // Method

    // What reading mode does: a copy of the reading, each block stamped with its original number.
    const view = document.createElement('div');
    view.setAttribute('data-iic-reading-view', '');
    view.innerHTML = main().innerHTML; // carries stale chunk attributes, like a real clone would
    blocksIn(main()).forEach((_, i) => blocksIn(view)[i]!.setAttribute(READING_ANCHOR, String(i)));
    document.body.append(view);
    const tokenBefore = liveToken();
    probe.ctx().bus.emit('view:changed', { root: view });

    expect(liveToken()).not.toBe(tokenBefore); // stale copies no longer hide anything
    expect(shownText(view)).toEqual(['Method', 'Method text with a reference.', 'Step one', 'Step two']);
    // The original page carries no marks from this module any more.
    expect(main().querySelectorAll(`[${HIDDEN_ATTR}]`).length).toBe(0);

    await action('next'); // Task, inside the view
    view.remove();
    probe.ctx().bus.emit('view:changed', { root: null });
    expect(shownText(main())).toEqual(['Task', 'Task text.']);
  });

  it('shows a short reading as one section and says so', async () => {
    const { setEnabled, announced } = await setup('<main><p>Only a little text.</p></main>');
    await setEnabled(true);
    expect(announced.at(-1)).toBe(MESSAGES.oneSection);
    expect(document.querySelectorAll(`[${HIDDEN_ATTR}]`).length).toBe(0);
  });

  it('explains once when there is no reading text, not on every change', async () => {
    const { setEnabled, registry, notices } = await setup('<main></main>');
    await setEnabled(true);
    await registry.applyAll();
    await registry.applyAll();
    expect(notices).toEqual([MESSAGES.noText]);
  });
});
