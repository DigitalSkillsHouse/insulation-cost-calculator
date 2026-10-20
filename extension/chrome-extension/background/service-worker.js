import { CONFIG, STORAGE_KEYS } from '../src/core/config.js';
import { flushPendingLeads } from '../src/core/api.js';

const MENU_SELECTION = 'estimate-selection';
const MENU_OPEN = 'open-side-panel';

function setupMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_SELECTION,
      title: 'Estimate insulation cost for “%s”',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: MENU_OPEN,
      title: 'Open Insulation Calculator in side panel',
      contexts: ['page', 'action']
    });
  });
}

function setupAlarm() {
  chrome.alarms.create(CONFIG.RETRY_ALARM, {
    delayInMinutes: 1,
    periodInMinutes: CONFIG.RETRY_PERIOD_MIN
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupMenus();
  setupAlarm();
  // Let the toolbar icon keep opening the popup; side panel opens on demand.
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
});

chrome.runtime.onStartup.addListener(setupAlarm);

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === CONFIG.RETRY_ALARM) flushPendingLeads().catch(() => {});
});

/** Extracts a ZIP (5 digits) or square footage (number) from selected text. */
function parseSelection(text) {
  const t = String(text || '').trim();
  const zip = t.match(/\b(\d{5})(?:-\d{4})?\b/);
  if (zip) return { zip: zip[1] };
  const sqft = t.replace(/,/g, '').match(/\b(\d{3,6})\s*(?:sq\.?\s*ft|sqft|square feet|ft2|ft²)?\b/i);
  if (sqft) return { sqft: parseInt(sqft[1], 10) };
  return {};
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const windowId = tab ? tab.windowId : undefined;
  if (info.menuItemId === MENU_SELECTION) {
    // sidePanel.open() must run synchronously inside the user gesture.
    const opened = chrome.sidePanel.open({ windowId });
    await chrome.storage.session.set({
      [STORAGE_KEYS.PREFILL]: { ...parseSelection(info.selectionText), ts: Date.now() }
    });
    await opened.catch(() => {});
  } else if (info.menuItemId === MENU_OPEN) {
    chrome.sidePanel.open({ windowId }).catch(() => {});
  }
});

chrome.commands.onCommand.addListener(command => {
  if (command !== 'open-side-panel') return;
  chrome.windows.getCurrent().then(win => {
    chrome.sidePanel.open({ windowId: win.id }).catch(() => {});
  });
});
