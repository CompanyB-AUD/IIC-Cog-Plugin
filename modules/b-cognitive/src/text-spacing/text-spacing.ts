/**
 * The "Text spacing" module (#28): line, letter, word and paragraph spacing,
 * line width and a readable-font choice.
 *
 * Built on the PROPOSED contract (ADR 0001; Company A has not agreed it yet, #10).
 * It changes the page only through `ctx.style`: it sets Company B's tokens and adds one
 * rule sheet, so reset and teardown restore the page completely.
 *
 * Ranges follow docs/design/mockups.md. The maximums match the WCAG 1.4.12 text spacing limits.
 * The font select is a PROPOSAL: who owns the font control is still open (mockups O1, ADR D6).
 */
import { defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';

export const TEXT_SPACING_ID = 'b.text-spacing';
const RULES = 'spacing';

/** Line width choices, in characters. `full` leaves the page's own width alone. */
export const LINE_WIDTHS = { narrow: '50ch', medium: '70ch', full: null } as const;

/** Fonts that ship with the computer, so nothing is downloaded and nothing is sent anywhere. */
export const FONTS = {
  page: null,
  clear: 'Verdana, Tahoma, "Segoe UI", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
} as const;

type Width = keyof typeof LINE_WIDTHS;
type Font = keyof typeof FONTS;

const TOKENS = [
  '--iic-line-height',
  '--iic-letter-spacing',
  '--iic-word-spacing',
  '--iic-paragraph-spacing',
  '--iic-max-line-length',
  '--iic-font-family',
] as const;

/**
 * Text elements in the page's main reading, or in a clean reading copy from reading mode.
 * `:where()` keeps specificity at zero. The `!important` flags make the rules beat the page.
 */
const READING = 'main, [role="main"], article, [data-iic-reading-view]';
/** The reading, or the whole body when the page marks no reading (sign-in pages, simple sites). */
const SCOPE = `:where(${READING}, body:not(:has(${READING})))`;
/** Reading text and form labels. Buttons, inputs and menus keep the page's own spacing. */
const TEXT = ':where(p, li, dd, blockquote, label)';

export const MESSAGES = {
  littleText:
    'Text spacing changes reading text such as paragraphs, lists and form labels. This page has little of that, so you may see little change.',
} as const;

/** Whether the page has any text this module styles. Uses the same scope as the CSS. */
function hasReadingText(doc: Document): boolean {
  const roots = [...doc.querySelectorAll(READING)];
  const scopes = roots.length > 0 ? roots : doc.body ? [doc.body] : [];
  return scopes.some((r) => r.querySelector('p, li, dd, blockquote, label') !== null);
}

function css(width: Width, font: Font): string {
  const rules = [
    `${SCOPE} ${TEXT} {
  line-height: var(--iic-line-height) !important;
  letter-spacing: var(--iic-letter-spacing) !important;
  word-spacing: var(--iic-word-spacing) !important;
}`,
    `${SCOPE} :where(p) {
  margin-block-end: calc(var(--iic-paragraph-spacing) * 1em) !important;
}`,
  ];
  if (LINE_WIDTHS[width]) {
    rules.push(`${SCOPE} ${TEXT} {
  max-width: var(--iic-max-line-length) !important;
}`);
  }
  if (FONTS[font]) {
    rules.push(`${SCOPE} :where(p, li, dd, blockquote, label, h1, h2, h3, h4, h5, h6) {
  font-family: var(--iic-font-family) !important;
}`);
  }
  return rules.join('\n');
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function createTextSpacing() {
  let ctx: ModuleContext | null = null;
  /** Say "little text here" once per time it is switched on, not on every slider move. */
  let warned = false;

  function clear(): void {
    ctx?.style.removeRules(RULES);
    for (const token of TOKENS) ctx?.style.setToken(token, null);
  }

  return defineModule({
    id: TEXT_SPACING_ID,
    owner: 'B',
    apiVersion: 1,
    title: 'Text spacing',
    group: 'reading',
    settings: [
      { key: 'enabled', type: 'boolean', default: false },
      { key: 'lineHeight', type: 'number', default: 1.8, min: 1.0, max: 2.0, step: 0.1 },
      { key: 'letterSpacing', type: 'number', default: 0.06, min: 0, max: 0.12, step: 0.01 },
      { key: 'wordSpacing', type: 'number', default: 0.08, min: 0, max: 0.16, step: 0.01 },
      { key: 'paragraphSpacing', type: 'number', default: 1.5, min: 1, max: 2, step: 0.1 },
      {
        key: 'lineWidth',
        type: 'enum',
        default: 'medium',
        options: [
          { value: 'narrow', label: 'Narrow' },
          { value: 'medium', label: 'Medium' },
          { value: 'full', label: 'Full' },
        ],
      },
      {
        key: 'font',
        type: 'enum',
        default: 'page',
        options: [
          { value: 'page', label: 'Page font' },
          { value: 'clear', label: 'Clear sans-serif' },
          { value: 'serif', label: 'Serif' },
        ],
      },
    ],
    controls: [
      { kind: 'toggle', setting: 'enabled', label: 'Text spacing', description: 'Adds space between lines, letters, words and paragraphs' },
      { kind: 'slider', setting: 'lineHeight', label: 'Line spacing', unit: '×' },
      { kind: 'slider', setting: 'letterSpacing', label: 'Letter spacing', unit: 'em' },
      { kind: 'slider', setting: 'wordSpacing', label: 'Word spacing', unit: 'em' },
      { kind: 'slider', setting: 'paragraphSpacing', label: 'Paragraph spacing', unit: '×' },
      { kind: 'select', setting: 'lineWidth', label: 'Line width' },
      { kind: 'select', setting: 'font', label: 'Font' },
    ],

    init(context) {
      ctx = context;
    },

    /** Safe to call again and again: it replaces the tokens and the one rule sheet each time. */
    apply(settings: ModuleSettings) {
      if (!ctx) return;
      if (settings.enabled !== true) {
        clear();
        warned = false;
        return;
      }
      const width = (settings.lineWidth as Width) in LINE_WIDTHS ? (settings.lineWidth as Width) : 'medium';
      const font = (settings.font as Font) in FONTS ? (settings.font as Font) : 'page';
      ctx.style.setToken('--iic-line-height', String(num(settings.lineHeight, 1.8)));
      ctx.style.setToken('--iic-letter-spacing', `${num(settings.letterSpacing, 0.06)}em`);
      ctx.style.setToken('--iic-word-spacing', `${num(settings.wordSpacing, 0.08)}em`);
      ctx.style.setToken('--iic-paragraph-spacing', String(num(settings.paragraphSpacing, 1.5)));
      ctx.style.setToken('--iic-max-line-length', LINE_WIDTHS[width]);
      ctx.style.setToken('--iic-font-family', FONTS[font]);
      ctx.style.addRules(RULES, css(width, font));
      if (!warned && typeof document !== 'undefined' && !hasReadingText(document)) {
        warned = true;
        ctx.notify(MESSAGES.littleText, 'info');
      }
    },

    teardown() {
      clear();
      warned = false;
      ctx = null;
    },
  });
}

export const textSpacing = createTextSpacing();
