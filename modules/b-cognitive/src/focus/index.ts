/**
 * Public entry for the focus features (#27). Kept in its own folder so this branch does not
 * clash with `src/index.ts`, which reading mode (#25, PR #59) also creates. When both are on
 * the team branch, `src/index.ts` should re-export this file.
 */
export { focusModes, createFocusModes } from './focus-modes';
