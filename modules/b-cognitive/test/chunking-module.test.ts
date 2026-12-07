import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BusEvents, ModuleContext, ModuleSettings } from '@iic/core';
import { createReadingSections } from '../src/chunking/module';

function article(labels = ['A', 'B', 'C']): HTMLElement {
  const root = document.createElement('article');
  root.innerHTML = labels.map((label) => `<h2>${label}</h2><p>${label} text.</p>`).join('');
  document.body.append(root);
  return root;
}

function context(root: () => Element | null) {
  const listeners = new Map<keyof BusEvents, Set<(payload: never) => void>>();
  const announce = vi.fn();
  const notify = vi.fn();
  const addRules = vi.fn();
  const removeRules = vi.fn();
  const preserveCall = vi.fn();
  const preserve: ModuleContext['position']['preserve'] = async <T>(change: () => T | Promise<T>) => {
    preserveCall();
    return change();
  };
  const ctx: ModuleContext = {
    prefs: { get: () => ({}), set: async () => undefined },
    bus: {
      on: (event, fn) => {
        const set = listeners.get(event) ?? new Set();
        set.add(fn as (payload: never) => void);
        listeners.set(event, set);
        return () => set.delete(fn as (payload: never) => void);
      },
      emit: (event, payload) => {
        for (const fn of listeners.get(event) ?? []) fn(payload as never);
      },
    },
    style: { setToken: vi.fn(), addRules, removeRules },
    position: { preserve },
    announce,
    detect: { mainContent: root, contentRoot: root, headings: () => [], media: () => [], images: () => [] },
    notify,
    log: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return { ctx, announce, notify, addRules, removeRules, preserveCall };
}

const on: ModuleSettings = { enabled: true };
const off: ModuleSettings = { enabled: false };

describe('reading sections module', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('shows one section, moves with actions, and restores every block', async () => {
    const root = article();
    const h = context(() => root);
    const module = createReadingSections();
    await module.init(h.ctx);
    await module.apply(on);

    const blocks = [...root.querySelectorAll('h2, p')];
    expect(blocks.slice(0, 2).every((block) => !block.hasAttribute('data-iic-chunk-hidden'))).toBe(true);
    expect(blocks.slice(2).every((block) => block.getAttribute('data-iic-chunk-hidden') === 'true')).toBe(true);

    await module.onAction?.('next');
    expect(h.announce).toHaveBeenLastCalledWith('Section 2 of 3: B');
    expect(blocks.slice(2, 4).every((block) => !block.hasAttribute('data-iic-chunk-hidden'))).toBe(true);

    await module.apply(off);
    expect(blocks.every((block) => !block.hasAttribute('data-iic-chunk-hidden'))).toBe(true);
    expect(blocks.every((block) => !block.hasAttribute('data-iic-chunk-section'))).toBe(true);
  });

  it('moves its reversible markers when Reading Mode changes the content root', async () => {
    const original = article();
    const readingView = article(['One', 'Two']);
    readingView.setAttribute('data-iic-reading-view', '');
    let root: Element | null = original;
    const h = context(() => root);
    const module = createReadingSections();
    await module.init(h.ctx);
    await module.apply(on);
    await module.onAction?.('next');

    root = readingView;
    h.ctx.bus.emit('view:changed', { root: readingView });
    expect(original.querySelector('[data-iic-chunk-section]')).toBeNull();
    expect(readingView.querySelector('[data-iic-chunk-section]')).not.toBeNull();

    await module.teardown();
    expect(readingView.querySelector('[data-iic-chunk-section]')).toBeNull();
    expect(h.removeRules).toHaveBeenCalled();
  });

  it('does not mutate a page while disabled and explains unavailable actions', async () => {
    const root = article();
    const before = root.outerHTML;
    const h = context(() => root);
    const module = createReadingSections();
    await module.init(h.ctx);
    await module.apply(off);
    await module.onAction?.('next');
    expect(root.outerHTML).toBe(before);
    expect(h.notify).toHaveBeenCalledWith('Turn on Reading sections before moving between sections.', 'info');
  });
});
