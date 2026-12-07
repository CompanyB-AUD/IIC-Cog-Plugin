/**
 * Tests for the "Focus modes" module (issue #27): Hide distractions + Spotlight.
 *
 * These run the module through the REAL core pieces (ModuleRegistry, PrefsStore,
 * StyleService), exactly like the reading-mode tests, so they check the behaviour a
 * user would see: settings in, page changes out, and the page restored afterwards.
 *
 * jsdom has no layout engine, so every block's position is faked with `layout()`.
 * That is a test stand-in; real scrolling and layout still need a browser check
 * (listed under "not tested" in docs/testing/27-focus-modes.md).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModuleRegistry, PrefsStore, StyleService, type ModuleContext, type StorageAreaLike } from '@iic/core';
import { createFocusModes } from '../src/focus/focus-modes';

/** In-memory stand-in for chrome.storage.local. */
function memoryArea(): StorageAreaLike {
  const data: Record<string, unknown> = {};
  return {
    get: async (k) => (k in data ? { [k]: data[k] } : {}),
    set: async (items) => void Object.assign(data, items),
    onChanged: () => () => {},
  };
}

/**
 * A small synthetic course page. It has the three things Hide distractions looks for
 * (top banner, side menu, sidebar and footer) and a main reading area for the spotlight.
 * Includes a text field so we can prove typing is never intercepted.
 */
const PAGE = `
  <header class="site">Demo LMS banner</header>
  <nav class="course"><ul><li><a href="#">Course home</a></li></ul></nav>
  <main id="content">
    <article>
      <h1>Week 3</h1>
      <p id="p1">First paragraph.</p>
      <p id="p2">Second paragraph.</p>
      <p id="p3">Third paragraph.</p>
      <label for="note">Notes</label><input id="note" type="text">
    </article>
  </main>
  <aside>Related links</aside>
  <footer>Footer text</footer>`;

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const blocks = () => ['h1', '#p1', '#p2', '#p3'].map($);
const current = () => document.querySelector('[data-iic-spotlight-current]');
const styleEls = (id: string) => document.querySelectorAll(`style[data-iic-style="b.focus/${id}"]`);
const snapshot = () => document.documentElement.outerHTML;

/**
 * Fake layout: block i sits at [i*100 - scrollY, i*100 + 80 - scrollY].
 * `scrollY` is a variable the tests change to simulate scrolling.
 */
let scrollY = 0;
function layout() {
  blocks().forEach((el, i) => {
    el.getBoundingClientRect = () => {
      const top = i * 100 - scrollY;
      return { top, bottom: top + 80, left: 0, right: 600, width: 600, height: 80, x: 0, y: top, toJSON: () => ({}) };
    };
  });
}

/** Every registry a test starts, so afterEach can stop them (real teardown, like leaving the page). */
const started: ModuleRegistry[] = [];

async function setup() {
  const mod = createFocusModes(document);
  const prefs = new PrefsStore(memoryArea(), { [mod.id]: mod.settings });
  await prefs.load();
  const hooks = { notify: vi.fn(), announce: vi.fn() };
  const registry = new ModuleRegistry(prefs, new StyleService(document), hooks, window);
  registry.register(mod);
  await registry.start();
  started.push(registry);
  const set = async (key: 'hideDistractions' | 'spotlight', on: boolean) => {
    await prefs.setValue(mod.id, key, on);
    await registry.applyOne(mod.id);
  };
  return { mod, registry, hooks, set };
}

/** Press Alt+Shift+<arrow> on `target` the way a keyboard user would. */
function press(arrow: 'ArrowDown' | 'ArrowUp', target: Element = document.body, extra: KeyboardEventInit = {}) {
  const ev = new KeyboardEvent('keydown', { key: arrow, altKey: true, shiftKey: true, bubbles: true, cancelable: true, ...extra });
  target.dispatchEvent(ev);
  return ev;
}

