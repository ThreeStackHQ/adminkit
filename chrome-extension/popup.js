/**
 * OpsHub Meeting Recorder — Popup UI
 */

// ── DOM refs ───────────────────────────────────────────────────────────────────
const $tabName = document.getElementById('tab-name');
const $meetingTitle = document.getElementById('meeting-title');
const $projectSelect = document.getElementById('project-select');
const $btnRecord = document.getElementById('btn-record');
const $btnRecordText = document.getElementById('btn-record-text');
const $timer = document.getElementById('timer');
const $timerText = document.getElementById('timer-text');
const $uploadStatus = document.getElementById('upload-status');
const $uploadSpinner = document.getElementById('upload-spinner');
const $uploadDone = document.getElementById('upload-done');
const $uploadError = document.getElementById('upload-error');
const $uploadErrorText = document.getElementById('upload-error-text');
const $opshubLink = document.getElementById('opshub-link');
const $btnRetry = document.getElementById('btn-retry');
const $setupRequired = document.getElementById('setup-required');
const $btnOpenOptions = document.getElementById('btn-open-options');
const $meetingDetails = document.getElementById('meeting-details');

// ── State ──────────────────────────────────────────────────────────────────────
let currentTab = null;
let timerInterval = null;
let pendingAudioBase64 = null;
let pendingMimeType = null;
let settings = { apiUrl: '', apiKey: '' };

// ── Init ───────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  // Load settings
  const stored = await chrome.storage.sync.get(['apiUrl', 'apiKey']);
  settings.apiUrl = stored.apiUrl || 'https://api.codevier.com';
  settings.apiKey = stored.apiKey || '';

  if (!settings.apiKey) {
    $setupRequired.style.display = 'block';
  }

  // Get current tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab;
  $tabName.textContent = tab.title || 'Unknown Tab';

  // Set default meeting title
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  $meetingTitle.placeholder = `Meeting ${dd}-${mm}-${yyyy}`;

  // Load projects
  loadProjects();

  // Get current recording state
  chrome.runtime.sendMessage({ type: 'get-state' }, (state) => {
    if (state && state.isRecording) {
      enterRecordingState(state.startTime);
    }
  });

  // Listen for messages from background
  chrome.runtime.onMessage.addListener(handleBackgroundMessage);
});

