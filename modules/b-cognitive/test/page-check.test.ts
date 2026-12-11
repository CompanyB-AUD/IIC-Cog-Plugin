import { ModuleRegistry, PrefsStore, StyleService, type StorageAreaLike } from '@iic/core';
import { afterEach, describe, expect, it } from 'vitest';
import { GUIDANCE, checkPage, buildReport, summarize, createPageCheck, PAGE_CHECK_ID, TOP_ITEMS, type Finding } from '../src/barriers';
import { CLEAN, PLANTED } from './fixtures/barrier-pages';

const kinds = (findings: Finding[]) => findings.map((f) => f.kind).sort();
const check = (html: string) => {
  document.body.innerHTML = html;
  return checkPage(document, document.querySelector('main'));
};

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('checkPage on the planted course page (AC-E7.1)', () => {
  it('finds every planted barrier', () => {
    const found = kinds(check(PLANTED));
    for (const kind of ['uncaptioned-video', 'no-headings', 'long-instructions', 'autoplay-audio', 'timed-content'] as const) {
      expect(found).toContain(kind);
    }
  });

  it('says where each barrier is without copying page text', () => {
    const video = check(PLANTED).find((f) => f.kind === 'uncaptioned-video')!;
    expect(video.places).toEqual(['“Lecture 5 recording”']);
    const audio = check(PLANTED).find((f) => f.kind === 'autoplay-audio')!;
    expect(audio.places).toEqual(['under “Week 5: Study planning”']);
  });

  it('reports nothing on the same page made without the barriers', () => {
    expect(check(CLEAN)).toEqual([]);
  });

  it('only reads the page', () => {
    document.body.innerHTML = PLANTED;
    const before = document.documentElement.outerHTML;
    checkPage(document, document.querySelector('main'));
    expect(document.documentElement.outerHTML).toBe(before);
  });
});

describe('captions', () => {
  it('accepts a subtitles track and a track with no kind (which means subtitles)', () => {
    expect(check('<main><video src="a.mp4"><track kind="subtitles" src="a.vtt"></video></main>')).toEqual([]);
    expect(check('<main><video src="a.mp4"><track src="a.vtt"></video></main>')).toEqual([]);
  });

  it('does not count a descriptions or chapters track, or a track with no file, as captions', () => {
    const html = '<main><video src="a.mp4"><track kind="descriptions" src="d.vtt"><track kind="captions"></video></main>';
    expect(kinds(check(html))).toEqual(['uncaptioned-video']);
  });

  it('says an embedded video may lack captions instead of claiming it does', () => {
    const found = check('<main><iframe src="https://www.youtube-nocookie.com/embed/abc" title="Guest talk"></iframe></main>');
    expect(found).toEqual([{ kind: 'embedded-video-captions-unknown', evidence: 'check', count: 1, places: ['“Guest talk”'] }]);
  });

  it('ignores frames that are not video players, and a src that is not a URL', () => {
    expect(check('<main><iframe src="https://forms.example.edu/quiz"></iframe><iframe src="http://[bad"></iframe></main>')).toEqual([]);
  });

  it('counts several videos as one item and lists at most three places', () => {
    const videos = Array.from({ length: 5 }, (_, i) => `<h2>Part ${i}</h2><video src="${i}.mp4"></video>`).join('');
    const [video] = check(`<main>${videos}</main>`);
    expect(video).toMatchObject({ kind: 'uncaptioned-video', count: 5 });
    expect(video!.places).toEqual(['under “Part 0”', 'under “Part 1”', 'under “Part 2”']);
  });
});

describe('sound that plays by itself', () => {
  it('ignores muted autoplay and media that wait for play', () => {
    expect(check('<main><audio src="a.mp3" autoplay muted></audio><audio src="b.mp3" controls></audio></main>')).toEqual([]);
  });

  it('finds an embed set to autoplay with sound, but not a muted one', () => {
    const loud = check('<main><iframe src="https://player.vimeo.com/video/1?autoplay=1"></iframe></main>');
    expect(kinds(loud)).toContain('autoplay-audio');
    const quiet = check('<main><iframe src="https://www.youtube.com/embed/x?autoplay=1&mute=1"></iframe></main>');
    expect(kinds(quiet)).not.toContain('autoplay-audio');
  });

  it('never says "fails": the length of the sound and any page pause button are unknown', () => {
    expect(check('<main><audio src="a.mp3" autoplay></audio></main>')[0]!.evidence).toBe('check');
  });
});

