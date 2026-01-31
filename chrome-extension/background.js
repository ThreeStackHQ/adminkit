/**
 * CodeVier Meeting Recorder - Background Service Worker
 * 
 * Orchestrates tab audio capture via offscreen document.
 * Flow: popup → background → offscreen (recording + upload)
 */

// ── State ──────────────────────────────────────────────
let recordingState = {
  isRecording: false,
  tabId: null,
  startTime: null,
  title: '',
  language: 'nl',
  projectId: '',
  lastError: null,
  lastMeeting: null
};

// ── Offscreen Document Management ──────────────────────
async function ensureOffscreenDocument() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT']
  });
  if (contexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
    justification: 'Recording tab audio for meeting transcription'
  });
}

async function closeOffscreenDocument() {
  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT']
    });
    if (contexts.length > 0) {
      await chrome.offscreen.closeDocument();
    }
  } catch (e) {
    // Already closed
  }
}

// ── Message Handling ───────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'start-recording':
      handleStartRecording(message).then(sendResponse);
      return true;

    case 'stop-recording':
      handleStopRecording().then(sendResponse);
      return true;

    case 'retry-upload':
      forwardToOffscreen({ type: 'offscreen-retry-upload' });
      sendResponse({ success: true });
      return false;

    case 'get-state':
      sendResponse({
        ...recordingState,
        state: recordingState.isRecording ? 'recording' : 'idle'
      });
      return false;

    // ── Messages from offscreen document ───
    case 'recording-started':
      recordingState.isRecording = true;
      recordingState.startTime = Date.now();
      recordingState.lastError = null;
      broadcastToPopup({ type: 'state-update', state: 'recording', startTime: recordingState.startTime });
      sendResponse({ success: true });
      return false;

    case 'audio-level':
      broadcastToPopup({ type: 'audio-level-update', level: message.level });
      return false;

    case 'upload-progress':
      broadcastToPopup({ type: 'upload-progress', progress: message.progress });
      return false;

    case 'upload-complete':
      recordingState.isRecording = false;
      recordingState.startTime = null;
      recordingState.tabId = null;
      recordingState.lastMeeting = message.meeting;
      recordingState.lastError = null;
      broadcastToPopup({ type: 'state-update', state: 'done', meeting: message.meeting });
      closeOffscreenDocument();
      sendResponse({ success: true });
      return false;

    case 'upload-error':
      recordingState.isRecording = false;
      recordingState.startTime = null;
      recordingState.lastError = message.error;
      broadcastToPopup({ type: 'state-update', state: 'error', error: message.error });
      sendResponse({ success: true });
      return false;

    case 'recording-error':
      recordingState.isRecording = false;
      recordingState.startTime = null;
      recordingState.tabId = null;
      recordingState.lastError = message.error;
      broadcastToPopup({ type: 'state-update', state: 'error', error: message.error });
      closeOffscreenDocument();
      sendResponse({ success: true });
      return false;

    case 'uploading':
      broadcastToPopup({ type: 'state-update', state: 'uploading' });
      return false;
  }
});

// ── Start Recording ────────────────────────────────────
async function handleStartRecording(message) {
  try {
    // Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('No active tab found');

    recordingState.tabId = tab.id;
    recordingState.title = message.title || `Meeting ${new Date().toLocaleDateString('nl-NL')}`;
    recordingState.language = message.language || 'nl';
    recordingState.projectId = message.projectId || '';
    recordingState.lastError = null;
    recordingState.lastMeeting = null;

    // Get a media stream ID for the active tab
    const streamId = await chrome.tabCapture.getMediaStreamId({
      targetTabId: tab.id
    });

    // Ensure offscreen document exists
    await ensureOffscreenDocument();

    // Get settings for the offscreen document
    const settings = await chrome.storage.local.get(['apiUrl', 'defaultLanguage']);

    // Tell offscreen document to start recording
    forwardToOffscreen({
      type: 'offscreen-start-recording',
      streamId: streamId,
      title: recordingState.title,
      language: recordingState.language || settings.defaultLanguage || 'nl',
      projectId: recordingState.projectId,
      apiUrl: settings.apiUrl || 'https://api.codevier.com'
    });

    return { success: true };
  } catch (error) {
    recordingState.isRecording = false;
    recordingState.tabId = null;
    return { success: false, error: error.message };
  }
}

// ── Stop Recording ─────────────────────────────────────
async function handleStopRecording() {
  try {
    forwardToOffscreen({ type: 'offscreen-stop-recording' });
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ── Utilities ──────────────────────────────────────────
function broadcastToPopup(message) {
  chrome.runtime.sendMessage(message).catch(() => {
    // Popup is closed, that's fine
  });
}

function forwardToOffscreen(message) {
  chrome.runtime.sendMessage(message).catch(() => {
    // Offscreen document might not be ready yet
  });
}

// ── Tab Close Detection ────────────────────────────────
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === recordingState.tabId && recordingState.isRecording) {
    console.log('[background] Recorded tab was closed, stopping recording');
    handleStopRecording();
  }
});
