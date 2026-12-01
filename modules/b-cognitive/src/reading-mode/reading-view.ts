/**
 * READING VIEW: building the on-page element, and moving the reader's place between views.
 * The functions that touch layout (getBoundingClientRect, scrolling) live here, kept small
 * and separate from the pure logic in anchors.ts.
 */
import { ANCHOR_ATTR, findFirstVisibleIndex, nearestAvailableIndex } from './anchors';
import type { ExtractionOk } from './extract';
import { createChromeChecker } from './page-chrome';
import { VIEW_ATTR } from './styles';

/**
 * Builds the element that will hold the reading copy. A real <article> so assistive
 * technology announces it sensibly; labelled; focusable by script only (tabindex -1) so
 * it does NOT add a stop to the Tab order.
 */
export function buildReadingView(doc: Document, result: ExtractionOk): HTMLElement {
  const view = doc.createElement('article');
  view.setAttribute(VIEW_ATTR, '');
  view.setAttribute('aria-label', 'Reading mode');
  view.tabIndex = -1;
  if (result.lang) view.lang = result.lang;
  if (result.dir) view.dir = result.dir;

  // The fragment is already sanitized AND final: headings were tidied before the sanitizer
  // ran (extract.ts), so nothing here edits the markup (PR #59 review).
  view.append(result.fragment);
  return view;
}

/**
 * Block number (see anchors.ts) of the original-page block at the top of the screen, or null.
 *
 * Blocks that are page chrome (a fixed/sticky menu, a banner, a sidebar) are skipped: a
 * pinned menu is always "at the top of the screen", so counting it would make every reader
 * land at the top of the article (PR #59 review, AC-E4.5). The chrome check is only run for
 * blocks that are below the top edge, because blocks already scrolled past cannot be chosen.
 */
export function topVisibleOriginalIndex(blocks: readonly Element[], viewportTop = 0): number | null {
  const first = blocks[0];
  const isChrome = createChromeChecker(first?.ownerDocument ?? document);
  return findFirstVisibleIndex(
    blocks.length,
    (i) => {
      const block = blocks[i];
      const rect = block?.getBoundingClientRect();
      if (!block || !rect) return null;
      if (rect.bottom <= viewportTop) return rect; // already above the screen: no need to classify it
      return isChrome(block) ? null : rect;
    },
    viewportTop,
  );
}

/** All anchor numbers present in the view, mapped to their elements. */
function anchorsIn(view: HTMLElement): Map<number, Element> {
  const map = new Map<number, Element>();
  for (const el of Array.from(view.querySelectorAll(`[${ANCHOR_ATTR}]`))) {
    const n = Number(el.getAttribute(ANCHOR_ATTR));
    if (Number.isInteger(n) && n >= 0) map.set(n, el);
  }
  return map;
}

/** Anchor number of the reading-view block at the top of the screen, or null. */
export function topVisibleViewAnchor(view: HTMLElement): number | null {
  const entries = Array.from(anchorsIn(view)).sort((a, b) => a[0] - b[0]);
  const index = findFirstVisibleIndex(entries.length, (i) => entries[i]?.[1].getBoundingClientRect() ?? null);
  return index === null ? null : (entries[index]?.[0] ?? null);
}

/**
 * Scrolls the reading view so the block matching `anchor` (or the nearest earlier one)
 * is at the top. `behavior: 'instant'` skips smooth-scroll animation, which the page's own
 * CSS (scroll-behavior: smooth) could otherwise force on people who prefer reduced motion.
 * @returns true if something was scrolled to
 */
export function scrollViewToAnchor(view: HTMLElement, anchor: number): boolean {
  const map = anchorsIn(view);
  const chosen = nearestAvailableIndex(anchor, map.keys());
  const target = chosen === null ? undefined : map.get(chosen);
  if (!target) return false;
  target.scrollIntoView({ block: 'start', behavior: 'instant' });
  return true;
}
