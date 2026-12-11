/**
 * Tests for the "Stop motion" module (issue #26).
 *
 * They run the module through the REAL core pieces (ModuleRegistry, PrefsStore, StyleService).
 * jsdom has no layout engine, no canvas, no media playback and no animation, so those parts are
 * replaced by small stand-ins below. That means these tests prove OUR logic (what we change,
 * what we leave alone, and that everything is put back). They do not prove a real browser
 * stops a real animation. That needs the browser check listed under "not tested".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModuleRegistry, PrefsStore, StyleService, type StorageAreaLike } from '@iic/core';
import { createMotion } from '../src/motion/motion';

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
  const mod = createMotion(document);
  const prefs = new PrefsStore(memoryArea(), { [mod.id]: mod.settings });
  await prefs.load();
  const hooks = { notify: vi.fn(), announce: vi.fn() };
  const registry = new ModuleRegistry(prefs, new StyleService(document), hooks, window);
  registry.register(mod);
  await registry.start();
  started.push(registry);
  const set = async (on: boolean) => {
    await prefs.setValue(mod.id, 'stopMotion', on);
    await registry.applyOne(mod.id);
  };
  return { mod, registry, set, hooks };
}

const html = () => document.documentElement.outerHTML.replace(' style=""', '');
const sheet = () => document.querySelector('style[data-iic-style="b.motion/stop"]');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** jsdom does not load images. This makes one look loaded (or not) at a given size. */
function fakeImage(src: string, opts: { alt?: string; loaded?: boolean } = {}): HTMLImageElement {
  const img = document.createElement('img');
  img.setAttribute('src', src);
  img.alt = opts.alt ?? '';
  Object.defineProperty(img, 'complete', { value: opts.loaded ?? true, configurable: true });
  Object.defineProperty(img, 'naturalWidth', { value: opts.loaded === false ? 0 : 40, configurable: true });
  Object.defineProperty(img, 'naturalHeight', { value: opts.loaded === false ? 0 : 30, configurable: true });
  return img;
}

/** jsdom does not play media. This gives a video a play state we can watch. */
function fakeVideo(opts: { autoplay?: boolean; loop?: boolean; muted?: boolean; playing?: boolean }) {
  const video = document.createElement('video');
  let paused = !(opts.playing ?? true);
  if (opts.autoplay) video.setAttribute('autoplay', '');
  if (opts.loop) video.setAttribute('loop', '');
  Object.defineProperty(video, 'muted', { value: opts.muted ?? false, configurable: true });
  Object.defineProperty(video, 'paused', { get: () => paused, configurable: true });
  const pause = vi.fn(() => void (paused = true));
  const play = vi.fn(async () => void (paused = false));
  video.pause = pause;
  video.play = play;
  return { video, pause, play };
}

let drawImage: ReturnType<typeof vi.fn>;

beforeEach(() => {
  document.head.innerHTML = '<title>Synthetic page</title>';
  document.body.innerHTML = '<main><article><h1>Week 3</h1><p>First paragraph.</p></article></main>';
  document.documentElement.removeAttribute('style');
  drawImage = vi.fn();
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage })) as never;
});
afterEach(async () => {
  for (const registry of started.splice(0)) await registry.stopAll();
});

describe('descriptor (what the toolbar renders)', () => {
  it('is one toggle in the Focus group, labelled as in the design', () => {
    const mod = createMotion();
    expect(mod.id).toBe('b.motion');
    expect(mod.owner).toBe('B');
    expect(mod.group).toBe('focus');
    expect(mod.controls).toHaveLength(1);
    expect(mod.controls[0]).toMatchObject({ kind: 'toggle', setting: 'stopMotion', label: 'Stop motion' });
  });
  it('uses the setting key the presets spec expects, and is OFF by default', () => {
    expect(createMotion().settings).toEqual([{ key: 'stopMotion', type: 'boolean', default: false }]);
  });
  it('says what it does, never who it is for (AC-E2.4)', () => {
    const mod = createMotion();
    expect(JSON.stringify(mod.controls) + mod.title).not.toMatch(/adhd|dyslex|disab|autis|anxi|epilep/i);
  });
  it('does not promise what it cannot do (no "carousels" in the description)', () => {
    expect(JSON.stringify(createMotion().controls)).not.toMatch(/carousel/i);
  });
});

