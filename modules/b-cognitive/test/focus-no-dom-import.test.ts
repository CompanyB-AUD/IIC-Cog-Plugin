// @vitest-environment node
/**
 * Importing the focus package must not need a DOM. The service worker or options page may
 * import the module descriptors, and `document` does not exist there (same rule as #25).
 */
import { describe, expect, it } from 'vitest';

describe('importing the focus modules without a DOM', () => {
  it('does not throw and exposes the descriptors', async () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
    const mod = await import('../src/focus/index');
    expect(mod.focusModes.id).toBe('b.focus');
    expect(mod.focusModes.settings.length).toBe(2);
  });
});
