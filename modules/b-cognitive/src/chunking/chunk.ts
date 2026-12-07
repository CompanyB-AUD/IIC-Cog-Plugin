/**
 * Content chunking (#30): split a reading into labelled sections.
 *
 * Input is the reading's blocks in document order, exactly as Core's `blocksIn()` returns them
 * for the original reading (Core PR #62). Every chunk is a half-open range [start, end) of
 * indices into that same list. Chunks therefore line up with `data-iic-anchor`, the position
 * service and UI/UX's ruler and progress (#29/#31) without a second numbering scheme.
 *
 * This file only reads the DOM. It never changes the page.
 *
 * Rules:
 * - Sections start at headings. We split at the shallowest heading level that appears more
 *   than once (plus any shallower heading), so subsections stay inside their section.
 * - A heading with nothing under it before the next heading (e.g. a title straight before the
 *   first h2) joins the following section instead of becoming an empty section.
 * - Without usable headings, sections are made from a fixed number of top-level blocks.
 * - A section never starts inside a block (a paragraph inside a list item, a table, a quote)
 *   or in the middle of a list.
 * - Every section has a label. A heading's own text is used when it has any; otherwise a
 *   generated label is used and marked as generated, so the UI can present it honestly.
 */

export interface ChunkOptions {
  /** Paragraph fallback: top-level blocks per section. Default 5. */
  blocksPerChunk?: number;
  /** Longest label taken from a heading, in characters. Default 80. */
  maxLabelLength?: number;
}

export interface Chunk {
  /** Position of this section in the plan, starting at 0. */
  index: number;
  label: string;
  /** 'heading': the label is the section heading's own text. 'generated': we wrote it. */
  labelSource: 'heading' | 'generated';
  /** Block index of the heading that names this section, or null when there is none. */
  headingIndex: number | null;
  /** First block index in this section. */
  start: number;
  /** One past the last block index in this section. */
  end: number;
  /** Words in this section, each word counted once even when blocks are nested. */
  words: number;
}

export interface ChunkPlan {
  /**
   * 'headings': split at headings. 'paragraphs': no usable headings, split by block count.
   * 'single': too short to split. 'empty': no blocks.
   */
  strategy: 'headings' | 'paragraphs' | 'single' | 'empty';
  chunks: Chunk[];
  totalWords: number;
}

export const DEFAULT_BLOCKS_PER_CHUNK = 5;
export const DEFAULT_MAX_LABEL_LENGTH = 80;

export const LABEL_BEFORE_FIRST_HEADING = 'Start of the reading';
export const LABEL_WHOLE_READING = 'Whole reading';

interface BlockInfo {
  el: Element;
  /** Not inside any earlier block. Only top-level blocks may start a section. */
  topLevel: boolean;
  /** A section may start here. */
  breakable: boolean;
  /** 1-6 for a top-level heading, otherwise null. */
  headingLevel: number | null;
  /** Words owned by this block; 0 for nested blocks, which their container already counts. */
  words: number;
}

interface Draft {
  start: number;
  headingIndex: number | null;
  /** True while the draft holds nothing but headings. */
  headingsOnly: boolean;
}

export function planChunks(blocks: readonly Element[], options: ChunkOptions = {}): ChunkPlan {
  const blocksPerChunk = Math.max(1, Math.floor(options.blocksPerChunk ?? DEFAULT_BLOCKS_PER_CHUNK));
  const maxLabelLength = Math.max(10, Math.floor(options.maxLabelLength ?? DEFAULT_MAX_LABEL_LENGTH));

  if (blocks.length === 0) return { strategy: 'empty', chunks: [], totalWords: 0 };

  const info = describeBlocks(blocks);
  const totalWords = info.reduce((sum, b) => sum + b.words, 0);

  const byHeadings = splitAtHeadings(info);
  if (byHeadings && byHeadings.length >= 2) {
    return { strategy: 'headings', chunks: finish(byHeadings, info, maxLabelLength), totalWords };
  }

  const topLevelCount = info.filter((b) => b.topLevel).length;
  if (topLevelCount <= blocksPerChunk) {
    const only: Draft = { start: 0, headingIndex: null, headingsOnly: false };
    return { strategy: 'single', chunks: finish([only], info, maxLabelLength), totalWords };
  }

  const byCount = splitByCount(info, blocksPerChunk);
  if (byCount.length < 2) {
    return { strategy: 'single', chunks: finish(byCount, info, maxLabelLength), totalWords };
  }
  return { strategy: 'paragraphs', chunks: finish(byCount, info, maxLabelLength), totalWords };
}