describe('time limits', () => {
  it('treats a timed page refresh as a proven failure', () => {
    document.head.innerHTML = '<meta http-equiv="Refresh" content="300; url=/logout">';
    const [timer] = check('<main><p>Hello.</p></main>');
    expect(timer).toMatchObject({ kind: 'timed-content', evidence: 'fails' });
  });

  it('ignores an instant redirect and limits longer than 20 hours (WCAG exception)', () => {
    document.head.innerHTML = '<meta http-equiv="refresh" content="0; url=/next"><meta http-equiv="refresh" content="90000">';
    expect(check('<main><p>Hello.</p></main>')).toEqual([]);
  });

  it('treats a countdown or time-limit wording as something to check', () => {
    expect(check('<main><div role="timer">04:59</div></main>')[0]).toMatchObject({ kind: 'timed-content', evidence: 'check' });
    expect(check('<main><p>Your session will expire soon.</p></main>')[0]).toMatchObject({ kind: 'timed-content', evidence: 'check' });
  });

  it('does not read ordinary words about time as a limit', () => {
    expect(check('<main><p>Take your time. There is no rush this week.</p></main>')).toEqual([]);
  });
});

describe('headings', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

  it('asks for section headings only on a long page', () => {
    expect(check(`<main><h1>Title</h1><p>${words(100)}</p><p>${words(100)}</p></main>`)).toEqual([]);
    const long = check(`<main><h1>Title</h1>${Array.from({ length: 4 }, () => `<p>${words(90)}</p>`).join('')}</main>`);
    expect(long).toEqual([{ kind: 'no-headings', evidence: 'advice', count: 1, places: ['the main text of the page'] }]);
  });

  it('finds bold lines used as headings and does not also say there are no headings', () => {
    const section = (name: string) => `<p><strong>${name}</strong></p><p>${words(120)}</p>`;
    const found = check(`<main>${section('Readings')}${section('Tasks')}${section('Marking')}</main>`);
    expect(found).toEqual([
      { kind: 'unmarked-headings', evidence: 'check', count: 3, places: ['“Readings”', '“Tasks”', '“Marking”'] },
    ]);
  });

  it('does not treat a single bold line, or bold words inside a sentence, as headings', () => {
    expect(check(`<main><h2>A</h2><p><b>Note:</b> read this first, please.</p><p><strong>Only one</strong></p><p>${words(20)}</p></main>`)).toEqual([]);
  });
});

describe('long text', () => {
  it('reports a long paragraph as advice, with no WCAG failure', () => {
    const [item] = check(`<main><h2>A</h2><p>${Array.from({ length: 160 }, () => 'calm').join(' ')}</p></main>`);
    expect(item).toMatchObject({ kind: 'long-paragraphs', evidence: 'advice' });
    expect(GUIDANCE['long-paragraphs'].wcag).toBeNull();
  });

  it('needs several distinct instruction words, so one "must" is not instructions', () => {
    const text = `You must ${Array.from({ length: 90 }, () => 'read').join(' ')}`;
    expect(check(`<main><h2>A</h2><p>${text}</p></main>`)).toEqual([]);
  });

  it('matches whole words only ("mustard" and "later" are not instructions)', () => {
    const text = `mustard later markets duel ${Array.from({ length: 90 }, () => 'read').join(' ')}`;
    expect(check(`<main><h2>A</h2><p>${text}</p></main>`)).toEqual([]);
  });

  it('ignores the reading view copy, hidden text and the toolbar', () => {
    const wall = `<p>${Array.from({ length: 200 }, () => 'calm').join(' ')}</p>`;
    const html = `<main><h2>A</h2><div data-iic-reading-view>${wall}</div><div hidden>${wall}</div><div id="iic-toolbar">${wall}</div></main>`;
    expect(check(html)).toEqual([]);
  });
});

