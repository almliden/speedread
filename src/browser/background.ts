/**
 * Service worker: turns the toolbar button, keyboard shortcut and context
 * menu into messages for the content script, injecting it first. Uses
 * activeTab, so the extension can only read a page when the user asks.
 */
import type { ReadMessage } from './messages';

const MENU_SELECTION = 'speedread-selection';
const MENU_PAGE = 'speedread-page';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_SELECTION, title: 'SpeedRead selection', contexts: ['selection'] });
    chrome.contextMenus.create({ id: MENU_PAGE, title: 'SpeedRead this page', contexts: ['page'] });
  });
});

chrome.action.onClicked.addListener((tab) => void read(tab, { type: 'speedread', action: 'toggle' }));

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'toggle-reading') void read(tab, { type: 'speedread', action: 'toggle' });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const action = info.menuItemId === MENU_SELECTION ? 'selection' : 'page';
  void read(tab, { type: 'speedread', action, selectionText: info.selectionText });
});

async function read(tab: chrome.tabs.Tab | undefined, message: ReadMessage): Promise<void> {
  if (tab?.id === undefined) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    // Browser pages (brave://, the Web Store, the PDF viewer) can't run extensions.
    await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#d93838' });
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    await chrome.action.setTitle({ tabId: tab.id, title: "SpeedRead can't read this page" });
  }
}
