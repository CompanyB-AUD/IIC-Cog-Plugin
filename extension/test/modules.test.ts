import { describe, expect, it } from 'vitest';
import { API_VERSION } from '@iic/core';
import {
  alerts,
  chunking,
  focusModes,
  motion,
  pageCheck,
  progress,
  readingMode,
  readingRuler,
  textSpacing,
  steps,
} from '@iic/b-cognitive';
import { MODULES } from '../src/modules';

describe('registered features', () => {
  it('registers the real Company B features (the line spacing stand-in is retired: #28 replaced it)', () => {
    expect(MODULES.map((module) => module.id)).toEqual([
      readingMode.id,
      chunking.id,
      focusModes.id,
      textSpacing.id,
      motion.id,
      alerts.id,
      pageCheck.id,
      progress.id,
      steps.id,
      readingRuler.id,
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
