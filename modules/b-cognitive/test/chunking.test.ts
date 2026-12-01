import { describe, expect, it } from 'vitest';
import {
  LABEL_BEFORE_FIRST_HEADING,
  LABEL_WHOLE_READING,
  countWords,
  planChunks,
  type ChunkPlan,
} from '../src/chunking/chunk';
import { chunkAt, describePosition, positionOf, step } from '../src/chunking/navigation';

/**
 * TEST STAND-IN for Core's `blocksIn()` (Core PR #62, not yet on main).
 * Same selector as Core's READING_BLOCKS. Replace with `import { blocksIn } from '@iic/core'`
 * once #62 is promoted to main.
 */
const READING_BLOCKS = 'h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, table, figure';
function blocksIn(root: Element): Element[] {
  return [...root.querySelectorAll(READING_BLOCKS)];
}

function reading(html: string): { root: HTMLElement; blocks: Element[] } {
  const root = document.createElement('article');
  root.innerHTML = html;
  return { root, blocks: blocksIn(root) };
}

function para(words: number, seed = 'word'): string {
  return `<p>${Array.from({ length: words }, (_, i) => `${seed}${i}`).join(' ')}</p>`;
}

/** Every block belongs to exactly one section, in order, with no gaps. */
function expectFullCoverage(plan: ChunkPlan, blockCount: number): void {
  let expected = 0;
  plan.chunks.forEach((c, i) => {
    expect(c.index).toBe(i);
    expect(c.start).toBe(expected);
    expect(c.end).toBeGreaterThan(c.start);
    expected = c.end;
  });
  expect(expected).toBe(blockCount);
}

describe('planChunks: headings', () => {
  it('splits at repeated section headings and keeps subsections inside their section', () => {
    const { blocks } = reading(`
      <h1>Week 3: Research questions</h1>
      <p>Intro one.</p>
      <h2>Three checks</h2>
      <p>Check text.</p>
      <h3>Check one</h3>
      <p>Detail.</p>
      <h2>Your task</h2>
      <ul><li>First thing</li><li>Second thing</li></ul>
    `);
    const plan = planChunks(blocks);

    expect(plan.strategy).toBe('headings');
    expect(plan.chunks.map((c) => c.label)).toEqual(['Week 3: Research questions', 'Three checks', 'Your task']);
    expect(plan.chunks.every((c) => c.labelSource === 'heading')).toBe(true);
    // "Check one" (h3) stays in "Three checks".
    const h3 = blocks.findIndex((b) => b.textContent === 'Check one');
    expect(chunkAt(plan, h3)).toBe(1);
    expectFullCoverage(plan, blocks.length);
  });

  it('joins a title with nothing under it to the first section', () => {
    const { blocks } = reading(`
      <h1>Week 3</h1>
      <h2>Background</h2><p>One.</p>
      <h2>Method</h2><p>Two.</p>
    `);
    const plan = planChunks(blocks);

    expect(plan.chunks.map((c) => c.label)).toEqual(['Background', 'Method']);
    expect(plan.chunks[0]!.start).toBe(0); // the title is not lost
    expectFullCoverage(plan, blocks.length);
  });

  it('joins a trailing heading with nothing under it to the section before', () => {
    const { blocks } = reading(`<h2>A</h2><p>a</p><h2>B</h2><p>b</p><h2>Empty end</h2>`);
    const plan = planChunks(blocks);

    expect(plan.chunks.map((c) => c.label)).toEqual(['A', 'B']);
    expectFullCoverage(plan, blocks.length);
  });

  it('labels content before the first heading', () => {
    const { blocks } = reading(`<p>Welcome text.</p><h2>A</h2><p>a</p><h2>B</h2><p>b</p>`);
    const plan = planChunks(blocks);

    expect(plan.chunks[0]).toMatchObject({ label: LABEL_BEFORE_FIRST_HEADING, labelSource: 'generated', headingIndex: null });
    expect(plan.chunks.map((c) => c.label).slice(1)).toEqual(['A', 'B']);
  });

  it('gives a heading with no text a generated label instead of an empty one', () => {
    // e.g. an accordion heading whose text was inside a button that sanitizing removed
    const { blocks } = reading(`<h2>A</h2><p>a</p><h2>  </h2><p>b</p><h2>C</h2><p>c</p>`);
    const plan = planChunks(blocks);

    expect(plan.chunks[1]).toMatchObject({ label: 'Section 2', labelSource: 'generated' });
    expect(plan.chunks.every((c) => c.label.length > 0)).toBe(true);
  });

  it('does not split at headings nested inside other blocks', () => {
    const { blocks } = reading(`
      <h2>A</h2><p>a</p>
      <blockquote><h2>Quoted heading</h2><p>q</p></blockquote>
      <h2>B</h2><p>b</p>
    `);
    const plan = planChunks(blocks);

    expect(plan.chunks.map((c) => c.label)).toEqual(['A', 'B']);
  });

  it('splits at every heading when no level repeats', () => {
    const { blocks } = reading(`<h1>T</h1><p>t</p><h2>A</h2><p>a</p><h3>B</h3><p>b</p>`);
    expect(planChunks(blocks).chunks.map((c) => c.label)).toEqual(['T', 'A', 'B']);
  });

  it('shortens a very long heading at a word boundary', () => {
    const long = 'Understanding '.repeat(20).trim();
    const { blocks } = reading(`<h2>${long}</h2><p>a</p><h2>B</h2><p>b</p>`);
    const label = planChunks(blocks, { maxLabelLength: 40 }).chunks[0]!.label;

    expect(label.length).toBeLessThanOrEqual(40);
    expect(label.endsWith('…')).toBe(true);
    expect(label).not.toMatch(/Understandin…$/);
  });
});

