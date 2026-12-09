// @vitest-environment node
/** Importing the page check must not need a DOM (service worker or options page). */
import { describe, expect, it } from 'vitest';

describe('importing the page check without a DOM', () => {
  it('does not throw and exposes the descriptors', async () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
    const mod = await import('../src/index');
    expect(mod.pageCheck.id).toBe('b.page-check');
    expect(mod.pageCheck.settings).toEqual([]);
  });
});
