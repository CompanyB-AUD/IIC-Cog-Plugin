/**
 * Reading progress and adjustable time estimates module (#31).
 *
 * Uses `blocksIn()` and `planChunks()` (#30) for word counts, listens to
 * `chunk:changed` and `view:changed` on the core bus, and emits `progress:changed`
 * for the shared toolbar's S5 progress strip.
 *
 * Nothing here touches `document` at import time.
 */
import {
  blocksIn,
  defineModule,
  type ChunkProgress,
  type ModuleContext,
  type ModuleSettings,
  type ProgressSnapshot,
} from '@iic/core';
import { planChunks } from '../chunking/chunk';
import {
  computeChunkProgress,
  computeScrollProgress,
  DEFAULT_WPM,
  MAX_WPM,
  MIN_WPM,
  WPM_STEP,
} from './estimate';

export const PROGRESS_ID = 'b.progress';

export function createProgress() {
  let ctx: ModuleContext | null = null;
  let enabled = false;
  let wpm = DEFAULT_WPM;
  let activeChunk: ChunkProgress | null = null;
  let cachedRoot: Element | null = null;
  let cachedTotalWords = 0;
  let stopChunkListener: (() => void) | null = null;
  let stopViewListener: (() => void) | null = null;
  let scrollCleanup: (() => void) | null = null;
  let rafId: number | null = null;

  function refreshWordCount(): void {
    if (!ctx) return;
    const root = ctx.detect.contentRoot();
    if (!root) {
      cachedRoot = null;
      cachedTotalWords = 0;
      return;
    }
    if (root === cachedRoot) return;
    cachedRoot = root;
    const plan = planChunks(blocksIn(root));
    cachedTotalWords = plan.totalWords;
  }

  function currentScrollFraction(): number {
    if (!cachedRoot) return 0;
    const win = cachedRoot.ownerDocument.defaultView;
    const viewportHeight = win ? win.innerHeight : 800;
    const rect = cachedRoot.getBoundingClientRect();
    if (rect.height <= 0) return 0;
    if (rect.height <= viewportHeight) return 1;
    const scrolled = Math.max(0, -rect.top);
    const scrollable = Math.max(1, rect.height - viewportHeight);
    return Math.min(1, scrolled / scrollable);
  }

  function publish(): void {
    if (!ctx) return;
    if (!enabled) {
      ctx.bus.emit('progress:changed', null);
      return;
    }
    let snapshot: ProgressSnapshot;
    if (activeChunk) {
      snapshot = computeChunkProgress(activeChunk, wpm);
    } else {
      refreshWordCount();
      // No readable text: no strip rather than "0% · Done" on a page we cannot measure.
      if (cachedTotalWords <= 0) {
        ctx.bus.emit('progress:changed', null);
        return;
      }
      snapshot = computeScrollProgress(cachedTotalWords, currentScrollFraction(), wpm);
    }
    ctx.bus.emit('progress:changed', snapshot);
  }

  function schedulePublish(): void {
    if (!enabled || activeChunk) return;
    const win = cachedRoot?.ownerDocument.defaultView;
    if (!win || typeof win.requestAnimationFrame !== 'function') {
      publish();
      return;
    }
    if (rafId !== null) return;
    rafId = win.requestAnimationFrame(() => {
      rafId = null;
      publish();
    });
  }

  function attachScroll(): void {
    if (scrollCleanup || !ctx) return;
    const root = ctx.detect.contentRoot();
    // A page with no main text yet still has a window to watch; refreshWordCount()
    // picks the text up once contentRoot() returns an element.
    const win = root?.ownerDocument.defaultView ?? globalThis.document?.defaultView ?? null;
    if (!win) return;
    const onScroll = () => schedulePublish();
    win.addEventListener('scroll', onScroll, { passive: true });
    win.addEventListener('resize', onScroll, { passive: true });
    scrollCleanup = () => {
      win.removeEventListener('scroll', onScroll);
      win.removeEventListener('resize', onScroll);
      if (rafId !== null) {
        win.cancelAnimationFrame?.(rafId);
        rafId = null;
      }
    };
  }

  function detachScroll(): void {
    scrollCleanup?.();
    scrollCleanup = null;
  }

  return defineModule({
    id: PROGRESS_ID,
    owner: 'B',
    apiVersion: 1,
    title: 'Progress and time',
    group: 'reading',
    settings: [
      { key: 'showProgress', type: 'boolean', default: false },
      { key: 'wpm', type: 'number', default: DEFAULT_WPM, min: MIN_WPM, max: MAX_WPM, step: WPM_STEP },
    ],
    controls: [
      {
        kind: 'toggle',
        setting: 'showProgress',
        label: 'Show progress',
        description: 'Progress bar and estimated time left',
      },
      {
        kind: 'slider',
        setting: 'wpm',
        label: 'Reading speed',
        unit: ' wpm',
        // #44 (T1): a participant asked why it is set to 200.
        description:
          'Only used to estimate time left. 200 words a minute is a common average; set it to what suits you.',
      },
    ],

    init(context: ModuleContext) {
      ctx = context;
      stopChunkListener = context.bus.on('chunk:changed', (chunk) => {
        activeChunk = chunk;
        publish();
      });
      stopViewListener = context.bus.on('view:changed', () => {
        cachedRoot = null;
        publish();
      });
    },

    apply(settings: ModuleSettings) {
      if (!ctx) return;
      enabled = settings.showProgress === true;
      wpm = typeof settings.wpm === 'number' ? settings.wpm : DEFAULT_WPM;
      if (enabled) {
        attachScroll();
      } else {
        detachScroll();
      }
      publish();
    },

    teardown() {
      stopChunkListener?.();
      stopChunkListener = null;
      stopViewListener?.();
      stopViewListener = null;
      detachScroll();
      enabled = false;
      activeChunk = null;
      cachedRoot = null;
      cachedTotalWords = 0;
      ctx?.bus.emit('progress:changed', null);
      ctx = null;
    },
  });
}

export const progress = createProgress();
