/**
 * OpsHub Meeting Recorder — Options Page
 */

const $apiUrl = document.getElementById('api-url');
const $apiKey = document.getElementById('api-key');
const $btnSave = document.getElementById('btn-save');
const $toast = document.getElementById('toast');

// Load saved settings
document.addEventListener('DOMContentLoaded', async () => {
  const stored = await chrome.storage.sync.get(['apiUrl', 'apiKey']);
  if (stored.apiUrl) $apiUrl.value = stored.apiUrl;
  if (stored.apiKey) $apiKey.value = stored.apiKey;
});

// Save
$btnSave.addEventListener('click', async () => {
  const apiUrl = $apiUrl.value.trim().replace(/\/+$/, ''); // strip trailing slash
  const apiKey = $apiKey.value.trim();

  if (!apiKey) {
    showToast('❌ API key is required', true);
    return;
  }

  await chrome.storage.sync.set({
    apiUrl: apiUrl || 'https://api.codevier.com',
    apiKey: apiKey
  });

  showToast('✅ Settings saved');
});

// Enter key to save
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $btnSave.click();
});

function showToast(message, isError = false) {
  $toast.textContent = message;
  $toast.style.background = isError ? '#c62828' : '#1a1a2e';
  $toast.classList.add('show');
  setTimeout(() => $toast.classList.remove('show'), 2500);
}
