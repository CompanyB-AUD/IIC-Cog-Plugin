/**
 * Tests for the "Text spacing" module (issue #28).
 * They run the module through the REAL core pieces (ModuleRegistry, PrefsStore, StyleService).
 * jsdom has no layout engine, so these check the CSS variables and rules we set,
 * not how the page looks. Real rendering needs a browser check.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModuleRegistry, PrefsStore, StyleService, type StorageAreaLike } from '@iic/core';
import { MESSAGES, createTextSpacing } from '../src/text-spacing/text-spacing';

function memoryArea(): StorageAreaLike {
  const data: Record<string, unknown> = {};
  return {
    get: async (k) => (k in data ? { [k]: data[k] } : {}),
    set: async (items) => void Object.assign(data, items),
    onChanged: () => () => {},
  };
}

const started: ModuleRegistry[] = [];

async function setup() {
  const mod = createTextSpacing();
  const prefs = new PrefsStore(memoryArea(), { [mod.id]: mod.settings });
  await prefs.load();
  const hooks = { notify: vi.fn(), announce: vi.fn() };
  const registry = new ModuleRegistry(prefs, new StyleService(document), hooks, window);
  registry.register(mod);
  await registry.start();
  started.push(registry);
  const set = async (key: string, value: boolean | number | string) => {
    await prefs.setValue(mod.id, key, value);
    await registry.applyOne(mod.id);
  };
  return { mod, registry, set, hooks };
}

const root = () => document.documentElement;
/** The page as text. An empty style="" left after removing a CSS variable is not a visible change. */
const html = () => document.documentElement.outerHTML.replace(' style=""', '');
const token = (name: string) => root().style.getPropertyValue(name);
const sheet = () => document.querySelector('style[data-iic-style="b.text-spacing/spacing"]');

beforeEach(() => {
  document.head.innerHTML = '<title>Synthetic page</title>';
  document.body.innerHTML = '<main><article><h1>Week 3</h1><p>First.</p><p>Second.</p></article></main>';
  root().removeAttribute('style');
});
afterEach(async () => {
  for (const registry of started.splice(0)) await registry.stopAll();
});

describe('descriptor', () => {
  it('is a Company B reading module with the ranges from the design', () => {
    const mod = createTextSpacing();
    expect(mod.id).toBe('b.text-spacing');
    expect(mod.owner).toBe('B');
    expect(mod.group).toBe('reading');
    const range = (key: string) => {
      const s = mod.settings.find((x) => x.key === key);
      return s && s.type === 'number' ? [s.min, s.max] : null;
    };
    expect(range('lineHeight')).toEqual([1.0, 2.0]);
    expect(range('letterSpacing')).toEqual([0, 0.12]);
    expect(range('wordSpacing')).toEqual([0, 0.16]);
    expect(range('paragraphSpacing')).toEqual([1, 2]);
  });
  it('is off by default', () => {
    expect(createTextSpacing().settings.find((s) => s.key === 'enabled')?.default).toBe(false);
  });
  it('every control points at a setting that exists', () => {
    const mod = createTextSpacing();
    const keys = new Set(mod.settings.map((s) => s.key));
    for (const c of mod.controls) if ('setting' in c) expect(keys.has(c.setting)).toBe(true);
  });
  it('says what it does, never who it is for (AC-E2.4)', () => {
    const mod = createTextSpacing();
    expect(JSON.stringify(mod.controls) + mod.title).not.toMatch(/adhd|dyslex|disab|autis|anxi/i);
  });
});

