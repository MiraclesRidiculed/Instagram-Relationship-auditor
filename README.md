# Instagram Relationship Audit

> Local-only Chromium extension that scans your Instagram followers & following lists and reveals who doesn't follow you back — no server, no password, no API keys.

## Features

- 🔍 **Not Following Back** — accounts you follow that don't follow you back
- 👻 **You Don't Follow Back** — accounts that follow you but you don't return the follow
- 🤝 **Mutuals** — accounts with a mutual follow relationship
- 📋 **Full Lists** — browse your complete followers and following lists
- 💾 **Export JSON** — save scan results locally for your own records
- 🔒 **100% Local** — no backend, no data leaves your browser

## What This Is

- A browser extension for **Chrome, Edge, Brave**, or any Chromium-based browser
- A local scanner that reads the Instagram web UI from your logged-in session
- Zero-backend — your password is never asked for or stored

## What This Is Not

- An official Instagram API integration
- A guaranteed-stable tool if Instagram changes its web UI
- A solution for extremely large accounts (scrolling thousands of entries may take a while)

## Install

1. Open `chrome://extensions` (or `edge://extensions` for Edge).
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the folder containing `manifest.json`.

## Usage

1. Open [instagram.com](https://www.instagram.com/) and log in.
2. Navigate to your own profile page.
3. Click the extension icon in your toolbar.
4. Confirm the username shown in the panel (or type it manually).
5. Click **Scan followers + following**.

The extension opens the followers and following lists, scrolls through them automatically, compares the results, and stores the latest scan in local extension storage.

## How It Works

The extension injects a content script into the Instagram page. When you start a scan it:

1. Opens the followers list (dialog or route-based view)
2. Scrolls through and collects every username
3. Closes the list, then repeats for following
4. Compares both lists and categorises each account
5. Persists results to `chrome.storage.local`

All processing happens inside your browser tab — nothing is sent externally.

## Project Structure

```
manifest.json    — Extension manifest (Manifest V3)
background.js    — Service worker: listens for the toolbar icon click
content.js       — Content script: UI panel, scanning engine, DOM helpers
```

## Notes

- The scan reads Instagram's current DOM structure. If Instagram ships a major UI redesign, the selectors may need updating.
- If the username field is empty, type your handle manually or click **Use current page** while on your profile.
- Exported JSON stays entirely on your machine.

## License

This project is licensed under the [MIT License](LICENSE).
