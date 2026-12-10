import { afterEach, describe, expect, it } from 'vitest';
import weekFiveHtml from '../../../demo-site/week-5.html?raw';
import demoHtml from '../../../demo-site/index.html?raw';
import { buildReport, checkPage } from '../src/barriers';

/** Loads a demo page's markup into jsdom the way the browser would. */
function load(html: string) {
  document.documentElement.innerHTML = new DOMParser().parseFromString(html, 'text/html').documentElement.innerHTML;
  return checkPage(document, document.querySelector('main'));
}

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('page check on the demo course pages (AC-E7.1)', () => {
  it('finds every barrier planted on the week 5 page', () => {
    const kinds = load(weekFiveHtml).map((f) => f.kind);
    expect(kinds).toEqual(
      expect.arrayContaining(['uncaptioned-video', 'autoplay-audio', 'unmarked-headings', 'long-instructions', 'timed-content']),
    );
  });

  it('puts the planted barriers in the top five, with nothing reported as fixed', () => {
    const report = buildReport(load(weekFiveHtml));
    expect(report.top.map((i) => i.kind)).toEqual([
      'autoplay-audio',
      'uncaptioned-video',
      'timed-content',
      'long-instructions',
      'unmarked-headings',
    ]);
    expect([...report.top, ...report.rest].every((i) => i.fixedByPlugin === false)).toBe(true);
  });

  it('does not invent barriers on the tidy week 3 reading page', () => {
    const kinds = load(demoHtml).map((f) => f.kind);
    for (const kind of ['uncaptioned-video', 'autoplay-audio', 'unmarked-headings', 'no-headings', 'timed-content'] as const) {
      expect(kinds).not.toContain(kind);
    }
  });
});