// ── Projects ───────────────────────────────────────────────────────────────────
async function loadProjects() {
  if (!settings.apiKey) return;

  try {
    const resp = await fetch(`${settings.apiUrl}/api/projects`, {
      headers: { 'X-Quint-Key': settings.apiKey }
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    if (data.projects && data.projects.length > 0) {
      data.projects.forEach(project => {
        const opt = document.createElement('option');
        opt.value = project.id || project._id;
        opt.textContent = project.name || project.title || project.id;
        $projectSelect.appendChild(opt);
      });
    }
  } catch (err) {
    console.warn('[OpsHub] Failed to load projects:', err.message);
  }
}

// ── Event handlers ─────────────────────────────────────────────────────────────
$btnRecord.addEventListener('click', () => {
  if ($btnRecord.classList.contains('recording')) {
    stopRecording();
  } else {
    startRecording();
  }
});

$btnOpenOptions.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById('footer-options').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

$btnRetry.addEventListener('click', () => {
  if (pendingAudioBase64) {
    uploadRecording(pendingAudioBase64, pendingMimeType);
  }
});

// ── Recording ──────────────────────────────────────────────────────────────────
function startRecording() {
  if (!currentTab) return;

  $btnRecord.disabled = true;
  $btnRecordText.textContent = 'Starting...';

  chrome.runtime.sendMessage({
    type: 'start-recording',
    tabId: currentTab.id,
    tabTitle: currentTab.title
  }, (response) => {
    $btnRecord.disabled = false;
    if (response && response.success) {
      enterRecordingState(response.startTime);
    } else {
      $btnRecordText.textContent = 'Start Recording';
      const errMsg = response?.error || 'Failed to start recording';
      showError(errMsg);
    }
  });
}

function stopRecording() {
  $btnRecord.disabled = true;
  $btnRecordText.textContent = 'Stopping...';

  chrome.runtime.sendMessage({ type: 'stop-recording' }, (response) => {
    if (response && response.success) {
      exitRecordingState();
      // Wait for audio data from background
      showUploading();
    } else {
      $btnRecord.disabled = false;
      $btnRecordText.textContent = 'Stop Recording';
    }
  });
}

// ── UI State transitions ───────────────────────────────────────────────────────
function enterRecordingState(startTime) {
  $btnRecord.classList.add('recording');
  $btnRecordText.textContent = 'Stop Recording';
  $timer.style.display = 'flex';
  $meetingDetails.style.display = 'none';

  // Start timer
  const start = startTime || Date.now();
  updateTimer(start);
  timerInterval = setInterval(() => updateTimer(start), 1000);
}

function exitRecordingState() {
  $btnRecord.classList.remove('recording');
  $btnRecordText.textContent = 'Start Recording';
  $timer.style.display = 'none';
  $btnRecord.style.display = 'none';

  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function updateTimer(startTime) {
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const h = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const s = String(elapsed % 60).padStart(2, '0');
  $timerText.textContent = `${h}:${m}:${s}`;
}

function showUploading() {
  $uploadStatus.style.display = 'block';
  $uploadSpinner.style.display = 'flex';
  $uploadDone.style.display = 'none';
  $uploadError.style.display = 'none';
}

function showUploadDone(meetingId) {
  $uploadSpinner.style.display = 'none';
  $uploadDone.style.display = 'block';
  if (meetingId) {
    $opshubLink.href = `${settings.apiUrl}/meetings/${meetingId}`;
    $opshubLink.style.display = 'inline-flex';
  } else {
    $opshubLink.style.display = 'none';
  }
}

function showError(message) {
  $uploadStatus.style.display = 'block';
  $uploadSpinner.style.display = 'none';
  $uploadError.style.display = 'block';
  $uploadErrorText.textContent = `❌ ${message}`;
}

// ── Handle messages from background ────────────────────────────────────────────
function handleBackgroundMessage(message) {
  if (message.type === 'recording-data-ready') {
    pendingAudioBase64 = message.audioBase64;
    pendingMimeType = message.mimeType;
    uploadRecording(message.audioBase64, message.mimeType);
  }
  if (message.type === 'upload-result') {
    if (message.success) {
      showUploadDone(message.meetingId);
    } else {
      showError(message.error || 'Upload failed');
    }
  }
}

// ── Upload ─────────────────────────────────────────────────────────────────────
async function uploadRecording(audioBase64, mimeType) {
  showUploading();

  try {
    // Convert base64 data URL to blob
    const resp = await fetch(audioBase64);
    const blob = await resp.blob();

    // Build form data
    const formData = new FormData();
    formData.append('audio', blob, `meeting-${Date.now()}.webm`);

    const title = $meetingTitle.value || $meetingTitle.placeholder;
    formData.append('title', title);
    formData.append('language', 'nl');

    const projectId = $projectSelect.value;
    if (projectId) {
      formData.append('projectId', projectId);
    }

    // Upload
    const uploadResp = await fetch(`${settings.apiUrl}/api/meetings/upload`, {
      method: 'POST',
      headers: {
        'X-Quint-Key': settings.apiKey
      },
      body: formData
    });

    if (!uploadResp.ok) {
      const errText = await uploadResp.text();
      throw new Error(`Upload failed (${uploadResp.status}): ${errText}`);
    }

    const result = await uploadResp.json();
    showUploadDone(result.meetingId || result.id || result._id);
    pendingAudioBase64 = null;
    pendingMimeType = null;

  } catch (err) {
    console.error('[OpsHub] Upload error:', err);
    showError(err.message);
  }
}
