import { ModuleRegistry, PrefsStore, READING_ANCHOR, StyleService, blocksIn, defineModule, type IicModule, type ModuleContext, type StorageAreaLike } from '@iic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAND_ID, RULER_ID, RULER_MESSAGES as MESSAGES, createReadingRuler, groupIntoLines, type LineBox } from '../src/ruler';

class MemoryStorage implements StorageAreaLike {
  private data: Record<string, unknown> = {};
  async get(key: string) {
    return key in this.data ? { [key]: structuredClone(this.data[key]) } : {};
  }
  async set(items: Record<string, unknown>) {
    Object.assign(this.data, structuredClone(items));
  }
  onChanged() {
    return () => {};
  }
}

/**
 * Fake layout, because jsdom has none: block i starts at 40 + 100·i px and has as many 20 px
 * lines as its data-lines attribute says (default 2). A block marked data-gone is hidden.
 * `scroll` shifts everything up, like a scrolled window.
 */
let scroll = 0;
const fakeMeasure = (block: Element): LineBox[] => {
  if (block.hasAttribute('data-gone')) return [];
  const all = [...block.ownerDocument.querySelectorAll('main p, main h1, main h2, main li, [data-view] p')];
  const i = all.indexOf(block);
  const count = Number(block.getAttribute('data-lines') ?? 2);
  return Array.from({ length: count }, (_, l) => ({ top: 40 + 100 * i + 20 * l - scroll, bottom: 58 + 100 * i + 20 * l - scroll, left: 10, right: 600 }));
};

const PAGE = `
  <nav><a href="#">Course menu</a></nav>
  <main>
    <h1>Week 3</h1>
    <p data-lines="3">First paragraph with three lines.</p>
    <p>Second paragraph with <a href="#x">a link</a>.</p>
    <p>Third paragraph.</p>
  </main>
  <input id="notes">`;

function probe(): { module: IicModule; ctx: () => ModuleContext } {
  let c: ModuleContext | null = null;
  const module = defineModule({
    id: 'stub.probe', owner: 'B', apiVersion: 1, title: 'Probe', group: 'tools', settings: [], controls: [],
    init(x) { c = x; }, apply() {}, teardown() {},
  });
  return { module, ctx: () => c! };
}

const running: ModuleRegistry[] = [];

async function setup(html = PAGE) {
  document.body.innerHTML = html;
  const ruler = createReadingRuler({ doc: document, measure: fakeMeasure });
  const p = probe();
  const modules = [ruler, p.module];
  const prefs = new PrefsStore(new MemoryStorage(), Object.fromEntries(modules.map((m) => [m.id, m.settings])));
  await prefs.load();
  const announced: string[] = [];
  const notices: string[] = [];
  const registry = new ModuleRegistry(prefs, new StyleService(document), { notify: (m) => notices.push(m), announce: (m) => announced.push(m) });
  for (const m of modules) registry.register(m);
  await registry.start();
  running.push(registry);
  const setOn = async (on: boolean) => {
    await prefs.setValue(RULER_ID, 'enabled', on);
    await registry.applyOne(RULER_ID);
  };
  return { registry, prefs, announced, notices, setOn, probe: p };
}

const band = () => document.getElementById(BAND_ID);
const bandTop = () => Number.parseFloat(band()!.style.top);
const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};

beforeEach(() => {
  scroll = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  window.scrollBy = vi.fn() as unknown as typeof window.scrollBy;
});
afterEach(async () => {
  // Each test's ruler listens on the shared document: stop it so the next test starts clean.
  for (const r of running.splice(0)) await r.stopAll();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.querySelectorAll('style[data-iic-style]').forEach((s) => s.remove());
});

describe('groupIntoLines', () => {
  it('joins fragments on the same line (a link, a bold word) and orders lines top to bottom', () => {
    const lines = groupIntoLines([
      { top: 30, bottom: 48, left: 10, right: 200 },
      { top: 10, bottom: 28, left: 10, right: 100 },
      { top: 11, bottom: 27, left: 100, right: 160 }, // a link on line 1
      { top: 0, bottom: 0, left: 0, right: 0 }, // empty fragment
    ]);
    expect(lines).toEqual([
      { top: 10, bottom: 28, left: 10, right: 160 },
      { top: 30, bottom: 48, left: 10, right: 200 },
    ]);
  });
});

