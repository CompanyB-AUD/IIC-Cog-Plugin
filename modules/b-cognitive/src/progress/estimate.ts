/**
 * Pure progress and reading-time estimate calculations (#31).
 *
 * Uses the same word counts produced by `planChunks` (#30) so there is one
 * word-count implementation across chunking and progress.
 * Estimates are approximate and clearly labeled as such.
 */
import type { ChunkProgress, ProgressSnapshot } from '@iic/core';

export const DEFAULT_WPM = 200;
export const MIN_WPM = 100;
export const MAX_WPM = 400;
export const WPM_STEP = 25;

export function clampWpm(wpm: number): number {
  if (!Number.isFinite(wpm)) return DEFAULT_WPM;
  return Math.min(Math.max(Math.round(wpm), MIN_WPM), MAX_WPM);
}

export function estimateMinutesLeft(wordsRemaining: number, wpm: number): number {
  if (!Number.isFinite(wordsRemaining) || wordsRemaining <= 0) return 0;
  const safeWpm = clampWpm(wpm);
  return Math.max(1, Math.round(wordsRemaining / safeWpm));
}

export function formatTimeLeft(minutesLeft: number, wordsRemaining: number): string {
  if (wordsRemaining <= 0 || minutesLeft <= 0) return 'Done';
  if (minutesLeft === 1) return 'about 1 min left';
  return `about ${minutesLeft} min left`;
}

export function computeChunkProgress(chunk: ChunkProgress, wpm: number): ProgressSnapshot {
  const safeWpm = clampWpm(wpm);
  const totalWords = Number.isFinite(chunk.totalWords) ? Math.max(0, Math.trunc(chunk.totalWords)) : 0;
  const wordsThrough = Number.isFinite(chunk.wordsThrough)
    ? Math.min(Math.max(0, Math.trunc(chunk.wordsThrough)), totalWords)
    : 0;
  // The reader is at the start of the current section, so its words are still to read.
  const wordsBefore = Number.isFinite(chunk.wordsBefore)
    ? Math.min(Math.max(0, Math.trunc(chunk.wordsBefore)), totalWords)
    : 0;
  const wordsRemaining = Math.max(0, totalWords - wordsBefore);
  const total = Math.max(1, Number.isFinite(chunk.total) ? Math.trunc(chunk.total) : 1);
  const index = Math.min(Math.max(0, Number.isFinite(chunk.index) ? Math.trunc(chunk.index) : 0), total - 1);
  const percent =
    totalWords > 0
      ? Math.round((wordsThrough / totalWords) * 100)
      : Math.round(((index + 1) / total) * 100);
  const minutesLeft = estimateMinutesLeft(wordsRemaining, safeWpm);
  const label = chunk.label.trim();
  return {
    percent: Math.min(100, Math.max(0, percent)),
    wordsRemaining,
    totalWords,
    minutesLeft,
    wpm: safeWpm,
    timeText: formatTimeLeft(minutesLeft, wordsRemaining),
    sectionText: label ? `Section ${index + 1} of ${total}: ${label}` : `Section ${index + 1} of ${total}`,
    chunkActive: true,
    hasPrevious: chunk.hasPrevious,
    hasNext: chunk.hasNext,
  };
}

export function computeScrollProgress(
  totalWords: number,
  scrollFraction: number,
  wpm: number,
): ProgressSnapshot {
  const safeWpm = clampWpm(wpm);
  const safeTotal = Number.isFinite(totalWords) ? Math.max(0, Math.trunc(totalWords)) : 0;
  const clamped = Number.isFinite(scrollFraction) ? Math.min(1, Math.max(0, scrollFraction)) : 0;
  const wordsRemaining = Math.max(0, Math.round(safeTotal * (1 - clamped)));
  const percent = Math.round(clamped * 100);
  const minutesLeft = estimateMinutesLeft(wordsRemaining, safeWpm);
  return {
    percent,
    wordsRemaining,
    totalWords: safeTotal,
    minutesLeft,
    wpm: safeWpm,
    timeText: formatTimeLeft(minutesLeft, wordsRemaining),
    sectionText: null,
    chunkActive: false,
    hasPrevious: false,
    hasNext: false,
  };
}
