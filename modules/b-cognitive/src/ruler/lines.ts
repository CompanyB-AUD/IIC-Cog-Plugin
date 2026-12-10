/**
 * ruler/lines.ts: where the visual lines of a reading block are (#29, spec section 3).
 *
 * Lines are measured from the browser's own layout with a Range over the block's text
 * (`Range.getClientRects()`), so no text is ever wrapped in extra elements. Blocks whose lines
 * cannot be measured sensibly (tables, figures, preformatted text, or anything that gives no
 * text boxes) are treated as one "line" covering the whole block (spec option B fallback).
 *
 * All rectangles are in viewport coordinates, as the browser returns them.
 */

export interface LineBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Measures the lines of one block. Replaceable in tests, because jsdom has no layout. */
export type MeasureLines = (block: Element) => LineBox[];

const WHOLE_BLOCK = /^(TABLE|FIGURE|PRE)$/;

function boxOf(rect: { top: number; bottom: number; left: number; right: number }): LineBox {
  return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
}

/**
 * Groups text fragments into lines: fragments whose vertical middles fall inside the same line
 * belong together (a link or bold word on a line is its own fragment). Sorted top to bottom.
 */
export function groupIntoLines(rects: LineBox[]): LineBox[] {
  const sorted = rects.filter((r) => r.bottom - r.top > 0 && r.right - r.left > 0).sort((a, b) => a.top - b.top);
  const lines: LineBox[] = [];
  for (const r of sorted) {
    const middle = (r.top + r.bottom) / 2;
    const line = lines.find((l) => middle >= l.top && middle <= l.bottom);
    if (line) {
      line.top = Math.min(line.top, r.top);
      line.bottom = Math.max(line.bottom, r.bottom);
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
    } else {
      lines.push({ ...r });
    }
  }
  return lines.sort((a, b) => a.top - b.top);
}

/** The real measurement, used in the browser. */
export const measureLines: MeasureLines = (block) => {
  const whole = block.getBoundingClientRect();
  if (whole.height === 0 || whole.width === 0) return []; // hidden (display: none, a closed section)
  if (WHOLE_BLOCK.test(block.tagName)) return [boxOf(whole)];
  const range = block.ownerDocument.createRange();
  range.selectNodeContents(block);
  const lines = groupIntoLines([...range.getClientRects()].map(boxOf));
  range.detach?.();
  return lines.length > 0 ? lines : [boxOf(whole)];
};
