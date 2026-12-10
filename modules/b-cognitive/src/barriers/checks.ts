/**
 * barriers/checks.ts: local, read-only checks for barriers the plugin cannot fix (#38).
 *
 * Nothing here changes the page or sends anything anywhere. Each check reads the DOM and
 * returns findings. These are heuristics for a few known barriers, NOT a full accessibility
 * audit (epic E7 "Won't"), and a clean result does not mean the page conforms to WCAG.
 *
 * What each check can and cannot see:
 * - Captions: a <video> without a captions/subtitles <track> is reported as "check", because a
 *   video with no speech needs no captions. Videos embedded from other sites (YouTube, Vimeo…)
 *   cannot be inspected at all, so they get their own "may not have captions" item.
 * - Autoplay: media with `autoplay` (or already playing) and not muted. Duration and page-level
 *   pause buttons are not known, so this is "check", never "fails".
 * - Timed content: a <meta http-equiv="refresh"> with a delay proves a time limit ("fails");
 *   a role="timer" or wording such as "time remaining" only suggests one ("check").
 * - Headings and long text: read from the page's own main text, never from a reading view copy.
 */
import { blocksIn } from '@iic/core';
import { countWords } from '../chunking/chunk';
import type { BarrierKind, Evidence } from './guidance';

export interface Finding {
  kind: BarrierKind;
  evidence: Evidence;
  /** How many places on the page have this barrier. */
  count: number;
  /** Up to MAX_PLACES short descriptions of where, such as `near “Week 3 lecture”`. */
  places: string[];
}

export interface CheckOptions {
  /** A page whose text is this long or longer should have section headings. */
  minWordsForHeadings?: number;
  /** A paragraph this long or longer is reported as very long. */
  longParagraphWords?: number;
  /** A paragraph this long or longer with enough instruction words is reported as long instructions. */
  longInstructionWords?: number;
  /** Distinct instruction words (submit, due, must…) needed to call a paragraph instructions. */
  instructionCues?: number;
}

const DEFAULTS: Required<CheckOptions> = {
  minWordsForHeadings: 300,
  longParagraphWords: 150,
  longInstructionWords: 80,
  instructionCues: 3,
};

export const MAX_PLACES = 3;
const MAX_PLACE_LENGTH = 60;

/** Our own toolbar and any reading view copy are not part of the page being checked. */
const OWN_UI = '[id^="iic-"], [data-iic-reading-view]';
const NOT_CONTENT = 'script, style, template, noscript, [hidden], [aria-hidden="true"]';

const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com|player\.vimeo\.com|dailymotion\.com|wistia\.(com|net)|kaltura\.com|panopto\.(com|eu)|loom\.com|microsoftstream\.com|sharepoint\.com)$/i;

const INSTRUCTION_CUES =
  /\b(submit|submission|upload|attach|due|deadline|must|required|requirement|make sure|you will|you should|you need|click|complete|include|format|word count|marks?|grade[ds]?|rubric|late|penalty|by \d+)\b/gi;

const TIMER_WORDING =
  /\b(time remaining|time left|minutes? remaining|seconds? remaining|time limit|timed (quiz|test|exam|assessment)|you have \d+ (minutes?|hours?)|session (will )?(expire|time ?out)s?|will be (logged|signed) out)\b/i;

/** Runs every check. `main` is the page's own main text; the whole document is used if it is null. */
export function checkPage(doc: Document, main: Element | null, options: CheckOptions = {}): Finding[] {
  const o = { ...DEFAULTS, ...options };
  const root = main ?? doc.body;
  if (!root) return [];
  const headings = headingsIn(doc);
  const where = (el: Element) => describePlace(el, headings);
  return [
    ...checkAutoplay(doc, where),
    ...checkCaptions(doc, where),
    ...checkTimers(doc, root),
    ...checkHeadings(root, o, where),
    ...checkLongText(root, o, where),
  ];
}

function isPageContent(el: Element): boolean {
  return el.closest(OWN_UI) === null && el.closest(NOT_CONTENT) === null;
}

function media(doc: Document): HTMLMediaElement[] {
  return [...doc.querySelectorAll<HTMLMediaElement>('video, audio')].filter(isPageContent);
}

function frames(doc: Document): { el: HTMLIFrameElement; url: URL }[] {
  const out: { el: HTMLIFrameElement; url: URL }[] = [];
  for (const el of doc.querySelectorAll<HTMLIFrameElement>('iframe[src]')) {
    if (!isPageContent(el)) continue;
    try {
      out.push({ el, url: new URL(el.getAttribute('src') ?? '', doc.baseURI) });
    } catch {
      // A src that is not a URL is not a video embed.
    }
  }
  return out;
}

function finding(kind: BarrierKind, evidence: Evidence, elements: Element[], where: (el: Element) => string): Finding[] {
  if (elements.length === 0) return [];
  const places = [...new Set(elements.map(where))].slice(0, MAX_PLACES);
  return [{ kind, evidence, count: elements.length, places }];
}

function checkAutoplay(doc: Document, where: (el: Element) => string): Finding[] {
  const playing = media(doc).filter((m) => {
    const muted = m.muted || m.hasAttribute('muted');
    // An <audio> without autoplay that is already playing was started by a script: same barrier.
    return !muted && (m.hasAttribute('autoplay') || !m.paused);
  });
  const embeds = frames(doc)
    .filter(({ url }) => VIDEO_HOSTS.test(url.hostname))
    .filter(({ url }) => url.searchParams.get('autoplay') === '1' && url.searchParams.get('mute') !== '1' && url.searchParams.get('muted') !== '1')
    .map(({ el }) => el);
  return finding('autoplay-audio', 'check', [...playing, ...embeds], where);
}