describe('planChunks: paragraph fallback', () => {
  it('groups blocks by count and labels each part when there are no headings', () => {
    const { blocks } = reading(Array.from({ length: 23 }, (_, i) => para(10, `p${i}w`)).join(''));
    const plan = planChunks(blocks, { blocksPerChunk: 5 });

    expect(plan.strategy).toBe('paragraphs');
    expect(plan.chunks.map((c) => c.end - c.start)).toEqual([5, 5, 5, 5, 3]);
    expect(plan.chunks.map((c) => c.label)).toEqual(['Part 1 of 5', 'Part 2 of 5', 'Part 3 of 5', 'Part 4 of 5', 'Part 5 of 5']);
    expect(plan.chunks.every((c) => c.labelSource === 'generated')).toBe(true);
    expectFullCoverage(plan, blocks.length);
  });

  it('folds a very short last part into the one before', () => {
    const { blocks } = reading(Array.from({ length: 11 }, () => para(3)).join(''));
    const plan = planChunks(blocks, { blocksPerChunk: 5 });

    expect(plan.chunks.map((c) => c.end - c.start)).toEqual([5, 6]);
  });

  it('falls back when there is only one heading', () => {
    const { blocks } = reading(`<h1>Only title</h1>${Array.from({ length: 12 }, () => para(3)).join('')}`);
    const plan = planChunks(blocks, { blocksPerChunk: 5 });

    expect(plan.strategy).toBe('paragraphs');
    expect(plan.chunks.length).toBeGreaterThanOrEqual(2);
  });

  it('never starts a part in the middle of a list', () => {
    const items = Array.from({ length: 6 }, (_, i) => `<li>Item ${i}</li>`).join('');
    const { blocks } = reading(`${para(3)}${para(3)}${para(3)}${para(3)}<ol>${items}</ol>${para(3)}${para(3)}${para(3)}${para(3)}`);
    const plan = planChunks(blocks, { blocksPerChunk: 5 });

    for (const c of plan.chunks.slice(1)) {
      const first = blocks[c.start]!;
      const list = first.closest('ol');
      // A part may start at the first item of a list, never at a later one.
      if (list) expect(list.firstElementChild).toBe(first);
    }
    expectFullCoverage(plan, blocks.length);
  });

  it('never starts a part inside a nested block', () => {
    const quote = `<blockquote>${para(3)}${para(3)}${para(3)}</blockquote>`;
    const { blocks } = reading(`${para(3)}${para(3)}${para(3)}${para(3)}${quote}${para(3)}${para(3)}${para(3)}`);
    const plan = planChunks(blocks, { blocksPerChunk: 4 });

    for (const c of plan.chunks) {
      const first = blocks[c.start]!;
      expect(blocks.some((b) => b !== first && b.contains(first))).toBe(false);
    }
    expectFullCoverage(plan, blocks.length);
  });

  it('keeps a short reading as one labelled section', () => {
    const { blocks } = reading(`${para(3)}${para(3)}`);
    const plan = planChunks(blocks);

    expect(plan.strategy).toBe('single');
    expect(plan.chunks).toEqual([expect.objectContaining({ label: LABEL_WHOLE_READING, start: 0, end: 2 })]);
  });

  it('returns an empty plan for no blocks', () => {
    expect(planChunks([])).toEqual({ strategy: 'empty', chunks: [], totalWords: 0 });
  });
});

