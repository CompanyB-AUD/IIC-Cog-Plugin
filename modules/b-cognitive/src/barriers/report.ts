/**
 * barriers/report.ts: ranks findings and splits them into the top items and the rest (AC-E7.2).
 *
 * Ranking is a fixed order by expected impact on a student (GUIDANCE[kind].impact), then by how
 * sure the check is ("fails" before "check" before "advice"), then by how many places are
 * affected. It is a judgement written down in one place, not a measured severity, so UI/UX and
 * the team can change it in guidance.ts.
 *
 * The report is plain data. How it is shown and copied (#39) belongs to UI/UX.
 */
import { ADVICE_NOTE, GUIDANCE, type BarrierKind, type Evidence, type WcagReference } from './guidance';
import type { Finding } from './checks';

export const TOP_ITEMS = 5;

export interface ReportItem {
  kind: BarrierKind;
  evidence: Evidence;
  count: number;
  places: string[];
  title: string;
  why: string;
  fix: string;
  wcag: WcagReference | null;
  /** How the item stands against WCAG, in words: a failure, a likely failure, or advice. */
  status: string;
  pluginNote: string;
  /** Always false: this report lists only what the plugin cannot fix (AC-E7.4). */
  fixedByPlugin: false;
}

export interface BarrierReport {
  /** At most TOP_ITEMS, highest impact first. */
  top: ReportItem[];
  /** Everything else, for "Show all". */
  rest: ReportItem[];
  total: number;
}

const EVIDENCE_ORDER: Record<Evidence, number> = { fails: 2, check: 1, advice: 0 };

export function statusOf(evidence: Evidence, wcag: WcagReference | null): string {
  if (evidence === 'advice' || !wcag) {
    return wcag ? `Advice: WCAG ${wcag.sc} ${wcag.name} is Level ${wcag.level}, so it is not required at Level AA. ${ADVICE_NOTE}` : ADVICE_NOTE;
  }
  const sc = `WCAG ${wcag.sc} ${wcag.name} (Level ${wcag.level})`;
  return evidence === 'fails' ? `Fails ${sc}.` : `Likely fails ${sc}. Please check: the plugin cannot be sure from the page alone.`;
}

export function toItem(f: Finding): ReportItem {
  const g = GUIDANCE[f.kind];
  return {
    kind: f.kind,
    evidence: f.evidence,
    count: f.count,
    places: f.places,
    title: g.title(f.count),
    why: g.why,
    fix: g.fix,
    wcag: g.wcag,
    status: statusOf(f.evidence, g.wcag),
    pluginNote: g.pluginNote,
    fixedByPlugin: false,
  };
}

export function buildReport(findings: Finding[], topItems = TOP_ITEMS): BarrierReport {
  const items = findings
    .map(toItem)
    .sort(
      (a, b) =>
        GUIDANCE[b.kind].impact - GUIDANCE[a.kind].impact ||
        EVIDENCE_ORDER[b.evidence] - EVIDENCE_ORDER[a.evidence] ||
        b.count - a.count,
    );
  return { top: items.slice(0, topItems), rest: items.slice(topItems), total: items.length };
}

/** One sentence for the toolbar notice and screen readers. */
export function summarize(report: BarrierReport): string {
  if (report.total === 0) {
    return 'Page check found none of the barriers it looks for. It checks only a few things, so this is not a full accessibility check.';
  }
  const titles = report.top.map((i) => i.title.charAt(0).toLowerCase() + i.title.slice(1));
  const more = report.rest.length > 0 ? `, and ${report.rest.length} more` : '';
  const things = report.total === 1 ? 'thing' : 'things';
  return `Page check found ${report.total} ${things} only the page author can fix: ${titles.join('; ')}${more}.`;
}
