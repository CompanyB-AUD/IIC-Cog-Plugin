import { chunking } from '@iic/b-cognitive';
import type { IicModule } from '@iic/core';
import { lineSpacingStub } from '@iic/core/stubs/line-spacing-stub';

/**
 * Every feature the toolbar can show.
 * To add one: import it here, then put it in this list.
 */
export const MODULES: IicModule[] = [lineSpacingStub, chunking];