beforeEach(() => {
  document.head.innerHTML = '<title>Synthetic page</title>';
  document.body.innerHTML = PAGE;
  document.documentElement.removeAttribute('style');
  scrollY = 0;
  layout();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom does not implement it
});
afterEach(async () => {
  // Stop every module a test started. Without this, a finished test's spotlight would keep
  // listening on the shared document and swallow the next test's key presses.
  for (const registry of started.splice(0)) await registry.stopAll();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('module descriptor (what the toolbar renders)', () => {
  it('declares two toggles in the Focus group with the labels from the design (mockups section 3)', () => {
    const mod = createFocusModes(document);
    expect(mod.id).toBe('b.focus');
    expect(mod.owner).toBe('B');
    expect(mod.group).toBe('focus');
    const labels = mod.controls.map((c) => ('label' in c ? c.label : ''));
    expect(labels).toEqual(['Hide distractions', 'Spotlight']);
    expect(mod.controls.every((c) => c.kind === 'toggle')).toBe(true);
  });
  it('both settings are booleans and OFF by default (nothing changes until the user asks)', () => {
    const mod = createFocusModes(document);
    expect(mod.settings.map((s) => [s.key, s.type, s.default])).toEqual([
      ['hideDistractions', 'boolean', false],
      ['spotlight', 'boolean', false],
    ]);
  });
  it('titles and descriptions say what the feature does, never who it is for (AC-E2.4)', () => {
    const text = JSON.stringify(createFocusModes(document).controls) + createFocusModes(document).title;
    expect(text).not.toMatch(/adhd|dyslex|disab|autis|anxi|cognitive impair/i);
  });
  it('the spotlight description tells people how to move it (the keys are otherwise invisible)', () => {
    const spot = createFocusModes(document).controls[1] as { description?: string } | undefined;
    expect(spot?.description).toMatch(/Alt\+Shift/);
  });
});

describe('Hide distractions', () => {
  it('is off by default and does not touch the page', async () => {
    const before = snapshot();
    await setup();
    expect(snapshot()).toBe(before);
  });

  it('turns on: adds ONE rule set inside @layer iic that dims banners, menus, sidebars and footers', async () => {
    const { set } = await setup();
    await set('hideDistractions', true);
    const el = styleEls('hide-distractions');
    expect(el).toHaveLength(1);
    const css = el[0]?.textContent ?? '';
    expect(css).toContain('@layer iic');
    for (const s of ['nav', 'aside', 'footer', 'body > header']) expect(css).toContain(s);
    expect(css).toMatch(/opacity:\s*0?\.\d+\s*!important/);
  });

  it('DIMS, never removes: no display/visibility rule, and every element is still in the page', async () => {
    const before = document.querySelectorAll('*').length;
    const { set } = await setup();
    await set('hideDistractions', true);
    const css = styleEls('hide-distractions')[0]?.textContent ?? '';
    expect(css).not.toMatch(/display\s*:|visibility\s*:|\bhidden\b/);
    expect(document.querySelectorAll('*').length).toBe(before + 1); // +1 = our <style>
    expect(document.querySelector('nav')).not.toBeNull();
  });

  it('keeps controls reachable: dimmed areas return to full strength on hover and keyboard focus', async () => {
    const { set } = await setup();
    await set('hideDistractions', true);
    const css = styleEls('hide-distractions')[0]?.textContent ?? '';
    expect(css).toMatch(/:hover/);
    expect(css).toMatch(/:focus-within/);
  });

  it("never dims the plugin's own interface", async () => {
    const { set } = await setup();
    await set('hideDistractions', true);
    expect(styleEls('hide-distractions')[0]?.textContent).toContain('[id^="iic-"]');
  });

  it('turns off: leaves NOTHING behind', async () => {
    const before = snapshot();
    const { set } = await setup();
    await set('hideDistractions', true);
    await set('hideDistractions', false);
    expect(snapshot()).toBe(before);
  });

  it('is idempotent: applying "on" twice leaves one rule set', async () => {
    const { set, registry, mod } = await setup();
    await set('hideDistractions', true);
    await registry.applyOne(mod.id);
    expect(styleEls('hide-distractions')).toHaveLength(1);
  });
});

describe('Spotlight', () => {
  it('turns on: marks the reading area and spotlights the first block on screen', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    expect($('main').hasAttribute('data-iic-spotlight-root')).toBe(true);
    expect(current()).toBe($('h1'));
    expect(styleEls('spotlight')).toHaveLength(1);
  });

  it('dims the OTHER blocks by rule, not by editing each one (only one live-page attribute moves)', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    const css = styleEls('spotlight')[0]?.textContent ?? '';
    expect(css).toContain('@layer iic');
    expect(css).toMatch(/\[data-iic-spotlight-root\]/);
    expect(css).toMatch(/:not\(\[data-iic-spotlight-current\]\)/);
    expect(css).toMatch(/opacity:\s*0?\.\d+\s*!important/);
    expect(document.querySelectorAll('[data-iic-spotlight-current]')).toHaveLength(1);
    // the paragraphs themselves carry no marker
    expect($('#p2').getAttributeNames()).toEqual(['id']);
  });

  it('starts on the block the reader is at, not always the top of the page', async () => {
    // At scrollY 190 the h1 (bottom -110) and #p1 (bottom -10) are above the window;
    // #p2 (top 10, bottom 90) is the first block still on screen.
    scrollY = 190;
    const { set } = await setup();
    await set('spotlight', true);
    expect(current()).toBe($('#p2'));
  });

  it('Alt+Shift+ArrowDown moves to the next block, scrolls it into view and says where we are', async () => {
    const { set, hooks } = await setup();
    await set('spotlight', true);
    const ev = press('ArrowDown');
    expect(current()).toBe($('#p1'));
    expect($('#p1').scrollIntoView).toHaveBeenCalled();
    expect(hooks.announce).toHaveBeenLastCalledWith('Part 2 of 4', 'polite');
    expect(ev.defaultPrevented).toBe(true); // we used the key, so the page must not also act on it
  });

  it('Alt+Shift+ArrowUp moves back; both ends stop instead of wrapping', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    press('ArrowUp');
    expect(current()).toBe($('h1')); // already first
    press('ArrowDown'); press('ArrowDown'); press('ArrowDown'); press('ArrowDown'); press('ArrowDown');
    expect(current()).toBe($('#p3')); // last block (the input is not a block)
    press('ArrowUp');
    expect(current()).toBe($('#p2'));
  });

  it('exactly one block is current at any time', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    for (let i = 0; i < 3; i++) {
      press('ArrowDown');
      expect(document.querySelectorAll('[data-iic-spotlight-current]')).toHaveLength(1);
    }
  });

  it('does NOT react to plain arrows (they belong to the page and to screen readers)', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    const ev = press('ArrowDown', document.body, { altKey: false, shiftKey: false });
    expect(current()).toBe($('h1'));
    expect(ev.defaultPrevented).toBe(false);
  });

  it('does NOT react while the user types in a field (AGENTS.md)', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    const ev = press('ArrowDown', $('#note'));
    expect(current()).toBe($('h1'));
    expect(ev.defaultPrevented).toBe(false);
  });

  it('does not take Escape (the host page keeps it)', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(current()).toBe($('h1'));
  });

  it('respects reduced motion: no smooth scrolling when the user asked for less movement', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    const { set } = await setup();
    await set('spotlight', true);
    press('ArrowDown');
    expect($('#p1').scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }));
  });

  it('smooth-scrolls only when reduced motion is NOT requested', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    const { set } = await setup();
    await set('spotlight', true);
    press('ArrowDown');
    expect($('#p1').scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }));
  });

  it('follows the reader when they scroll the spotlight OFF the screen (mouse and touch users)', async () => {
    vi.useFakeTimers();
    const { set } = await setup();
    await set('spotlight', true);
    expect(current()).toBe($('h1'));
    scrollY = 190; // h1 now fully above the viewport
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    expect(current()).toBe($('#p2'));
  });

  it('does NOT jump while the spotlighted block is still visible (so keyboard moves are not undone)', async () => {
    vi.useFakeTimers();
    const { set } = await setup();
    await set('spotlight', true);
    press('ArrowDown'); // now #p1
    scrollY = 60; // small scroll; #p1 (100-60=40..120) is still on screen
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    expect(current()).toBe($('#p1'));
  });

  it('sees paragraphs added after it started (dynamic LMS pages)', async () => {
    const { set } = await setup();
    await set('spotlight', true);
    const added = document.createElement('p');
    added.textContent = 'Late paragraph';
    $('#p3').after(added);
    added.getBoundingClientRect = () => ({ top: 400, bottom: 480, left: 0, right: 600, width: 600, height: 80, x: 0, y: 400, toJSON: () => ({}) });
    for (let i = 0; i < 4; i++) press('ArrowDown');
    expect(current()).toBe(added);
  });

  it('does not change the words on the page', async () => {
    const text = $('main').textContent;
    const { set } = await setup();
    await set('spotlight', true);
    press('ArrowDown');
    expect($('main').textContent).toBe(text);
  });

  it('turns off: leaves NOTHING behind, and later key presses do nothing', async () => {
    const before = snapshot();
    const { set } = await setup();
    await set('spotlight', true);
    press('ArrowDown');
    await set('spotlight', false);
    expect(snapshot()).toBe(before);
    const ev = press('ArrowDown');
    expect(ev.defaultPrevented).toBe(false);
    expect(current()).toBeNull();
  });

  it('removes EVERY listener it added when it stops (no leaks across on/off cycles)', async () => {
    const addDoc = vi.spyOn(document, 'addEventListener');
    const removeDoc = vi.spyOn(document, 'removeEventListener');
    const addWin = vi.spyOn(window, 'addEventListener');
    const removeWin = vi.spyOn(window, 'removeEventListener');
    const { set } = await setup();
    await set('spotlight', true);
    await set('spotlight', false);
    /** Functions registered for `type` on one target that were never removed again. */
    const leaked = (add: typeof addDoc, remove: typeof removeDoc, type: string) => {
      const added = add.mock.calls.filter((c) => c[0] === type).map((c) => c[1]);
      const removed = remove.mock.calls.filter((c) => c[0] === type).map((c) => c[1]);
      return added.filter((fn) => !removed.includes(fn));
    };
    expect(leaked(addDoc, removeDoc, 'keydown')).toEqual([]);
    expect(leaked(addWin, removeWin, 'scroll')).toEqual([]);
    // and we did add something, so this test cannot pass by doing nothing
    expect(addDoc.mock.calls.some((c) => c[0] === 'keydown')).toBe(true);
    expect(addWin.mock.calls.some((c) => c[0] === 'scroll')).toBe(true);
  });

  it('is idempotent: applying "on" twice still moves ONE step per key press', async () => {
    const { set, registry, mod } = await setup();
    await set('spotlight', true);
    await registry.applyOne(mod.id);
    expect(styleEls('spotlight')).toHaveLength(1);
    press('ArrowDown');
    expect(current()).toBe($('#p1')); // a duplicated listener would have moved two steps
  });

  it('teardown (registry.stopAll) restores the page exactly', async () => {
    const before = snapshot();
    const { set, registry } = await setup();
    await set('spotlight', true);
    await set('hideDistractions', true);
    press('ArrowDown');
    await registry.stopAll();
    expect(snapshot()).toBe(before);
  });

  it('can be switched on and off repeatedly without leaking', async () => {
    const before = snapshot();
    const { set } = await setup();
    for (let i = 0; i < 5; i++) {
      await set('spotlight', true);
      await set('spotlight', false);
    }
    expect(snapshot()).toBe(before);
  });

  it('on a page with no readable text: stays off, explains why, never throws', async () => {
    document.body.innerHTML = '<div><span>nothing readable here</span></div>';
    const before = snapshot();
    const { set, hooks } = await setup();
    await set('spotlight', true);
    expect(snapshot()).toBe(before);
    expect(hooks.notify).toHaveBeenCalledWith(expect.stringMatching(/Spotlight couldn't find/), 'warning');
  });
});

