// background.js

const API_URL = 'https://api.tinyurl.com/create';
const DEFAULT_TITLE = "Shorten this page's URL with TinyURL";
const OFFSCREEN_DOCUMENT_PATH = 'offscreen.html';
const CONTEXT_MENU_ID = 'shorten-link';
const REQUEST_TIMEOUT_MS = 10000;
const BADGE_CLEAR_DELAY_MS = 3500;
const MAX_HISTORY_ITEMS = 10;

const inFlightTabs = new Set();
const badgeTimers = new Map();
let clipboardQueue = Promise.resolve();

function getTabKey(tabId) {
  return tabId ?? 'global';
}

function clearBadgeTimer(tabId) {
  const key = getTabKey(tabId);
  const existing = badgeTimers.get(key);
  if (existing) {
    clearTimeout(existing);
    badgeTimers.delete(key);
  }
}

async function setBadge(tabId, text, color) {
  const target = tabId != null ? { tabId } : {};
  try {
    await chrome.action.setBadgeText({ text, ...target });
    if (color) {
      await chrome.action.setBadgeBackgroundColor({ color, ...target });
    }
  } catch {
    // Tab may have been closed before the badge update ran.
  }
}

async function setTitle(tabId, title) {
  const target = tabId != null ? { tabId } : {};
  try {
    await chrome.action.setTitle({ title, ...target });
  } catch {
    // Tab may have been closed before the title update ran.
  }
}

function scheduleBadgeReset(tabId) {
  clearBadgeTimer(tabId);
  const key = getTabKey(tabId);
  const timerId = setTimeout(() => {
    badgeTimers.delete(key);
    setBadge(tabId, '');
    setTitle(tabId, DEFAULT_TITLE);
  }, BADGE_CLEAR_DELAY_MS);
  badgeTimers.set(key, timerId);
}

function isShortenableUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function hasOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH);
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [offscreenUrl]
    });
    return contexts.length > 0;
  }
  return false;
}

function copyToClipboard(text) {
  const task = clipboardQueue.then(async () => {
    if (!(await hasOffscreenDocument())) {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_PATH,
        reasons: [chrome.offscreen.Reason.CLIPBOARD],
        justification: 'Copy the shortened TinyURL to the system clipboard.'
      });
    }

    try {
      const response = await chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'copy-to-clipboard',
        text
      });
      if (!response?.ok) {
        throw new Error(response?.error || 'Could not copy to the clipboard.');
      }
    } finally {
      await chrome.offscreen.closeDocument().catch(() => {});
    }
  });

  clipboardQueue = task.catch(() => {});
  return task;
}

async function saveToHistory(originalUrl, tinyUrl) {
  try {
    const { history = [] } = await chrome.storage.local.get(['history']);
    const updated = [
      { originalUrl, tinyUrl, createdAt: Date.now() },
      ...history.filter((entry) => entry.tinyUrl !== tinyUrl)
    ].slice(0, MAX_HISTORY_ITEMS);
    await chrome.storage.local.set({ history: updated });
  } catch (error) {
    console.warn('TinyURL Shortener: could not save history:', error);
  }
}

function formatErrorMessage(error) {
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return 'Request timed out. Please try again.';
  }
  return error?.message || 'Unexpected error shortening URL.';
}

async function shortenUrl(tabId, url, apiKey) {
  const key = getTabKey(tabId);
  if (inFlightTabs.has(key)) {
    return;
  }

  clearBadgeTimer(tabId);

  if (!isShortenableUrl(url)) {
    await setBadge(tabId, 'ERR', '#F44336');
    await setTitle(tabId, 'Only http:// and https:// URLs can be shortened.');
    scheduleBadgeReset(tabId);
    return;
  }

  inFlightTabs.add(key);
  await setBadge(tabId, '...', '#FFA500');
  await setTitle(tabId, 'Shortening URL...');

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    const data = await response.json().catch(() => ({}));
    const shortenedUrl = data.data && data.data.tiny_url;

    if (!response.ok || !shortenedUrl) {
      if (response.status === 401 || response.status === 403) {
        throw new Error('Invalid or unauthorized API key. Check extension Options.');
      }
      if (response.status === 429) {
        throw new Error('TinyURL rate limit exceeded. Try again later.');
      }
      const apiErrors = Array.isArray(data.errors) && data.errors.length
        ? data.errors.join(', ')
        : `HTTP ${response.status}`;
      throw new Error(`TinyURL API error: ${apiErrors}`);
    }

    await copyToClipboard(shortenedUrl);
    await saveToHistory(url, shortenedUrl);

    await setBadge(tabId, 'OK', '#4CAF50');
    await setTitle(tabId, `Copied: ${shortenedUrl}`);
  } catch (error) {
    const message = formatErrorMessage(error);
    await setBadge(tabId, 'ERR', '#F44336');
    await setTitle(tabId, `Error: ${message}`);
    console.error('TinyURL Shortener:', error);
  } finally {
    inFlightTabs.delete(key);
    scheduleBadgeReset(tabId);
  }
}

async function handleShortenRequest(tabId, url) {
  const result = await chrome.storage.local.get(['apiKey']);
  const apiKey = (result.apiKey || '').trim();

  if (!apiKey) {
    await chrome.runtime.openOptionsPage();
    return;
  }

  await shortenUrl(tabId, url, apiKey);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Shorten link with TinyURL',
      contexts: ['link']
    });
  });
});

chrome.action.onClicked.addListener((tab) => {
  handleShortenRequest(tab.id, tab.url);
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_ID && info.linkUrl) {
    handleShortenRequest(tab?.id, info.linkUrl);
  }
});
