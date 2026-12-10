/**
 * focus/spotlight.ts: the Spotlight controller.
 *
 * The spotlight keeps ONE block of text at full strength and dims the rest. This file owns
 * the moving parts: which block is current, the keyboard commands, and following the reader
 * as they scroll. The dimming itself is pure CSS (styles.ts); this file only moves two
 * attributes around.
 *
 * WHAT IT CHANGES ON THE PAGE (all of it is removed by `stop()`):
 *   - `data-iic-spotlight-root`    on the reading area (one element)
 *   - `data-iic-spotlight-current` on the current block (one element at a time)
 *   - one rule set, added through the core's style service
 *   - two event listeners (keydown, scroll)
 * It never edits text, never wraps text in new elements and never touches form fields.
 */
import { collectSpotlightBlocks } from './blocks';
import { firstVisibleIndex, matchSpotlightKey, stepIndex } from './navigation';
import { CURRENT_ATTR, ROOT_ATTR, SPOTLIGHT_CSS } from './styles';

/** How long to wait after scrolling stops before checking whether to follow the reader. */
const SCROLL_FOLLOW_DELAY_MS = 100;

/** Everything the controller needs from the outside. Injected so tests stay simple. */
export interface SpotlightDeps {
  doc: Document;
  /** The active reading area, including a Reading Mode view when one is open. */
  getRoot(): Element | null;
  /** Tell screen reader users where the spotlight is. */
  announce(message: string): void;
  /** Add / remove the spotlight rule set (the core wraps it in `@layer iic`). */
  addRules(css: string): void;
  removeRules(): void;
}

export interface Spotlight {
  /** Turn the spotlight on. Returns false (and changes nothing) if there is no text to spotlight. */
  start(): boolean;
  /** Turn it off and put the page back exactly as it was. Safe to call at any time. */
  stop(): void;
  isActive(): boolean;
}

export function createSpotlight(deps: SpotlightDeps): Spotlight {
  const { doc } = deps;
  let active = false;
  let root: Element | null = null;
  let current: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const win = () => doc.defaultView;

  /** Honour "reduce motion": jump instead of gliding. */
  const prefersReducedMotion = () => {
    const w = win();
    return typeof w?.matchMedia === 'function' && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  const bottomOf = (blocks: HTMLElement[]) => (i: number) => (blocks[i] as HTMLElement).getBoundingClientRect().bottom;

  /** Move the "current" marker. Exactly one element ever carries it. */
  function setCurrent(el: HTMLElement | null) {
    current?.removeAttribute(CURRENT_ATTR);
    current = el;
    current?.setAttribute(CURRENT_ATTR, '');
  }

  /** Is the block at least partly inside the browser window? */
  function isOnScreen(el: HTMLElement): boolean {
    const rect = el.getBoundingClientRect();
    const height = win()?.innerHeight ?? 0;
    return rect.bottom > 0 && rect.top < height;
  }

  /** Keyboard commands: Up / Down, or Alt+Shift+Up / Down (see navigation.ts for the rules). */
  function onKeyDown(event: KeyboardEvent) {
    const direction = matchSpotlightKey(event);
    if (!direction || !active || !root) return;

    // Read the blocks fresh each time: LMS pages add and remove content as you read.
    const blocks = collectSpotlightBlocks(root);
    if (blocks.length === 0) return;

    let from = current ? blocks.indexOf(current) : -1;
    if (from < 0) from = firstVisibleIndex(blocks.length, bottomOf(blocks)); // our block vanished

    const to = stepIndex(from, direction === 'next' ? 1 : -1, blocks.length);
    const target = blocks[to] as HTMLElement;

    // We used this key, so the page (and the browser) must not act on it as well.
    event.preventDefault();
    setCurrent(target);
    if (typeof target.scrollIntoView === 'function') {
      const tallerThanScreen = target.getBoundingClientRect().height > (win()?.innerHeight ?? Infinity);
      target.scrollIntoView({
        // A very tall block is aligned at its start so its first line stays visible.
        block: tallerThanScreen ? 'start' : 'center',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
    deps.announce(`Part ${to + 1} of ${blocks.length}`);
  }

  /**
   * Mouse and touch readers scroll instead of pressing keys. When the spotlighted block
   * has left the screen we move the spotlight to what is now at the top. While it is still
   * visible we leave it alone, so a keyboard move is never undone by the scroll it caused.
   */
  function follow() {
    timer = undefined;
    if (!active || !root) return;
    if (current?.isConnected && isOnScreen(current)) return;
    const blocks = collectSpotlightBlocks(root);
    if (blocks.length === 0) return;
    setCurrent(blocks[firstVisibleIndex(blocks.length, bottomOf(blocks))] as HTMLElement);
  }

  /** Scroll events fire dozens of times a second: wait until they pause, then check once. */
  function onScroll() {
    if (timer === undefined) timer = setTimeout(follow, SCROLL_FOLLOW_DELAY_MS);
  }

  function start(): boolean {
    if (active) return true; // idempotent: a second "on" changes nothing
    const area = deps.getRoot();
    if (!area) return false;
    const blocks = collectSpotlightBlocks(area);
    if (blocks.length === 0) return false;

    try {
      // Page changes first, listeners last: if something throws part-way, `stop()` below
      // can clean up and no listener is left behind. (The registry does NOT call teardown
      // after a failed apply, so cleaning up here is our job.)
      root = area;
      root.setAttribute(ROOT_ATTR, '');
      setCurrent(blocks[firstVisibleIndex(blocks.length, bottomOf(blocks))] as HTMLElement);
      deps.addRules(SPOTLIGHT_CSS);
      doc.addEventListener('keydown', onKeyDown);
      // capture + window: a "scroll" event does not bubble, but capturing at the window
      // also hears pages that scroll inside a container element instead of the whole page.
      win()?.addEventListener('scroll', onScroll, { capture: true, passive: true });
      active = true;
    } catch (error) {
      stop();
      throw error;
    }
    return true;
  }

  function stop() {
    doc.removeEventListener('keydown', onKeyDown);
    win()?.removeEventListener('scroll', onScroll, { capture: true });
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    setCurrent(null);
    root?.removeAttribute(ROOT_ATTR);
    root = null;
    deps.removeRules();
    active = false;
  }

  return { start, stop, isActive: () => active };
}
