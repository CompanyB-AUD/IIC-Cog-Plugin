/**
 * Tests written from PR #59 review comments (NicoleNBruce). Each one first reproduced the
 * reported problem (red), then the fix made it pass (green).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModuleRegistry, PrefsStore, StyleService, type StorageAreaLike } from '@iic/core';
import demoHtml from '../../../demo-site/index.html?raw';
import { collectBlocks } from '../src/reading-mode/anchors';
import { extractReadableContent } from '../src/reading-mode/extract';
import { chooseMainHeadingText } from '../src/reading-mode/headings';
import { createReadingMode } from '../src/reading-mode/reading-mode';
import { buildReadingView, topVisibleOriginalIndex } from '../src/reading-mode/reading-view';
import { HIDE_DISTRACTIONS_SELECTORS } from '../src/reading-mode/styles';

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const LONG = 'This is a sentence with enough words to count as real article text. '.repeat(6);

function viewFor(html: string) {
  const doc = parse(html);
  const result = extractReadableContent(doc);
  if (result.status !== 'ok') throw new Error(`expected ok, got ${result.reason} ${result.detail ?? ''}`);
  return { doc, result, view: buildReadingView(doc, result) };
}

describe('review 1: accordion headings keep their text', () => {
  it('keeps "Unit 1: Sources" when the heading wraps a <button>', () => {
    const { view } = viewFor(
      `<body><article><h1>Course</h1><p>${LONG}</p>
        <h3><button aria-expanded="false">Unit 1: Sources</button></h3><p>${LONG}</p></article></body>`,
    );
    const h3 = view.querySelector('h3');
    expect(h3?.textContent?.trim()).toBe('Unit 1: Sources');
    expect(view.querySelector('button')).toBeNull(); // still no live button in the copy
  });

  it('still drops a stand-alone button and its label', () => {
    const { view } = viewFor(`<body><article><h1>T</h1><p>${LONG}</p><button>Send answer</button></article></body>`);
    expect(view.textContent).not.toContain('Send answer');
  });
});

describe('review 2: reading position ignores fixed/sticky page chrome', () => {
  /** Fake layout: elements named in `rects` get that rectangle, everything else is empty. */
  function fake(rects: Map<Element, [number, number]>) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const r = rects.get(this) ?? [0, 0];
      return { top: r[0], bottom: r[1], left: 0, right: 0, width: 10, height: r[1] - r[0], x: 0, y: r[0], toJSON() {} } as DOMRect;
    });
  }
  afterEach(() => vi.restoreAllMocks());

  it('skips a list item inside a fixed <nav> and lands on the first visible paragraph', () => {
    document.body.innerHTML = `<nav style="position:fixed;top:0"><ul><li>Home</li></ul></nav>
      <main><p>one</p><p>two</p><p>three</p></main>`;
    const blocks = collectBlocks(document);
    const [li, p1, p2, p3] = blocks as [Element, Element, Element, Element];
    fake(new Map<Element, [number, number]>([[li, [0, 20]], [p1, [-300, -250]], [p2, [-100, -50]], [p3, [10, 60]]]));
    expect(topVisibleOriginalIndex(blocks)).toBe(3);
  });

  it('skips blocks inside a nav/header landmark even without position styles', () => {
    document.body.innerHTML = `<header><p>Site banner</p></header><main><p>one</p><p>two</p></main>`;
    const blocks = collectBlocks(document);
    const [banner, p1, p2] = blocks as [Element, Element, Element];
    fake(new Map<Element, [number, number]>([[banner, [0, 30]], [p1, [-200, -150]], [p2, [40, 90]]]));
    expect(topVisibleOriginalIndex(blocks)).toBe(2);
  });

  it('skips blocks inside an ordinary wrapper that is position:sticky', () => {
    document.body.innerHTML = `<div style="position:sticky;top:0"><p>pinned</p></div><div><p>one</p><p>two</p></div>`;
    const blocks = collectBlocks(document);
    const [pinned, p1, p2] = blocks as [Element, Element, Element];
    fake(new Map<Element, [number, number]>([[pinned, [0, 30]], [p1, [-200, -150]], [p2, [40, 90]]]));
    expect(topVisibleOriginalIndex(blocks)).toBe(2);
  });

  it('still counts a header that is inside the article (its heading is content)', () => {
    document.body.innerHTML = `<main><article><header><h1>Title</h1></header><p>one</p></article></main>`;
    const blocks = collectBlocks(document);
    const [h1] = blocks as [Element];
    fake(new Map<Element, [number, number]>([[h1, [5, 40]]]));
    expect(topVisibleOriginalIndex(blocks)).toBe(0);
  });
});

