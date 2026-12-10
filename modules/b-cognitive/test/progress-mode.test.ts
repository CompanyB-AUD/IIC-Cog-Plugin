import {
  ModuleRegistry,
  PrefsStore,
  READING_ANCHOR,
  StyleService,
  blocksIn,
  defineModule,
  type IicModule,
  type ModuleContext,
  type ProgressSnapshot,
  type StorageAreaLike,
} from '@iic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHUNKING_ID, HIDDEN_ATTR, createChunking } from '../src/chunking/chunking-mode';
import { PROGRESS_ID, createProgress, progress } from '../src/progress';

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

function paragraph(words: number, seed: string): string {
  return `<p>${Array.from({ length: words }, (_, i) => `${seed}${i}`).join(' ')}</p>`;
}

/** A 2,000+ word reading with eight labelled sections (AC-E5.3). */
function longReading(): string {
  const sections = Array.from(
    { length: 8 },
    (_, s) =>
      `<h2>Section heading ${s + 1}</h2>${Array.from({ length: 5 }, (_, p) => paragraph(55, `s${s}p${p}w`)).join('')}`,
  ).join('');
  return `<nav><ul><li>Courses</li></ul></nav><main id="content"><h1>Long reading</h1>${paragraph(20, 'introw')}${sections}</main>`;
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

async function setup(html = longReading()) {
  document.body.innerHTML = html;
  const original = document.body.innerHTML;
  const chunking = createChunking();
  const readingProgress = createProgress();
  const probe = busProbe();
  const modules = [chunking, probe.module, readingProgress];
  const prefs = new PrefsStore(
    new MemoryStorage(),
    Object.fromEntries(modules.map((m) => [m.id, m.settings])),
  );
  await prefs.load();

  const snapshots: Array<ProgressSnapshot | null> = [];
  const registry = new ModuleRegistry(prefs, new StyleService(document), {
    notify: () => {},
    announce: () => {},
  });
  registry.on('progress:changed', (snapshot) => snapshots.push(snapshot));
  for (const m of modules) registry.register(m);
  await registry.start();

  const last = () => snapshots.at(-1);
  const set = async (id: string, key: string, value: boolean | number) => {
    await prefs.setValue(id, key, value);
    await registry.applyOne(id);
  };
  const action = (id: 'next' | 'previous') => registry.runAction(CHUNKING_ID, id);
  return { chunking, readingProgress, probe, prefs, registry, snapshots, last, set, action, original };
}

const main = () => document.querySelector('main')!;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.querySelectorAll('style[data-iic-style]').forEach((el) => el.remove());
  document.documentElement.removeAttribute('style');
});