describe('buildReport (AC-E7.2 to AC-E7.4)', () => {
  it('puts at most five items first, by impact, and keeps the rest for "Show all"', () => {
    document.body.innerHTML = PLANTED;
    document.head.innerHTML = '<meta http-equiv="refresh" content="600">';
    const findings = checkPage(document, document.querySelector('main'));
    expect(findings.length).toBeGreaterThan(TOP_ITEMS);
    const report = buildReport(findings);
    expect(report.top).toHaveLength(TOP_ITEMS);
    expect(report.top.length + report.rest.length).toBe(report.total);
    expect(report.top.map((i) => i.kind)).toEqual(['autoplay-audio', 'uncaptioned-video', 'timed-content', 'long-instructions', 'no-headings']);
    expect(report.rest.map((i) => i.kind)).toEqual(['long-paragraphs']);
  });

  it('ranks a proven failure above a likely one of the same kind, then by count', () => {
    const f = (evidence: Finding['evidence'], count: number): Finding => ({ kind: 'timed-content', evidence, count, places: [] });
    const report = buildReport([f('check', 1), f('fails', 1), f('check', 3)]);
    expect(report.top.map((i) => [i.evidence, i.count])).toEqual([['fails', 1], ['check', 3], ['check', 1]]);
  });

  it('gives every item a concrete fix, and a WCAG criterion wherever one applies', () => {
    document.body.innerHTML = PLANTED;
    const report = buildReport(checkPage(document, document.querySelector('main')));
    for (const item of [...report.top, ...report.rest]) {
      expect(item.fix.length).toBeGreaterThan(20);
      if (item.evidence !== 'advice') expect(item.wcag?.sc).toMatch(/^\d\.\d\.\d+$/);
      expect(item.status).toMatch(item.evidence === 'advice' ? /^Advice|usability advice/ : /^(Likely fails|Fails) WCAG/);
    }
  });

  it('never reports anything as fixed by the plugin', () => {
    document.body.innerHTML = PLANTED;
    const report = buildReport(checkPage(document, document.querySelector('main')));
    for (const item of [...report.top, ...report.rest]) {
      expect(item.fixedByPlugin).toBe(false);
      expect(`${item.title} ${item.pluginNote} ${item.status}`).not.toMatch(/\b(fixed|we fixed|has been fixed|repaired)\b/i);
    }
  });

  it('summarizes in one sentence, and is honest when nothing is found', () => {
    expect(summarize(buildReport([]))).toMatch(/not a full accessibility check/);
    const one = buildReport([{ kind: 'uncaptioned-video', evidence: 'check', count: 1, places: [] }]);
    expect(summarize(one)).toBe('Page check found 1 thing only the page author can fix: a video has no captions.');
  });
});

class MemoryStorage implements StorageAreaLike {
  private data: Record<string, unknown> = {};
  async get(key: string) {
    return key in this.data ? { [key]: structuredClone(this.data[key]) } : {};
  }
  async set(items: Record<string, unknown>) {
    Object.assign(this.data, structuredClone(items));
  }
  onChanged() {
    return () => {};
  }
}

describe('b.page-check module', () => {
  async function setup(html: string) {
    document.body.innerHTML = html;
    const module = createPageCheck(document);
    const prefs = new PrefsStore(new MemoryStorage(), { [module.id]: module.settings });
    await prefs.load();
    const notices: string[] = [];
    const announced: string[] = [];
    const registry = new ModuleRegistry(prefs, new StyleService(document), {
      notify: (m) => notices.push(m),
      announce: (m) => announced.push(m),
    });
    registry.register(module);
    await registry.start();
    return { module, registry, notices, announced };
  }

  it('registers with one "Check this page" action and changes nothing until asked', async () => {
    document.body.innerHTML = PLANTED;
    const before = document.body.innerHTML;
    const { module, registry } = await setup(PLANTED);
    expect(registry.statusOf(PAGE_CHECK_ID)).toBe('active');
    expect(module.controls).toEqual([
      { kind: 'action', id: 'check', label: 'Check this page', description: expect.stringMatching(/never changes the page/) },
    ]);
    expect(module.latestReport()).toBeNull();
    expect(document.body.innerHTML).toBe(before);
    expect(document.querySelectorAll('style[data-iic-style]')).toHaveLength(0);
  });

  it('runs the check, shows and announces a summary, and keeps the full report', async () => {
    const { module, registry, notices, announced } = await setup(PLANTED);
    const before = document.body.innerHTML;
    await registry.runAction(PAGE_CHECK_ID, 'check');

    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatch(/^Page check found \d+ things only the page author can fix: sound starts playing by itself; a video has no captions;/);
    expect(announced).toEqual(notices);
    expect(module.latestReport()?.top).toHaveLength(TOP_ITEMS);
    expect(document.body.innerHTML).toBe(before);
    expect(document.querySelectorAll('style[data-iic-style]')).toHaveLength(0);
  });

  it('checks the page itself, not an open reading view', async () => {
    const { module, registry } = await setup(`${CLEAN}<div data-iic-reading-view><video src="x.mp4"></video></div>`);
    await registry.runAction(PAGE_CHECK_ID, 'check');
    expect(module.latestReport()?.total).toBe(0);
  });

  it('ignores unknown actions and forgets the report on teardown', async () => {
    const { module, registry, notices } = await setup(PLANTED);
    await registry.runAction(PAGE_CHECK_ID, 'something-else');
    expect(notices).toEqual([]);
    await registry.runAction(PAGE_CHECK_ID, 'check');
    await registry.stopAll();
    expect(module.latestReport()).toBeNull();
  });
});
