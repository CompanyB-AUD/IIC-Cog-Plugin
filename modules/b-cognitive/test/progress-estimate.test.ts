import { describe, expect, it } from 'vitest';
import type { ChunkProgress } from '@iic/core';
import {
  DEFAULT_WPM,
  MAX_WPM,
  MIN_WPM,
  clampWpm,
  computeChunkProgress,
  computeScrollProgress,
  estimateMinutesLeft,
  formatTimeLeft,
} from '../src/progress/estimate';

function chunk(overrides: Partial<ChunkProgress> = {}): ChunkProgress {
  return {
    index: 1,
    total: 4,
    label: 'Methods',
    hasPrevious: true,
    hasNext: true,
    wordsBefore: 500,
    wordsThrough: 700,
    totalWords: 2000,
    ...overrides,
  };
}

describe('reading speed', () => {
  it('keeps a chosen speed inside the supported range', () => {
    expect(clampWpm(150)).toBe(150);
    expect(clampWpm(149.6)).toBe(150);
    expect(clampWpm(MIN_WPM - 50)).toBe(MIN_WPM);
    expect(clampWpm(MAX_WPM + 50)).toBe(MAX_WPM);
  });

  it('uses the default for a missing or non-finite speed', () => {
    expect(clampWpm(Number.NaN)).toBe(DEFAULT_WPM);
    expect(clampWpm(Number.POSITIVE_INFINITY)).toBe(DEFAULT_WPM);
  });
});

describe('time estimates', () => {
  it('turns the remaining words into whole minutes', () => {
    expect(estimateMinutesLeft(200, 200)).toBe(1);
    expect(estimateMinutesLeft(400, 200)).toBe(2);
    expect(estimateMinutesLeft(1000, 200)).toBe(5);
    expect(estimateMinutesLeft(1300, 200)).toBe(7); // 6.5 min rounds up
    expect(estimateMinutesLeft(1300, 100)).toBe(13);
  });

  it('reports no time left for no words or invalid input', () => {
    expect(estimateMinutesLeft(0, 200)).toBe(0);
    expect(estimateMinutesLeft(-10, 200)).toBe(0);
    expect(estimateMinutesLeft(Number.NaN, 200)).toBe(0);
  });

  it('labels the estimate as approximate', () => {
    expect(formatTimeLeft(0, 0)).toBe('Done');
    expect(formatTimeLeft(0, 5)).toBe('Done');
    expect(formatTimeLeft(1, 5)).toBe('about 1 min left');
    expect(formatTimeLeft(2, 5)).toBe('about 2 min left');
  });
});

