/**
 * focus/blocks.ts: which parts of the page the spotlight can move between.
 *
 * A "block" is one readable chunk of text: a paragraph, a heading, a list item and so on.
 * The spotlight keeps ONE block at full strength and dims the rest, so we first need a
 * clear, predictable list of blocks in reading order.
 *
 * This file is pure: it only READS the page and never changes it.
 */

/**
 * Elements that count as a readable block.
 *
 * Deliberately NOT included:
 *  - form controls and their <label>s: a quiz or form must never be dimmed or altered by a
 *    reading aid (AGENTS.md: never change assessment content as a side effect).
 *  - generic <div>/<span>: too many of them are layout wrappers, not text.
 */
export const SPOTLIGHT_BLOCK_SELECTOR = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'li',
  'dt',
  'dd',
  'blockquote',
  'pre',
  'figcaption',
  'caption',
  'th',
  'td',
].join(', ');

/**
 * The plugin's own interface (toolbar, notices, reading view) uses ids that start with
 * "iic-" (ADR 0001 / AGENTS.md). Page features must never treat that as page content.
 */
const PLUGIN_UI = '[id^="iic-"]';

/**
 * Returns the blocks inside `root`, in document (reading) order.
 *
 * Rules, each with the problem it prevents:
 *  1. INNERMOST only. If a <li> contains a <p>, only the <p> counts. Dimming works by
 *     lowering opacity, and opacity on a parent AND its child multiplies (0.55 x 0.55),
 *     which would dim nested text far more than the rest. Counting only the innermost
 *     block keeps the dimming uniform and avoids counting the same words twice.
 *  2. No empty blocks: the spotlight must never land on an empty gap.
 *  3. No hidden blocks: a reader cannot see them, so they cannot be "the part being read".
 *  4. No plugin UI: the toolbar is not page text.
 *
 * Known limit: a <li> that holds both its own sentence AND a nested list is not counted,
 * because it contains another block. Its sentence therefore stays at normal strength.
 * That errs on the side of NOT hiding text from the reader.
 */
export function collectSpotlightBlocks(root: Element): HTMLElement[] {
  const candidates = root.querySelectorAll<HTMLElement>(SPOTLIGHT_BLOCK_SELECTOR);
  const blocks: HTMLElement[] = [];
  for (const el of candidates) {
    if (el.querySelector(SPOTLIGHT_BLOCK_SELECTOR)) continue; // rule 1: has an inner block
    if ((el.textContent ?? '').trim() === '') continue; // rule 2
    if (el.closest('[hidden]')) continue; // rule 3
    if (el.closest(PLUGIN_UI)) continue; // rule 4
    blocks.push(el);
  }
  return blocks;
}
