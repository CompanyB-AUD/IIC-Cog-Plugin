/**
 * Keeps the reader on the same paragraph when a setting changes the layout.
 * The same element is used when it is still on the page (spacing).
 * A reading view is matched by data-iic-anchor, which is the paragraph's number.
 * Nothing is written onto the live page.
 */

const BLOCKS = 'h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, table, figure';
const ANCHOR = 'data-iic-anchor';

interface Place {
  index: number;
  anchor: string | null;
  element: Element;
  top: number;
}

export function blocksIn(root: Element): Element[] {
  return [...root.querySelectorAll<Element>(BLOCKS)].filter((el) => {
    const ui = el.closest('[id^="iic-"], [data-iic-reading-view]');
    return ui === null || ui === root;
  });
}

function placeOf(root: Element): Place | null {
  const blocks = blocksIn(root);
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block) continue;
    const rect = block.getBoundingClientRect();
    if (rect.height === 0) continue;
    if (rect.bottom <= 0) continue;
    return { index: i, anchor: block.getAttribute(ANCHOR), element: block, top: rect.top };
  }
  return null;
}

function targetFor(root: Element, place: Place): Element | null {
  if (place.element.isConnected && root.contains(place.element)) return place.element;
  const key = place.anchor ?? String(place.index);
  if (/^\d+$/.test(key)) {
    const stamped = root.querySelector<Element>(`[${ANCHOR}="${key}"]`);
    if (stamped) return stamped;
  }
  const blocks = blocksIn(root);
  const wanted = Number(key);
  if (!Number.isInteger(wanted) || blocks.length === 0) return null;
  let nearest: Element | null = null;
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block) continue;
    if (i <= wanted) nearest = block;
    else return nearest ?? block;
  }
  return nearest;
}

export async function preservePlace<T>(
  win: Window,
  root: () => Element | null,
  change: () => T | Promise<T>,
): Promise<T> {
  const before = root();
  const place = before ? placeOf(before) : null;
  const result = await change();
  if (!place) return result;
  const after = root();
  const target = after ? targetFor(after, place) : null;
  if (!target) return result;
  const delta = target.getBoundingClientRect().top - place.top;
  if (Math.abs(delta) >= 1) win.scrollBy(0, delta);
  return result;
}
