/**
 * READING MODE module (#25): "Implement clean reading mode and restoration".
 *
 * WHAT IT DOES
 *  - ON : extract the page's main content, show it as one clean column, hide the rest.
 *  - OFF: remove everything we added and put the reader back where they were.
 *  - If the main content can't be found: say so in plain language and fall back to
 *    hiding page-level clutter (AC-E4.4), instead of showing an empty page.
 *
 * HOW IT PLUGS IN (the Core contract, apiVersion 1; see packages/core/src/contract.ts)
 *  - init(ctx)     : called once; we just remember the context.
 *  - apply(settings): called whenever settings change. MUST be idempotent: calling it
 *                     twice with the same settings must leave the page unchanged.
 *  - teardown()    : undo everything.
 *  We never write to the page's <style> or storage directly; we go through `ctx`.
 *
 * STATE
 * The module is a small state machine with exactly three states, so "what do I have
 * to clean up?" always has one clear answer:
 *    off ──enable──▶ reading   (view on the page + reading rules)
 *      └──enable──▶ fallback   (only the hide-distractions rules)
 *    reading/fallback ──disable or teardown──▶ off
 *
 * STATUS OF INTEGRATION: consumes the shared Core contract and block numbering promoted
 * through #62/#69. Reading-view transitions publish `view:changed` so chunking, progress,
 * and other modules follow the active readable content.
 */
import { defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';
import { PLUGIN_UI_SELECTOR } from './anchors';
import { extractReadableContent, type ExtractionOk, type FailureReason } from './extract';
import { buildReadingView, scrollViewToAnchor, topVisibleOriginalIndex, topVisibleViewAnchor } from './reading-view';
import { HIDE_DISTRACTIONS_CSS, READING_VIEW_CSS, RULES_FALLBACK, RULES_READING } from './styles';

/** Plain-language notices. They describe the page, not the reader, and never mention disability. */
const FALLBACK_MESSAGES: Record<FailureReason, string> = {
  'no-main-content':
    "Reading mode couldn't find the main text on this page. Menus and side panels are hidden instead.",
  'anchor-mismatch':
    "Reading mode couldn't safely copy this page. Menus and side panels are hidden instead.",
  'extraction-error':
    "Reading mode couldn't run on this page. Menus and side panels are hidden instead.",
};

type State =
  | { kind: 'off' }
  | { kind: 'fallback' }
  | {
      kind: 'reading';
      view: HTMLElement;
      originalBlocks: readonly Element[];
      savedScrollY: number;
      /** What had keyboard focus before the original was hidden, so we can give it back. */
      previousFocus: Element | null;
    };

/**
 * Factory so each test (or each page) gets its own private state. Production code uses
 * the ready-made `readingMode` exported from index.ts.
 */
export function createReadingMode(doc?: Document) {
  let ctx: ModuleContext | null = null;
  let state: State = { kind: 'off' };

  // `document` is looked up when the module RUNS, never when it is imported (PR #59 review,
  // point 5): a default parameter such as `doc = document` is evaluated at import time and
  // throws "document is not defined" in a service worker or options page that only wants the
  // module's descriptors. Tests pass their own document through the parameter.
  const getDoc = (): Document => doc ?? document;
  const win = () => getDoc().defaultView ?? window;

  /** Show the reading view. If anything fails halfway, undo it: the registry will NOT call teardown() after an apply() error. */
  function enterReading(c: ModuleContext, result: ExtractionOk): void {
    const d = getDoc();
    // Measure BEFORE changing the page: once the original is hidden every block has zero height.
    const topIndex = topVisibleOriginalIndex(result.originalBlocks);
    const savedScrollY = win().scrollY;
    const previousFocus = d.activeElement; // also before: hiding the original makes the browser drop focus

    const view = buildReadingView(d, result);
    try {
      d.body.append(view);
      c.style.addRules(RULES_READING, READING_VIEW_CSS);
      state = { kind: 'reading', view, originalBlocks: result.originalBlocks, savedScrollY, previousFocus };
      c.bus.emit('view:changed', { root: view });

      // Land the reader on the same paragraph in the new view; top of page if unknown.
      const landed = topIndex !== null && scrollViewToAnchor(view, topIndex);
      if (!landed) win().scrollTo(0, 0);

      // KEYBOARD FOCUS (PR #59 review, point 3). If focus was inside the content we just
      // hid (a text box, a link), the browser throws it away and the next Tab starts from the
      // top of the page. Move it into the reading view instead. Focus on plugin UI (the
      // toolbar button that was just pressed) or on nothing at all is left alone.
      if (previousFocus && previousFocus !== d.body && !previousFocus.closest(PLUGIN_UI_SELECTOR)) {
        view.focus({ preventScroll: true }); // preventScroll: we have already positioned the view
      }
    } catch (err) {
      view.remove();
      c.style.removeRules(RULES_READING);
      c.bus.emit('view:changed', { root: null });
      state = { kind: 'off' };
      throw err; // let the registry show its standard "couldn't run" notice
    }
    c.announce('Reading mode on.');
  }

  /** Extraction failed: explain, then hide page-level clutter instead. */
  function enterFallback(c: ModuleContext, reason: FailureReason, detail?: string): void {
    c.log.warn(`Reading mode extraction failed (${reason})${detail ? `: ${detail}` : ''}`);
    c.style.addRules(RULES_FALLBACK, HIDE_DISTRACTIONS_CSS);
    state = { kind: 'fallback' };
    c.notify(FALLBACK_MESSAGES[reason], 'warning');
    c.announce(FALLBACK_MESSAGES[reason]);
  }

  /** Remove everything and put the reader back at the matching place. */
  function leave(announce: boolean): void {
    const c = ctx;
    const previous = state;
    state = { kind: 'off' };

    if (previous.kind === 'reading') {
      const d = getDoc();
      // Measure the view BEFORE removing it, or there is nothing left to measure.
      const anchor = topVisibleViewAnchor(previous.view);
      // Is keyboard focus inside the view? Remove it and focus would fall to <body>.
      const focusWasInView = previous.view.contains(d.activeElement);
      previous.view.remove();
      c?.style.removeRules(RULES_READING);
      c?.bus.emit('view:changed', { root: null });

      // Original is visible again: scroll to the block with the same number (AC-E4.5).
      // If the page replaced that element meanwhile, fall back to where we were before.
      const target = anchor === null ? undefined : previous.originalBlocks[anchor];
      if (target?.isConnected) target.scrollIntoView({ block: 'start', behavior: 'instant' });
      else win().scrollTo(0, previous.savedScrollY);

      // Give keyboard focus back to what had it, but only if the view had focus (we moved it
      // there, or the reader tabbed within it). If the reader has since moved to the toolbar,
      // that is where they are working and we must not pull them away.
      const back = previous.previousFocus;
      if (focusWasInView && back?.isConnected && back instanceof HTMLElement) back.focus({ preventScroll: true });
    } else if (previous.kind === 'fallback') {
      c?.style.removeRules(RULES_FALLBACK);
    }

    if (announce && previous.kind !== 'off') c?.announce('Reading mode off.');
  }

  return defineModule({
    id: 'b.reading-mode',
    owner: 'B',
    apiVersion: 1,
    title: 'Reading mode', // says what it does, never who it is for
    group: 'focus',
    settings: [{ key: 'enabled', type: 'boolean', default: false }],
    controls: [
      {
        kind: 'toggle',
        setting: 'enabled',
        label: 'Reading mode',
        description: 'Show only the main text in a clean, single column',
      },
    ],

    init(context) {
      ctx = context;
    },

    apply(settings: ModuleSettings) {
      const c = ctx;
      if (!c) return;
      const wantOn = settings.enabled === true;

      if (wantOn && state.kind === 'off') {
        // Only extract when switching ON from off. Re-applying "on" does nothing (idempotent),
        // and a page that already failed once is not re-tried on every settings change.
        const result = extractReadableContent(getDoc(), c.detect.mainContent());
        if (result.status === 'ok') enterReading(c, result);
        else enterFallback(c, result.reason, result.detail);
      } else if (!wantOn && state.kind !== 'off') {
        leave(true);
      }
    },

    teardown() {
      leave(false);
      ctx = null;
    },
  });
}

/** The module instance the extension registers. */
export const readingMode = createReadingMode();
