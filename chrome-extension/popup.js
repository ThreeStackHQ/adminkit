/**
 * CodeVier Meeting Recorder - Popup UI Controller
 * 
 * Manages the popup state machine and communicates with the background
 * service worker for recording orchestration.
 */

// ── DOM Elements ───────────────────────────────────────
const $ = (id) => document.getElementById(id);

const elements = {
  // States
  stateIdle: $('state-idle'),
  stateRecording: $('state-recording'),
  stateUploading: $('state-uploading'),
  stateDone: $('state-done'),
  stateError: $('state-error'),
  stateSettings: $('state-settings'),

  // Idle
  inputTitle: $('input-title'),
  selectLanguage: $('select-language'),
  inputProject: $('input-project'),
  btnStart: $('btn-start'),

  // Recording
  timer: $('timer'),
  levelBar: $('level-bar'),
  btnStop: $('btn-stop'),

  // Uploading
  progressBar: $('progress-bar'),
  progressLabel: $('progress-label'),

  // Done
  meetingTitle: $('meeting-title'),
  linkMeeting: $('link-meeting'),
  btnNew: $('btn-new'),

  // Error
  errorMessage: $('error-message'),
  btnRetry: $('btn-retry'),
  btnBack: $('btn-back'),

  // Settings
  btnSettings: $('btn-settings'),
  btnSettingsBack: $('btn-settings-back'),
  settingsApiUrl: $('settings-api-url'),
  settingsLanguage: $('settings-language'),
  settingsProject: $('settings-project'),
  btnSaveSettings: $('btn-save-settings'),
  settingsSaved: $('settings-saved'),
};

let timerInterval = null;
let recordingStartTime = null;
let previousState = 'idle';

// ── State Management ───────────────────────────────────
function showState(stateName) {
  const allStates = ['idle', 'recording', 'uploading', 'done', 'error', 'settings'];
  
  allStates.forEach(s => {
    const el = $(`state-${s}`);
    if (el) el.style.display = (s === stateName) ? 'block' : 'none';
  });

  // Show/hide settings button based on state
  elements.btnSettings.style.display = (stateName === 'settings') ? 'none' : 'flex';
}

