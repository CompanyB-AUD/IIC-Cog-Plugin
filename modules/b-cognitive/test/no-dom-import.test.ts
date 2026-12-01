// @vitest-environment node
/**
 * Review 5: importing the package must not need a DOM. A service worker or options page
 * can import `@iic/b-cognitive` to read module descriptors; `document` does not exist there.
 */
import { describe, expect, it } from 'vitest';

describe('importing the package without a DOM', () => {
  it('does not throw and exposes the descriptors', async () => {
    expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
    const mod = await import('../src/index');
    expect(mod.readingMode.id).toBe('b.reading-mode');
    expect(mod.readingMode.settings.length).toBeGreaterThan(0);
  });
});
