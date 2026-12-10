/**
 * The same content script, as a separate entry for the toolbar icon to load into one tab (#15).
 * CRXJS needs its own file for a script that is loaded on demand rather than declared in the
 * manifest. The double-load guard in content.ts makes loading it twice harmless.
 */
import './content';
