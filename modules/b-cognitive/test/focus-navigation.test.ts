/**
 * Tests for focus/navigation.ts: pure decisions behind the keyboard-operable spotlight.
 *
 * Nothing here changes the page, so these run on plain values. The rules come from
 * AGENTS.md ("do not intercept page-wide keys while the user types") and ADR 0001 D8
 * ("no single-character shortcuts", WCAG 2.1.4).
 */
import { describe, expect, it } from 'vitest';
import { firstVisibleIndex, isTypingTarget, matchSpotlightKey, stepIndex } from '../src/focus/navigation';

/** Minimal stand-in for a KeyboardEvent: only the fields the function reads. */
function key(
  over: Partial<{
    key: string;
    altKey: boolean;
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    defaultPrevented: boolean;
    isComposing: boolean;
    target: EventTarget | null;
  }>,
) {
  return {
    key: 'ArrowDown',
    altKey: true,
    shiftKey: true,
    ctrlKey: false,
    metaKey: false,
    defaultPrevented: false,
    isComposing: false,
    target: document.body as EventTarget | null,
    ...over,
  };
}

describe('stepIndex', () => {
  it('moves forward and back by one', () => {
    expect(stepIndex(2, 1, 5)).toBe(3);
    expect(stepIndex(2, -1, 5)).toBe(1);
  });
  it('stops at both ends instead of wrapping (a reader must not be thrown to the other end of the page)', () => {
    expect(stepIndex(4, 1, 5)).toBe(4);
    expect(stepIndex(0, -1, 5)).toBe(0);
  });
  it('returns -1 when there is nothing to move between', () => {
    expect(stepIndex(0, 1, 0)).toBe(-1);
  });
  it('clamps a stale index (the page shrank since it was stored)', () => {
    expect(stepIndex(99, -1, 5)).toBe(3);
  });
});

describe('firstVisibleIndex', () => {
  // `bottoms` stands for each block's rect.bottom in document order: it only ever grows.
  const at = (bottoms: number[], top = 0) => firstVisibleIndex(bottoms.length, (i) => bottoms[i] as number, top);

  it('finds the first block whose bottom edge is below the top of the viewport', () => {
    expect(at([-300, -120, -10, 40, 200, 380])).toBe(3);
  });
  it('returns 0 when the page is at the top', () => {
    expect(at([20, 90, 160])).toBe(0);
  });
  it('returns the LAST block when everything is above the viewport (scrolled past the end)', () => {
    expect(at([-50, -40, -30])).toBe(2);
  });
  it('returns -1 for an empty page', () => {
    expect(at([])).toBe(-1);
  });
  it('does not measure every block (binary search keeps scrolling cheap on long pages)', () => {
    let calls = 0;
    const bottoms = Array.from({ length: 1000 }, (_, i) => i - 500);
    firstVisibleIndex(bottoms.length, (i) => (calls++, bottoms[i] as number), 0);
    expect(calls).toBeLessThan(20);
  });
});

describe('isTypingTarget', () => {
  const make = (html: string) => {
    document.body.innerHTML = html;
    return document.body.firstElementChild as Element;
  };
  it.each([
    ['text input', '<input type="text">'],
    ['search input', '<input type="search">'],
    ['range input', '<input type="range">'],
    ['radio input', '<input type="radio">'],
    ['number input', '<input type="number">'],
    ['color input', '<input type="color">'],
    ['textarea', '<textarea></textarea>'],
    ['select', '<select><option>a</option></select>'],
    ['contenteditable', '<div contenteditable="true"></div>'],
    ['ARIA textbox', '<div role="textbox" tabindex="0"></div>'],
    ['ARIA slider', '<div role="slider" tabindex="0"></div>'],
    ['ARIA radio', '<div role="radio" tabindex="0"></div>'],
  ])('is true for %s', (_name, html) => {
    expect(isTypingTarget(make(html))).toBe(true);
  });
  it('is true for an element INSIDE an editable region', () => {
    const el = make('<div contenteditable="true"><p id="inner">hi</p></div>').querySelector('#inner');
    expect(isTypingTarget(el)).toBe(true);
  });
  it.each([
    ['paragraph', '<p>text</p>'],
    ['button', '<button>go</button>'],
    ['link', '<a href="#">x</a>'],
  ])('is false for %s', (_name, html) => {
    expect(isTypingTarget(make(html))).toBe(false);
  });
  it('is false for null and for non-elements', () => {
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
  });
});

describe('matchSpotlightKey', () => {
  it('Alt+Shift+ArrowDown means next; Alt+Shift+ArrowUp means previous', () => {
    expect(matchSpotlightKey(key({ key: 'ArrowDown' }))).toBe('next');
    expect(matchSpotlightKey(key({ key: 'ArrowUp' }))).toBe('previous');
  });
  it('also takes plain Up and Down, the expected keys', () => {
    expect(matchSpotlightKey(key({ altKey: false, shiftKey: false }))).toBe('next');
    expect(matchSpotlightKey(key({ key: 'ArrowUp', altKey: false, shiftKey: false }))).toBe('previous');
  });
  it('leaves plain arrows to the reading ruler when it is on, but Alt+Shift still works', () => {
    document.body.innerHTML = '<div id="iic-ruler-band"></div><p id="t">text</p>';
    const target = document.getElementById('t');
    expect(matchSpotlightKey(key({ altKey: false, shiftKey: false, target }))).toBeNull();
    expect(matchSpotlightKey(key({ target }))).toBe('next');
  });
  it('leaves arrows alone inside the toolbar and in media players', () => {
    for (const html of ['<div id="iic-toolbar-host"><button>x</button></div>', '<video controls></video>']) {
      document.body.innerHTML = html;
      const target = document.body.querySelector('button, video');
      expect(matchSpotlightKey(key({ altKey: false, shiftKey: false, target }))).toBeNull();
    }
  });
  it('never takes Alt+Arrow alone (browser history) or Shift+Arrow alone (selection)', () => {
    expect(matchSpotlightKey(key({ shiftKey: false }))).toBeNull();
    expect(matchSpotlightKey(key({ altKey: false }))).toBeNull();
  });
  it('ignores combinations with Ctrl or Meta so other shortcuts keep working', () => {
    expect(matchSpotlightKey(key({ ctrlKey: true }))).toBeNull();
    expect(matchSpotlightKey(key({ metaKey: true }))).toBeNull();
  });
  it('does nothing while the user is typing (AGENTS.md)', () => {
    document.body.innerHTML = '<input id="f">';
    expect(matchSpotlightKey(key({ target: document.getElementById('f') }))).toBeNull();
  });
  it('does not steal modified arrows from native or ARIA controls that use arrow keys', () => {
    for (const html of ['<input type="range">', '<input type="radio">', '<div role="slider" tabindex="0"></div>']) {
      document.body.innerHTML = html;
      expect(matchSpotlightKey(key({ target: document.body.firstElementChild }))).toBeNull();
    }
  });
  it('does nothing if something else already handled the key, or during IME composition', () => {
    expect(matchSpotlightKey(key({ defaultPrevented: true }))).toBeNull();
    expect(matchSpotlightKey(key({ isComposing: true }))).toBeNull();
  });
  it('has no single-character shortcut (WCAG 2.1.4)', () => {
    for (const k of ['j', 'k', 'n', 'p', ' ', 'Escape']) {
      expect(matchSpotlightKey(key({ key: k, altKey: false, shiftKey: false }))).toBeNull();
    }
  });
  it('does not take Escape: on the host page Escape belongs to the page (mockups 7.5)', () => {
    expect(matchSpotlightKey(key({ key: 'Escape' }))).toBeNull();
  });
});