describe('CSS animations and transitions', () => {
  it('changes nothing while it is off', async () => {
    const before = html();
    await setup();
    expect(html()).toBe(before);
  });
  it('adds one rule sheet that makes animations finish at once, not freeze', async () => {
    const { set } = await setup();
    await set(true);
    const css = sheet()?.textContent ?? '';
    expect(css).toContain('animation-duration: 0.001ms !important');
    expect(css).toContain('animation-iteration-count: 1 !important');
    expect(css).toContain('transition-duration: 0.001ms !important');
    expect(css).toContain('scroll-behavior: auto !important');
    expect(css).not.toMatch(/animation-play-state/); // frozen first frames can hide content
    expect(document.querySelectorAll('style[data-iic-style^="b.motion/"]')).toHaveLength(1);
  });
  it('sets the motion token to 0 and removes it again', async () => {
    const { set } = await setup();
    await set(true);
    expect(document.documentElement.style.getPropertyValue('--iic-motion')).toBe('0');
    await set(false);
    expect(document.documentElement.style.getPropertyValue('--iic-motion')).toBe('');
  });
  it('applying twice leaves the page the same (idempotent)', async () => {
    const { mod, registry, set } = await setup();
    await set(true);
    const once = html();
    await registry.applyOne(mod.id);
    await registry.applyOne(mod.id);
    expect(html()).toBe(once);
  });
  it('turning it off puts the page back exactly', async () => {
    const before = html();
    const { set } = await setup();
    await set(true);
    await set(false);
    expect(html()).toBe(before);
  });
});

describe('animated GIFs', () => {
  it('replaces a loaded GIF with a still copy and hides the original', async () => {
    const gif = fakeImage('spinner.gif', { alt: 'Loading chart' });
    document.querySelector('article')!.append(gif);
    const { set } = await setup();
    await set(true);
    const still = document.querySelector('canvas[data-iic-motion-frame]') as HTMLCanvasElement;
    expect(still).not.toBeNull();
    expect(drawImage).toHaveBeenCalledWith(gif, 0, 0);
    expect([still.width, still.height]).toEqual([40, 30]);
    expect(gif.hasAttribute('data-iic-motion-hidden')).toBe(true);
    expect(gif.nextElementSibling).toBe(still);
  });
  it('keeps the alt text for screen readers, and hides a decorative GIF from them', async () => {
    const main = document.querySelector('article')!;
    main.append(fakeImage('a.gif', { alt: 'Loading chart' }), fakeImage('b.gif', { alt: '' }));
    const { set } = await setup();
    await set(true);
    const [withAlt, decorative] = [...document.querySelectorAll('canvas[data-iic-motion-frame]')];
    expect(withAlt?.getAttribute('role')).toBe('img');
    expect(withAlt?.getAttribute('aria-label')).toBe('Loading chart');
    expect(decorative?.getAttribute('aria-hidden')).toBe('true');
    expect(decorative?.hasAttribute('aria-label')).toBe(false);
  });
  it('recognises GIFs with a query string and GIF data URLs, and ignores other images', async () => {
    const main = document.querySelector('article')!;
    main.append(
      fakeImage('https://cdn.example/a.GIF?v=2'),
      fakeImage('data:image/gif;base64,R0lGODlhAQABAAAAACw='),
      fakeImage('photo.png'),
      fakeImage('logo.jpg'),
    );
    const { set } = await setup();
    await set(true);
    expect(document.querySelectorAll('canvas[data-iic-motion-frame]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-iic-motion-hidden]')).toHaveLength(2);
  });
  it('waits for a GIF that is still loading', async () => {
    const gif = fakeImage('slow.gif', { loaded: false });
    document.querySelector('article')!.append(gif);
    const { set } = await setup();
    await set(true);
    expect(document.querySelector('canvas[data-iic-motion-frame]')).toBeNull();
    Object.defineProperty(gif, 'complete', { value: true });
    Object.defineProperty(gif, 'naturalWidth', { value: 20 });
    Object.defineProperty(gif, 'naturalHeight', { value: 10 });
    gif.dispatchEvent(new Event('load'));
    expect(document.querySelector('canvas[data-iic-motion-frame]')).not.toBeNull();
  });
  it('leaves the GIF alone if a still copy cannot be made', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never;
    const gif = fakeImage('a.gif');
    document.querySelector('article')!.append(gif);
    const { set } = await setup();
    await set(true);
    expect(document.querySelector('canvas')).toBeNull();
    expect(gif.hasAttribute('data-iic-motion-hidden')).toBe(false);
  });
  it('freezes a GIF added after the setting was turned on', async () => {
    const { set } = await setup();
    await set(true);
    document.querySelector('article')!.append(fakeImage('late.gif'));
    await tick();
    expect(document.querySelectorAll('canvas[data-iic-motion-frame]')).toHaveLength(1);
  });
  it('turning it off removes every still copy and shows the original GIF again', async () => {
    const gif = fakeImage('a.gif');
    document.querySelector('article')!.append(gif);
    const before = html();
    const { set } = await setup();
    await set(true);
    await set(false);
    expect(document.querySelector('canvas')).toBeNull();
    expect(gif.hasAttribute('data-iic-motion-hidden')).toBe(false);
    expect(html()).toBe(before);
  });
});

