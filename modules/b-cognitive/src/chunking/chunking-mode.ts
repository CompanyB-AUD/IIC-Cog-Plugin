/**
 * The "Split into sections" module (#30): show one section of the reading at a time,
 * with Previous section / Next section buttons in the toolbar.
 *
 * Built on the PROPOSED contract (ADR 0001; Company A has not agreed it yet, #10) and Core's
 * reading contract from PR #62: `contentRoot()`, `view:changed`, `blocksIn`, `position.preserve`.
 *
 * How sections are hidden: blocks outside the current section get `data-iic-chunk-hidden`
 * and one core-managed rule sets them to `display: none`. Hidden blocks then have no layout
 * box, so Core's position service and UI/UX's reading ruler (#29, decision R1) skip them
 * without a separate event. Text, order and form state are never changed. Turning the
 * feature off, reset and teardown remove every attribute this module added.
 *
 * Content between paragraphs that is not a reading block (a form, a video, an image, a note
 * box) goes with the section of the paragraph before it, so each section shows its own media
 * and fields instead of every one showing them all. Hiding uses `display: none`, which keeps
 * anything typed into a field.
 *
 * The attribute value is a token that changes on every start. If reading mode clones the page
 * while sections are hidden, stale copies of the attribute in the clone do not match the
 * current rule, so they hide nothing.
 *
 * Nothing here touches `document` when the module is imported: the service worker or options
 * page may import the descriptors, and they have no DOM.
 */
import { READING_ANCHOR, blocksIn, defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';
import { planChunks, type ChunkPlan } from './chunk';
import { chunkAt, describePosition, positionOf, step } from './navigation';

export const CHUNKING_ID = 'b.chunking';
export const HIDDEN_ATTR = 'data-iic-chunk-hidden';
const RULES = 'sections';

export const MESSAGES = {
  noText: 'Split into sections could not find reading text on this page.',
  oneSection: 'This reading is short, so it is shown as one section.',
  turnOnFirst: 'Turn on Split into sections to move between sections.',
  firstSection: 'This is the first section.',
  lastSection: 'This is the last section.',
} as const;

/** Never hidden: our own interface, and things that are not content. */
const NOT_CONTENT = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|LINK|META)$/;

/** A non-block element and the block it follows (-1 when it comes before every block). */
interface Loose {
  el: Element;
  after: number;
}

/**
 * Finds content between reading blocks that is not itself a block: the smallest elements that
 * hold no block, walking down through wrappers that do hold blocks.
 */
export function looseContent(root: Element, blocks: Element[]): Loose[] {
  const index = new Map(blocks.map((b, i) => [b, i]));
  const holdsBlocks = new Set<Element>();
  for (const b of blocks) {
    for (let p = b.parentElement; p && p !== root; p = p.parentElement) holdsBlocks.add(p);
  }
  const out: Loose[] = [];
  let last = -1;
  const walk = (parent: Element) => {
    for (const child of parent.children) {
      const i = index.get(child);
      if (i !== undefined) {
        last = i;
      } else if (holdsBlocks.has(child)) {
        walk(child);
      } else if (!NOT_CONTENT.test(child.tagName) && !child.id.startsWith('iic-') && !child.hasAttribute('data-iic-reading-view')) {
        out.push({ el: child, after: last });
      }
    }
  };
  walk(root);
  return out;
}

interface Active {
  root: Element;
  blocks: Element[];
  loose: Loose[];
  plan: ChunkPlan;
  current: number;
  token: string;
  /** Elements this module marked, so only those are cleaned up. */
  marked: Element[];
}

