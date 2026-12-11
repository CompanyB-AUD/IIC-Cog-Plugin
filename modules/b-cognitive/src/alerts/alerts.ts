/**
 * The "Sound alerts" module (#37): visual alerts for HTML media playback and
 * missing-caption indicators on uncaptioned video.
 *
 * Built on the PROPOSED contract (ADR 0001; Company A has not agreed it yet, #10).
 *
 * What it handles:
 *  1. Sound alerts (AC-E6.5): when a supported HTML media element starts playing,
 *     a non-blocking visual alert appears within 500 ms and stays until dismissed
 *     or for at least 5 seconds. Default is non-flashing (AC-E6.6 / WCAG 2.3.1).
 *  2. Missing-caption indicators (AC-E6.7): videos with no usable captions track
 *     get a "No captions available" badge that explains the course team needs to
 *     add captions.
 *
 * What it can NOT handle (documented in README.md):
 * system sounds, audio created with `new Audio()` and never added to the page,
 * media inside cross-origin iframes, and any sound the page plays without going
 * through an HTMLMediaElement. ADR D14: no main-world probe in this first version.
 *
 * Nothing here touches `document` when the module is imported: the service worker
 * or options page may import the descriptors, and they have no DOM.
 */
import { API_VERSION, defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';

export const ALERTS_ID = 'b.alerts';
const RULES = 'alerts';
const TOAST_ATTR = 'data-iic-sound-alert';
const BADGE_ATTR = 'data-iic-no-captions';

/** Minimum time the alert stays visible (AC-E6.5). */
const ALERT_MIN_MS = 5000;
/** Auto-dismiss a little after the minimum so the reader can read it. */
const ALERT_AUTO_MS = 6000;

const CSS = `
[${TOAST_ATTR}] {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483646;
  max-width: min(360px, calc(100vw - 32px));
  padding: 12px 14px;
  border-radius: 8px;
  border: 2px solid #1f3b5c;
  background: #fff;
  color: #111;
  font: 15px/1.4 system-ui, sans-serif;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
[${TOAST_ATTR}] button {
  flex: none;
  margin: 0;
  padding: 2px 8px;
  border: 1px solid #1f3b5c;
  border-radius: 4px;
  background: #f4f7fb;
  color: #111;
  font: inherit;
  cursor: pointer;
}
[${TOAST_ATTR}] button:focus-visible {
  outline: 3px solid #1f3b5c;
  outline-offset: 2px;
}
[${BADGE_ATTR}] {
  display: inline-block;
  margin: 6px 0 0;
  padding: 4px 8px;
  border-radius: 4px;
  border: 1px solid #8a6d3b;
  background: #fcf8e3;
  color: #3a2f0b;
  font: 13px/1.35 system-ui, sans-serif;
  max-width: 28rem;
}
`;

function hasCaptions(media: HTMLMediaElement): boolean {
  // Audio does not need a captions badge for AC-E6.7 (the badge is for the uncaptioned demo video).
  if (!(media instanceof HTMLVideoElement)) return true;

  const tracks = media.textTracks;
  for (let i = 0; i < tracks.length; i++) {
    const kind = tracks[i]?.kind;
    if (kind === 'captions' || kind === 'subtitles') return true;
  }

  // <track> elements may exist before TextTrackList is populated.
  for (const el of media.querySelectorAll('track')) {
    const kind = (el.getAttribute('kind') || '').toLowerCase();
    if (kind === 'captions' || kind === 'subtitles') return true;
  }
  return false;
}

/** #44, finding T6: a participant saw no alert and thought the feature "didn't work". */
export const ALERT_MESSAGES = {
  noMedia:
    'Sound alerts are on. There is no audio or video on this page that the plugin can see yet. Sound from videos embedded from other websites cannot be detected.',
} as const;

export function createAlerts(doc?: Document) {
  const page = (): Document => doc ?? document;

  let ctx: ModuleContext | null = null;
  let active = false;
  let observer: MutationObserver | null = null;
  let playListener: ((event: Event) => void) | null = null;
  let toast: HTMLElement | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  /** Videos we attached a badge to, so teardown only removes ours. */
  const badged = new Set<HTMLVideoElement>();
  /** The first apply() restores saved settings on page load: no notice then, only when turned on. */
  let applied = false;

  function clearToast(): void {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    toast?.remove();
    toast = null;
  }

  function showToast(label: string): void {
    const root = page();
    clearToast();

    const el = root.createElement('div');
    el.setAttribute(TOAST_ATTR, '');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');

    const text = root.createElement('span');
    text.textContent = label;
    el.append(text);

    const dismiss = root.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => clearToast());
    el.append(dismiss);

    (root.body || root.documentElement).append(el);
    toast = el;

    // Stay at least ALERT_MIN_MS; auto-hide shortly after so the page is not cluttered.
    hideTimer = setTimeout(() => clearToast(), ALERT_AUTO_MS);
  }

  function onPlay(event: Event): void {
    if (!active) return;
    const target = event.target;
    if (!(target instanceof HTMLMediaElement)) return;
    // Only react to the media element itself, not bubbling from children.
    if (event.eventPhase === Event.BUBBLING_PHASE) return;

    const label = target instanceof HTMLVideoElement ? 'A video' : 'An audio clip';
    showToast(`${label} on this page started playing.`);
  }

  function attachPlayListener(): void {
    if (playListener) return;
    playListener = onPlay;
    // Capture phase so we see the event even if the page stops propagation (ADR D14).
    page().addEventListener('play', playListener, true);
  }

  function detachPlayListener(): void {
    if (!playListener) return;
    page().removeEventListener('play', playListener, true);
    playListener = null;
  }

  function badgeVideo(video: HTMLVideoElement): void {
    if (badged.has(video) || hasCaptions(video)) return;
    if (video.parentElement?.querySelector(`[${BADGE_ATTR}]`)) {
      badged.add(video);
      return;
    }

    const badge = page().createElement('div');
    badge.setAttribute(BADGE_ATTR, '');
    badge.setAttribute('role', 'note');
    badge.textContent =
      'No captions available. The course team needs to add captions for this video.';

    // Place the badge immediately after the video so it stays associated.
    video.insertAdjacentElement('afterend', badge);
    badged.add(video);
  }

  function scanCaptions(root: ParentNode = page()): void {
    const videos =
      root instanceof Element && root.matches?.('video')
        ? [root as HTMLVideoElement]
        : Array.from(root.querySelectorAll?.('video') ?? []);

    for (const video of videos) {
      if (!(video instanceof HTMLVideoElement)) continue;
      badgeVideo(video);
    }
  }

  function watch(): void {
    if (observer) return;
    const Observer = page().defaultView?.MutationObserver ?? MutationObserver;
    observer = new Observer((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node.nodeType === 1) scanCaptions(node as Element);
        });
      }
    });
    observer.observe(page().documentElement, { childList: true, subtree: true });
  }

  function release(): void {
    active = false;
    detachPlayListener();
    observer?.disconnect();
    observer = null;
    clearToast();
    for (const video of badged) {
      const badge = video.parentElement?.querySelector(`[${BADGE_ATTR}]`);
      badge?.remove();
    }
    badged.clear();
    ctx?.style.removeRules(RULES);
  }

  return defineModule({
    id: ALERTS_ID,
    owner: 'B',
    apiVersion: API_VERSION,
    title: 'Sound alerts',
    group: 'hear',
    settings: [{ key: 'enabled', type: 'boolean', default: false }],
    controls: [
      {
        kind: 'toggle',
        setting: 'enabled',
        label: 'Show sound alerts',
        description: 'A visible alert when the page plays a sound',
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
      if (settings.enabled !== true) {
        release();
        return;
      }
      const turningOn = !active;
      active = true;
      ctx.style.addRules(RULES, CSS);
      attachPlayListener();
      if (turningOn) {
        const media = [...page().querySelectorAll<HTMLMediaElement>('video, audio')];
        // A "play" event only fires when media STARTS. Something already playing when alerts
        // are turned on would never be announced, so say so now (#44, T6).
        const playing = media.find((m) => !m.paused && !m.ended);
        if (playing) {
          showToast(`${playing instanceof HTMLVideoElement ? 'A video' : 'An audio clip'} on this page is playing.`);
        } else if (media.length === 0 && !firstApply) {
          ctx.notify(ALERT_MESSAGES.noMedia, 'info');
        }
      }
      // Prefer core detection when available, then a full document scan for badges.
      for (const media of ctx.detect.media()) {
        if (media instanceof HTMLVideoElement) badgeVideo(media);
      }
      scanCaptions();
      watch();
    },

    teardown() {
      release();
      applied = false;
      ctx = null;
    },
  });
}

export const alerts = createAlerts();
