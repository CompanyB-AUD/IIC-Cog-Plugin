/**
 * barriers/page-check.ts: the "Check this page" module for issue #38.
 *
 * One toolbar action runs the local checks in checks.ts and says what it found. It only reads
 * the page: nothing is changed, stored or sent anywhere, and there is nothing to undo.
 *
 * SHOWING THE REPORT: the shared contract (apiVersion 1) has no panel control yet ("left out
 * until agreed"), and the toolbar keeps only short notices. So for now the action shows a
 * one-sentence summary naming the top items. The full report (top five, the rest, WCAG status
 * and a fix for each) is kept as data in `latestReport()` for UI/UX's report view and copy
 * button (#39) once the team agrees how a module hands a report to the toolbar.
 */
import { API_VERSION, defineModule, type ModuleContext } from '@iic/core';
import { checkPage, type CheckOptions } from './checks';
import { buildReport, summarize, type BarrierReport } from './report';

export const PAGE_CHECK_ID = 'b.page-check';

/** `doc` is read lazily so a service worker or options page can import this without a DOM. */
export function createPageCheck(doc?: Document, options?: CheckOptions) {
  let ctx: ModuleContext | null = null;
  let report: BarrierReport | null = null;

  return defineModule({
    id: PAGE_CHECK_ID,
    owner: 'B',
    apiVersion: API_VERSION,
    title: 'Page check',
    group: 'tools',
    settings: [],
    controls: [
      {
        kind: 'action',
        id: 'check',
        label: 'Check this page',
        // #44 (T1): a participant thought this "checks the page for any changes".
        description:
          'Looks for things that make learning harder: sound that plays by itself, videos without captions, time limits, missing headings and very long paragraphs. It never changes the page.',
      },
    ],

    init(c: ModuleContext) {
      ctx = c;
    },

    // Nothing to apply: the check runs only when asked, and never changes the page.
    apply() {},

    teardown() {
      ctx = null;
      report = null;
    },

    onAction(id: string) {
      if (id !== 'check' || !ctx) return;
      const page = doc ?? document;
      // The page's own text, not a reading view: the report is about what the author published.
      report = buildReport(checkPage(page, ctx.detect.mainContent(), options));
      const message = summarize(report);
      ctx.notify(message, report.total === 0 ? 'info' : 'warning');
      ctx.announce(message);
    },

    /** The last report, or null before the first check. Plain data for the report view (#39). */
    latestReport(): BarrierReport | null {
      return report;
    },
  });
}

export const pageCheck = createPageCheck();
