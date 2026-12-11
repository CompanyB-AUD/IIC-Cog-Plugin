/**
 * The "Stop motion" module (#26): reduce motion on the kinds of content we can handle safely.
 *
 * Built on the PROPOSED contract (ADR 0001; Company A has not agreed it yet, #10).
 *
 * What it handles (each one is a separate strategy, because CSS alone cannot stop everything):
 *  1. CSS animations and transitions: one core-managed rule sheet makes them finish at once
 *     instead of running or looping. Finishing (not freezing) matters: a fade-in frozen at its
 *     first frame would leave the content invisible. `animationend` events still fire, so page
 *     scripts that wait for them keep working. Smooth scrolling is turned off too.
 *  2. Animated GIFs: the picture is swapped for a still copy of its first frame (a canvas).
 *     The original image is hidden, not removed, and comes back when the setting is turned off.
 *  3. Autoplaying or silently looping videos: paused. Videos the reader started are left alone.
 *     On turning the setting off, only the videos we paused, and the reader has not touched, are started again.
 *  4. <marquee> elements: stopped.
 *
 * What it can NOT handle (documented in modules/b-cognitive/src/motion/README.md):
 * JavaScript carousels and sliders, canvas/WebGL animation, animated SVG driven by script,
 * animated WebP/APNG/AVIF, video inside an iframe, and anything a page starts again on its own.
 *
 * Nothing here touches `document` when the module is imported: the service worker or options
 * page may import the descriptors, and they have no DOM.
 */
import { defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';

export const MOTION_ID = 'b.motion';
const RULES = 'stop';

/** On a still copy of a GIF's first frame. */
export const FRAME_ATTR = 'data-iic-motion-frame';
/** On the original GIF while its still copy is showing. */
export const HIDDEN_ATTR = 'data-iic-motion-hidden';

/**
 * `0.001ms` (not `0`) so that animations still finish and fire their end events.
 * Rules sit in the core's `@layer iic`; `!important` beats the page's own CSS.
 * The toolbar lives in a Shadow DOM, so these rules do not reach it.
 */
const CSS = `*, *::before, *::after {
  animation-duration: 0.001ms !important;
  animation-delay: 0s !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.001ms !important;
  transition-delay: 0s !important;
  scroll-behavior: auto !important;
}
[${HIDDEN_ATTR}] {
  display: none !important;
}`;

type Marquee = HTMLElement & { stop?: () => void; start?: () => void };

function isGif(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.getAttribute('src') || '';
  return /^data:image\/gif/i.test(src) || /\.gif(?:$|[?#])/i.test(src);
}

/**
 * A video that starts on its own: it has `autoplay`, or it is a silent loop (a background clip).
 * A silent loop that has its own controls is something the reader can start and stop, so it is left alone.
 */
function startsByItself(video: HTMLMediaElement): boolean {
  return video.autoplay || (video.loop && video.muted && !video.controls);
}

/** Shown when the user turns Stop motion on and nothing on the page moves (#44, finding T6). */
export const MOTION_MESSAGES = {
  nothingFound: 'Stop motion is on. Nothing is moving on this page right now. Anything that starts moving later will be stopped.',
} as const;

/** Is anything on the page moving, or about to? Checked BEFORE the stop rules are added. */
function somethingMoves(d: Document): boolean {
  if ([...d.querySelectorAll('img')].some((img) => isGif(img as HTMLImageElement))) return true;
  if ([...d.querySelectorAll('video')].some((v) => startsByItself(v as HTMLMediaElement))) return true;
  if (d.querySelector('marquee')) return true;
  if (typeof d.getAnimations !== 'function') return false;
  // Ignore the toolbar's own animations: they live in its shadow root, not in the page.
  return d.getAnimations().some((a) => {
    const target = (a.effect as KeyframeEffect | null)?.target;
    return !target || target.getRootNode() === d;
  });
}

export function createMotion(doc?: Document) {
  let ctx: ModuleContext | null = null;
  let observer: MutationObserver | null = null;
  /** GIFs we replaced, with their still copies. Only these are put back. */
  const stills = new Map<HTMLImageElement, HTMLCanvasElement>();
  const pausedVideos = new Set<HTMLMediaElement>();
  const stoppedMarquees = new Set<Marquee>();
  let active = false;
  /** The first apply() restores saved settings on page load: no notice then, only when turned on. */
  let applied = false;

  const page = (): Document => doc ?? document;

  function freezeGif(img: HTMLImageElement): void {
    if (!active || stills.has(img) || !isGif(img)) return;
    if (!img.complete || img.naturalWidth === 0) {
      // Not loaded yet: try again once it has loaded.
      img.addEventListener('load', () => freezeGif(img), { once: true });
      return;
    }
    try {
      const canvas = page().createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const g = canvas.getContext('2d');
      if (!g) return; // No way to copy the picture: leave the GIF as it is.
      g.drawImage(img, 0, 0);
      canvas.setAttribute(FRAME_ATTR, '');
      if (img.alt) {
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', img.alt);
      } else {
        canvas.setAttribute('aria-hidden', 'true');
      }
      const width = img.getBoundingClientRect().width;
      if (width > 0) canvas.style.width = `${width}px`;
      canvas.style.maxWidth = '100%';
      canvas.style.height = 'auto';
      img.after(canvas);
      img.setAttribute(HIDDEN_ATTR, '');
      stills.set(img, canvas);
    } catch (error) {
      ctx?.log.warn('Stop motion could not freeze a GIF', error);
    }
  }

  function pauseVideo(video: HTMLMediaElement): void {
    // Audio is left alone: it has nothing to see, and the readers' sound controls are theirs.
    if (!active || video.tagName !== 'VIDEO') return;
    if (pausedVideos.has(video) || video.paused || !startsByItself(video)) return;
    video.pause();
    pausedVideos.add(video);
    // If the reader presses play themselves, the video is theirs now: never restart it for them.
    video.addEventListener('play', () => pausedVideos.delete(video), { once: true });
  }

  function stopMarquee(el: Marquee): void {
    if (!active || stoppedMarquees.has(el) || typeof el.stop !== 'function') return;
    el.stop();
    stoppedMarquees.add(el);
  }

  function scan(root: ParentNode, includeSelf?: Element): void {
    const nodes: Element[] = [...root.querySelectorAll('img, video, marquee')];
    if (includeSelf) nodes.unshift(includeSelf);
    for (const el of nodes) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'img') freezeGif(el as HTMLImageElement);
      else if (tag === 'video') pauseVideo(el as HTMLVideoElement);
      else if (tag === 'marquee') stopMarquee(el as Marquee);
    }
  }

  function watch(): void {
    if (observer) return;
    const Observer = page().defaultView?.MutationObserver ?? MutationObserver;
    observer = new Observer((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node.nodeType === 1) scan(node as Element, node as Element);
        });
      }
    });
    observer.observe(page().documentElement, { childList: true, subtree: true });
  }

  /** Puts back everything this module changed, and nothing else. */
  function release(): void {
    active = false;
    observer?.disconnect();
    observer = null;
    for (const [img, canvas] of stills) {
      canvas.remove();
      img.removeAttribute(HIDDEN_ATTR);
    }
    stills.clear();
    for (const video of pausedVideos) {
      if (video.isConnected && video.paused) void Promise.resolve(video.play()).catch(() => {});
    }
    pausedVideos.clear();
    for (const el of stoppedMarquees) el.start?.();
    stoppedMarquees.clear();
    ctx?.style.removeRules(RULES);
    ctx?.style.setToken('--iic-motion', null);
  }

  return defineModule({
    id: MOTION_ID,
    owner: 'B',
    apiVersion: 1,
    title: 'Stop motion',
    group: 'focus',
    settings: [{ key: 'stopMotion', type: 'boolean', default: false }],
    controls: [
      {
        kind: 'toggle',
        setting: 'stopMotion',
        label: 'Stop motion',
        description: 'Pauses animations, animated images and autoplay videos where possible',
      },
    ],

    init(context) {
      ctx = context;
    },

    /** Safe to call again and again: what is already handled is skipped. */
    apply(settings: ModuleSettings) {
      if (!ctx) return;
      const firstApply = !applied;
      applied = true;
      if (settings.stopMotion !== true) {
        release();
        return;
      }
      const turnedOn = !active && !firstApply;
      if (turnedOn && !somethingMoves(page())) ctx.notify(MOTION_MESSAGES.nothingFound, 'info');
      active = true;
      // PROPOSED: 0 means "no motion". Other modules may multiply their durations by it.
      ctx.style.setToken('--iic-motion', '0');
      ctx.style.addRules(RULES, CSS);
      for (const img of ctx.detect.images()) freezeGif(img);
      for (const video of ctx.detect.media()) pauseVideo(video);
      scan(page());
      watch();
    },

    teardown() {
      release();
      applied = false;
      ctx = null;
    },
  });
}

export const motion = createMotion();