describe('b.progress module', () => {
  it('declares a toggle and a reading-speed slider through the shared contract', () => {
    expect(progress.id).toBe(PROGRESS_ID);
    expect(progress.owner).toBe('B');
    expect(progress.group).toBe('reading');
    expect(progress.controls.map((c) => c.kind)).toEqual(['toggle', 'slider']);
    expect(progress.settings).toEqual([
      expect.objectContaining({ key: 'showProgress', type: 'boolean', default: false }),
      expect.objectContaining({ key: 'wpm', type: 'number', default: 200, min: 100, max: 400, step: 25 }),
    ]);
  });

  it('is off by default and publishes no progress strip', async () => {
    const { registry, last } = await setup();
    expect(registry.statusOf(PROGRESS_ID)).toBe('active');
    expect(last()).toBeNull();
  });

  it('starts with zero progress for the whole reading when only progress is on', async () => {
    const { set, last } = await setup();
    await set(PROGRESS_ID, 'showProgress', true);

    const snapshot = last()!;
    expect(snapshot).toMatchObject({
      percent: 0,
      chunkActive: false,
      sectionText: null,
      wpm: 200,
      hasPrevious: false,
      hasNext: false,
    });
    expect(snapshot.totalWords).toBeGreaterThanOrEqual(2000);
    expect(snapshot.timeText).toMatch(/^about \d+ min left$/);
  });

  it('shows no strip when the page has no reading text', async () => {
    const { set, last } = await setup('<main></main>');
    await set(PROGRESS_ID, 'showProgress', true);
    expect(last()).toBeNull();
  });

  it('updates the progress bar as chunk navigation moves through a 2,000+ word reading (AC-E5.3)', async () => {
    const { set, action, last, snapshots } = await setup();
    await set(CHUNKING_ID, 'enabled', true);
    await set(PROGRESS_ID, 'showProgress', true);

    const first = last()!;
    expect(first).toMatchObject({
      chunkActive: true,
      hasPrevious: false,
      hasNext: true,
      sectionText: 'Section 1 of 9: Long reading',
    });
    expect(first.percent).toBeLessThan(10);
    expect(first.totalWords).toBeGreaterThanOrEqual(2000);

    await action('next');
    const second = last()!;
    expect(second.sectionText).toBe('Section 2 of 9: Section heading 1');
    expect(second.percent).toBeGreaterThan(first.percent);
    expect(second.wordsRemaining).toBeLessThan(first.wordsRemaining);
    expect(second.hasPrevious).toBe(true);

    for (let i = 2; i < 9; i++) await action('next');
    const end = last()!;
    expect(end).toMatchObject({
      percent: 100, // the bar shows the position through the last section
      sectionText: 'Section 9 of 9: Section heading 8',
      hasNext: false,
    });
    // Time left still covers the section being read, so it is not "Done" on arrival.
    expect(end.wordsRemaining).toBeGreaterThan(0);
    expect(end.timeText).toMatch(/^about \d+ min left$/);

    // Every emitted strip names a section and never goes backwards.
    const chunkSnapshots = snapshots.filter((s): s is ProgressSnapshot => s?.chunkActive === true);
    expect(chunkSnapshots.length).toBeGreaterThanOrEqual(9);
    expect(chunkSnapshots.every((s) => Boolean(s.sectionText))).toBe(true);
    for (let i = 1; i < chunkSnapshots.length; i++) {
      expect(chunkSnapshots[i]!.percent).toBeGreaterThanOrEqual(chunkSnapshots[i - 1]!.percent);
    }
  });

  it('re-estimates the remaining time when the reading speed changes', async () => {
    const { set, action, last } = await setup();
    await set(CHUNKING_ID, 'enabled', true);
    await set(PROGRESS_ID, 'showProgress', true);
    await action('next');
    await action('next');

    const at200 = last()!;
    await set(PROGRESS_ID, 'wpm', 100);
    const at100 = last()!;

    expect(at200.wpm).toBe(200);
    expect(at100.wpm).toBe(100);
    expect(at100.minutesLeft).toBeGreaterThan(at200.minutesLeft);
    expect(at100.wordsRemaining).toBe(at200.wordsRemaining);
  });

  it('hides the strip when turned off and falls back to scroll progress when sections stop', async () => {
    const { set, last } = await setup();
    await set(CHUNKING_ID, 'enabled', true);
    await set(PROGRESS_ID, 'showProgress', true);
    expect(last()?.chunkActive).toBe(true);

    await set(CHUNKING_ID, 'enabled', false);
    expect(last()).toMatchObject({ chunkActive: false, sectionText: null, percent: 0 });
    expect(last()!.totalWords).toBeGreaterThanOrEqual(2000);

    await set(PROGRESS_ID, 'showProgress', false);
    expect(last()).toBeNull();
  });

  it('keeps the same section when reading mode replaces the page with a copy', async () => {
    const { set, action, probe, last } = await setup();
    await set(CHUNKING_ID, 'enabled', true);
    await set(PROGRESS_ID, 'showProgress', true);
    await action('next'); // Section 2: Section heading 1

    const view = document.createElement('div');
    view.setAttribute('data-iic-reading-view', '');
    view.innerHTML = main().innerHTML; // carries stale chunk attributes, like a real clone would
    blocksIn(main()).forEach((_, i) => blocksIn(view)[i]!.setAttribute(READING_ANCHOR, String(i)));
    document.body.append(view);
    probe.ctx().bus.emit('view:changed', { root: view });

    expect(last()).toMatchObject({
      chunkActive: true,
      sectionText: 'Section 2 of 9: Section heading 1',
    });
    expect(last()!.totalWords).toBeGreaterThanOrEqual(2000);
  });

  it('teardown publishes no progress and leaves the page exactly as it was', async () => {
    const { set, action, registry, last, original } = await setup();
    await set(CHUNKING_ID, 'enabled', true);
    await set(PROGRESS_ID, 'showProgress', true);
    await action('next');
    expect(document.querySelectorAll(`[${HIDDEN_ATTR}]`).length).toBeGreaterThan(0);

    await registry.stopAll();

    expect(last()).toBeNull();
    expect(document.body.innerHTML).toBe(original);
    expect(document.querySelectorAll('style[data-iic-style]')).toHaveLength(0);
  });
});
