/**
 * PAGE CHROME: "is this element part of the page's frame (menus, banners, sticky bars)
 * rather than the content the reader is reading?"
 *
 * WHY IT EXISTS (PR #59 review, point 2)
 * To keep the reader's place we find "the block at the top of the screen". A fixed or
 * sticky menu is ALWAYS at the top of the screen, however far the reader has scrolled, so
 * a list item in it would always win and the reader would land at the top of the article.
 * Blocks that are page chrome are therefore ignored when measuring position.
 *
 * WHAT COUNTS AS CHROME
 *  1. anything inside an ancestor that is position: fixed or sticky (the page pins it), or
 *  2. a navigation/banner/sidebar/footer landmark that is NOT inside the content
 *     (main, article, section). A <header> inside an <article> holds the article's own
 *     heading, which is content, so it does not count.
 *
 * The same "inside content" idea is used by the fallback CSS in styles.ts, so the two
 * agree about what is frame and what is content.
 */

/** Landmarks that are normally page frame when they sit outside the content. */
const CHROME_LANDMARKS =
  'nav, aside, footer, header, [role="banner"], [role="navigation"], [role="complementary"], [role="contentinfo"]';

/** Elements whose descendants count as content. `section` is included on purpose: quiz-style pages put headings in section headers. */
const CONTENT_SCOPE = 'main, article, section, [role="main"]';

/** True if `el` is, or sits inside, a frame landmark that is outside any content scope. */
export function isInsideChromeLandmark(el: Element): boolean {
  const landmark = el.closest(CHROME_LANDMARKS);
  if (!landmark) return false;
  // Is that landmark itself inside content? Then it is a part of the content (an article's header).
  return !landmark.parentElement?.closest(CONTENT_SCOPE);
}

/**
 * Creates a checker that remembers its answers, because many blocks share the same
 * ancestors and getComputedStyle is the slow part. Make a new checker per measurement
 * (page layout changes between measurements, so the cache must not live longer).
 */
export function createChromeChecker(doc: Document = document): (el: Element) => boolean {
  const view = doc.defaultView;
  const pinned = new WeakMap<Element, boolean>();

  /** Is this element, or any ancestor, pinned in place by the page? */
  function isPinned(el: Element | null): boolean {
    if (!el) return false;
    const known = pinned.get(el);
    if (known !== undefined) return known;
    const position = view?.getComputedStyle(el).position;
    const result = position === 'fixed' || position === 'sticky' || isPinned(el.parentElement);
    pinned.set(el, result);
    return result;
  }

  return (el) => isInsideChromeLandmark(el) || isPinned(el);
}
