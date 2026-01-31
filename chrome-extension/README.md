# OpsHub Meeting Recorder — Chrome Extension

Record audio from any browser tab (Google Meet, Zoom, Teams, etc.) and automatically upload it to CodeVier OpsHub for transcription and AI analysis.

## Features

- 🎙️ **Tab Audio Capture** — Records audio from the active browser tab
- ⏱️ **Live Timer** — Shows recording duration with visual indicator
- 🚀 **Auto-Upload** — Sends recording to OpsHub API when you stop
- 📋 **Project Selection** — Optionally assign to an OpsHub project
- 🔴 **Badge Indicator** — "REC" badge on the extension icon while recording
- ⚙️ **Configurable** — Set API URL and key in the settings page

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select this `chrome-extension` folder
5. The extension icon should appear in your toolbar

## Setup

1. Click the extension icon → **Settings** (or right-click icon → Options)
2. Enter your **API URL** (default: `https://api.codevier.com`)
3. Enter your **API Key** (your X-Quint-Key token)
4. Click **Save Settings**

## Usage

1. Open a meeting in your browser (Google Meet, Zoom web, etc.)
2. Click the OpsHub Recorder extension icon
3. Optionally set a **meeting title** and **project**
4. Click **Start Recording**
5. The extension will capture all audio from the tab
6. When done, click **Stop Recording**
7. The recording is automatically uploaded to OpsHub
8. OpsHub will transcribe (Whisper) → analyze (AI) → create action items

## How It Works

```
Tab Audio → chrome.tabCapture → MediaRecorder (webm/opus)
                                      ↓
                                Stop Recording
                                      ↓
                            POST /api/meetings/upload
                                      ↓
                        OpsHub: Whisper → AI → Action Items
```

### Technical Details

- **Manifest V3** with offscreen document for recording
- **MediaRecorder API** with `audio/webm;codecs=opus` codec
- Audio captured via `chrome.tabCapture.getMediaStreamId()`
- Recording happens in an offscreen document (required since service workers can't use MediaRecorder)
- Settings stored in `chrome.storage.sync` (synced across Chrome installations)

## Files

```
chrome-extension/
├── manifest.json          # Extension manifest (V3)
├── background.js          # Service worker — manages state + badge
├── offscreen.html/js      # Offscreen doc — actual MediaRecorder
├── popup.html/css/js      # Popup UI — controls + upload
├── options.html/js        # Settings page
├── icons/                 # Extension icons (16/48/128px)
└── README.md              # This file
```

## API Integration

The extension uploads to:

```
POST {apiUrl}/api/meetings/upload
Headers:
  X-Quint-Key: {apiKey}
Body (multipart/form-data):
  audio: <file.webm>
  title: "Meeting DD-MM-YYYY"
  language: "nl"
  projectId: <optional>
```

Projects are fetched from:
```
GET {apiUrl}/api/projects
Headers:
  X-Quint-Key: {apiKey}
```

## Requirements

- Chrome 116+ (for offscreen document API)
- Valid OpsHub API key

## Troubleshooting

**"API key not configured"**
→ Click Settings and enter your API key

**Recording doesn't start**
→ Make sure you're on a regular webpage (not chrome:// pages)
→ Check that the tab has audio playing

**Upload fails**
→ Verify your API URL and key in Settings
→ Check that the OpsHub server is reachable
→ Maximum file size is 500MB

**No audio in recording**
→ Ensure the meeting/tab is actually producing audio
→ Try unmuting the tab if it's muted
