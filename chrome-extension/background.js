/**
 * OpsHub Meeting Recorder — Background Service Worker
 * 
 * Manages recording state, badge updates, and coordinates between
 * the popup UI and the offscreen document that does actual recording.
 */

// ── State ──────────────────────────────────────────────────────────────────────
let recordingState = {
  isRecording: false,
  tabId: null,
  tabTitle: '',
  startTime: null,
  streamId: null
};

// ── Badge helpers ──────────────────────────────────────────────────────────────
function setBadgeRecording() {
  chrome.action.setBadgeText({ text: 'REC' });
  chrome.action.setBadgeBackgroundColor({ color: '#e53935' });
}

function clearBadge() {
  chrome.action.setBadgeText({ text: '' });
}

// ── Offscreen document management ──────────────────────────────────────────────
async function ensureOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL('offscreen.html')]
  });
  if (existingContexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Recording tab audio via MediaRecorder'
  });
}

async function closeOffscreenDocument() {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL('offscreen.html')]
  });
  if (existingContexts.length > 0) {
    await chrome.offscreen.closeDocument();
  }
}

// ── Message handler ────────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'get-state':
      sendResponse({ ...recordingState });
      return false;

    case 'start-recording':
      handleStartRecording(message)
        .then(result => sendResponse(result))
        .catch(err => sendResponse({ success: false, error: err.message }));
      return true; // async

    case 'stop-recording':
      handleStopRecording()
        .then(result => sendResponse(result))
        .catch(err => sendResponse({ success: false, error: err.message }));
      return true; // async

    case 'recording-stopped':
      // Offscreen doc signals recording has stopped and audio is ready
      recordingState.isRecording = false;
      recordingState.tabId = null;
      recordingState.startTime = null;
      recordingState.streamId = null;
      clearBadge();
      // Forward to popup if open
      chrome.runtime.sendMessage({
        type: 'recording-data-ready',
        audioBase64: message.audioBase64,
        mimeType: message.mimeType
      }).catch(() => { /* popup might be closed */ });
      sendResponse({ success: true });
      return false;

    case 'upload-complete':
      // Forward upload result to popup
      chrome.runtime.sendMessage({
        type: 'upload-result',
        success: message.success,
        error: message.error,
        meetingId: message.meetingId
      }).catch(() => {});
      sendResponse({ success: true });
      return false;
  }
});

// ── Start recording flow ───────────────────────────────────────────────────────
async function handleStartRecording(message) {
  if (recordingState.isRecording) {
    return { success: false, error: 'Already recording' };
  }

  const tabId = message.tabId;
  const tabTitle = message.tabTitle || 'Unknown Tab';

  // Get a stream ID for the tab
  const streamId = await new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(id);
      }
    });
  });

  // Ensure offscreen document exists
  await ensureOffscreenDocument();

  // Tell offscreen document to start recording
  await chrome.runtime.sendMessage({
    type: 'offscreen-start-recording',
    streamId: streamId,
    tabId: tabId
  });

  // Update state
  recordingState.isRecording = true;
  recordingState.tabId = tabId;
  recordingState.tabTitle = tabTitle;
  recordingState.startTime = Date.now();
  recordingState.streamId = streamId;

  setBadgeRecording();

  return { success: true, startTime: recordingState.startTime };
}

// ── Stop recording flow ────────────────────────────────────────────────────────
async function handleStopRecording() {
  if (!recordingState.isRecording) {
    return { success: false, error: 'Not recording' };
  }

  // Tell offscreen document to stop
  await chrome.runtime.sendMessage({
    type: 'offscreen-stop-recording'
  });

  return { success: true };
}

// ── Cleanup on tab close ───────────────────────────────────────────────────────
chrome.tabs.onRemoved.addListener((tabId) => {
  if (recordingState.isRecording && recordingState.tabId === tabId) {
    handleStopRecording().catch(console.error);
  }
});

// ── Init ───────────────────────────────────────────────────────────────────────
clearBadge();
console.log('[OpsHub Recorder] Background service worker loaded');
