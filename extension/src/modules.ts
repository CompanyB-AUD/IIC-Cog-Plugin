import type { IicModule } from '@iic/core';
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

/**
 * Every feature the toolbar can show.
 * To add one: import it here, then put it in this list.
 */
export const MODULES: IicModule[] = [
  lineSpacingStub,
  readingMode,
  chunking,
  focusModes,
  textSpacing,
  motion,
  alerts,
  pageCheck,
  steps,
];
