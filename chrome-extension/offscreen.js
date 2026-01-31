/**
 * OpsHub Meeting Recorder — Offscreen Document
 * 
 * This runs in a hidden document with DOM access, allowing us to use
 * getUserMedia + MediaRecorder (which service workers can't do).
 */

let mediaRecorder = null;
let audioChunks = [];
let mediaStream = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'offscreen-start-recording':
      startRecording(message.streamId)
        .then(() => sendResponse({ success: true }))
        .catch(err => sendResponse({ success: false, error: err.message }));
      return true;

    case 'offscreen-stop-recording':
      stopRecording();
      sendResponse({ success: true });
      return false;
  }
});

async function startRecording(streamId) {
  // Get the actual media stream from the stream ID
  mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: streamId
      }
    }
  });

  audioChunks = [];

  // Create MediaRecorder with opus codec
  const mimeType = 'audio/webm;codecs=opus';
  mediaRecorder = new MediaRecorder(mediaStream, {
    mimeType: mimeType,
    audioBitsPerSecond: 128000
  });

  mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      audioChunks.push(event.data);
    }
  };

  mediaRecorder.onstop = async () => {
    // Combine all chunks into a single blob
    const audioBlob = new Blob(audioChunks, { type: mimeType });
    
    // Convert to base64 for message passing
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result; // data:audio/webm;codecs=opus;base64,...
      chrome.runtime.sendMessage({
        type: 'recording-stopped',
        audioBase64: base64,
        mimeType: mimeType
      });
    };
    reader.readAsDataURL(audioBlob);

    // Cleanup
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      mediaStream = null;
    }
    audioChunks = [];
  };

  // Record in 1-second chunks for reliability
  mediaRecorder.start(1000);
  console.log('[OpsHub Recorder] Recording started');
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    console.log('[OpsHub Recorder] Recording stopped');
  }
}
