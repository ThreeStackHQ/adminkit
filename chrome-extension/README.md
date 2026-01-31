# CodeVier Meeting Recorder

Chrome extension that captures tab audio (Google Meet, Teams, any browser tab) and uploads it to OpsHub for automatic transcription and analysis.

## Install (Developer Mode)

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right)
3. Click **Load unpacked**
4. Select this `chrome-extension/` folder
5. The extension icon appears in your toolbar

## Usage

1. **Open** your meeting tab (Google Meet, Teams, etc.)
2. **Click** the CodeVier Meeting Recorder extension icon
3. (Optional) Enter a meeting title and select language
4. Click **Start Recording** — tab audio capture begins
5. The popup shows a timer and live audio level indicator
6. When done, click **Stop Recording**
7. The audio is uploaded to OpsHub automatically
8. Click the link to view your transcribed meeting

## Settings

Click the ⚙️ gear icon to configure:

- **API URL** — OpsHub API endpoint (default: `https://api.codevier.com`)
- **Default Language** — `nl` (Dutch) or `en` (English)
- **Default Project ID** — Optional UUID to associate meetings with a project

## Technical Details

- **Manifest V3** — Uses modern Chrome extension architecture
- **Tab Capture API** — Records audio directly from the browser tab
- **Offscreen Document** — Keeps recording alive when popup is closed
- **Audio Format** — WebM/Opus (small file size, high quality)
- **Upload** — Multipart form data to `/api/meetings/upload`

## Architecture

```
popup.js  →  background.js  →  offscreen.js
(UI)          (orchestrator)     (recorder + uploader)
```

1. Popup sends start/stop commands to background service worker
2. Background obtains tab capture stream ID and creates offscreen document
3. Offscreen document handles MediaRecorder and API upload
4. State updates flow back: offscreen → background → popup

## File Structure

```
chrome-extension/
├── manifest.json        # Extension manifest (V3)
├── background.js        # Service worker (orchestration)
├── offscreen.html       # Offscreen document shell
├── offscreen.js         # Audio recording + upload logic
├── popup.html           # Extension popup UI
├── popup.js             # Popup state management
├── popup.css            # Dark theme styles
├── icons/
│   ├── icon16.png       # Toolbar icon
│   ├── icon48.png       # Extensions page icon
│   ├── icon128.png      # Chrome Web Store icon
│   └── generate-icons.js # Icon generator script
└── README.md
```

## Requirements

- Chrome 116+ (for Manifest V3 tabCapture support)
- Tab must be active when starting recording
- No build tools needed — plain HTML/JS/CSS
