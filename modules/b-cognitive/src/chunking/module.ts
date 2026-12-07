import { API_VERSION, blocksIn, defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';
import { planChunks, type ChunkPlan } from './chunk';
import { describePosition, positionOf, step } from './navigation';

const ENABLED = 'enabled';
const RULES = 'reading-sections';
const CHUNK_ATTR = 'data-iic-chunk-section';
const HIDDEN_ATTR = 'data-iic-chunk-hidden';

const CSS = `
[${HIDDEN_ATTR}="true"] {
  display: none !important;
}
`;

type Direction = 'previous' | 'next';

interface ActivePlan {
  root: Element;
  blocks: Element[];
  plan: ChunkPlan;
}

/** Creates an isolated instance for tests; the extension registers `readingSections`. */
export function createReadingSections() {
  let ctx: ModuleContext | null = null;
  let enabled = false;
  let current = 0;
  let active: ActivePlan | null = null;
  let stopViewListener: (() => void) | null = null;

  function clearMarkers(state = active): void {
    if (!state) return;
    for (const block of state.blocks) {
      block.removeAttribute(CHUNK_ATTR);
      block.removeAttribute(HIDDEN_ATTR);
    }
  }

  function build(root: Element, keepIndex: boolean): ActivePlan {
    const blocks = blocksIn(root);
    const plan = planChunks(blocks);
    if (!keepIndex) current = firstVisibleChunk(plan, blocks);
    current = clampChunk(current, plan);
    return { root, blocks, plan };
  }

  function showCurrent(announce: boolean): void {
    if (!active) return;
    const position = positionOf(active.plan, current);
    if (!position) return;

    const chunk = active.plan.chunks[position.index]!;
    active.blocks.forEach((block, index) => {
      const visible = index >= chunk.start && index < chunk.end;
      block.setAttribute(CHUNK_ATTR, String(position.index));
      if (visible) block.removeAttribute(HIDDEN_ATTR);
      else block.setAttribute(HIDDEN_ATTR, 'true');
    });
    if (announce) ctx?.announce(describePosition(position));
  }

  function refreshForView(keepIndex: boolean): void {
    const root = ctx?.detect.contentRoot() ?? null;
    clearMarkers();
    active = null;
    if (!enabled || !root) return;
    active = build(root, keepIndex);
    showCurrent(false);
  }

  async function move(direction: Direction): Promise<void> {
    if (!ctx || !enabled || !active) {
      ctx?.notify('Turn on Reading sections before moving between sections.', 'info');
      return;
    }
    const next = step(active.plan, current, direction);
    if (next === current) {
      const edge = direction === 'next' ? 'last' : 'first';
      ctx.announce(`You are already at the ${edge} section.`);
      return;
    }
    current = next;
    showCurrent(true);
    const first = active.blocks[active.plan.chunks[current]!.start];
    first?.scrollIntoView({ block: 'start' });
  }

  return defineModule({
    id: 'b.reading-sections',
    owner: 'B',
    apiVersion: API_VERSION,
    title: 'Reading sections',
    group: 'reading',
    settings: [{ key: ENABLED, type: 'boolean', default: false }],
    controls: [
      { kind: 'toggle', setting: ENABLED, label: 'Reading sections', description: 'Show one labelled section at a time.' },
      { kind: 'action', id: 'previous', label: 'Previous section' },
      { kind: 'action', id: 'next', label: 'Next section' },
    ],

    init(context: ModuleContext): void {
      ctx = context;
      stopViewListener?.();
      stopViewListener = context.bus.on('view:changed', () => refreshForView(true));
    },

    async apply(settings: ModuleSettings): Promise<void> {
      if (!ctx) throw new Error('Reading sections was applied before init.');
      const nextEnabled = settings[ENABLED] === true;
      if (!nextEnabled) {
        enabled = false;
        clearMarkers();
        active = null;
        ctx.style.removeRules(RULES);
        return;
      }

      enabled = true;
      ctx.style.addRules(RULES, CSS);
      const root = ctx.detect.contentRoot();
      if (!root) {
        active = null;
        ctx.notify('No readable content was found on this page.', 'warning');
        return;
      }

      if (!active || active.root !== root) {
        clearMarkers();
        active = build(root, false);
      }
      showCurrent(false);
      if (active.plan.chunks.length < 2) {
        ctx.notify('This reading is already short enough to show as one section.', 'info');
      }
    },

    async onAction(id: string): Promise<void> {
      if (id === 'previous' || id === 'next') await move(id);
    },

    teardown(): void {
      enabled = false;
      clearMarkers();
      active = null;
      current = 0;
      stopViewListener?.();
      stopViewListener = null;
      ctx?.style.removeRules(RULES);
      ctx = null;
    },
  });
}

function clampChunk(index: number, plan: ChunkPlan): number {
  if (plan.chunks.length === 0) return 0;
  return Math.min(Math.max(index, 0), plan.chunks.length - 1);
}

function firstVisibleChunk(plan: ChunkPlan, blocks: readonly Element[]): number {
  for (let i = 0; i < blocks.length; i++) {
    const rect = blocks[i]!.getBoundingClientRect();
    if (rect.height > 0 && rect.bottom > 0) {
      const chunk = plan.chunks.findIndex((candidate) => i >= candidate.start && i < candidate.end);
      return chunk < 0 ? 0 : chunk;
    }
  }
  return 0;
}

export const readingSections = createReadingSections();

