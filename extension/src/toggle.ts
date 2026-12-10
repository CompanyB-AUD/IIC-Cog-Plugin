import { TOGGLE_TOOLBAR, type ExtensionMessage } from './messages';

/**
 * What the toolbar icon and the keyboard shortcut do (#15).
 *
 * 1. If the reading tools are already on the page, open or close the toolbar.
 * 2. If not, load them into THIS tab only and open the toolbar. Chrome allows that because
 *    the click or shortcut grants `activeTab` for this one tab: the extension never asks for
 *    access to every site (`<all_urls>`), and it never runs on a page the user did not choose.
 * 3. Pages Chrome does not let extensions change (chrome://, the Web Store, PDF viewer) fail
 *    the load; the icon then says the tools can't run there.
 *
 * Kept free of the `chrome` global so it can be tested with fakes.
 */
export interface ToggleApi {
  send(tabId: number, message: ExtensionMessage): Promise<unknown>;
  /** Runs a tiny function in the tab's extension world before the script, so it opens on boot. */
  markOpenOnBoot(tabId: number): Promise<unknown>;
  injectScript(tabId: number): Promise<unknown>;
  markUnavailable(tabId: number): Promise<unknown>;
}

export type ToggleResult = 'toggled' | 'loaded' | 'unavailable';

export const UNAVAILABLE_TITLE = "Reading tools can't run on this page";

export async function toggleInTab(api: ToggleApi, tabId: number): Promise<ToggleResult> {
  try {
    await api.send(tabId, { type: TOGGLE_TOOLBAR });
    return 'toggled';
  } catch {
    // No reading tools on this page yet.
  }
  try {
    await api.markOpenOnBoot(tabId);
    await api.injectScript(tabId);
    return 'loaded';
  } catch {
    try {
      await api.markUnavailable(tabId);
    } catch {
      // The tab closed meanwhile: nothing to tell.
    }
    return 'unavailable';
  }
}