describe('planChunks: words and page safety', () => {
  it('counts nested text once', () => {
    const { blocks } = reading(`<h2>A</h2><ul><li><p>one two</p> three</li></ul><blockquote><p>four five</p></blockquote>`);
    const plan = planChunks(blocks);

    expect(plan.totalWords).toBe(1 + 5);
    expect(plan.chunks.reduce((s, c) => s + c.words, 0)).toBe(plan.totalWords);
  });

  it('does not change the page', () => {
    const { root, blocks } = reading(`<h2>A</h2><p>a</p><h2>B</h2><ul><li>b</li></ul>`);
    const before = root.outerHTML;
    planChunks(blocks);
    expect(root.outerHTML).toBe(before);
  });

  it('countWords handles whitespace-only and mixed whitespace', () => {
    expect(countWords('   \n ')).toBe(0);
    expect(countWords(' one\ttwo\n three ')).toBe(3);
  });

  it('labels every section of a 2,000+ word reading (AC-E5.3)', () => {
    const sections = Array.from(
      { length: 8 },
      (_, s) => `<h2>Section heading ${s + 1}</h2>${Array.from({ length: 5 }, () => para(55)).join('')}`,
    ).join('');
    const { blocks } = reading(`<h1>Long reading</h1>${para(40)}${sections}`);
    const plan = planChunks(blocks);

    expect(plan.totalWords).toBeGreaterThanOrEqual(2000);
    expect(plan.chunks.length).toBe(9);
    expect(plan.chunks.every((c) => c.label.trim().length > 0)).toBe(true);
    expectFullCoverage(plan, blocks.length);
  });
});

describe('navigation', () => {
  const { blocks } = reading(`<h2>A</h2>${para(10)}<h2>B</h2>${para(20)}${para(5)}<h2>C</h2>${para(30)}`);
  const plan = planChunks(blocks);

  it('finds the section that holds a block', () => {
    expect(plan.chunks.map((c) => [c.start, c.end])).toEqual([[0, 2], [2, 5], [5, 7]]);
    expect([0, 1, 2, 4, 5, 6].map((i) => chunkAt(plan, i))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(chunkAt(plan, -1)).toBe(-1);
    expect(chunkAt(plan, 7)).toBe(-1);
    expect(chunkAt(plan, 1.5)).toBe(-1);
  });

  it('moves one section at a time and stops at both ends', () => {
    expect(step(plan, 0, 'next')).toBe(1);
    expect(step(plan, 2, 'next')).toBe(2);
    expect(step(plan, 1, 'previous')).toBe(0);
    expect(step(plan, 0, 'previous')).toBe(0);
    expect(step(plan, 99, 'previous')).toBe(1);
    expect(step(planChunks([]), 0, 'next')).toBe(-1);
  });

  it('reports position, previous/next availability and word progress', () => {
    expect(positionOf(plan, 0)).toMatchObject({ hasPrevious: false, hasNext: true, wordsBefore: 0 });
    const middle = positionOf(plan, 1)!;
    expect(middle).toMatchObject({ index: 1, total: 3, label: 'B', hasPrevious: true, hasNext: true });
    expect(middle.wordsBefore).toBe(1 + 10);
    expect(middle.wordsThrough).toBe(1 + 10 + 1 + 20 + 5);
    expect(positionOf(plan, 2)).toMatchObject({ hasNext: false, wordsThrough: plan.totalWords });
    expect(positionOf(planChunks([]), 0)).toBeNull();
  });

  it('describes the position for a screen-reader announcement', () => {
    expect(describePosition(positionOf(plan, 1)!)).toBe('Section 2 of 3: B');
  });
});
