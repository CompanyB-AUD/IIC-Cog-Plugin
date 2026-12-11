/**
 * Tests for the "Sound alerts" module (issue #37).
 *
 * They run the module through the REAL core pieces (ModuleRegistry, PrefsStore, StyleService).
 * jsdom has no real media playback, so play events are dispatched manually. That means these
 * tests prove OUR logic (when we show an alert, when we badge a video, and that everything is
 * put back). They do not prove a real browser fires play within 500 ms of a real sound.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModuleRegistry, PrefsStore, StyleService, type StorageAreaLike } from '@iic/core';
import { ALERTS_ID, createAlerts } from '../src/alerts/alerts';

function memoryArea(): StorageAreaLike {
  const data: Record<string, unknown> = {};
  return {
    get: async (k) => (k in data ? { [k]: data[k] } : {}),
    set: async (items) => void Object.assign(data, items),
    onChanged: () => () => {},
  };
}

const started: ModuleRegistry[] = [];

async function setup() {
  const mod = createAlerts(document);
  const prefs = new PrefsStore(memoryArea(), { [mod.id]: mod.settings });
  await prefs.load();
  const hooks = { notify: vi.fn(), announce: vi.fn() };
  const registry = new ModuleRegistry(prefs, new StyleService(document), hooks, window);
  registry.register(mod);
  await registry.start();
  started.push(registry);
  const set = async (on: boolean) => {
    await prefs.setValue(mod.id, 'enabled', on);
    await registry.applyOne(mod.id);
  };
  return { mod, registry, set, hooks };
}

const toast = () => document.querySelector('[data-iic-sound-alert]');
const badges = () => document.querySelectorAll('[data-iic-no-captions]');
const sheet = () => document.querySelector(`style[data-iic-style="${ALERTS_ID}/alerts"]`);
const html = () => document.documentElement.outerHTML.replace(' style=""', '');

function fakeVideo(opts: { captions?: boolean } = {}): HTMLVideoElement {
  const video = document.createElement('video');
  if (opts.captions) {
    const track = document.createElement('track');
    track.kind = 'captions';
    track.src = 'captions.vtt';
    track.srclang = 'en';
    track.label = 'English';
    video.append(track);
  }
  return video;
}

function fakeAudio(): HTMLAudioElement {
  return document.createElement('audio');
}

beforeEach(() => {
  document.body.innerHTML = '<main id="content"><article></article></main>';
});

afterEach(async () => {
  while (started.length) {
    const r = started.pop();
    await r?.stopAll();
  }
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('module shape', () => {
  it('uses a stable id and the hear group', () => {
    const mod = createAlerts();
    expect(mod.id).toBe('b.alerts');
    expect(mod.group).toBe('hear');
    expect(mod.owner).toBe('B');
  });

  it('defaults the toggle to off', () => {
    expect(createAlerts().settings).toEqual([{ key: 'enabled', type: 'boolean', default: false }]);
  });

  it('says what it does, never who it is for (AC-E2.4)', () => {
    const mod = createAlerts();
    expect(JSON.stringify(mod.controls) + mod.title).not.toMatch(
      /adhd|dyslex|disab|deaf|hard.of.hearing|autis|anxi|epilep/i,
    );
  });

  it('matches the mockups label for the control', () => {
    const control = createAlerts().controls[0];
    expect(control).toMatchObject({
      kind: 'toggle',
      setting: 'enabled',
      label: 'Show sound alerts',
    });
  });
});

describe('while off', () => {
  it('changes nothing', async () => {
    document.querySelector('article')!.append(fakeVideo(), fakeAudio());
    const before = html();
    await setup();
    expect(html()).toBe(before); 
    expect(toast()).toBeNull();
    expect(badges()).toHaveLength(0);
    expect(sheet()).toBeNull();
  });
});

describe('sound alerts (AC-E6.5)', () => {
  it('shows a non-blocking toast when a video fires play', async () => {
    const video = fakeVideo();
    document.querySelector('article')!.append(video);
    const { set } = await setup();
    await set(true);

    video.dispatchEvent(new Event('play', { bubbles: true }));
    const el = toast();
    expect(el).toBeTruthy();
    expect(el?.textContent).toMatch(/video/i);
    expect(el?.getAttribute('role')).toBe('status');
  });

  it('shows a toast when audio fires play', async () => {
    const audio = fakeAudio();
    document.querySelector('article')!.append(audio);
    const { set } = await setup();
    await set(true);

    audio.dispatchEvent(new Event('play', { bubbles: true }));
    expect(toast()?.textContent).toMatch(/audio/i);
  });

  it('does not show a toast while the feature is off', async () => {
    const audio = fakeAudio();
    document.querySelector('article')!.append(audio);
    await setup();
    audio.dispatchEvent(new Event('play', { bubbles: true }));
    expect(toast()).toBeNull();
  });

  it('lets the reader dismiss the toast', async () => {
    const audio = fakeAudio();
    document.querySelector('article')!.append(audio);
    const { set } = await setup();
    await set(true);
    audio.dispatchEvent(new Event('play', { bubbles: true }));

    const button = toast()?.querySelector('button');
    expect(button?.textContent).toMatch(/dismiss/i);
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(toast()).toBeNull();
  });

  it('keeps the toast up for at least 5 seconds then auto-hides', async () => {
    vi.useFakeTimers();
    const audio = fakeAudio();
    document.querySelector('article')!.append(audio);
    const { set } = await setup();
    await set(true);
    audio.dispatchEvent(new Event('play', { bubbles: true }));
    expect(toast()).toBeTruthy();

    vi.advanceTimersByTime(4999);
    expect(toast()).toBeTruthy();

    vi.advanceTimersByTime(2000);
    expect(toast()).toBeNull();
  });

  it('does not flash (no animation or blink styles on the toast)', async () => {
    const audio = fakeAudio();
    document.querySelector('article')!.append(audio);
    const { set } = await setup();
    await set(true);
    audio.dispatchEvent(new Event('play', { bubbles: true }));

    const css = sheet()?.textContent ?? '';
    expect(css).not.toMatch(/animation|blink|@keyframes/i);
  });
});

describe('missing-caption indicators (AC-E6.7)', () => {
  it('badges an uncaptioned video with the required wording', async () => {
    const video = fakeVideo({ captions: false });
    document.querySelector('article')!.append(video);
    const { set } = await setup();
    await set(true);

    expect(badges()).toHaveLength(1);
    expect(badges()[0]?.textContent).toMatch(/No captions available/i);
    expect(badges()[0]?.textContent).toMatch(/course team needs to add captions/i);
  });

  it('does not badge a video that already has a captions track', async () => {
    const video = fakeVideo({ captions: true });
    document.querySelector('article')!.append(video);
    const { set } = await setup();
    await set(true);
    expect(badges()).toHaveLength(0);
  });

  it('does not badge audio elements', async () => {
    document.querySelector('article')!.append(fakeAudio());
    const { set } = await setup();
    await set(true);
    expect(badges()).toHaveLength(0);
  });

  it('badges videos added later while the feature is on', async () => {
    const { set } = await setup();
    await set(true);
    const video = fakeVideo({ captions: false });
    document.querySelector('article')!.append(video);
    // MutationObserver is async in jsdom; give it a turn.
    await new Promise((r) => setTimeout(r, 0));
    expect(badges().length).toBeGreaterThanOrEqual(1);
  });
});

describe('teardown and idempotence', () => {
  it('applying twice leaves the page the same', async () => {
    document.querySelector('article')!.append(fakeVideo({ captions: false }));
    const { mod, registry, set } = await setup();
    await set(true);
    const once = html();
    await registry.applyOne(mod.id);
    await registry.applyOne(mod.id);
    expect(html()).toBe(once);
  });

  it('turning it off removes the toast, badges and rule sheet', async () => {
    const video = fakeVideo({ captions: false });
    const audio = fakeAudio();
    document.querySelector('article')!.append(video, audio);
    const before = html();
    const { set } = await setup();
    await set(true);
    audio.dispatchEvent(new Event('play', { bubbles: true }));
    expect(toast()).toBeTruthy();
    expect(badges().length).toBeGreaterThan(0);

    await set(false);
    expect(toast()).toBeNull();
    expect(badges()).toHaveLength(0);
    expect(sheet()).toBeNull();
    // Structural restore: no leftover attributes from us on the video.
    expect(video.parentElement?.querySelector('[data-iic-no-captions]')).toBeNull();
  });

  it('teardown after stop clears everything', async () => {
    const video = fakeVideo({ captions: false });
    document.querySelector('article')!.append(video);
    const { set, registry } = await setup();
    await set(true);
    expect(badges().length).toBeGreaterThan(0);
    await registry.stopAll();
    expect(badges()).toHaveLength(0);
    expect(sheet()).toBeNull();
  });
});

describe('says when there is nothing to listen for (#44, T6)', () => {
  it('tells the user when they turn it on and the page has no audio or video', async () => {
    const { set, hooks } = await setup();
    expect(hooks.notify).not.toHaveBeenCalled(); // not on page load
    await set(true);
    expect(hooks.notify).toHaveBeenCalledTimes(1);
    expect(hooks.notify.mock.calls[0]?.[0]).toMatch(/no audio or video on this page/);
    expect(hooks.notify.mock.calls[0]?.[0]).toMatch(/embedded from other websites/);
    await set(true);
    expect(hooks.notify).toHaveBeenCalledTimes(1);
  });

  it('shows an alert straight away for a video that is already playing', async () => {
    const video = fakeVideo({ captions: true });
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    document.getElementById('content')!.append(video);
    const { set, hooks } = await setup();
    await set(true);
    expect(toast()?.textContent).toContain('A video on this page is playing.');
    expect(hooks.notify).not.toHaveBeenCalled();
  });

  it('says nothing extra when there is media that is not playing', async () => {
    document.getElementById('content')!.append(fakeAudio());
    const { set, hooks } = await setup();
    await set(true);
    expect(hooks.notify).not.toHaveBeenCalled();
    expect(toast()).toBeNull();
  });
});
