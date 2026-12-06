/**
 * focus/navigation.ts: the small decisions behind the keyboard-operable spotlight.
 *
 * Everything here is a plain function of its inputs (numbers, elements, a key event) and
 * changes nothing on the page. That keeps the rules easy to read and to test.
 */

/** The two things a spotlight key can mean. */
export type SpotlightDirection = 'next' | 'previous';

/**
 * Move the current index by one block, stopping at both ends.
 *
 * Why stop instead of wrapping: wrapping from the last paragraph to the first would throw
 * the reader to the other end of the page, which is disorienting.
 * Returns -1 when there is nothing to move between.
 */
export function stepIndex(current: number, delta: 1 | -1, length: number): number {
  if (length <= 0) return -1;
  // Clamp first: the page may have shrunk since `current` was stored.
  const safe = Math.min(Math.max(current, 0), length - 1);
  return Math.min(Math.max(safe + delta, 0), length - 1);
}

/**
 * Index of the first block that is still on screen (its bottom edge is below `top`).
 *
 * Blocks are in document order, so their bottom edges only ever grow. That means we can
 * use a binary search: about 10 measurements for a 1,000-block page instead of 1,000.
 * Measuring is the expensive part (the browser may have to lay the page out), and this runs
 * while the user scrolls, so keeping it cheap matters.
 *
 * `bottomOf(i)` returns block i's `getBoundingClientRect().bottom`. Taking a function (not
 * the elements) keeps this pure and testable.
 *
 * If every block is above the viewport we return the LAST one (the reader scrolled past
 * the end). Returns -1 for an empty list.
 */
export function firstVisibleIndex(count: number, bottomOf: (index: number) => number, top = 0): number {
  if (count <= 0) return -1;
  let low = 0;
  let high = count - 1;
  let answer = count - 1; // default: everything is above the viewport
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (bottomOf(mid) > top) {
      answer = mid; // visible: remember it, then look for an earlier one
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }
  return answer;
}

/** Input types that do not consume arrow keys for editing or selection. */
const ARROW_SAFE_INPUT = new Set(['button', 'submit', 'reset', 'image', 'hidden']);

/**
 * Is this event target a place where the user types (or uses arrow keys for something
 * else)? AGENTS.md: "Do not intercept page-wide arrow keys or shortcuts while the user
 * types in an input or editable region."
 *
 * Duck-typed on `closest` instead of `instanceof Element` so it also works for elements
 * that belong to another frame's realm.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as Element | null;
  if (!el || typeof el.closest !== 'function') return false;

  const input = el.closest('input');
  if (input) return !ARROW_SAFE_INPUT.has((input.getAttribute('type') ?? 'text').toLowerCase());

  return (
    el.closest(
      [
        'textarea',
        'select', // arrow keys change the selected option
        '[contenteditable=""]',
        '[contenteditable="true"]',
        '[contenteditable="plaintext-only"]',
        '[role="textbox"]',
        '[role="searchbox"]',
        '[role="combobox"]',
        '[role="slider"]',
        '[role="spinbutton"]',
        '[role="radio"]',
        '[role="listbox"]',
        '[role="menu"]',
        '[role="tablist"]',
        '[role="tree"]',
        '[role="grid"]',
      ].join(', '),
    ) !== null
  );
}

/** The parts of a KeyboardEvent we read. A narrow type makes tests simple and honest. */
export type SpotlightKeyEvent = Pick<
  KeyboardEvent,
  'key' | 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'defaultPrevented' | 'isComposing' | 'target'
>;

/**
 * Decide whether a key press is a spotlight command.
 *
 *   Alt + Shift + ArrowDown  -> next block
 *   Alt + Shift + ArrowUp    -> previous block
 *
 * Design rules this follows (see docs/design/mockups.md section 7 and ADR 0001 D8):
 *  - A modifier combination, never a single character (WCAG 2.1.4). It sits beside the
 *    toolbar's own Alt+Shift+A.
 *  - Needs BOTH Alt and Shift so it never shadows Alt+Arrow (browser back/forward) or
 *    Shift+Arrow (extending a text selection).
 *  - Ignored while typing, while another handler already used the key, and during IME
 *    composition.
 *  - Escape is NOT used: on the host page Escape belongs to the page (menus, dialogs).
 */
export function matchSpotlightKey(e: SpotlightKeyEvent): SpotlightDirection | null {
  if (e.defaultPrevented || e.isComposing) return null;
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return null;
  if (isTypingTarget(e.target)) return null;
  if (e.key === 'ArrowDown') return 'next';
  if (e.key === 'ArrowUp') return 'previous';
  return null;
}
