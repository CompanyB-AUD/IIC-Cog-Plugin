import { afterEach, describe, expect, it } from 'vitest';
import { blocksIn, preservePlace } from '../src/position';

const originalScrollBy = window.scrollBy;

function place(el: Element, top: number, height: number) {
  el.getBoundingClientRect = () =>
    ({
      x: 0,
      y: top,
      top,
      bottom: top + height,
      left: 0,
      right: 10,
      width: 10,
      height,
      toJSON() {
        return {};
      },
    }) as DOMRect;
}

describe('blocksIn', () => {
  it('numbers the original reading and leaves a course menu out', () => {
    document.body.innerHTML = '<nav><p id="menu">Hours</p></nav><main><p id="first">A</p><p id="second">B</p></main>';
    const main = document.querySelector('main');
    expect(main).not.toBeNull();
    expect(blocksIn(main!).map((block) => block.id)).toEqual(['first', 'second']);
    document.body.innerHTML = '';
  });
});

describe('preservePlace', () => {
  const scrolled: number[] = [];

  afterEach(() => {
    window.scrollBy = originalScrollBy;
    document.body.innerHTML = '';
  });

  function watchScroll() {
    scrolled.length = 0;
    window.scrollBy = ((_x: number, y: number) => {
      scrolled.push(y);
    }) as typeof window.scrollBy;
  }

  it('puts the same paragraph back after spacing moves it', async () => {
    document.body.innerHTML = '<main><p id="a">A</p><p id="b">B</p></main>';
    const main = document.querySelector('main')!;
    const paragraph = document.getElementById('b')!;
    place(document.getElementById('a')!, -100, 40);
    place(paragraph, 30, 40);
    watchScroll();
    await preservePlace(window, () => main, () => {
      place(paragraph, 210, 80);
    });
    expect(scrolled).toEqual([180]);
  });

  it('follows that paragraph into a reading view', async () => {
    document.body.innerHTML = '<main id="page"><p id="a">A</p><p id="b">B</p></main>';
    const page = document.getElementById('page')!;
    place(document.getElementById('a')!, -80, 20);
    place(document.getElementById('b')!, 40, 20);
    const view = document.createElement('article');
    view.setAttribute('data-iic-reading-view', '');
    const copy = document.createElement('p');
    copy.setAttribute('data-iic-anchor', '1');
    view.append(copy);
    let root: Element = page;
    watchScroll();
    await preservePlace(window, () => root, () => {
      document.body.append(view);
      root = view;
      place(copy, 300, 20);
    });
    expect(scrolled).toEqual([260]);
  });

  it('returns to that paragraph when the reading view closes', async () => {
    document.body.innerHTML = '<main id="page"><p id="a">A</p><p id="b">B</p></main>';
    const page = document.getElementById('page')!;
    const view = document.createElement('article');
    view.setAttribute('data-iic-reading-view', '');
    const copy = document.createElement('p');
    copy.setAttribute('data-iic-anchor', '1');
    view.append(copy);
    document.body.append(view);
    place(copy, 50, 20);
    let root: Element = view;
    watchScroll();
    await preservePlace(window, () => root, () => {
      view.remove();
      root = page;
      place(document.getElementById('a')!, 0, 20);
      place(document.getElementById('b')!, 400, 20);
    });
    expect(scrolled).toEqual([350]);
  });

  it('does not scroll when the change fails', async () => {
    document.body.innerHTML = '<main><p id="a">A</p></main>';
    place(document.getElementById('a')!, 10, 20);
    watchScroll();
    await expect(
      preservePlace(window, () => document.querySelector('main'), () => {
        throw new Error('nope');
      }),
    ).rejects.toThrow('nope');
    expect(scrolled).toEqual([]);
  });
});
