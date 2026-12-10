/**
 * Tests for focus/blocks.ts: which parts of the page the spotlight can move between.
 *
 * Written BEFORE the implementation (test-first). Each test names the page problem
 * it protects against, so a failing test explains itself.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { collectSpotlightBlocks } from '../src/focus/blocks';

/** Build a fixture inside the live jsdom document and return its root element. */
function page(html: string): HTMLElement {
  document.body.innerHTML = `<main id="root">${html}</main>`;
  return document.getElementById('root') as HTMLElement;
}

const texts = (els: Element[]) => els.map((e) => e.textContent?.trim());

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('collectSpotlightBlocks', () => {
  it('returns headings, paragraphs and list items in reading (document) order', () => {
    const root = page(`<h1>Title</h1><p>One</p><ul><li>Two</li><li>Three</li></ul><p>Four</p>`);
    expect(texts(collectSpotlightBlocks(root))).toEqual(['Title', 'One', 'Two', 'Three', 'Four']);
  });

  it('keeps only the INNERMOST block, so a list item holding a paragraph is not counted twice', () => {
    // Why: dimming uses opacity, and opacity on a parent AND its child multiplies
    // (0.55 x 0.55 = 0.3). Counting only the innermost block keeps dimming uniform.
    const root = page(`<ul><li><p>Inside item</p></li></ul><blockquote><p>Quoted</p></blockquote>`);
    const blocks = collectSpotlightBlocks(root);
    expect(texts(blocks)).toEqual(['Inside item', 'Quoted']);
    expect(blocks.map((b) => b.tagName)).toEqual(['P', 'P']);
  });

  it('skips blocks with no text, so the spotlight never lands on nothing', () => {
    const root = page(`<p>Real</p><p>   </p><p></p><p><img alt="" src="x.png"></p>`);
    expect(texts(collectSpotlightBlocks(root))).toEqual(['Real']);
  });

  it('skips blocks marked hidden (they cannot be read, so they cannot be spotlit)', () => {
    const root = page(`<p>Shown</p><p hidden>Hidden</p>`);
    expect(texts(collectSpotlightBlocks(root))).toEqual(['Shown']);
  });

  it("never includes the plugin's own interface (ids start with iic-)", () => {
    const root = page(`<p>Page text</p><div id="iic-toolbar"><p>Toolbar text</p></div>`);
    expect(texts(collectSpotlightBlocks(root))).toEqual(['Page text']);
  });

  it('includes table cells and captions, which carry real reading text on LMS pages', () => {
    const root = page(`<table><caption>Cap</caption><tr><th>H</th><td>Cell</td></tr></table>`);
    expect(texts(collectSpotlightBlocks(root))).toEqual(['Cap', 'H', 'Cell']);
  });

  it('does not include form fields or their labels (a quiz must never be dimmed or altered)', () => {
    const root = page(`<p>Question 1</p><label for="a">Your answer</label><input id="a"><textarea>x</textarea>`);
    expect(texts(collectSpotlightBlocks(root))).toEqual(['Question 1']);
  });

  it('returns an empty list for a root with no readable blocks', () => {
    expect(collectSpotlightBlocks(page(`<div><span>just a span</span></div>`))).toEqual([]);
  });
});
