import type { IicModule } from '@iic/core';
import {
  alerts,
  chunking,
  focusModes,
  motion,
  pageCheck,
  progress,
  readingRuler,
  readingMode,
  textSpacing,
  steps,
} from '@iic/b-cognitive';

/**
 * Every feature the toolbar can show.
 * To add one: import it here, then put it in this list.
 */
export const MODULES: IicModule[] = [
  readingMode,
  chunking,
  focusModes,
  textSpacing,
  motion,
  alerts,
  pageCheck,
  progress,
  steps,
  readingRuler,
];