function checkCaptions(doc: Document, where: (el: Element) => string): Finding[] {
  const uncaptioned = media(doc)
    .filter((m): m is HTMLVideoElement => m.tagName === 'VIDEO')
    .filter((v) => {
      const tracks = [...v.querySelectorAll('track')];
      return !tracks.some((t) => /^(captions|subtitles)$/i.test(t.getAttribute('kind') ?? 'subtitles') && t.getAttribute('src'));
    });
  const embedded = frames(doc)
    .filter(({ url }) => VIDEO_HOSTS.test(url.hostname))
    .map(({ el }) => el);
  return [
    ...finding('uncaptioned-video', 'check', uncaptioned, where),
    ...finding('embedded-video-captions-unknown', 'check', embedded, where),
  ];
}

function checkTimers(doc: Document, root: Element): Finding[] {
  // <meta http-equiv="refresh" content="300; url=…"> reloads or leaves the page on a timer.
  const refresh = [...doc.querySelectorAll('meta[http-equiv]')].filter((m) => {
    if ((m.getAttribute('http-equiv') ?? '').toLowerCase() !== 'refresh') return false;
    const delay = Number.parseFloat(m.getAttribute('content') ?? '');
    // WCAG 2.2.1 allows limits longer than 20 hours; a delay of 0 is an instant redirect, not a time limit.
    return Number.isFinite(delay) && delay > 0 && delay < 20 * 60 * 60;
  });
  if (refresh.length > 0) return [{ kind: 'timed-content', evidence: 'fails', count: refresh.length, places: ['the page reloads or moves on by itself'] }];

  const timers = [...doc.querySelectorAll('[role="timer"]')].filter(isPageContent);
  const wording = TIMER_WORDING.test(visibleText(root));
  if (timers.length === 0 && !wording) return [];
  const places = timers.length > 0 ? ['a countdown on the page'] : ['the page mentions a time limit'];
  return [{ kind: 'timed-content', evidence: 'check', count: Math.max(timers.length, 1), places }];
}

function checkHeadings(root: Element, o: Required<CheckOptions>, where: (el: Element) => string): Finding[] {
  const out: Finding[] = [];
  const fake = fakeHeadings(root);
  if (fake.length >= 2) out.push(...finding('unmarked-headings', 'check', fake, (el) => `“${clip(el.textContent ?? '')}”`));

  const real = [...root.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')].filter(isPageContent);
  // A single title (one h1) does not divide the page into sections.
  const sections = real.filter((h, i) => !(i === 0 && h.tagName === 'H1'));
  const words = countWords(visibleText(root));
  // Lines that look like headings are reported above; do not report the same problem twice.
  if (sections.length === 0 && fake.length < 2 && words >= o.minWordsForHeadings) {
    out.push({ kind: 'no-headings', evidence: 'advice', count: 1, places: ['the main text of the page'] });
  }
  return out;
}

/**
 * A short line that is entirely bold (a paragraph, or a div with no blocks inside, holding only
 * <strong> or <b>), followed by more text. That is how headings look when an editor's bold
 * button was used instead of a heading style.
 */
function fakeHeadings(root: Element): Element[] {
  return [...root.querySelectorAll('p, div')].filter((el) => {
    if (!isPageContent(el) || el.querySelector('p, div, ul, ol, table, h1, h2, h3, h4, h5, h6')) return false;
    const text = (el.textContent ?? '').trim();
    if (!text || text.length > 80 || /[.,;]$/.test(text)) return false;
    const bold = [...el.querySelectorAll('strong, b')].map((b) => b.textContent ?? '').join('').trim();
    if (bold !== text) return false;
    const next = el.nextElementSibling;
    return next !== null && countWords(next.textContent ?? '') >= 5;
  });
}

function checkLongText(root: Element, o: Required<CheckOptions>, where: (el: Element) => string): Finding[] {
  const instructions: Element[] = [];
  const long: Element[] = [];
  for (const block of blocksIn(root)) {
    if (!/^(P|LI|BLOCKQUOTE)$/.test(block.tagName) || !isPageContent(block)) continue;
    const text = visibleText(block);
    const words = countWords(text);
    if (words >= o.longInstructionWords && cuesIn(text) >= o.instructionCues) instructions.push(block);
    else if (words >= o.longParagraphWords) long.push(block);
  }
  return [...finding('long-instructions', 'advice', instructions, where), ...finding('long-paragraphs', 'advice', long, where)];
}

function cuesIn(text: string): number {
  const found = new Set<string>();
  for (const m of text.matchAll(INSTRUCTION_CUES)) found.add(m[0].toLowerCase().replace(/\d/g, ''));
  return found.size;
}

/** Text a reader would meet: leaves out scripts, hidden parts and our own toolbar. */
function visibleText(root: Element): string {
  const parts: string[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (parent && isPageContent(parent)) parts.push(node.textContent ?? '');
  }
  return parts.join(' ');
}

function headingsIn(doc: Document): Element[] {
  return [...doc.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(isPageContent);
}

/** A short, local description of where an element is, for the author to find it again. */
function describePlace(el: Element, headings: Element[]): string {
  const name = el.getAttribute('aria-label') ?? el.getAttribute('title');
  if (name?.trim()) return `“${clip(name)}”`;
  let before: Element | null = null;
  for (const h of headings) {
    if (h === el || h.contains(el)) continue;
    if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) before = h;
    else break;
  }
  const label = before?.textContent?.trim();
  return label ? `under “${clip(label)}”` : 'near the top of the page';
}

function clip(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= MAX_PLACE_LENGTH ? flat : `${flat.slice(0, MAX_PLACE_LENGTH - 1)}…`;
}
