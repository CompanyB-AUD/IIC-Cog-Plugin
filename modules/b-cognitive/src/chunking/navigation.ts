/**
 * Previous/next movement between sections (#30) and the numbers UI/UX's progress (#31) needs.
 *
 * Pure functions over a ChunkPlan. Progress here is position in the text (sections and words
 * passed), never a measure of how much the reader understood.
 */
import type { ChunkPlan } from './chunk';

export interface ChunkPosition {
  /** Current section, starting at 0. */
  index: number;
  /** Number of sections. */
  total: number;
  label: string;
  hasPrevious: boolean;
  hasNext: boolean;
  /** Words in the sections before this one. */
  wordsBefore: number;
  /** Words up to and including this section. */
  wordsThrough: number;
  totalWords: number;
}

/** The section containing the block at `blockIndex` (a `blocksIn` index), or -1. */
export function chunkAt(plan: ChunkPlan, blockIndex: number): number {
  if (!Number.isInteger(blockIndex)) return -1;
  // Sections are sorted and contiguous, so a binary search is enough.
  let lo = 0;
  let hi = plan.chunks.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = plan.chunks[mid]!;
    if (blockIndex < c.start) hi = mid - 1;
    else if (blockIndex >= c.end) lo = mid + 1;
    else return mid;
  }
  return -1;
}

/** Index after moving one section. Stays put at either end; never wraps around. */
export function step(plan: ChunkPlan, current: number, direction: 'previous' | 'next'): number {
  if (plan.chunks.length === 0) return -1;
  const from = clamp(current, plan.chunks.length);
  const to = direction === 'next' ? from + 1 : from - 1;
  return clamp(to, plan.chunks.length);
}

export function positionOf(plan: ChunkPlan, index: number): ChunkPosition | null {
  if (plan.chunks.length === 0) return null;
  const i = clamp(index, plan.chunks.length);
  let wordsBefore = 0;
  for (let k = 0; k < i; k++) wordsBefore += plan.chunks[k]!.words;
  const chunk = plan.chunks[i]!;
  return {
    index: i,
    total: plan.chunks.length,
    label: chunk.label,
    hasPrevious: i > 0,
    hasNext: i < plan.chunks.length - 1,
    wordsBefore,
    wordsThrough: wordsBefore + chunk.words,
    totalWords: plan.totalWords,
  };
}

/** Short text for a screen-reader announcement, e.g. "Section 3 of 8: Methods". */
export function describePosition(position: ChunkPosition): string {
  return `Section ${position.index + 1} of ${position.total}: ${position.label}`;
}

function clamp(index: number, length: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), length - 1);
}