describe('videos', () => {
  it('pauses a video that plays by itself (autoplay, or silent loop)', async () => {
    const auto = fakeVideo({ autoplay: true });
    const silentLoop = fakeVideo({ loop: true, muted: true });
    document.querySelector('article')!.append(auto.video, silentLoop.video);
    const { set } = await setup();
    await set(true);
    expect(auto.pause).toHaveBeenCalledTimes(1);
    expect(silentLoop.pause).toHaveBeenCalledTimes(1);
  });
  it('leaves alone a video the reader started, one that is already paused, a silent loop with its own controls, and audio', async () => {
    const started = fakeVideo({});
    const idle = fakeVideo({ autoplay: true, playing: false });
    const loopWithSound = fakeVideo({ loop: true, muted: false });
    const loopWithControls = fakeVideo({ loop: true, muted: true });
    loopWithControls.video.setAttribute('controls', '');
    Object.defineProperty(loopWithControls.video, 'controls', { value: true });
    const audio = document.createElement('audio');
    audio.setAttribute('autoplay', '');
    audio.pause = vi.fn();
    document.querySelector('article')!.append(started.video, idle.video, loopWithSound.video, loopWithControls.video, audio);
    const { set } = await setup();
    await set(true);
    for (const v of [started, idle, loopWithSound, loopWithControls]) expect(v.pause).not.toHaveBeenCalled();
    expect(audio.pause).not.toHaveBeenCalled();
  });
  it('turning it off starts again only the videos it paused', async () => {
    const ours = fakeVideo({ autoplay: true });
    const readers = fakeVideo({ playing: false });
    document.querySelector('article')!.append(ours.video, readers.video);
    const { set } = await setup();
    await set(true);
    await set(false);
    expect(ours.play).toHaveBeenCalledTimes(1);
    expect(readers.play).not.toHaveBeenCalled();
  });
  it('does not restart a video the reader played themselves while it was on', async () => {
    const ours = fakeVideo({ autoplay: true });
    document.querySelector('article')!.append(ours.video);
    const { set } = await setup();
    await set(true);
    await ours.video.play(); // the reader presses play...
    ours.video.dispatchEvent(new Event('play'));
    ours.video.pause(); // ...and later pauses it again
    ours.play.mockClear();
    await set(false);
    expect(ours.play).not.toHaveBeenCalled();
  });
  it('pauses an autoplay video added later', async () => {
    const { set } = await setup();
    await set(true);
    const late = fakeVideo({ autoplay: true });
    document.querySelector('article')!.append(late.video);
    await tick();
    expect(late.pause).toHaveBeenCalledTimes(1);
  });
  it('a play() that the browser refuses does not break turning it off', async () => {
    const ours = fakeVideo({ autoplay: true });
    ours.video.play = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    document.querySelector('article')!.append(ours.video);
    const { set } = await setup();
    await set(true);
    await expect(set(false)).resolves.toBeUndefined();
  });
});

describe('marquee', () => {
  it('stops a marquee and starts it again when turned off', async () => {
    const marquee = document.createElement('marquee') as HTMLElement & { stop: () => void; start: () => void };
    marquee.stop = vi.fn();
    marquee.start = vi.fn();
    document.querySelector('article')!.append(marquee);
    const { set } = await setup();
    await set(true);
    expect(marquee.stop).toHaveBeenCalledTimes(1);
    await set(false);
    expect(marquee.start).toHaveBeenCalledTimes(1);
  });
});

describe('leaving the page and safety', () => {
  it('stopping the module removes everything it added', async () => {
    const gif = fakeImage('a.gif');
    const auto = fakeVideo({ autoplay: true });
    document.querySelector('article')!.append(gif, auto.video);
    const before = html();
    const { set, registry } = await setup();
    await set(true);
    await registry.stopAll();
    expect(html()).toBe(before);
    expect(auto.play).toHaveBeenCalledTimes(1);
  });
  it('after it is off, new GIFs and videos are not touched', async () => {
    const { set } = await setup();
    await set(true);
    await set(false);
    const late = fakeVideo({ autoplay: true });
    document.querySelector('article')!.append(fakeImage('late.gif'), late.video);
    await tick();
    expect(document.querySelector('canvas')).toBeNull();
    expect(late.pause).not.toHaveBeenCalled();
  });
  it('never changes text, links or form state', async () => {
    document.body.innerHTML = '<main><p id="a">Keep me.</p><a id="l" href="#x">Link</a><input id="i" value="answer"></main>';
    const { set } = await setup();
    await set(true);
    expect(document.getElementById('a')?.textContent).toBe('Keep me.');
    expect(document.getElementById('l')?.getAttribute('href')).toBe('#x');
    expect((document.getElementById('i') as HTMLInputElement).value).toBe('answer');
  });
});

describe('says when there is nothing to stop (#44, T6)', () => {
  it('tells the user once when they turn it on and nothing on the page moves', async () => {
    const { set, hooks } = await setup();
    const notify = hooks.notify;
    await set(true);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0]).toMatch(/Nothing is moving on this page/);
    await set(true); // applying again is not "turning on"
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('says nothing when there is something to stop', async () => {
    document.querySelector('article')!.append(fakeImage('/spinner.gif'));
    const { set, hooks } = await setup();
    const notify = hooks.notify;
    await set(true);
    expect(notify).not.toHaveBeenCalled();
  });
});
