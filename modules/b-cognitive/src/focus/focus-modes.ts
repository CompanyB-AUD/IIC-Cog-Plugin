/**
 * focus/focus-modes.ts: the "Focus aids" module for issue #27.
 *
 * It gives the toolbar two independent toggles in the Focus group:
 *
 *   Hide distractions  "Dim sidebars and banners and keep the page"
 *   Spotlight          "Keeps the paragraph you are reading clear and greys out the rest"
 *
 * Both DIM instead of removing anything, so they are reversible by definition: turning one
 * off removes a rule set (and, for the spotlight, two attributes). The page text is never
 * edited. See styles.ts for how the dimming works and what it costs in contrast.
 *
 * LIFECYCLE (module contract apiVersion 1, ADR 0001 D4):
 *   init(ctx)   remember the core services, build the spotlight controller
 *   apply(s)    make the page match the settings; safe to call again and again (idempotent)
 *   teardown()  undo everything this module did
 *
 * STATUS OF THE CONTRACT: still "Proposed" (ADR 0001, Company A has not agreed). This module
 * uses only what the contract on team/feature-implementation already offers:
 * `style.addRules/removeRules`, `position.preserve`, `detect.contentRoot`, `view:changed`,
 * `announce`, and `notify`.
 */
import { API_VERSION, defineModule, type ModuleContext, type ModuleSettings } from '@iic/core';
import { createSpotlight, type Spotlight } from './spotlight';
import { HIDE_DISTRACTIONS_CSS, RULES_HIDE_DISTRACTIONS, RULES_SPOTLIGHT } from './styles';

const SPOTLIGHT_UNAVAILABLE = "Spotlight couldn't find any text to focus on this page.";

/**
 * Builds the module. `doc` is optional: production uses the page's own `document`, tests pass
 * a jsdom document. It is read lazily (inside functions, never at import time) so a service
 * worker or options page can import this file without a DOM (same rule as reading mode).
 */
export function createFocusModes(doc?: Document) {
  const getDoc = () => doc ?? document;

  let ctx: ModuleContext | null = null;
  let spotlight: Spotlight | null = null;
  let spotlightRequested = false;
  let stopViewListener: (() => void) | null = null;
  /** So the "couldn't find text" notice appears once, not on every later setting change. */
  let unavailableNoticeShown = false;

  function startSpotlight(): void {
    const c = ctx;
    const s = spotlight;
    if (!c || !s) return;
    if (s.start()) {
      unavailableNoticeShown = false;
    } else if (!unavailableNoticeShown) {
      unavailableNoticeShown = true;
      c.notify(SPOTLIGHT_UNAVAILABLE, 'warning');
    }
  }

  function followActiveView(): void {
    if (!spotlightRequested) return;
    spotlight?.stop();
    startSpotlight();
  }

  return defineModule({
    id: 'b.focus',
    owner: 'B',
    apiVersion: API_VERSION,
    // Says what the feature does, never who it is for (AC-E2.4).
    title: 'Focus aids',
    group: 'focus',
    settings: [
      { key: 'hideDistractions', type: 'boolean', default: false },
      { key: 'spotlight', type: 'boolean', default: false },
    ],
    controls: [
      {
        kind: 'toggle',
        setting: 'hideDistractions',
        label: 'Hide distractions',
        description: 'Dim sidebars and banners and keep the page',
      },
      {
        kind: 'toggle',
        setting: 'spotlight',
        label: 'Spotlight',
        // The keys are invisible otherwise, so the description is where people learn them.
        // #44 (T1): a participant read this as "makes the text grey", so say what stays clear first.
        description:
          'Keeps the paragraph you are reading clear and greys out the rest. Press the Up and Down arrow keys to move to the next paragraph.',
      },
    ],

    init(context) {
      ctx = context;
      stopViewListener?.();
      spotlight = createSpotlight({
        doc: getDoc(),
        getRoot: () => context.detect.contentRoot(),
        announce: (message) => context.announce(message, 'polite'),
        addRules: (css) => context.style.addRules(RULES_SPOTLIGHT, css),
        removeRules: () => context.style.removeRules(RULES_SPOTLIGHT),
      });
      stopViewListener = context.bus.on('view:changed', followActiveView);
    },

    async apply(settings: ModuleSettings) {
      const c = ctx;
      const s = spotlight;
      if (!c || !s) return;

      const wantHide = settings.hideDistractions === true;
      const wantSpotlight = settings.spotlight === true;
      spotlightRequested = wantSpotlight;

      // Everything goes through the core's position service (#19). Dimming does not move
      // anything, so today this changes nothing; it keeps the reader's place safe if the
      // core ever starts to reflow, and it is the rule in AGENTS.md.
      await c.position.preserve(() => {
        if (wantHide) c.style.addRules(RULES_HIDE_DISTRACTIONS, HIDE_DISTRACTIONS_CSS);
        else c.style.removeRules(RULES_HIDE_DISTRACTIONS);

        if (wantSpotlight) {
          startSpotlight();
        } else {
          s.stop();
          unavailableNoticeShown = false;
        }
      });
    },

    teardown() {
      spotlightRequested = false;
      stopViewListener?.();
      stopViewListener = null;
      spotlight?.stop();
      ctx?.style.removeRules(RULES_HIDE_DISTRACTIONS);
      spotlight = null;
      ctx = null;
      unavailableNoticeShown = false;
    },
  });
}

/** The instance registered by the extension. */
export const focusModes = createFocusModes();
