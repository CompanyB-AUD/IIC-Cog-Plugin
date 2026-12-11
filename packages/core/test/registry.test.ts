import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineModule, type IicModule, type ModuleContext } from '../src/contract';
import { PrefsStore } from '../src/prefs';
import { FAILURE_MESSAGE, ModuleRegistry } from '../src/registry';
import { lineSpacingStub } from '../src/stubs/line-spacing-stub';
import { StyleService } from '../src/styles';
import { FakeStorage } from './fakes';

function failingModule(phase: 'init' | 'apply'): IicModule {
  return defineModule({
    id: 'stub.always-fails',
    owner: 'B',
    apiVersion: 1,
    title: 'Failing stub',
    group: 'tools',
    settings: [{ key: 'enabled', type: 'boolean', default: true }],
    controls: [],
    init() {
      if (phase === 'init') throw new Error('boom in init');
    },
    apply() {
      if (phase === 'apply') throw new Error('boom in apply');
    },
    teardown() {},
  });
}

async function setup(modules: IicModule[]) {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const prefs = new PrefsStore(new FakeStorage(), Object.fromEntries(modules.map((m) => [m.id, m.settings])));
  await prefs.load();
  const styles = new StyleService(document);
  const notices: string[] = [];
  const registry = new ModuleRegistry(prefs, styles, { notify: (m) => notices.push(m), announce: () => {} });
  for (const m of modules) registry.register(m);
  return { prefs, styles, registry, notices };
}

const injectedStyles = () => document.querySelectorAll('style[data-iic-style]').length;
const lineHeightToken = () => document.documentElement.style.getPropertyValue('--iic-line-height');

beforeEach(() => {
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('style');
  vi.restoreAllMocks();
});