function describeBlocks(blocks: readonly Element[]): BlockInfo[] {
  const info: BlockInfo[] = [];
  // Blocks that may still contain later blocks. Document order means descendants follow their container.
  const open: Element[] = [];
  let previousTop: Element | null = null;

  for (const el of blocks) {
    while (open.length > 0 && !open[open.length - 1]!.contains(el)) open.pop();
    const topLevel = open.length === 0;
    open.push(el);

    let breakable = false;
    let headingLevel: number | null = null;
    let words = 0;
    if (topLevel) {
      breakable = !continuesList(previousTop, el);
      const match = /^H([1-6])$/.exec(el.tagName);
      headingLevel = match ? Number(match[1]) : null;
      words = countWords(el.textContent ?? '');
      previousTop = el;
    }
    info.push({ el, topLevel, breakable, headingLevel, words });
  }
  return info;
}

/** True when `el` is another item of the same list as the previous top-level block. */
function continuesList(previousTop: Element | null, el: Element): boolean {
  if (!previousTop) return false;
  const list = el.closest('ul, ol, dl');
  return list !== null && list.contains(previousTop);
}

function splitAtHeadings(info: readonly BlockInfo[]): Draft[] | null {
  const counts = new Map<number, number>();
  for (const b of info) {
    if (b.headingLevel !== null && b.breakable) counts.set(b.headingLevel, (counts.get(b.headingLevel) ?? 0) + 1);
  }
  if (counts.size === 0) return null;

  const levels = [...counts.keys()].sort((a, b) => a - b);
  // Shallowest level used more than once; if every level is used once, split at all of them.
  const splitLevel = levels.find((level) => (counts.get(level) ?? 0) > 1) ?? levels[levels.length - 1]!;

  const drafts: Draft[] = [];
  let current: Draft | null = null;

  info.forEach((b, i) => {
    if (!b.topLevel) return;
    const startsSection = b.breakable && b.headingLevel !== null && b.headingLevel <= splitLevel;

    if (startsSection) {
      if (current && current.headingsOnly) {
        // A heading with nothing under it: keep it, but let this more specific heading name the section.
        current.headingIndex = i;
        return;
      }
      current = { start: i, headingIndex: i, headingsOnly: true };
      drafts.push(current);
      return;
    }

    if (!current) {
      current = { start: i, headingIndex: null, headingsOnly: false };
      drafts.push(current);
      return;
    }
    if (b.headingLevel === null) current.headingsOnly = false;
  });

  // A heading-only section at the very end (nothing under it) joins the section before it.
  const last = drafts[drafts.length - 1];
  if (drafts.length >= 2 && last && last.headingsOnly) drafts.pop();

  return drafts;
}

function splitByCount(info: readonly BlockInfo[], blocksPerChunk: number): Draft[] {
  const drafts: Draft[] = [];
  let inCurrent = 0;
  const sizes: number[] = [];

  info.forEach((b, i) => {
    if (!b.topLevel) return;
    if (drafts.length === 0 || (inCurrent >= blocksPerChunk && b.breakable)) {
      drafts.push({ start: i, headingIndex: null, headingsOnly: false });
      sizes.push(0);
      inCurrent = 0;
    }
    inCurrent++;
    sizes[sizes.length - 1] = inCurrent;
  });

  // Fold a short last section into the one before it rather than leave a stub.
  const lastSize = sizes[sizes.length - 1] ?? 0;
  if (drafts.length >= 2 && lastSize < Math.ceil(blocksPerChunk / 2)) drafts.pop();

  return drafts;
}

function finish(drafts: readonly Draft[], info: readonly BlockInfo[], maxLabelLength: number): Chunk[] {
  const total = drafts.length;
  const anyHeading = drafts.some((d) => d.headingIndex !== null);

  return drafts.map((d, index) => {
    const next = drafts[index + 1];
    const start = index === 0 ? 0 : d.start;
    const end = next ? next.start : info.length;

    let words = 0;
    for (let i = start; i < end; i++) words += info[i]!.words;

    let label = '';
    let labelSource: Chunk['labelSource'] = 'generated';
    if (d.headingIndex !== null) {
      label = cleanLabel(info[d.headingIndex]!.el.textContent ?? '', maxLabelLength);
      if (label) labelSource = 'heading';
    }
    if (!label) {
      if (total === 1) label = LABEL_WHOLE_READING;
      // A heading whose text is empty (e.g. its text was inside a removed button).
      else if (d.headingIndex !== null) label = `Section ${index + 1}`;
      // Only the first section can sit before the first heading.
      else if (anyHeading) label = LABEL_BEFORE_FIRST_HEADING;
      else label = `Part ${index + 1} of ${total}`;
    }

    return { index, label, labelSource, headingIndex: d.headingIndex, start, end, words };
  });
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

function cleanLabel(text: string, max: number): string {
  const flat = text.replace(/\s+/gu, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
