// offscreen.js
// Handles clipboard writes for the MV3 service worker via a dedicated offscreen document.

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== 'offscreen' || message?.type !== 'copy-to-clipboard') {
    return;
  }

  try {
    const textarea = document.getElementById('clipboard-target');
    textarea.value = message.text;
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.value = '';
    sendResponse({ ok });
  } catch (error) {
    sendResponse({ ok: false, error: error.message });
  }
});