describe('both features together', () => {
  it('work independently: turning one off leaves the other on', async () => {
    const { set } = await setup();
    await set('hideDistractions', true);
    await set('spotlight', true);
    await set('hideDistractions', false);
    expect(styleEls('hide-distractions')).toHaveLength(0);
    expect(styleEls('spotlight')).toHaveLength(1);
    expect(current()).toBe($('h1'));
    await set('spotlight', false);
    expect(styleEls('spotlight')).toHaveLength(0);
  });
});

describe('Reading Mode integration', () => {
  it('moves an active spotlight to the current contentRoot on view:changed', async () => {
    let root: Element | null = document.querySelector('main');
    const listeners: { viewChanged?: () => void } = {};
    const addRules = vi.fn();
    const removeRules = vi.fn();
    const ctx = {
      prefs: { get: () => ({}), set: async () => {} },
      bus: {
        on: (event: string, fn: () => void) => {
          if (event === 'view:changed') listeners.viewChanged = fn;
          return () => {
            delete listeners.viewChanged;
          };
        },
        emit: () => {},
      },
      style: { setToken: vi.fn(), addRules, removeRules },
      position: { preserve: async <T,>(change: () => T | Promise<T>) => change() },
      announce: vi.fn(),
      detect: {
        mainContent: () => document.querySelector('main'),
        contentRoot: () => root,
        headings: () => [],
        media: () => [],
        images: () => [],
      },
      notify: vi.fn(),
      log: console,
    } as unknown as ModuleContext;
    const mod = createFocusModes(document);
    await mod.init(ctx);
    await mod.apply({ hideDistractions: false, spotlight: true });
    expect(document.querySelector('main')?.hasAttribute('data-iic-spotlight-root')).toBe(true);

    const view = document.createElement('article');
    view.setAttribute('data-iic-reading-view', '');
    view.innerHTML = '<h1>Clean view</h1><p>Reading text.</p>';
    document.body.append(view);
    root = view;
    listeners.viewChanged?.();

    expect(document.querySelector('main')?.hasAttribute('data-iic-spotlight-root')).toBe(false);
    expect(view.hasAttribute('data-iic-spotlight-root')).toBe(true);
    expect(view.querySelectorAll('[data-iic-spotlight-current]')).toHaveLength(1);
    await mod.teardown();
  });
});

