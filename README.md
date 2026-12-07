# TinyURL Shortener Chrome Extension

This Chrome extension shortens the current tab's URL (or any right-clicked link) using the TinyURL API and copies the shortened link directly to your clipboard.

## Features

- **One-click shortening:** Click the toolbar icon or press `Alt+Shift+S` to shorten the current tab's URL.
- **Right-click links:** Right-click any hyperlink on a page and choose **Shorten link with TinyURL**.
- **Reliable clipboard copying:** Uses an MV3 offscreen document so copying works on `http://` pages, PDFs, and even if you switch tabs while shortening.
- **Clear feedback:** Shows `...` while shortening, `OK` (green) when copied, or `ERR` (red) on failure—hover the toolbar icon to see the copied URL or error details.
- **Options & history:** Masked API token input with Show/Hide toggle, a **Test Key** button, and a list of your 10 most recent shortened URLs for quick re-copying.

## How to Install

1. **Download the code:** Clone this repository or download it as a ZIP file and unzip it.
2. **Open Chrome Extensions:** In Chrome, navigate to `chrome://extensions`.
3. **Enable Developer Mode:** Turn on the **Developer mode** toggle in the top-right corner.
4. **Load the extension:**
   - Click **Load unpacked**.
   - Select the directory where you saved the code.
5. The extension is now installed!

## How to Use

1. **Get a TinyURL API Token:** Generate a free API token in your [TinyURL API Settings](https://tinyurl.com/app/settings/api).
2. **Set the API Token:**
   - Right-click the extension icon in your toolbar and select **Options** (or simply click the icon once before setting a token).
   - Paste your API token, optionally click **Test Key**, and click **Save** (or press `Enter`).
3. **Shorten a URL:**
   - Click the extension icon, press `Alt+Shift+S`, or right-click any link and choose **Shorten link with TinyURL**.
4. The shortened URL is automatically copied to your clipboard. Only `http://` and `https://` URLs can be shortened; internal browser pages (`chrome://…`) show `ERR`.