describe('ModuleRegistry', () => {
  it('rejects modules that break the contract', async () => {
    const { registry } = await setup([]);
    expect(() => registry.register({ ...lineSpacingStub, id: 'Bad Id' })).toThrow(/Invalid module id/);
    expect(() => registry.register({ ...lineSpacingStub, apiVersion: 2 as 1 })).toThrow(/apiVersion/);
    expect(() =>
      registry.register({ ...lineSpacingStub, id: 'stub.other', controls: [{ kind: 'toggle', setting: 'missing', label: 'x' }] }),
    ).toThrow(/unknown setting/);
    registry.register(lineSpacingStub);
    expect(() => registry.register(lineSpacingStub)).toThrow(/already registered/);
  });

  it('a stub module receives preference changes and applies them through the core style service (AC-E3.1)', async () => {
    const { prefs, registry } = await setup([lineSpacingStub]);
    await registry.start();
    expect(injectedStyles()).toBe(0);
    await prefs.setValue('stub.line-spacing', 'enabled', true);
    await registry.applyAll();
    expect(lineHeightToken()).toBe('1.8');
    const css = document.querySelector('style[data-iic-style]')?.textContent ?? '';
    expect(css).toContain('@layer iic');
    expect(css).toContain('!important');
  });

  it('applying the same settings twice does not duplicate page changes', async () => {
    const { prefs, registry } = await setup([lineSpacingStub]);
    await registry.start();
    await prefs.setValue('stub.line-spacing', 'enabled', true);
    await registry.applyAll();
    await registry.applyAll();
    expect(injectedStyles()).toBe(1);
  });

  it.each(['init', 'apply'] as const)('a module failing in %s shows a notice and leaves other modules working (AC-E3.2)', async (phase) => {
    const { prefs, registry, notices } = await setup([failingModule(phase), lineSpacingStub]);
    await registry.start();
    expect(registry.statusOf('stub.always-fails')).toBe('failed');
    expect(notices).toEqual([`Failing stub: ${FAILURE_MESSAGE}`]);
    expect(registry.statusOf('stub.line-spacing')).toBe('active');
    await prefs.setValue('stub.line-spacing', 'enabled', true);
    await registry.applyAll();
    expect(lineHeightToken()).toBe('1.8');
  });

  it('stopAll removes every style element and token the modules added', async () => {
    const { prefs, registry } = await setup([lineSpacingStub]);
    await registry.start();
    await prefs.setValue('stub.line-spacing', 'enabled', true);
    await registry.applyAll();
    await registry.stopAll();
    expect(injectedStyles()).toBe(0);
    expect(lineHeightToken()).toBe('');
  });

  it('overlapping applies scroll the paragraph only once', async () => {
    document.body.innerHTML = '<main><p id="b">B</p></main>';
    const paragraph = document.getElementById('b')!;
    let natural = 25;
    let offset = 0;
    paragraph.getBoundingClientRect = () => {
      const top = natural - offset;
      return { top, bottom: top + 30, left: 0, right: 10, width: 10, height: 30, x: 0, y: top, toJSON() { return {}; } } as DOMRect;
    };
    const scrolled: number[] = [];
    const original = window.scrollBy;
    window.scrollBy = ((_x: number, y: number) => { offset += y; scrolled.push(y); }) as typeof window.scrollBy;
    let calls = 0;
    let release: () => void = () => {};
    const { registry } = await setup([
      defineModule({
        id: 'stub.shift',
        owner: 'B',
        apiVersion: 1,
        title: 'Shift',
        group: 'reading',
        settings: [],
        controls: [],
        init() {},
        apply() {
          calls += 1;
          if (calls < 2) return;
          natural = 125;
          if (calls === 2) return new Promise<void>((resolve) => { release = resolve; });
        },
        teardown() {},
      }),
    ]);
    await registry.start();
    const first = registry.applyAll();
    const second = registry.applyAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    await first;
    await second;
    window.scrollBy = original;
    expect(scrolled).toEqual([100]);
  });

  it('keeps the visible paragraph when apply changes the layout', async () => {
    document.body.innerHTML = '<main><p id="a">A</p><p id="b">B</p></main>';
    const box = (el: Element, top: number, height: number) => {
      el.getBoundingClientRect = () =>
        ({ top, bottom: top + height, left: 0, right: 10, width: 10, height, x: 0, y: top, toJSON() { return {}; } }) as DOMRect;
    };
    box(document.getElementById('a')!, -40, 20);
    const paragraph = document.getElementById('b')!;
    box(paragraph, 25, 30);
    const scrolled: number[] = [];
    const original = window.scrollBy;
    window.scrollBy = ((_x: number, y: number) => { scrolled.push(y); }) as typeof window.scrollBy;
    const { registry } = await setup([
      defineModule({
        id: 'stub.shift',
        owner: 'B',
        apiVersion: 1,
        title: 'Shift',
        group: 'reading',
        settings: [],
        controls: [],
        init() {},
        apply() { box(paragraph, 125, 30); },
        teardown() {},
      }),
    ]);
    await registry.start();
    window.scrollBy = original;
    expect(scrolled).toEqual([100]);
  });

  it('cleans up after a module even if its own teardown throws', async () => {
    const leaky = defineModule({
      ...lineSpacingStub,
      id: 'stub.leaky',
      teardown() {
        throw new Error('teardown bug');
      },
    });
    const { prefs, registry } = await setup([leaky]);
    let ctx: ModuleContext | undefined;
    leaky.init = (c) => {
      ctx = c;
    };
    leaky.apply = () => {
      ctx?.style.addRules('x', 'p { color: red !important; }');
    };
    await registry.start();
    await prefs.setValue('stub.leaky', 'enabled', true);
    await registry.applyAll();
    expect(injectedStyles()).toBe(1);
    await registry.stopAll();
    expect(injectedStyles()).toBe(0);
  });
});