// ── Timer ──────────────────────────────────────────────
function startTimer(startTime) {
  recordingStartTime = startTime;
  updateTimer();
  timerInterval = setInterval(updateTimer, 1000);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimer() {
  if (!recordingStartTime) return;
  const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
  const hours = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const seconds = String(elapsed % 60).padStart(2, '0');
  elements.timer.textContent = `${hours}:${minutes}:${seconds}`;
}

// ── Event Listeners ────────────────────────────────────
elements.btnStart.addEventListener('click', async () => {
  elements.btnStart.disabled = true;
  elements.btnStart.textContent = 'Starting...';

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'start-recording',
      title: elements.inputTitle.value.trim(),
      language: elements.selectLanguage.value,
      projectId: elements.inputProject.value.trim()
    });

    if (!response.success) {
      throw new Error(response.error || 'Failed to start recording');
    }
    // State will be updated via message from background
  } catch (error) {
    showState('error');
    elements.errorMessage.textContent = error.message;
    elements.btnStart.disabled = false;
    elements.btnStart.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="10" r="4"/>
        <rect x="10" y="14" width="4" height="4" rx="1"/>
        <path d="M7 17a5 5 0 0 0 10 0" fill="none" stroke="currentColor" stroke-width="2"/>
      </svg>
      Start Recording`;
  }
});

elements.btnStop.addEventListener('click', async () => {
  elements.btnStop.disabled = true;
  elements.btnStop.textContent = 'Stopping...';

  try {
    await chrome.runtime.sendMessage({ type: 'stop-recording' });
    // State will transition via messages
  } catch (error) {
    elements.btnStop.disabled = false;
    elements.btnStop.textContent = 'Stop Recording';
  }
});

elements.btnNew.addEventListener('click', () => {
  resetToIdle();
});

elements.btnRetry.addEventListener('click', () => {
  showState('uploading');
  elements.progressBar.style.width = '0%';
  elements.progressBar.classList.add('indeterminate');
  elements.progressLabel.textContent = 'Retrying...';
  chrome.runtime.sendMessage({ type: 'retry-upload' });
});

elements.btnBack.addEventListener('click', () => {
  resetToIdle();
});

elements.btnSettings.addEventListener('click', () => {
  previousState = getCurrentState();
  loadSettings();
  showState('settings');
});

elements.btnSettingsBack.addEventListener('click', () => {
  showState(previousState);
});

elements.btnSaveSettings.addEventListener('click', () => {
  saveSettings();
});

// ── Settings ───────────────────────────────────────────
async function loadSettings() {
  const settings = await chrome.storage.local.get(['apiUrl', 'defaultLanguage', 'defaultProject']);
  elements.settingsApiUrl.value = settings.apiUrl || 'https://api.codevier.com';
  elements.settingsLanguage.value = settings.defaultLanguage || 'nl';
  elements.settingsProject.value = settings.defaultProject || '';
}

async function saveSettings() {
  await chrome.storage.local.set({
    apiUrl: elements.settingsApiUrl.value.trim() || 'https://api.codevier.com',
    defaultLanguage: elements.settingsLanguage.value,
    defaultProject: elements.settingsProject.value.trim()
  });

  elements.settingsSaved.style.display = 'block';
  setTimeout(() => {
    elements.settingsSaved.style.display = 'none';
  }, 2000);
}

// ── Helpers ────────────────────────────────────────────
function getCurrentState() {
  const states = ['idle', 'recording', 'uploading', 'done', 'error', 'settings'];
  for (const s of states) {
    const el = $(`state-${s}`);
    if (el && el.style.display !== 'none') return s;
  }
  return 'idle';
}

function resetToIdle() {
  stopTimer();
  elements.btnStart.disabled = false;
  elements.btnStart.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="12" cy="10" r="4"/>
      <rect x="10" y="14" width="4" height="4" rx="1"/>
      <path d="M7 17a5 5 0 0 0 10 0" fill="none" stroke="currentColor" stroke-width="2"/>
    </svg>
    Start Recording`;
  elements.btnStop.disabled = false;
  elements.btnStop.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2"/>
    </svg>
    Stop Recording`;
  elements.levelBar.style.width = '0%';
  elements.progressBar.style.width = '0%';
  elements.progressBar.classList.remove('indeterminate');
  showState('idle');
}

// ── Messages from Background ───────────────────────────
chrome.runtime.onMessage.addListener((message) => {
  switch (message.type) {
    case 'state-update':
      handleStateUpdate(message);
      break;
    case 'audio-level-update':
      elements.levelBar.style.width = `${message.level}%`;
      break;
    case 'upload-progress':
      elements.progressBar.classList.remove('indeterminate');
      elements.progressBar.style.width = `${message.progress}%`;
      elements.progressLabel.textContent = `${message.progress}%`;
      break;
  }
});

function handleStateUpdate(message) {
  switch (message.state) {
    case 'recording':
      showState('recording');
      startTimer(message.startTime);
      break;

    case 'uploading':
      stopTimer();
      showState('uploading');
      elements.progressBar.style.width = '0%';
      elements.progressBar.classList.add('indeterminate');
      elements.progressLabel.textContent = 'Preparing upload...';
      break;

    case 'done':
      stopTimer();
      showState('done');
      if (message.meeting) {
        elements.meetingTitle.textContent = message.meeting.title || 'Meeting';
        if (message.meeting.id) {
          elements.linkMeeting.href = `https://codevier.com/meetings/${message.meeting.id}`;
        }
      }
      break;

    case 'error':
      stopTimer();
      showState('error');
      elements.errorMessage.textContent = message.error || 'An unknown error occurred';
      break;

    case 'idle':
      resetToIdle();
      break;
  }
}

// ── Initialize ─────────────────────────────────────────
async function init() {
  // Load saved settings into idle form
  const settings = await chrome.storage.local.get(['defaultLanguage', 'defaultProject']);
  if (settings.defaultLanguage) {
    elements.selectLanguage.value = settings.defaultLanguage;
  }
  if (settings.defaultProject) {
    elements.inputProject.value = settings.defaultProject;
  }

  // Set default title
  const today = new Date().toLocaleDateString('nl-NL');
  elements.inputTitle.placeholder = `Meeting ${today}`;

  // Check if we're already recording
  try {
    const state = await chrome.runtime.sendMessage({ type: 'get-state' });
    if (state && state.isRecording) {
      showState('recording');
      startTimer(state.startTime);
    }
  } catch (e) {
    // Background not ready yet, stay in idle
  }
}

init();
