import {
  ModuleRegistry,
  PrefsStore,
  StyleService,
  chromeStorageArea,
  type ModuleSettings,
} from '@iic/core';
import { SharedToolbar } from '@iic/core/ui/toolbar';
import { isExtensionMessage } from './messages';
import { MODULES } from './modules';

/**
 * Content-script entry. Wiring order:
 *   preferences → registry (init + apply) → toolbar → listeners.
 * Features are registered in modules.ts.
 */

declare global {
  interface Window {
    __iicBooted?: boolean;
    /** Set by the service worker when the toolbar icon loaded the tools into this tab (#15). */
    __iicOpenOnBoot?: boolean;
  }
}

async function boot(): Promise<void> {
  // Guard against double injection (e.g. declared script plus a later programmatic one).
  if (window.__iicBooted) return;
  window.__iicBooted = true;

  const descriptors = Object.fromEntries(MODULES.map((m) => [m.id, m.settings]));
  const prefs = new PrefsStore(chromeStorageArea(), descriptors);
  const doc = await prefs.load();
  const hostname = location.hostname.toLowerCase();
  const siteDisabled = hostname.length > 0 && doc.disabledSites.includes(hostname);

  if (!doc.enabledGlobally || siteDisabled) {
    // Explicit click on the toolbar icon / shortcut re-enables this site (#15).
    if (window.__iicOpenOnBoot) {
      if (!doc.enabledGlobally) await prefs.setEnabledGlobally(true);
      if (siteDisabled) await prefs.setSiteDisabled(hostname, false);
    } else {
      prefs.dispose();
      window.__iicBooted = false;
      return;
    }
  }

  const styles = new StyleService(document);
  let toolbar: SharedToolbar | null = null;
  const registry = new ModuleRegistry(prefs, styles, {
    notify: (message, kind) => toolbar?.notify(message, kind),
    announce: (message) => toolbar?.announce(message),
  });
  for (const m of MODULES) registry.register(m);

  let teardownPromise: Promise<void> | null = null;
  let unsubscribePrefs: (() => void) | null = null;

  const onMessage = (message: unknown, sender: chrome.runtime.MessageSender) => {
    if (sender.id !== chrome.runtime.id || !isExtensionMessage(message)) return;
    toolbar?.toggle();
  };

  /** Fully removes all extension styles, module DOM nodes, listeners and the toolbar (#15, AC-E1.4). */
  const teardownSite = (): Promise<void> => {
    teardownPromise ??= (async () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      unsubscribePrefs?.();
      unsubscribePrefs = null;
      prefs.dispose();
      await registry.stopAll();
      toolbar?.destroy();
      toolbar = null;
      window.__iicBooted = false;
    })();
    return teardownPromise;
  };

  toolbar = new SharedToolbar(document, {
    setValue: (id, key, value) => prefs.setValue(id, key, value),
    resetModule: (id) => prefs.resetModule(id),
    resetAll: () => prefs.resetAll(),
    runAction: (id, actionId) => registry.runAction(id, actionId),
    disableSite: async () => {
      if (hostname.length > 0) await prefs.setSiteDisabled(hostname, true);
      else await prefs.setEnabledGlobally(false);
      await teardownSite();
    },
    setDock: (dock) => prefs.setToolbarDock(dock),
  }, registry.list());

  const settingsSnapshot = (): Record<string, ModuleSettings> =>
    Object.fromEntries(registry.list().map((m) => [m.id, prefs.getModule(m.id)]));

  registry.on('progress:changed', (snapshot) => {
    toolbar?.setProgress(snapshot);
  });

  await registry.start();
  toolbar.setDock(doc.toolbarDock);
  toolbar.setSettings(settingsSnapshot());

  // One path for every change: this tab's own saves and other tabs' saves both
  // arrive here, so all open tabs stay in sync.
  let previous = JSON.stringify(settingsSnapshot());
  unsubscribePrefs = prefs.subscribe((nextDoc) => {
    if (!nextDoc.enabledGlobally || (hostname.length > 0 && nextDoc.disabledSites.includes(hostname))) {
      void teardownSite();
      return;
    }
    const current = settingsSnapshot();
    toolbar?.setDock(nextDoc.toolbarDock);
    toolbar?.setSettings(current);
    const serialised = JSON.stringify(current);
    if (serialised === previous) return;
    previous = serialised;
    void registry.applyAll();
  });

  chrome.runtime.onMessage.addListener(onMessage);

  // Loaded by a click on the toolbar icon: open the toolbar the user asked for.
  if (window.__iicOpenOnBoot) {
    window.__iicOpenOnBoot = false;
    toolbar.toggle();
  }
}

void boot().catch((err) => console.error('[iic] failed to start', err));