describe('computeChunkProgress', () => {
  it('reports section position, words still to read and time left', () => {
    expect(computeChunkProgress(chunk(), 200)).toEqual({
      percent: 35,
      wordsRemaining: 1500, // the current section is still to read
      totalWords: 2000,
      minutesLeft: 8,
      wpm: 200,
      timeText: 'about 8 min left',
      sectionText: 'Section 2 of 4: Methods',
      chunkActive: true,
      hasPrevious: true,
      hasNext: true,
    });
  });

  it('counts the current section as still to read, including on the last section', () => {
    const first = computeChunkProgress(
      chunk({ index: 0, wordsBefore: 0, wordsThrough: 500, hasPrevious: false }),
      200,
    );
    expect(first).toMatchObject({ percent: 25, wordsRemaining: 2000, minutesLeft: 10, timeText: 'about 10 min left' });

    const last = computeChunkProgress(
      chunk({ index: 3, wordsBefore: 1500, wordsThrough: 2000, hasNext: false }),
      200,
    );
    expect(last).toMatchObject({
      percent: 100,
      wordsRemaining: 500,
      minutesLeft: 3,
      timeText: 'about 3 min left',
      hasNext: false,
    });
  });

  it('meets the ±20% estimate target across the supported speeds (AC-E5.4)', () => {
    // The estimate is only expected to match time spent actually reading the words.
    const totalWords = 2000;
    for (let wpm = MIN_WPM; wpm <= MAX_WPM; wpm += 25) {
      const snapshot = computeChunkProgress(
        chunk({ wordsBefore: 0, wordsThrough: 0, totalWords, index: 0 }),
        wpm,
      );
      const actualMinutes = totalWords / wpm;
      const error = Math.abs(snapshot.minutesLeft - actualMinutes) / actualMinutes;
      expect(error, `${wpm} wpm`).toBeLessThanOrEqual(0.2);
    }
  });

  it('falls back to section count when the reading has no counted words', () => {
    expect(computeChunkProgress(chunk({ wordsBefore: 0, wordsThrough: 0, totalWords: 0, index: 0 }), 200)).toMatchObject({
      percent: 25,
      wordsRemaining: 0,
      timeText: 'Done',
    });
    expect(computeChunkProgress(chunk({ wordsThrough: 0, totalWords: 0, index: 3 }), 200).percent).toBe(100);
  });

  it('clamps out-of-range words, sections and fractions instead of reporting nonsense', () => {
    expect(computeChunkProgress(chunk({ wordsThrough: 5000 }), 200)).toMatchObject({
      percent: 100,
      wordsRemaining: 1500, // wordsBefore is still 500
    });
    expect(computeChunkProgress(chunk({ wordsThrough: -50 }), 200).percent).toBe(0);
    expect(computeChunkProgress(chunk({ wordsBefore: 5000 }), 200)).toMatchObject({
      wordsRemaining: 0,
      timeText: 'Done',
    });
    expect(computeChunkProgress(chunk({ index: -3, wordsBefore: 0, wordsThrough: 0 }), 200).sectionText).toBe(
      'Section 1 of 4: Methods',
    );
    expect(
      computeChunkProgress(
        chunk({ index: 99, totalWords: 0, wordsBefore: 0, wordsThrough: 0 }),
        200,
      ).sectionText,
    ).toBe('Section 4 of 4: Methods');
  });

  it('does not trust non-finite counts from another module', () => {
    const snapshot = computeChunkProgress(
      chunk({ totalWords: Number.NaN, wordsBefore: Number.NaN, wordsThrough: Number.NaN, total: Number.NaN, index: Number.NaN }),
      200,
    );
    expect(snapshot).toMatchObject({
      percent: 100,
      totalWords: 0,
      wordsRemaining: 0,
      sectionText: 'Section 1 of 1: Methods',
    });
  });

  it('uses the default speed when the stored speed is invalid', () => {
    expect(computeChunkProgress(chunk(), Number.NaN)).toMatchObject({ wpm: DEFAULT_WPM, minutesLeft: 8 });
  });
});

describe('computeScrollProgress', () => {
  it('maps how far down the reading the reader is', () => {
    expect(computeScrollProgress(2000, 0.5, 200)).toEqual({
      percent: 50,
      wordsRemaining: 1000,
      totalWords: 2000,
      minutesLeft: 5,
      wpm: 200,
      timeText: 'about 5 min left',
      sectionText: null,
      chunkActive: false,
      hasPrevious: false,
      hasNext: false,
    });
  });

  it('clamps the scroll fraction and ignores invalid totals', () => {
    expect(computeScrollProgress(2000, -1, 200).percent).toBe(0);
    expect(computeScrollProgress(2000, 2, 200).percent).toBe(100);
    expect(computeScrollProgress(2000, Number.NaN, 200).percent).toBe(0);
    expect(computeScrollProgress(-10, 0.5, 200).totalWords).toBe(0);
    expect(computeScrollProgress(Number.NaN, 1, 200)).toMatchObject({ percent: 100, wordsRemaining: 0, timeText: 'Done' });
  });

  it('uses the chosen speed for the remaining time', () => {
    expect(computeScrollProgress(2000, 0.5, 100).minutesLeft).toBe(10);
  });
});
