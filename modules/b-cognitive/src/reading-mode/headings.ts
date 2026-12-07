/**
 * HEADINGS: put the reading copy's headings back the way the author wrote them.
 *
 * WHY THIS IS A SEPARATE FILE, AND WHY IT RUNS BEFORE SANITIZING
 * sanitize.ts quotes DOMPurify's rule: if you modify markup AFTER sanitizing it you can
 * undo the sanitizing. Earlier versions of this module fixed headings after the sanitizer
 * (PR #59 review). Everything here now runs on an inert copy BEFORE DOMPurify sees it, so
 * the sanitizer really is the last step and nothing edits its output.
 *
 * Everything here works on a detached, inert document (see extract.ts): no scripts run
 * and nothing loads, so these edits cannot have side effects.
 */
import { ANCHOR_ATTR } from './anchors';
import { isInsideChromeLandmark } from './page-chrome';

const HEADING_TAG = /^H[1-6]$/;

/** Replaces `el` with a new element of tag `tag`, moving its attributes and children across. */
function retag(doc: Document, el: Element, tag: string): void {
  const fixed = doc.createElement(tag);
  for (const attr of Array.from(el.attributes)) fixed.setAttribute(attr.name, attr.value);
  fixed.append(...Array.from(el.childNodes));
  el.replaceWith(fixed);
}

/**
 * Readability turns every <h1> into an <h2> (it treats the page title as the only h1).
 * Heading levels are navigation for screen-reader users, so each heading goes back to the
 * level the author wrote. The anchor number (data-iic-anchor) finds the original element.
 */
export function restoreHeadingLevels(doc: Document, root: ParentNode, originalBlocks: readonly Element[]): void {
  for (const el of Array.from(root.querySelectorAll(`[${ANCHOR_ATTR}]`))) {
    const n = Number(el.getAttribute(ANCHOR_ATTR));
    const original = Number.isInteger(n) && n >= 0 ? originalBlocks[n] : undefined;
    if (!original || !HEADING_TAG.test(original.tagName) || !HEADING_TAG.test(el.tagName)) continue;
    if (original.tagName !== el.tagName) retag(doc, el, original.tagName.toLowerCase());
  }
}

/**
 * The text to use if the copy needs a main heading it doesn't have.
 * Prefer the page's OWN first <h1> (outside menus and banners): Readability's title comes
 * from <title>, which often carries a site suffix ("Week 3 | Demo LMS") or, after its own
 * trimming, even only the site name. Fall back to that title only if the page has no h1.
 */
export function chooseMainHeadingText(originalBlocks: readonly Element[], title: string): string {
  for (const el of originalBlocks) {
    if (el.tagName !== 'H1' || isInsideChromeLandmark(el)) continue;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return title.trim();
}

/**
 * Makes sure the copy has exactly ONE <h1>:
 *  - none (Readability dropped a heading that repeated the title): add one;
 *  - several (some pages have many): keep the first, make the rest <h2>.
 * textContent (not innerHTML) is used for the added heading, so text can never become markup.
 */
export function ensureSingleMainHeading(doc: Document, root: Element, headingText: string): void {
  const h1s = Array.from(root.querySelectorAll('h1'));
  if (h1s.length === 0) {
    if (headingText) {
      const h1 = doc.createElement('h1');
      h1.textContent = headingText;
      root.prepend(h1);
    }
    return;
  }
  for (const extra of h1s.slice(1)) retag(doc, extra, 'h2');
}
