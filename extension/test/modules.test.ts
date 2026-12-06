import { describe, expect, it } from 'vitest';
import { API_VERSION } from '@iic/core';
import { lineSpacingStub } from '@iic/core/stubs/line-spacing-stub';
import { MODULES } from '../src/modules';

describe('registered features', () => {
  it('lists the line spacing stand-in until a real feature is added', () => {
    expect(MODULES.map((module) => module.id)).toEqual([lineSpacingStub.id]);
  });

  it('every feature matches the shared contract', () => {
    const ids = new Set<string>();
    for (const module of MODULES) {
      expect(module.apiVersion).toBe(API_VERSION);
      expect(ids.has(module.id)).toBe(false);
      ids.add(module.id);
      expect(typeof module.init).toBe('function');
      expect(typeof module.apply).toBe('function');
      expect(typeof module.teardown).toBe('function');
    }
  });
});
