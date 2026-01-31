/**
 * CodeVier Meeting Recorder - Offscreen Document
 * 
 * Handles the actual audio capture (MediaRecorder) and upload.
 * Runs in the background, survives popup close.
 */

let mediaRecorder = null;
let audioChunks = [];
let audioStream = null;
let audioContext = null;
let analyserNode = null;
let levelInterval = null;
let lastBlob = null;

// Recording metadata (set on start, used on upload)
let meta = {
  title: '',
  language: 'nl',
  projectId: '',
  apiUrl: 'https://api.codevier.com'
};

// ── Message Handling ───────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'offscreen-start-recording':
      startRecording(message);
      break;
    case 'offscreen-stop-recording':
      stopRecording();
      break;
    case 'offscreen-retry-upload':
      retryUpload();
      break;
  }
});

// ── Start Recording ────────────────────────────────────
async function startRecording({ streamId, title, language, projectId, apiUrl }) {
  try {
    meta = { title, language, projectId, apiUrl };

    // Get the media stream from the tab capture stream ID
    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: streamId
        }
      }
    });

    // Set up audio analysis for level monitoring
    audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(audioStream);
    analyserNode = audioContext.createAnalyser();
    analyserNode.fftSize = 256;
    source.connect(analyserNode);

    // Also connect to destination so tab audio keeps playing
    // (tabCapture may redirect audio away from speakers)
    source.connect(audioContext.destination);

    // Send audio levels to popup every 100ms
    levelInterval = setInterval(sendAudioLevel, 100);

    // Create MediaRecorder
    audioChunks = [];
    lastBlob = null;

    const mimeType = 'audio/webm;codecs=opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      throw new Error(`MIME type ${mimeType} is not supported in this browser`);
    }

    mediaRecorder = new MediaRecorder(audioStream, { mimeType });

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = handleRecordingStop;

    mediaRecorder.onerror = (event) => {
      cleanup();
      chrome.runtime.sendMessage({
        type: 'recording-error',
        error: event.error?.message || 'MediaRecorder error'
      });
    };

    // Collect chunks every second
    mediaRecorder.start(1000);

    // Notify background that recording has started
    chrome.runtime.sendMessage({ type: 'recording-started' });

  } catch (error) {
    cleanup();
    chrome.runtime.sendMessage({
      type: 'recording-error',
      error: error.message
    });
  }
}

// ── Stop Recording ─────────────────────────────────────
function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

// ── Handle Recording Stop → Upload ─────────────────────
async function handleRecordingStop() {
  // Stop level monitoring
  clearInterval(levelInterval);
  levelInterval = null;

  // Stop all tracks
  if (audioStream) {
    audioStream.getTracks().forEach(track => track.stop());
    audioStream = null;
  }
  if (audioContext) {
    try { audioContext.close(); } catch (e) {}
    audioContext = null;
    analyserNode = null;
  }

  // Build the final audio blob
  lastBlob = new Blob(audioChunks, { type: 'audio/webm;codecs=opus' });
  audioChunks = [];

  // Check minimum size (empty recordings)
  if (lastBlob.size < 1000) {
    chrome.runtime.sendMessage({
      type: 'upload-error',
      error: 'Recording is too short or empty. Please try again.'
    });
    return;
  }

  // Upload
  await uploadBlob(lastBlob);
}

// ── Upload to OpsHub API ───────────────────────────────
async function uploadBlob(blob) {
  // Notify: uploading started
  chrome.runtime.sendMessage({ type: 'uploading' });

  try {
    const formData = new FormData();
    formData.append('audio', blob, `meeting-${Date.now()}.webm`);
    formData.append('title', meta.title);
    formData.append('language', meta.language);
    if (meta.projectId) {
      formData.append('projectId', meta.projectId);
    }

    // Use XMLHttpRequest for upload progress
    const result = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          chrome.runtime.sendMessage({ type: 'upload-progress', progress }).catch(() => {});
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch (e) {
            reject(new Error('Invalid response from server'));
          }
        } else {
          reject(new Error(`Upload failed (HTTP ${xhr.status}): ${xhr.statusText}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error - check your connection'));
      xhr.ontimeout = () => reject(new Error('Upload timed out'));
      xhr.timeout = 300000; // 5 minutes

      xhr.open('POST', `${meta.apiUrl}/api/meetings/upload`);
      xhr.send(formData);
    });

    // Success
    chrome.runtime.sendMessage({
      type: 'upload-complete',
      meeting: result.meeting || { id: null, title: meta.title, status: 'processing' }
    });

  } catch (error) {
    chrome.runtime.sendMessage({
      type: 'upload-error',
      error: error.message
    });
  }
}

// ── Retry Upload ───────────────────────────────────────
async function retryUpload() {
  if (lastBlob) {
    await uploadBlob(lastBlob);
  } else {
    chrome.runtime.sendMessage({
      type: 'upload-error',
      error: 'No recording available to retry. Please record again.'
    });
  }
}

// ── Audio Level Monitor ────────────────────────────────
function sendAudioLevel() {
  if (!analyserNode) return;

  const dataArray = new Uint8Array(analyserNode.frequencyBinCount);
  analyserNode.getByteFrequencyData(dataArray);

  // Calculate RMS-like average for a smoother level indicator
  const sum = dataArray.reduce((a, b) => a + b, 0);
  const average = sum / dataArray.length;
  const level = Math.min(100, Math.round((average / 128) * 100));

  chrome.runtime.sendMessage({ type: 'audio-level', level }).catch(() => {});
}

// ── Cleanup ────────────────────────────────────────────
function cleanup() {
  if (levelInterval) {
    clearInterval(levelInterval);
    levelInterval = null;
  }
  if (audioStream) {
    audioStream.getTracks().forEach(track => track.stop());
    audioStream = null;
  }
  if (audioContext) {
    try { audioContext.close(); } catch (e) {}
    audioContext = null;
    analyserNode = null;
  }
  mediaRecorder = null;
  audioChunks = [];
}
