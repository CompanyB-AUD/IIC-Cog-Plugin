/**
 * focus/styles.ts: the CSS for "Hide distractions" and "Spotlight", plus the attribute names.
 *
 * HOW THESE RULES WIN OVER THE PAGE (ADR 0001, D6)
 * The core wraps everything we pass to `ctx.style.addRules` in `@layer iic`. Normal
 * declarations in a layer LOSE to a page's own unlayered CSS, but `!important`
 * declarations in a layer WIN. So every declaration below ends in `!important`.
 *
 * WHY OPACITY, AND WHAT IT COSTS
 * Both features DIM instead of hide. Dimming keeps every element in the page (nothing
 * is removed, nothing moves, so the reading position cannot shift) and is undone by
 * removing one <style>. The cost is contrast: a dimmed word is lighter than normal.
 * With the strengths below, black text on white stays at about 4.7:1 for the spotlight
 * (WCAG 2.2 AA asks 4.5:1 for normal text) but page text that is already light grey
 * will end up below that. The dimmed text is the part the reader has chosen NOT to
 * focus on, but this is a real limit and is recorded in docs/testing/27-focus-modes.md.
 */
import { SPOTLIGHT_BLOCK_SELECTOR } from './blocks';

/** Ids for the two rule sets (they appear as data-iic-style="b.focus/<id>" on the page). */
export const RULES_HIDE_DISTRACTIONS = 'hide-distractions';
export const RULES_SPOTLIGHT = 'spotlight';

/** Marks the reading area the spotlight works inside. Removed when the spotlight stops. */
export const ROOT_ATTR = 'data-iic-spotlight-root';
/** Marks the ONE block shown at full strength. Moves as the reader moves. */
export const CURRENT_ATTR = 'data-iic-spotlight-current';

/** Opacity of dimmed menus, banners and sidebars (Hide distractions). Lower = fainter. */
export const HIDE_DIM_OPACITY = 0.35;
/**
 * Opacity of the blocks the reader is NOT on (Spotlight). Kept fairly high on purpose:
 * the surrounding text should recede, not disappear (see the contrast note above).
 */
export const SPOTLIGHT_DIM_OPACITY = 0.55;

/** Never touch the plugin's own interface, whatever else matches. */
const NOT_PLUGIN = ':not([id^="iic-"]):not([id^="iic-"] *)';

/** "Not inside the page's reading area": menus and footers INSIDE an article are content. */
const OUTSIDE_CONTENT = ':not(:is(main, article, [role="main"]) *)';
const OUTSIDE_CONTENT_OR_SECTION = ':not(:is(main, article, section, [role="main"]) *)';

/**
 * What counts as a distraction. Same three ideas as the minimal fallback in reading mode
 * (#25), kept in step on purpose so "Showing Hide distractions instead" (notice S7) means
 * the same thing in both places. After #59 merges, #25 should import these (follow-up).
 */
export const HIDE_DISTRACTIONS_TARGETS: readonly string[] = [
  // 1. Menus, sidebars and footers that sit outside the reading area.
  `:is(nav, aside, footer, [role="navigation"], [role="complementary"], [role="contentinfo"])${OUTSIDE_CONTENT}${NOT_PLUGIN}`,
  // 2. The site banner at the top of the page.
  `:is(body > header, body > [role="banner"])${NOT_PLUGIN}`,
  // 3. Other page headers that hold no heading (logos, search bars), outside the content.
  `header${OUTSIDE_CONTENT_OR_SECTION}:not(:has(h1, h2, h3, h4, h5, h6))${NOT_PLUGIN}`,
];

const join = (items: readonly string[]) => items.join(',\n');

/**
 * Hide distractions: dim those areas, but give them back full strength the moment the
 * reader points at them or tabs into them. That is how "necessary controls" stay usable
 * (issue #27, criterion 1): a dimmed menu is still there, still clickable, still focusable.
 */
export const HIDE_DISTRACTIONS_CSS = `${join(HIDE_DISTRACTIONS_TARGETS)} {
  opacity: ${HIDE_DIM_OPACITY} !important;
  transition: opacity 150ms ease !important;
}
${join(HIDE_DISTRACTIONS_TARGETS.map((t) => `${t}:is(:hover, :focus-within)`))} {
  opacity: 1 !important;
}
@media (prefers-reduced-motion: reduce) {
  ${join(HIDE_DISTRACTIONS_TARGETS)} {
    transition: none !important;
  }
}`;

/**
 * Spotlight: dim every INNERMOST text block inside the marked reading area, except the
 * one marked current.
 *
 *  - `:where(BLOCKS):not(:has(BLOCKS))` = "a block that holds no other block". Dimming
 *    only these avoids opacity multiplying through nested elements (see blocks.ts).
 *  - `:has()` is supported by current Chrome (the project's target browser).
 *  - We never write on the dimmed blocks themselves. One attribute marks the current
 *    block and one marks the area; the rule does the rest.
 */
const SPOTLIGHT_DIMMED = `[${ROOT_ATTR}] :where(${SPOTLIGHT_BLOCK_SELECTOR}):not(:has(${SPOTLIGHT_BLOCK_SELECTOR})):not([${CURRENT_ATTR}])${NOT_PLUGIN}`;

export const SPOTLIGHT_CSS = `${SPOTLIGHT_DIMMED} {
  opacity: ${SPOTLIGHT_DIM_OPACITY} !important;
  transition: opacity 120ms ease !important;
}
@media (prefers-reduced-motion: reduce) {
  ${SPOTLIGHT_DIMMED} {
    transition: none !important;
  }
}`;
