import contentScript from './content-on-demand.ts?script&iife';
import { UNAVAILABLE_TITLE, toggleInTab, type ToggleApi } from './toggle';

/**
 * Service worker: no DOM and no long-lived state. It only handles the toolbar icon and the
 * keyboard shortcut for the active tab. See toggle.ts for what they do (#15).
 */
const api: ToggleApi = {
  send: (tabId, message) => chrome.tabs.sendMessage(tabId, message),
  markOpenOnBoot: (tabId) =>
    chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        (window as Window & { __iicOpenOnBoot?: boolean }).__iicOpenOnBoot = true;
      },
    }),
  injectScript: (tabId) => chrome.scripting.executeScript({ target: { tabId }, files: [contentScript] }),
  markUnavailable: async (tabId) => {
    await chrome.action.setBadgeText({ tabId, text: '–' });
    await chrome.action.setTitle({ tabId, title: UNAVAILABLE_TITLE });
  },
};

async function toggleInActiveTab(tabId?: number): Promise<void> {
  const id = tabId ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
  if (id === undefined) return;
  await toggleInTab(api, id);
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-toolbar') void toggleInActiveTab(tab?.id);
});

chrome.action.onClicked.addListener((tab) => {
  void toggleInActiveTab(tab.id);
});
