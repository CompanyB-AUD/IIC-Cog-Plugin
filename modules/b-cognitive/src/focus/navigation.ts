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
 *   ArrowDown or Alt + Shift + ArrowDown  -> next block
 *   ArrowUp   or Alt + Shift + ArrowUp    -> previous block
 *
 * Plain Up/Down are the expected keys (team feedback, 2026-12-10), the same keys as the
 * reading ruler (#29). Alt+Shift still works, for anyone used to it. Rules:
 *  - Never a single character (WCAG 2.1.4). Never Alt+Arrow alone (browser back/forward)
 *    or Shift+Arrow alone (extending a text selection), and never with Ctrl or Meta.
 *  - Ignored while typing, in controls that use arrow keys, inside the plugin's own toolbar,
 *    while another handler already used the key, and during IME composition.
 *  - Screen readers in browse mode keep the arrow keys to themselves, so they are unaffected.
 *  - When the reading ruler is on, plain arrows belong to the ruler (one band, one meaning);
 *    Alt+Shift still moves the spotlight.
 *  - Escape is NOT used: on the host page Escape belongs to the page (menus, dialogs).
 */
export function matchSpotlightKey(e: SpotlightKeyEvent): SpotlightDirection | null {
  if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey) return null;
  const plain = !e.altKey && !e.shiftKey;
  const combo = e.altKey && e.shiftKey;
  if (!plain && !combo) return null;
  if (isTypingTarget(e.target)) return null;
  const el = e.target as Element | null;
  if (typeof el?.closest === 'function' && el.closest('[id^="iic-"], video, audio, [role="menubar"], [role="radiogroup"], [role="application"]')) {
    return null;
  }
  if (plain && el?.ownerDocument?.getElementById(RULER_BAND_ID)) return null;
  if (e.key === 'ArrowDown') return 'next';
  if (e.key === 'ArrowUp') return 'previous';
  return null;
}

/** The reading ruler's band (#29). Its presence means the ruler is on and owns plain arrows. */
const RULER_BAND_ID = 'iic-ruler-band';
