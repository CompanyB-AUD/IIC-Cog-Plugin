// @vitest-environment node
/**
 * Importing the package must not need a DOM: the service worker or options page may import
 * the module descriptors, and `document` does not exist there.
 */
import { describe, expect, it } from 'vitest';

describe('importing b-cognitive chunking without a DOM', () => {
  it('does not throw and exposes the descriptors', async () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
    const mod = await import('../src/index');
    expect(mod.chunking.id).toBe('b.chunking');
    expect(mod.chunking.settings).toEqual([{ key: 'enabled', type: 'boolean', default: false }]);
  });
});