export function createChunking() {
  let ctx: ModuleContext | null = null;
  let active: Active | null = null;
  let stopListening: (() => void) | null = null;
  let starts = 0;
  /** The reading we last failed to split, so the notice is shown once, not on every apply(). */
  let failedOn: Element | null | undefined;

  function unmark(): void {
    if (!active) return;
    for (const el of active.marked) {
      if (el.getAttribute(HIDDEN_ATTR) === active.token) el.removeAttribute(HIDDEN_ATTR);
    }
    active.marked = [];
  }

  function stop(): void {
    unmark();
    active = null;
    ctx?.style.removeRules(RULES);
    ctx?.bus.emit('chunk:changed', null);
  }

  function show(index: number): void {
    if (!active) return;
    const chunk = active.plan.chunks[index];
    if (!chunk) return;
    unmark();
    active.current = index;
    const hide = (el: Element) => {
      el.setAttribute(HIDDEN_ATTR, active!.token);
      active!.marked.push(el);
    };
    active.blocks.forEach((el, i) => {
      if (i < chunk.start || i >= chunk.end) hide(el);
    });
    for (const { el, after } of active.loose) {
      const section = after < 0 ? 0 : chunkAt(active.plan, after);
      if (section !== index) hide(el);
    }
    ctx?.bus.emit('chunk:changed', positionOf(active.plan, index));
  }

  /** Section to open on: the one holding keyboard focus, else the first visible block, else the first. */
  function startingSection(blocks: Element[], plan: ChunkPlan, preferredKey: string | null): number {
    if (preferredKey !== null) {
      const found = findByKey(blocks, preferredKey);
      if (found >= 0) return Math.max(0, chunkAt(plan, found));
    }
    const focused = blocks[0]?.ownerDocument.activeElement;
    if (focused) {
      const holder = blocks.findIndex((b) => b.contains(focused));
      if (holder >= 0) return Math.max(0, chunkAt(plan, holder));
    }
    const visible = blocks.findIndex((b) => {
      const r = b.getBoundingClientRect();
      return r.height > 0 && r.bottom > 0;
    });
    return visible >= 0 ? Math.max(0, chunkAt(plan, visible)) : 0;
  }

  function start(preferredKey: string | null = null): void {
    if (!ctx) return;
    const root = ctx.detect.contentRoot();
    const blocks = root ? blocksIn(root) : [];
    const plan = planChunks(blocks);
    if (!root || plan.chunks.length === 0) {
      if (failedOn !== root) ctx.notify(MESSAGES.noText, 'warning');
      failedOn = root;
      return;
    }
    failedOn = undefined;

    const token = `s${++starts}`;
    ctx.style.addRules(RULES, `[${HIDDEN_ATTR}="${token}"] {\n  display: none !important;\n}`);
    active = { root, blocks, loose: looseContent(root, blocks), plan, current: 0, token, marked: [] };
    const index = startingSection(blocks, plan, preferredKey);
    show(index);

    if (plan.chunks.length === 1) ctx.announce(MESSAGES.oneSection);
    else ctx.announce(describePosition(positionOf(plan, index)!));
  }

  /**
   * A key for the current section that survives a switch between the page and the reading view:
   * the reading view stamps `data-iic-anchor` with the block's number in the original reading.
   */
  function currentSectionKey(): string | null {
    if (!active) return null;
    const chunk = active.plan.chunks[active.current];
    const first = chunk ? active.blocks[chunk.start] : undefined;
    if (!first || !chunk) return null;
    return first.getAttribute(READING_ANCHOR) ?? String(chunk.start);
  }

  function onViewChanged(): void {
    if (!active) return;
    const key = currentSectionKey();
    stop();
    start(key);
  }

  function move(direction: 'previous' | 'next'): void {
    if (!ctx) return;
    if (!active) {
      ctx.announce(MESSAGES.turnOnFirst);
      return;
    }
    const target = step(active.plan, active.current, direction);
    if (target === active.current) {
      ctx.announce(direction === 'next' ? MESSAGES.lastSection : MESSAGES.firstSection);
      return;
    }
    show(target);
    const first = active.blocks[active.plan.chunks[target]!.start];
    if (first && typeof first.scrollIntoView === 'function') first.scrollIntoView({ block: 'start' });
    ctx.announce(describePosition(positionOf(active.plan, target)!));
  }

  return defineModule({
    id: CHUNKING_ID,
    owner: 'B',
    apiVersion: 1,
    title: 'Sections',
    group: 'reading',
    settings: [{ key: 'enabled', type: 'boolean', default: false }],
    controls: [
      {
        kind: 'toggle',
        setting: 'enabled',
        label: 'Split into sections',
        description: 'Show one section at a time, with next and previous',
      },
      { kind: 'action', id: 'previous', label: 'Previous section' },
      { kind: 'action', id: 'next', label: 'Next section' },
    ],

    init(context: ModuleContext) {
      ctx = context;
      stopListening = context.bus.on('view:changed', onViewChanged);
    },

    apply(settings: ModuleSettings) {
      if (!ctx) return;
      const wanted = settings.enabled === true;
      if (!wanted) {
        if (active) stop();
        failedOn = undefined;
        return;
      }
      // Idempotent: already showing sections on the current reading, so nothing to do.
      if (active && active.root.isConnected && active.root === ctx.detect.contentRoot()) return;
      const key = currentSectionKey();
      if (active) stop();
      start(key);
    },

    onAction(id: string) {
      if (id === 'next' || id === 'previous') move(id);
    },

    teardown() {
      stopListening?.();
      stopListening = null;
      stop();
      ctx = null;
    },
  });
}

/** Index of the block whose `data-iic-anchor` (reading view) or list position (original page) is `key`. */
function findByKey(blocks: Element[], key: string): number {
  const stamped = blocks.findIndex((b) => b.getAttribute(READING_ANCHOR) === key);
  if (stamped >= 0) return stamped;
  if (blocks.some((b) => b.hasAttribute(READING_ANCHOR))) return -1;
  const n = Number(key);
  return Number.isInteger(n) && n >= 0 && n < blocks.length ? n : -1;
}

export const chunking = createChunking();