describe('content root', () => {
  function module(id: string, init: (ctx: ModuleContext) => void): IicModule {
    return defineModule({
      id,
      owner: 'B',
      apiVersion: 1,
      title: 'View stub',
      group: 'reading',
      settings: [],
      controls: [],
      init,
      apply() {},
      teardown() {},
    });
  }

  beforeEach(() => {
    document.body.innerHTML = '<main id="page"><p>Original</p></main>';
  });

  it('uses the page text until a module opens a reading view', async () => {
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.view', (c) => { ctx = c; })]);
    await registry.start();
    expect(ctx?.detect.contentRoot()?.id).toBe('page');
    expect(ctx?.detect.mainContent()?.id).toBe('page');

    const view = document.createElement('article');
    view.id = 'reading-view';
    document.body.append(view);
    ctx?.bus.emit('view:changed', { root: view });

    expect(ctx?.detect.contentRoot()?.id).toBe('reading-view');
    expect(ctx?.detect.mainContent()?.id).toBe('page');

    ctx?.bus.emit('view:changed', { root: null });
    expect(ctx?.detect.contentRoot()?.id).toBe('page');
  });

  it('tells other modules when the readable text changes', async () => {
    let switcher: ModuleContext | undefined;
    const seen: Array<string | null> = [];
    const { registry } = await setup([
      module('stub.switcher', (c) => { switcher = c; }),
      module('stub.listener', (c) => {
        c.bus.on('view:changed', () => seen.push(c.detect.contentRoot()?.id ?? null));
      }),
    ]);
    await registry.start();
    const view = document.createElement('article');
    view.id = 'reading-view';
    document.body.append(view);
    switcher?.bus.emit('view:changed', { root: view });
    switcher?.bus.emit('view:changed', { root: null });
    expect(seen).toEqual(['reading-view', 'page']);
  });

  it('returns to the page text when the reading view has been removed', async () => {
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.view', (c) => { ctx = c; })]);
    await registry.start();
    const view = document.createElement('article');
    view.id = 'reading-view';
    document.body.append(view);
    ctx?.bus.emit('view:changed', { root: view });
    expect(ctx?.detect.contentRoot()?.id).toBe('reading-view');
    view.remove();
    expect(ctx?.detect.contentRoot()?.id).toBe('page');
  });

  it('returns to the page text when the plugin stops', async () => {
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.view', (c) => { ctx = c; })]);
    await registry.start();
    const view = document.createElement('article');
    view.id = 'reading-view';
    document.body.append(view);
    ctx?.bus.emit('view:changed', { root: view });
    await registry.stopAll();
    expect(ctx?.detect.contentRoot()?.id).toBe('page');
  });

  it('finishes when apply itself asks to keep the reader in place', async () => {
    let ctx: ModuleContext | undefined;
    let applied = 0;
    const mod = defineModule({
      id: 'b.reading',
      owner: 'B',
      apiVersion: 1,
      title: 'Reading',
      group: 'reading',
      settings: [{ key: 'enabled', type: 'boolean', default: false }],
      controls: [],
      init(c) { ctx = c; },
      async apply() { await ctx!.position.preserve(() => { applied++; }); },
      teardown() {},
    });
    const { registry } = await setup([mod]);
    const outcome = await Promise.race([
      registry.start().then(() => 'finished'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting after 1 s'), 1000)),
    ]);
    expect(outcome).toBe('finished');
    expect(applied).toBe(1);
  });

  it('emits page:ready with the current URL when starting', async () => {
    const seen: string[] = [];
    const { registry } = await setup([
      module('stub.ready', (c) => {
        c.bus.on('page:ready', ({ url }) => seen.push(url));
      }),
    ]);
    await registry.start();
    expect(seen).toEqual([window.location.href]);
  });

  it('falls back to the main readable container on pages without <main>, [role=main], or <article>', async () => {
    document.body.innerHTML = `
      <header><p>Site banner text</p></header>
      <nav><p>Menu item one</p><p>Menu item two</p></nav>
      <div id="layout">
        <div id="lesson-body">
          <h1>Lesson without a main tag</h1>
          <p>First real paragraph of the lesson with enough content to read comfortably.</p>
          <p>Second real paragraph of the lesson explaining the core concept in plain words.</p>
        </div>
      </div>
      <footer><p>Copyright footer</p></footer>
    `;
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.fallback', (c) => { ctx = c; })]);
    await registry.start();
    expect(ctx?.detect.mainContent()?.id).toBe('lesson-body');
  });

  it('ignores the reading view itself when searching for original mainContent', async () => {
    document.body.innerHTML = `
      <div id="original">
        <p>First original paragraph on a page without a main element.</p>
        <p>Second original paragraph on a page without a main element.</p>
      </div>
      <article id="rv" data-iic-reading-view><p>Reading copy</p></article>
    `;
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.ignore-rv', (c) => { ctx = c; })]);
    await registry.start();
    expect(ctx?.detect.mainContent()?.id).toBe('original');
  });

  it('prefers <main> over an <article> that comes before it (#44, T3)', async () => {
    document.body.innerHTML = `
      <article id="teaser"><p>A short promo card at the top of the page.</p></article>
      <main id="page"><h1>Course</h1><p>All of the real text.</p><p>More real text.</p></main>
    `;
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.main-first', (c) => { ctx = c; })]);
    await registry.start();
    expect(ctx?.detect.mainContent()?.id).toBe('page');
  });

  it('without <main>, picks the article with the most text, not the first one (#44, T3)', async () => {
    document.body.innerHTML = `
      <article id="first"><h2>Part 1</h2><p>Short intro.</p></article>
      <article id="biggest"><h2>Part 2</h2><p>${'A much longer section of the page. '.repeat(20)}</p></article>
      <article id="last"><h2>Part 3</h2><p>Short end.</p></article>
    `;
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.biggest-article', (c) => { ctx = c; })]);
    await registry.start();
    expect(ctx?.detect.mainContent()?.id).toBe('biggest');
  });

  it('returns null when a page has no landmarks and no readable paragraphs', async () => {
    document.body.innerHTML = '<nav><p>Only menu</p></nav><div id="empty"></div>';
    let ctx: ModuleContext | undefined;
    const { registry } = await setup([module('stub.empty', (c) => { ctx = c; })]);
    await registry.start();
    expect(ctx?.detect.mainContent()).toBeNull();
  });
});

describe('StyleService token ownership', () => {
  it('lets a module set only the tokens its company owns', () => {
    const styles = new StyleService(document);
    const font = () => document.documentElement.style.getPropertyValue('--iic-font-family');
    expect(styles.setToken('B', '--iic-line-height', '2')).toBe(true);
    expect(styles.setToken('B', '--iic-font-family', 'Georgia, serif')).toBe(true);
    expect(styles.setToken('B', '--iic-font-scale', '1.5')).toBe(false);
    expect(styles.setToken('A', '--iic-line-height', '3')).toBe(false);
    expect(styles.setToken('A', '--iic-font-family', 'monospace')).toBe(false);
    expect(styles.setToken('A', '--iic-fg', '#111')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--iic-line-height')).toBe('2');
    expect(document.documentElement.style.getPropertyValue('--iic-font-scale')).toBe('');
    expect(font()).toBe('Georgia, serif');
    expect(document.documentElement.style.getPropertyValue('--iic-fg')).toBe('#111');
    styles.clearTokensOwnedBy('B');
    expect(document.documentElement.style.getPropertyValue('--iic-line-height')).toBe('');
    expect(font()).toBe('');
    expect(document.documentElement.style.getPropertyValue('--iic-fg')).toBe('#111');
  });

  it('refuses rule ids that could break out of the managed element', () => {
    const styles = new StyleService(document);
    expect(() => styles.addRules('stub.x', '"]{}', 'p{}')).toThrow(/Invalid style id/);
  });
});
