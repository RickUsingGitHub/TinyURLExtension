// options.js

document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('options-form');
  const apiKeyInput = document.getElementById('api-key');
  const toggleVisibilityButton = document.getElementById('toggle-visibility');
  const testApiKeyButton = document.getElementById('test-api-key');
  const statusMessageElement = document.getElementById('status-message');
  const historyList = document.getElementById('history-list');
  const historyEmpty = document.getElementById('history-empty');
  const clearHistoryButton = document.getElementById('clear-history');

  let statusTimer = null;

  function showStatus(message, type = 'info', durationMs = 3500) {
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }

    statusMessageElement.textContent = message;
    statusMessageElement.className = type;

    if (durationMs > 0) {
      statusTimer = setTimeout(() => {
        statusMessageElement.textContent = '';
        statusMessageElement.className = '';
        statusTimer = null;
      }, durationMs);
    }
  }

  function renderHistory(history = []) {
    historyList.textContent = '';
    const hasItems = Array.isArray(history) && history.length > 0;
    historyEmpty.hidden = hasItems;
    clearHistoryButton.hidden = !hasItems;

    for (const entry of history) {
      if (!entry || typeof entry.tinyUrl !== 'string') continue;

      const li = document.createElement('li');
      li.className = 'history-item';

      const urlsDiv = document.createElement('div');
      urlsDiv.className = 'history-urls';

      const tinyLink = document.createElement('a');
      tinyLink.className = 'history-tiny';
      tinyLink.href = entry.tinyUrl;
      tinyLink.target = '_blank';
      tinyLink.rel = 'noopener noreferrer';
      tinyLink.textContent = entry.tinyUrl;
      tinyLink.title = entry.tinyUrl;

      const originalSpan = document.createElement('span');
      originalSpan.className = 'history-original';
      originalSpan.textContent = entry.originalUrl || '';
      originalSpan.title = entry.originalUrl || '';

      urlsDiv.append(tinyLink, originalSpan);

      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.className = 'small';
      copyButton.textContent = 'Copy';
      copyButton.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(entry.tinyUrl);
          copyButton.textContent = 'Copied';
          setTimeout(() => {
            copyButton.textContent = 'Copy';
          }, 1500);
        } catch {
          showStatus('Could not copy link to clipboard.', 'error');
        }
      });

      li.append(urlsDiv, copyButton);
      historyList.append(li);
    }
  }

  // Load initial state from storage
  const { apiKey = '', history = [] } = await chrome.storage.local.get(['apiKey', 'history']);
  apiKeyInput.value = apiKey;
  renderHistory(history);

  // Keep history in sync if updated while Options is open
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.history) {
      renderHistory(changes.history.newValue || []);
    }
  });

  // Toggle API token visibility
  toggleVisibilityButton.addEventListener('click', () => {
    const isPassword = apiKeyInput.type === 'password';
    apiKeyInput.type = isPassword ? 'text' : 'password';
    toggleVisibilityButton.textContent = isPassword ? 'Hide' : 'Show';
    toggleVisibilityButton.setAttribute(
      'aria-label',
      isPassword ? 'Hide API token' : 'Show API token'
    );
  });

  // Save (or clear) API key on form submit
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const trimmedKey = apiKeyInput.value.trim();
    apiKeyInput.value = trimmedKey;

    if (!trimmedKey) {
      await chrome.storage.local.remove('apiKey');
      showStatus('API token cleared.', 'info');
      return;
    }

    await chrome.storage.local.set({ apiKey: trimmedKey });
    showStatus('API token saved.', 'success');
  });

  // Validate API key against TinyURL without creating a short link
  testApiKeyButton.addEventListener('click', async () => {
    const trimmedKey = apiKeyInput.value.trim();
    if (!trimmedKey) {
      showStatus('Enter an API token first.', 'error');
      return;
    }

    testApiKeyButton.disabled = true;
    showStatus('Testing API token...', 'info', 0);

    try {
      const response = await fetch('https://api.tinyurl.com/urls/available/count', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${trimmedKey}`
        },
        signal: AbortSignal.timeout(10000)
      });

      if (response.ok) {
        showStatus('API token is valid.', 'success');
      } else if (response.status === 403) {
        showStatus('API token is valid (create-only permissions).', 'success');
      } else if (response.status === 401) {
        showStatus('Invalid API token (401 Unauthorized).', 'error');
      } else {
        showStatus(`Unexpected response from TinyURL (HTTP ${response.status}).`, 'error');
      }
    } catch (error) {
      const msg = error?.name === 'TimeoutError'
        ? 'Connection to TinyURL timed out.'
        : 'Could not reach TinyURL API.';
      showStatus(msg, 'error');
    } finally {
      testApiKeyButton.disabled = false;
    }
  });

  // Clear recent URLs
  clearHistoryButton.addEventListener('click', async () => {
    await chrome.storage.local.remove('history');
    renderHistory([]);
    showStatus('History cleared.', 'info');
  });
});
