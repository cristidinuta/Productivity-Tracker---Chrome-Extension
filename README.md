# Productivity Tracker (Chrome Extension)

A minimal, privacy-friendly Chrome extension that tracks time spent on websites and includes a Pomodoro timer that keeps running in the background.

Built during the Claude Code event in Buenos Aires, Argentina.

## Features

- Website time tracking with daily breakdown
- Auto-categorization: productive, unproductive, neutral (editable in `background.js`)
- Alerts after N minutes on unproductive sites (default: 3 minutes)
- Pomodoro timer with background execution (continues after closing popup)
- Session notifications and automatic logging to daily stats
- Daily report with productivity score

## Screens

- Popup: shows today’s totals, productivity score, top sites, and quick actions
- Pomodoro: start/pause/reset, cycle indicator, stats, and history

## How It Works

- The background service worker tracks active tab time and writes to `chrome.storage.local`.
- Pomodoro timer is managed in the background using alarms; the UI simply reflects state.
- Data is stored locally only; there is no remote backend.

## Install Locally

1. Clone or download this repository
2. In Chrome, open `chrome://extensions` and enable Developer Mode
3. Click "Load unpacked" and select this folder
4. Open the extension popup from the toolbar

## Development

- Manifest V3, background service worker: `background.js`
- Popup UI logic: `popup.js` / `popup.html`
- Pomodoro UI logic: `pomodoro.js` / `pomodoro.html` (background-driven)
- Content script (activity pings): `content.js`

### Edit Categories and Threshold
- Edit `DEFAULT_CATEGORIES` and `TIME_LIMIT_MINUTES` in `background.js`.

### Pomodoro Behavior
- Configurable durations: work, short break, long break
- Background state stored under `pomodoroState`, `pomodoroConfig`, `pomodoroStats`
- Completion triggers a notification and logs as `pomodoro.timer` in daily stats

## Permissions

- `tabs`, `storage`, `notifications`, `alarms`, `scripting`, `<all_urls>`

## Privacy

- All data is stored locally using `chrome.storage.local`.
- No network calls or analytics.

## Publish

This is a standard MV3 extension; to publish on the Chrome Web Store you’ll need to:
- Package this directory as a ZIP
- Create a listing with screenshots and description
- Upload and submit for review

## License

MIT — see `LICENSE` for details.