describe('reading position (AC: retain reading position when toggling)', () => {
  /** A hand-made context so we can watch exactly which calls the module makes. */
  function fakeCtx() {
    const preserve = vi.fn(async <T,>(change: () => T | Promise<T>) => change());
    const ctx = {
      prefs: { get: () => ({}), set: async () => {} },
      bus: { on: () => () => {}, emit: () => {} },
      style: { setToken: vi.fn(), addRules: vi.fn(), removeRules: vi.fn() },
      position: { preserve },
      announce: vi.fn(),
      detect: {
        mainContent: () => document.querySelector('main'),
        contentRoot: () => document.querySelector('main'),
        headings: () => [],
        media: () => [],
        images: () => [],
      },
      notify: vi.fn(),
      log: console,
    } as unknown as ModuleContext;
    return { ctx, preserve };
  }

  it('applies page changes through the core position service', async () => {
    const mod = createFocusModes(document);
    const { ctx, preserve } = fakeCtx();
    await mod.init(ctx);
    await mod.apply({ hideDistractions: true, spotlight: false });
    expect(preserve).toHaveBeenCalled();
    await mod.teardown();
  });

  it('never moves the scroll position itself when toggling (dimming does not reflow the page)', async () => {
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    const { set } = await setup();
    await set('hideDistractions', true);
    await set('spotlight', true);
    await set('spotlight', false);
    await set('hideDistractions', false);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });
});
