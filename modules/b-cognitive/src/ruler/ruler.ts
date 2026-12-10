/**
 * ruler/ruler.ts: the "Reading ruler" module (#29). Built to docs/design/reading-ruler.md.
 *
 * A highlight band drawn over the line being read. It is a separate layer on top of the page:
 * it never changes, wraps or restyles the text, never takes clicks (pointer-events: none), is
 * hidden from assistive technology, and turning it off removes the band, every listener and
 * every observer. Its only stored setting is on/off; its position is never saved (D4).
 *
 * Decisions taken from the spec's proposals: D1 line, with whole-block fallback; D2 plain
 * Up/Down outside text fields and arrow-key controls; D3 tint with lines above and below;
 * D4 position not saved; D5 starts on the first fully visible line.
 */
import { READING_ANCHOR, blocksIn, defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';
import { measureLines as realMeasure, type LineBox, type MeasureLines } from './lines';

export const RULER_ID = 'b.reading-ruler';
/** The band's id starts with "iic-", so Core's blocksIn never counts it as a paragraph. */
export const BAND_ID = 'iic-ruler-band';
const RULES = 'ruler';
/** Space kept between the band and the window edge when arrow keys scroll it into view. */
const SCROLL_MARGIN = 48;

export const MESSAGES = {
  on: 'Reading ruler on. Use the up and down arrow keys to move it.',
  off: 'Reading ruler off.',
  start: 'Start of reading',
  end: 'End of reading',
  noText: "The reading ruler couldn't find text to follow on this page.",
} as const;

/** Focus in any of these keeps the arrow keys for the page (spec 4.3). */
const KEEPS_ARROWS =
  'input, textarea, select, video, audio, [contenteditable]:not([contenteditable="false"]), ' +
  '[role="textbox"], [role="listbox"], [role="menu"], [role="menubar"], [role="tablist"], [role="tree"], ' +
  '[role="grid"], [role="slider"], [role="spinbutton"], [role="radiogroup"], [role="application"], ' +
  '[role="combobox"], [id^="iic-"]';

const CSS = `
#${BAND_ID} {
  position: absolute !important;
  z-index: 2147483000 !important;
  pointer-events: none !important;
  box-sizing: border-box !important;
  margin: 0 !important;
  padding: 0 !important;
  background: rgba(255, 210, 0, 0.28) !important;
  border-top: 2px solid var(--iic-fg, #1f3b5c) !important;
  border-bottom: 2px solid var(--iic-fg, #1f3b5c) !important;
  transition: none !important;
  animation: none !important;
}
`;

interface Place {
  block: number;
  line: number;
}

export interface RulerOptions {
  doc?: Document;
  /** Replaces line measurement in tests (jsdom has no layout). */
  measure?: MeasureLines;
}

export function createReadingRuler(options: RulerOptions = {}) {
  const measure = options.measure ?? realMeasure;
  let ctx: ModuleContext | null = null;
  let on = false;
  let band: HTMLElement | null = null;
  let place: Place | null = null;
  let cleanups: Array<() => void> = [];
  let stopView: (() => void) | null = null;
  let lastEdge: 'start' | 'end' | null = null;
  let noticeShownFor: Element | null | undefined;
  let frame: number | null = null;

  const doc = () => options.doc ?? document;
  const win = () => doc().defaultView!;
  const root = () => ctx?.detect.contentRoot() ?? null;
  const blocks = () => {
    const r = root();
    return r ? blocksIn(r) : [];
  };

  function linesOf(list: Element[], index: number): LineBox[] {
    const block = list[index];
    return block ? measure(block) : [];
  }

  /** Draws the band over one line. Viewport coordinates become page coordinates. */
  function draw(line: LineBox): void {
    if (!band) return;
    const w = win();
    const pad = 2;
    band.style.top = `${line.top + w.scrollY - pad}px`;
    band.style.left = `${line.left + w.scrollX - pad}px`;
    band.style.width = `${line.right - line.left + pad * 2}px`;
    band.style.height = `${line.bottom - line.top + pad * 2}px`;
    band.hidden = false;
  }

  function show(list: Element[], next: Place): boolean {
    const line = linesOf(list, next.block)[next.line];
    if (!line) return false;
    place = next;
    draw(line);
    return true;
  }

  /** The first line that is fully in the window, near the top (spec D5). */
  function firstVisible(list: Element[]): Place | null {
    const height = win().innerHeight;
    let fallback: Place | null = null;
    for (let b = 0; b < list.length; b++) {
      const lines = linesOf(list, b);
      for (let l = 0; l < lines.length; l++) {
        const line = lines[l]!;
        if (line.top >= 0 && line.bottom <= height) return { block: b, line: l };
        if (!fallback && line.bottom > 0) fallback = { block: b, line: l };
      }
    }
    return fallback;
  }

  /** The next or previous measurable line, crossing into neighbouring blocks and skipping hidden ones. */
  function step(list: Element[], from: Place, direction: 1 | -1): Place | null {
    const lines = linesOf(list, from.block);
    const within = from.line + direction;
    if (within >= 0 && within < lines.length) return { block: from.block, line: within };
    for (let b = from.block + direction; b >= 0 && b < list.length; b += direction) {
      const count = linesOf(list, b).length;
      if (count > 0) return { block: b, line: direction === 1 ? 0 : count - 1 };
    }
    return null;
  }

  function isInView(line: LineBox | undefined): boolean {
    return !!line && line.bottom > 0 && line.top < win().innerHeight;
  }

  function scrollIntoView(line: LineBox): void {
    const w = win();
    if (line.bottom > w.innerHeight - SCROLL_MARGIN) w.scrollBy(0, line.bottom - (w.innerHeight - SCROLL_MARGIN));
    else if (line.top < SCROLL_MARGIN) w.scrollBy(0, line.top - SCROLL_MARGIN);
  }

  function move(direction: 1 | -1): void {
    const list = blocks();
    let current = place;
    // After the reader scrolled away with the scroll bar, start from what is on screen now.
    if (!current || !isInView(linesOf(list, current.block)[current.line])) {
      current = firstVisible(list);
      if (current) show(list, current);
      return;
    }
    const next = step(list, current, direction);
    if (!next) {
      const edge = direction === 1 ? 'end' : 'start';
      if (lastEdge !== edge) ctx?.announce(edge === 'end' ? MESSAGES.end : MESSAGES.start);
      lastEdge = edge;
      return;
    }
    lastEdge = null;
    const line = linesOf(list, next.block)[next.line];
    if (line) scrollIntoView(line);
    show(list, next); // measured again after the scroll
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(KEEPS_ARROWS)) return;
    const focused = doc().activeElement;
    if (focused && focused !== doc().body && focused.closest(KEEPS_ARROWS)) return;
    if (blocks().length === 0) return;
    event.preventDefault();
    move(event.key === 'ArrowDown' ? 1 : -1);
  }

  function onPointerMove(event: PointerEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('[id^="iic-"]')) return;
    const list = blocks();
    const b = list.findIndex((block) => block === target || block.contains(target));
    if (b < 0) return; // outside the reading: the band stays where it was
    const lines = linesOf(list, b);
    const l = lines.findIndex((line) => event.clientY >= line.top && event.clientY <= line.bottom);
    if (l >= 0 && (place?.block !== b || place.line !== l)) show(list, { block: b, line: l });
  }

  /** Layout changed (spacing, zoom, resize, a section shown): stay on the same block, nearest line. */
  function remeasure(): void {
    if (!on) return;
    const list = blocks();
    if (place && linesOf(list, place.block).length > 0) {
      const count = linesOf(list, place.block).length;
      show(list, { block: place.block, line: Math.min(place.line, count - 1) });
      return;
    }
    const first = firstVisible(list);
    if (first) show(list, first);
    else if (band) band.hidden = true;
  }

  function scheduleRemeasure(): void {
    const w = win();
    if (frame !== null) return;
    if (typeof w.requestAnimationFrame !== 'function') return remeasure();
    frame = w.requestAnimationFrame(() => {
      frame = null;
      remeasure();
    });
  }

  /** Reading mode opened or closed: go to the matching block in the new view (spec 4.4). */
  function followView(): void {
    if (!on) return;
    const before = place ? blocksBefore[place.block] : undefined;
    const key = before?.getAttribute(READING_ANCHOR) ?? (place ? String(place.block) : null);
    observe();
    const list = blocks();
    const match = key === null ? -1 : list.findIndex((b, i) => (b.getAttribute(READING_ANCHOR) ?? String(i)) === key);
    if (match >= 0 && show(list, { block: match, line: 0 })) return;
    place = null;
    remeasure();
  }
  /** Block list at the time of the last view, so a view change can find the same paragraph again. */
  let blocksBefore: Element[] = [];

  /** (Re)attach observers to the current reading. */
  function observe(): void {
    for (const c of cleanups.splice(0)) c();
    const w = win();
    const d = doc();
    const r = root();
    blocksBefore = blocks();
    d.addEventListener('keydown', onKeyDown);
    d.addEventListener('pointermove', onPointerMove, { passive: true });
    w.addEventListener('resize', scheduleRemeasure, { passive: true });
    cleanups.push(() => {
      d.removeEventListener('keydown', onKeyDown);
      d.removeEventListener('pointermove', onPointerMove);
      w.removeEventListener('resize', scheduleRemeasure);
    });
    if (r && typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(scheduleRemeasure);
      ro.observe(r);
      cleanups.push(() => ro.disconnect());
    }
    if (r && typeof MutationObserver === 'function') {
      // Content the page adds later: refresh, but ignore our own band and attribute changes.
      const mo = new MutationObserver((records) => {
        if (records.some((rec) => ![...rec.addedNodes, ...rec.removedNodes].every((n) => n === band))) {
          blocksBefore = blocks();
          scheduleRemeasure();
        }
      });
      mo.observe(r, { childList: true, subtree: true });
      cleanups.push(() => mo.disconnect());
    }
  }

  function start(): void {
    if (!ctx) return;
    const r = root();
    if (!r || blocksIn(r).length === 0) {
      if (noticeShownFor !== r) ctx.notify(MESSAGES.noText, 'info');
      noticeShownFor = r;
      return;
    }
    noticeShownFor = undefined;
    on = true;
    ctx.style.addRules(RULES, CSS);
    band = doc().createElement('div');
    band.id = BAND_ID;
    band.setAttribute('aria-hidden', 'true');
    band.hidden = true;
    doc().body.append(band);
    observe();
    place = null;
    lastEdge = null;
    remeasure();
    ctx.announce(MESSAGES.on);
  }

  function stop(announce: boolean): void {
    const wasOn = on;
    on = false;
    for (const c of cleanups.splice(0)) c();
    if (frame !== null) {
      win().cancelAnimationFrame?.(frame);
      frame = null;
    }
    band?.remove();
    band = null;
    place = null;
    blocksBefore = [];
    ctx?.style.removeRules(RULES);
    if (announce && wasOn) ctx?.announce(MESSAGES.off);
  }

  return defineModule({
    id: RULER_ID,
    owner: 'B',
    apiVersion: 1,
    title: 'Reading ruler',
    group: 'reading',
    settings: [{ key: 'enabled', type: 'boolean', default: false }],
    controls: [
      { kind: 'toggle', setting: 'enabled', label: 'Reading ruler', description: 'Highlight the line you are reading' },
    ],

    init(context: ModuleContext) {
      ctx = context;
      stopView = context.bus.on('view:changed', followView);
    },

    apply(settings: ModuleSettings) {
      if (!ctx) return;
      if (settings.enabled !== true) {
        stop(true);
        noticeShownFor = undefined;
        return;
      }
      // Idempotent. Another feature's change (spacing, say) also calls apply: measure again.
      if (on && band?.isConnected) return remeasure();
      if (on) stop(false);
      start();
    },

    teardown() {
      stopView?.();
      stopView = null;
      stop(false);
      ctx = null;
    },
  });
}

export const readingRuler = createReadingRuler();
