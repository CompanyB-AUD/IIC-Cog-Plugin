import { describe, expect, it } from 'vitest';
import { API_VERSION } from '@iic/core';
import {
  alerts,
  chunking,
  focusModes,
  motion,
  pageCheck,
  readingMode,
  textSpacing,
  steps,
} from '@iic/b-cognitive';
import { lineSpacingStub } from '@iic/core/stubs/line-spacing-stub';
import { MODULES } from '../src/modules';

describe('registered features', () => {
  it('registers the core stand-in and the real Company B reading features', () => {
    expect(MODULES.map((module) => module.id)).toEqual([
      lineSpacingStub.id,
      readingMode.id,
      chunking.id,
      focusModes.id,
      textSpacing.id,
      motion.id,
      alerts.id,
      pageCheck.id,
      steps.id,
    ]);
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