describe('applying settings', () => {
  it('changes nothing while it is off', async () => {
    const before = html();
    await setup();
    expect(html()).toBe(before);
  });

  it('sets every token and one rule sheet when turned on', async () => {
    const { set } = await setup();
    await set('enabled', true);
    expect(token('--iic-line-height')).toBe('1.8');
    expect(token('--iic-letter-spacing')).toBe('0.06em');
    expect(token('--iic-word-spacing')).toBe('0.08em');
    expect(token('--iic-paragraph-spacing')).toBe('1.5');
    expect(token('--iic-max-line-length')).toBe('70ch');
    expect(document.querySelectorAll('style[data-iic-style^="b.text-spacing/"]')).toHaveLength(1);
    expect(sheet()?.textContent).toContain('line-height: var(--iic-line-height) !important');
  });

  it('follows a slider change', async () => {
    const { set } = await setup();
    await set('enabled', true);
    await set('lineHeight', 2);
    expect(token('--iic-line-height')).toBe('2');
  });

  it('line width: narrow and medium set a limit, full leaves the page alone', async () => {
    const { set } = await setup();
    await set('enabled', true);
    await set('lineWidth', 'narrow');
    expect(token('--iic-max-line-length')).toBe('50ch');
    expect(sheet()?.textContent).toContain('max-width');
    await set('lineWidth', 'full');
    expect(token('--iic-max-line-length')).toBe('');
    expect(sheet()?.textContent).not.toContain('max-width');
  });

  it('font: the page font is left alone, a chosen font is applied', async () => {
    const { set } = await setup();
    await set('enabled', true);
    expect(token('--iic-font-family')).toBe('');
    expect(sheet()?.textContent).not.toContain('font-family');
    await set('font', 'clear');
    expect(token('--iic-font-family')).toContain('Verdana');
    expect(sheet()?.textContent).toContain('font-family');
  });

  it('applying the same settings twice leaves the page the same (idempotent)', async () => {
    const { mod, registry, set } = await setup();
    await set('enabled', true);
    const once = html();
    await registry.applyOne(mod.id);
    await registry.applyOne(mod.id);
    expect(html()).toBe(once);
  });

  it('works on a clean reading copy as well as the live page', async () => {
    document.body.innerHTML = '<div data-iic-reading-view><p>Copy.</p></div>';
    const { set } = await setup();
    await set('enabled', true);
    expect(sheet()?.textContent).toContain('[data-iic-reading-view]');
  });
});

describe('pages without a marked reading', () => {
  it('uses the whole page when there is no main or article, and styles form labels', async () => {
    document.body.innerHTML = '<div><h1>Sign in</h1><label for="e">Email</label><input id="e"><p>Help text.</p></div>';
    const { set, hooks } = await setup();
    await set('enabled', true);
    const rules = sheet()?.textContent ?? '';
    expect(rules).toContain('body:not(:has(');
    expect(rules).toContain('label');
    expect(hooks.notify).not.toHaveBeenCalledWith(MESSAGES.littleText, 'info');
  });

  it('says once when the page has almost no reading text, not on every change', async () => {
    document.body.innerHTML = '<div><button>Continue</button><input aria-label="Code"></div>';
    const { set, hooks } = await setup();
    await set('enabled', true);
    await set('lineHeight', 1.9);
    const said = hooks.notify.mock.calls.filter(([m]) => m === MESSAGES.littleText);
    expect(said).toHaveLength(1);
    // Turning it off and on again may say it again.
    await set('enabled', false);
    await set('enabled', true);
    expect(hooks.notify.mock.calls.filter(([m]) => m === MESSAGES.littleText)).toHaveLength(2);
  });
});

describe('restoring the page', () => {
  it('turning it off puts the page back exactly', async () => {
    const before = html();
    const { set } = await setup();
    await set('enabled', true);
    await set('font', 'serif');
    await set('enabled', false);
    expect(html()).toBe(before);
  });

  it('stopping the module (leaving the page) removes everything', async () => {
    const before = html();
    const { set, registry } = await setup();
    await set('enabled', true);
    await registry.stopAll();
    expect(html()).toBe(before);
  });

  it('does not touch the page text or form state', async () => {
    document.body.innerHTML = '<main><p id="a">Keep me.</p><input id="i" value="answer"></main>';
    const { set } = await setup();
    await set('enabled', true);
    expect(document.getElementById('a')?.textContent).toBe('Keep me.');
    expect((document.getElementById('i') as HTMLInputElement).value).toBe('answer');
    expect(document.getElementById('a')?.hasAttribute('style')).toBe(false);
  });
});