describe('review 3: keyboard focus is kept and restored', () => {
  function memoryArea(): StorageAreaLike {
    const data: Record<string, unknown> = {};
    return {
      get: async (k) => (k in data ? { [k]: data[k] } : {}),
      set: async (items) => void Object.assign(data, items),
      onChanged: () => () => {},
    };
  }
  async function setup() {
    const mod = createReadingMode(document);
    const prefs = new PrefsStore(memoryArea(), { [mod.id]: mod.settings });
    await prefs.load();
    const registry = new ModuleRegistry(prefs, new StyleService(document), { notify: vi.fn(), announce: vi.fn() }, window);
    registry.register(mod);
    await registry.start();
    return async (on: boolean) => {
      await prefs.setValue(mod.id, 'enabled', on);
      await registry.applyOne(mod.id);
    };
  }
  beforeEach(() => {
    const p = parse(demoHtml);
    document.head.innerHTML = p.head.innerHTML;
    document.body.innerHTML = p.body.innerHTML;
    Element.prototype.scrollIntoView = vi.fn();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });

  it('moves focus into the reading view when the focused element is about to be hidden, then restores it', async () => {
    const set = await setup();
    const notes = document.querySelector<HTMLTextAreaElement>('#notes')!;
    notes.focus();
    expect(document.activeElement).toBe(notes);

    await set(true);
    const view = document.querySelector('[data-iic-reading-view]');
    expect(document.activeElement).toBe(view);

    await set(false);
    expect(document.activeElement).toBe(notes);
  });

  it('does not steal focus from plugin UI (e.g. the toolbar toggle that was just pressed)', async () => {
    const set = await setup();
    const host = document.createElement('div');
    host.id = 'iic-toolbar-host';
    host.innerHTML = '<button id="iic-toggle">Reading mode</button>';
    document.body.append(host);
    const toggle = document.getElementById('iic-toggle')!;
    toggle.focus();
    await set(true);
    expect(document.activeElement).toBe(toggle);
  });

  it('does nothing odd when nothing was focused', async () => {
    const set = await setup();
    await set(true);
    await set(false);
    expect(document.activeElement === document.body || document.activeElement === null).toBe(true);
  });
});

describe('review 4: the fallback must not hide section headings', () => {
  const hidden = (el: Element) => HIDE_DISTRACTIONS_SELECTORS.some((s) => el.matches(s));

  it('keeps a <header> that holds a heading inside a <section> on a page with no <main>', () => {
    document.body.innerHTML = `<header id="site"><strong>Site</strong></header>
      <section><header id="q"><h2>Question 1</h2></header><p>Text</p></section>`;
    expect(hidden(document.getElementById('site')!)).toBe(true);
    expect(hidden(document.getElementById('q')!)).toBe(false);
  });

  it('keeps a heading-bearing header that is not inside any section or main', () => {
    document.body.innerHTML = `<div><header id="h"><h2>Quiz title</h2></header></div>`;
    expect(hidden(document.getElementById('h')!)).toBe(false);
  });

  it('still hides top-level site chrome and plugin UI stays visible', () => {
    document.body.innerHTML = `<header id="a">x</header><nav id="b">x</nav><aside id="c">x</aside><footer id="d">x</footer>
      <div id="iic-toolbar-host"><nav id="e">x</nav></div><main><nav id="f">x</nav></main>`;
    for (const id of ['a', 'b', 'c', 'd']) expect(hidden(document.getElementById(id)!), id).toBe(true);
    expect(hidden(document.getElementById('e')!)).toBe(false);
    expect(hidden(document.getElementById('f')!)).toBe(false);
  });
});

describe('review smaller notes: headings', () => {
  it('uses the page\'s own <h1> text, not the <title> with a site suffix', () => {
    const { view } = viewFor(
      `<html><head><title>Week 3: Asking a good question | Demo LMS</title></head>
       <body><nav><a href="#">Home</a></nav><main><article>
       <h1>Week 3: Asking a good question</h1><p>${LONG}</p><p>${LONG}</p></article></main></body></html>`,
    );
    const h1s = [...view.querySelectorAll('h1')];
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe('Week 3: Asking a good question');
    expect(view.textContent).not.toContain('Demo LMS');
  });

  it('keeps only one <h1>; extra ones become <h2>', () => {
    const { view } = viewFor(
      `<body><article><h1>First</h1><p>${LONG}</p><h1>Second</h1><p>${LONG}</p></article></body>`,
    );
    expect(view.querySelectorAll('h1')).toHaveLength(1);
    expect(view.querySelector('h1')?.textContent).toBe('First');
    expect([...view.querySelectorAll('h2')].map((h) => h.textContent)).toContain('Second');
  });
});

describe('review: "sanitize last" really is last', () => {
  it('buildReadingView does not change the sanitized markup (no edits after sanitizing)', () => {
    const doc = parse(demoHtml);
    const result = extractReadableContent(doc);
    if (result.status !== 'ok') throw new Error('expected ok');
    const holder = document.createElement('div');
    holder.append(result.fragment.cloneNode(true));
    const sanitizedHtml = holder.innerHTML;
    const view = buildReadingView(doc, result);
    expect(view.innerHTML).toBe(sanitizedHtml);
  });
});

describe('review smaller notes: choosing the main heading text', () => {
  it('prefers the page\'s own content <h1> over <title>, and ignores an <h1> in the site banner', () => {
    document.body.innerHTML = `<header><h1>Demo LMS</h1></header><main><h1>Week 3: Asking a good question</h1></main>`;
    const blocks = collectBlocks(document);
    expect(chooseMainHeadingText(blocks, 'Demo LMS')).toBe('Week 3: Asking a good question');
  });

  it('falls back to the title only when the page has no usable <h1>', () => {
    document.body.innerHTML = `<main><h2>Section</h2></main>`;
    expect(chooseMainHeadingText(collectBlocks(document), '  Week 3  ')).toBe('Week 3');
  });
});
