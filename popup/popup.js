// Popup script for SlopBlock

document.addEventListener('DOMContentLoaded', async () => {
  // Load stats
  await loadStats();

  // Load settings
  await loadSettings();

  // Set up event listeners
  document.getElementById('modeToggle').addEventListener('change', handleModeToggle);
  document.getElementById('openDashboard').addEventListener('click', openDashboard);

  // Listen for storage changes
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      loadStats();
      loadSettings();
    }
  });
});

async function loadStats() {
  const data = await chrome.storage.local.get(['userStats', 'blockedChannels', 'crowdData']);

  const userStats = data.userStats || { channelsReported: 0, videosBlockedForOthers: 0 };
  const blockedChannels = data.blockedChannels || {};
  const crowdData = data.crowdData || {};

  document.getElementById('channelsReported').textContent = userStats.channelsReported || 0;
  document.getElementById('videosBlocked').textContent = userStats.videosBlockedForOthers || 0;
  document.getElementById('blockedCount').textContent = Object.keys(blockedChannels).length;
  document.getElementById('crowdCount').textContent = Object.keys(crowdData).length;
}

async function loadSettings() {
  const data = await chrome.storage.local.get('settings');
  const settings = data.settings || { strictMode: false, threshold: 2 };

  const modeToggle = document.getElementById('modeToggle');
  const currentMode = document.getElementById('currentMode');
  const modeDescription = document.getElementById('modeDescription');

  modeToggle.checked = settings.strictMode;
  currentMode.textContent = settings.strictMode ? 'Strict' : 'Non-Strict';

  if (settings.strictMode) {
    modeDescription.textContent = 'Any flagged video is blocked';
  } else {
    modeDescription.textContent = `Videos need ${settings.threshold}+ confirmations to be blocked`;
  }
}

async function handleModeToggle(e) {
  const strictMode = e.target.checked;

  const data = await chrome.storage.local.get('settings');
  const settings = data.settings || { strictMode: false, threshold: 2 };

  settings.strictMode = strictMode;

  await chrome.storage.local.set({ settings });

  // Update UI
  document.getElementById('currentMode').textContent = strictMode ? 'Strict' : 'Non-Strict';
  document.getElementById('modeDescription').textContent = strictMode
    ? 'Any flagged video is blocked'
    : `Videos need ${settings.threshold}+ confirmations to be blocked`;
}

function openDashboard() {
  chrome.runtime.openOptionsPage();
}