describe('b.reading-ruler', () => {
  it('is off by default and adds nothing to the page', async () => {
    await setup();
    expect(band()).toBeNull();
    expect(document.querySelectorAll('style[data-iic-style]')).toHaveLength(0);
  });

  it('turns on at the first visible line, hidden from screen readers and never taking clicks', async () => {
    const { setOn, announced } = await setup();
    await setOn(true);
    expect(band()).not.toBeNull();
    expect(band()!.getAttribute('aria-hidden')).toBe('true');
    expect(band()!.hidden).toBe(false);
    expect(bandTop()).toBe(38); // first line of the h1, minus 2px padding
    expect(document.querySelector(`style[data-iic-style="${RULER_ID}/ruler"]`)?.textContent).toContain('pointer-events: none');
    expect(announced.at(-1)).toBe(MESSAGES.on);
    // The band is never counted as a reading paragraph.
    expect(blocksIn(document.body)).not.toContain(band());
  });

  it('moves line by line with Up and Down, crossing paragraphs, and stops at both ends', async () => {
    const { setOn, announced } = await setup();
    await setOn(true);
    const tops: number[] = [];
    for (let i = 0; i < 10; i++) {
      expect(key('ArrowDown').defaultPrevented).toBe(true);
      tops.push(bandTop());
    }
    // h1 has 2 lines; p1 has 3; p2 and p3 have 2: 9 lines, so we start on line 1 and can go down 8 times.
    expect(tops.slice(0, 8)).toEqual([58, 138, 158, 178, 238, 258, 338, 358]);
    expect(tops[9]).toBe(358);
    expect(announced.filter((m) => m === MESSAGES.end)).toHaveLength(1); // announced once, not on every press

    key('ArrowUp');
    expect(bandTop()).toBe(338);
  });

  it('leaves the arrow keys to text fields, controls, the toolbar and shortcuts', async () => {
    const { setOn } = await setup(`${PAGE}<div id="iic-toolbar-host"><button>x</button></div><div role="slider" tabindex="0" id="s"></div>`);
    await setOn(true);
    const start = bandTop();
    expect(key('ArrowDown', {}, document.getElementById('notes')!).defaultPrevented).toBe(false);
    expect(key('ArrowDown', {}, document.querySelector('#iic-toolbar-host button')!).defaultPrevented).toBe(false);
    expect(key('ArrowDown', {}, document.getElementById('s')!).defaultPrevented).toBe(false);
    for (const mod of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const) {
      expect(key('ArrowDown', { [mod]: true }).defaultPrevented).toBe(false);
    }
    expect(key('ArrowLeft').defaultPrevented).toBe(false);
    document.getElementById('notes')!.focus();
    expect(key('ArrowDown').defaultPrevented).toBe(false);
    expect(bandTop()).toBe(start);
  });

  it('follows the mouse over the reading, and stays put over the menu', async () => {
    const { setOn } = await setup();
    await setOn(true);
    const p2 = document.querySelectorAll('main p')[1]!;
    p2.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 260 }) as PointerEvent);
    expect(bandTop()).toBe(258);
    document.querySelector('nav a')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 10 }) as PointerEvent);
    expect(bandTop()).toBe(258);
  });

  it('skips hidden blocks (a section that is not shown)', async () => {
    const { setOn } = await setup();
    document.querySelectorAll('main p')[1]!.setAttribute('data-gone', '');
    await setOn(true);
    for (let i = 0; i < 5; i++) key('ArrowDown'); // h1 line 2, p1 ×3, then p3 (p2 skipped)
    expect(bandTop()).toBe(338);
  });

  it('starts from the screen again after the reader scrolled away', async () => {
    const { setOn } = await setup();
    await setOn(true);
    scroll = 250; // the reader used the scroll bar: the band's line (the h1) is now off screen
    key('ArrowDown');
    // p2's first line is cut off at the top (40 + 200 - 250 = -10), so the first FULLY visible
    // line is p2's second line at 10 px; the band goes there (minus 2 px padding).
    expect(bandTop()).toBe(8);
  });

  it('is idempotent and survives other features applying', async () => {
    const { setOn, registry } = await setup();
    await setOn(true);
    await registry.applyAll();
    await registry.applyAll();
    expect(document.querySelectorAll(`#${BAND_ID}`)).toHaveLength(1);
    key('ArrowDown');
    expect(bandTop()).toBe(58); // one step, so one listener
  });

  it('turning off, reset and teardown remove the band, its rules and its listeners', async () => {
    const original = (() => {
      document.body.innerHTML = PAGE;
      return document.body.innerHTML;
    })();
    let s = await setup();
    await s.setOn(true);
    await s.setOn(false);
    expect(band()).toBeNull();
    expect(document.querySelectorAll('style[data-iic-style]')).toHaveLength(0);
    expect(key('ArrowDown').defaultPrevented).toBe(false);
    expect(document.body.innerHTML).toBe(original);
    expect(s.announced.at(-1)).toBe(MESSAGES.off);

    s = await setup();
    await s.setOn(true);
    await s.prefs.resetModule(RULER_ID);
    await s.registry.applyOne(RULER_ID);
    expect(band()).toBeNull();

    s = await setup();
    await s.setOn(true);
    await s.registry.stopAll();
    expect(band()).toBeNull();
    expect(key('ArrowDown').defaultPrevented).toBe(false);
  });

  it('follows reading mode to the same paragraph', async () => {
    const { setOn, probe } = await setup();
    await setOn(true);
    for (let i = 0; i < 5; i++) key('ArrowDown'); // into p2 (block 2)
    const view = document.createElement('div');
    view.setAttribute('data-iic-reading-view', '');
    view.setAttribute('data-view', '');
    view.innerHTML = '<p>Copy of h1</p><p>Copy of p1</p><p>Copy of p2</p><p>Copy of p3</p>';
    blocksIn(view).forEach((b, i) => b.setAttribute(READING_ANCHOR, String(i)));
    document.body.append(view);
    probe.ctx().bus.emit('view:changed', { root: view });
    // In the fake layout the copy's third paragraph is item 6 of the measured list: 40 + 600 - 2.
    expect(bandTop()).toBe(638);
  });

  it('explains once when there is no reading text', async () => {
    const { setOn, registry, notices } = await setup('<main></main>');
    await setOn(true);
    await registry.applyAll();
    expect(notices).toEqual([MESSAGES.noText]);
    expect(band()).toBeNull();
  });
});
