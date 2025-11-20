// Options/Dashboard script for SlopBlock

document.addEventListener('DOMContentLoaded', async () => {
  // Initialize FirebaseService
  if (window.FirebaseService) {
    await window.FirebaseService.initialize();
    console.log('SlopBlock: FirebaseService initialized in options page');
  }

  initializeTabs();
  loadStats();
  loadSettings();
  loadBlockedChannels();
  loadFirebaseStatus();
  setupEventListeners();

  // Listen for storage changes
  chrome.storage.onChanged.addListener(() => {
    loadStats();
    loadSettings();
    loadBlockedChannels();
    loadFirebaseStatus();
  });
});

// Tab navigation
function initializeTabs() {
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const tabName = button.dataset.tab;

      // Remove active class from all tabs
      tabButtons.forEach(btn => btn.classList.remove('active'));
      tabContents.forEach(content => content.classList.remove('active'));

      // Add active class to clicked tab
      button.classList.add('active');
      document.getElementById(tabName).classList.add('active');
    });
  });
}

// Load and display stats
async function loadStats() {
  const data = await chrome.storage.local.get(['userStats', 'blockedChannels', 'crowdData']);

  const userStats = data.userStats || { channelsReported: 0, videosBlocked: 0 };
  const blockedChannels = data.blockedChannels || {};
  const crowdData = data.crowdData || {};

  document.getElementById('videosBlockedStat').textContent = userStats.videosBlocked || 0;
  document.getElementById('channelsReportedStat').textContent = userStats.channelsReported || 0;
  document.getElementById('blockedChannelsStat').textContent = Object.keys(blockedChannels).length;
  document.getElementById('crowdDataStat').textContent = Object.keys(crowdData).length;

  // Update impact message
  const videosBlocked = userStats.videosBlocked || 0;
  const impactMessage = document.getElementById('impactMessage');

  if (videosBlocked === 0) {
    impactMessage.textContent = 'Start marking slop channels to clean up your YouTube feed!';
  } else if (videosBlocked < 10) {
    impactMessage.textContent = `You've blocked ${videosBlocked} slop video${videosBlocked !== 1 ? 's' : ''} from your feed! Keep it up!`;
  } else if (videosBlocked < 100) {
    impactMessage.textContent = `Amazing! You've blocked ${videosBlocked} slop videos. Your YouTube is getting cleaner!`;
  } else {
    impactMessage.textContent = `Incredible! You've blocked ${videosBlocked} slop videos! Your feed is pristine!`;
  }
}

// Load and display settings
async function loadSettings() {
  const data = await chrome.storage.local.get('settings');
  const settings = data.settings || { strictMode: false, threshold: 2 };

  document.getElementById('strictModeToggle').checked = settings.strictMode;
  document.getElementById('thresholdSlider').value = settings.threshold;
  document.getElementById('thresholdDisplay').textContent = settings.threshold;

  // Show/hide threshold setting based on strict mode
  document.getElementById('thresholdSetting').style.display = settings.strictMode ? 'none' : 'block';
}

// Load and display blocked channels
async function loadBlockedChannels() {
  const data = await chrome.storage.local.get(['blockedChannels', 'crowdData']);
  const blockedChannels = data.blockedChannels || {};
  const crowdData = data.crowdData || {};

  // Render blocked channels list
  const blockedList = document.getElementById('blockedChannelsList');
  renderChannelList(blockedList, blockedChannels, 'blocked');

  // Render crowd-sourced channels list
  const crowdList = document.getElementById('crowdChannelsList');
  renderChannelList(crowdList, crowdData, 'crowd');
}

function renderChannelList(container, channels, type) {
  container.innerHTML = '';

  const channelEntries = Object.entries(channels);

  if (channelEntries.length === 0) {
    const emptyState = document.createElement('p');
    emptyState.className = 'empty-state';
    emptyState.textContent = type === 'blocked'
      ? 'No blocked channels yet. Start marking slop channels on YouTube!'
      : 'No crowd-sourced data yet. Import a community database to get started!';
    container.appendChild(emptyState);
    return;
  }

  // Sort by date or votes
  channelEntries.sort((a, b) => {
    if (type === 'blocked') {
      return (b[1].blockedAt || 0) - (a[1].blockedAt || 0);
    } else {
      return (b[1].votes || 0) - (a[1].votes || 0);
    }
  });

  channelEntries.forEach(([channelId, info]) => {
    const item = document.createElement('div');
    item.className = 'channel-item';
    item.dataset.channelId = channelId;

    const channelInfo = document.createElement('div');
    channelInfo.className = 'channel-info';

    const channelName = document.createElement('div');
    channelName.className = 'channel-name';
    channelName.textContent = info.channelName || 'Unknown Channel';

    const channelId_elem = document.createElement('div');
    channelId_elem.className = 'channel-id';
    channelId_elem.textContent = channelId;

    channelInfo.appendChild(channelName);
    channelInfo.appendChild(channelId_elem);

    const channelActions = document.createElement('div');
    channelActions.className = 'channel-actions';

    if (type === 'blocked') {
      const unblockBtn = document.createElement('button');
      unblockBtn.className = 'btn-small btn-secondary';
      unblockBtn.textContent = 'Unblock';
      unblockBtn.addEventListener('click', () => unblockChannel(channelId));
      channelActions.appendChild(unblockBtn);
    } else {
      // Crowd-sourced channel actions
      const voteInfo = document.createElement('div');
      voteInfo.className = 'vote-info';
      voteInfo.style.display = 'flex';
      voteInfo.style.gap = '8px';
      voteInfo.style.alignItems = 'center';

      const slopVotes = document.createElement('span');
      slopVotes.className = 'vote-count';
      slopVotes.textContent = `${info.votes || 0} slop`;
      slopVotes.style.color = '#f44336';
      voteInfo.appendChild(slopVotes);

      const separator = document.createElement('span');
      separator.textContent = '|';
      separator.style.color = '#888';
      voteInfo.appendChild(separator);

      const notSlopVotes = document.createElement('span');
      notSlopVotes.className = 'vote-count';
      notSlopVotes.textContent = `${info.unblockVotes || 0} not slop`;
      notSlopVotes.style.color = '#4caf50';
      voteInfo.appendChild(notSlopVotes);

      channelActions.appendChild(voteInfo);

      // Add "Whitelist for Me" button
      const whitelistBtn = document.createElement('button');
      whitelistBtn.className = 'btn-small';
      whitelistBtn.textContent = 'Whitelist for Me';
      whitelistBtn.style.backgroundColor = '#2196f3';
      whitelistBtn.style.color = 'white';
      whitelistBtn.addEventListener('click', () => whitelistChannel(channelId, info.channelName));
      channelActions.appendChild(whitelistBtn);

      // Add "Vote Not Slop" button
      const notSlopBtn = document.createElement('button');
      notSlopBtn.className = 'btn-small btn-secondary';
      notSlopBtn.textContent = 'Vote Not Slop';
      notSlopBtn.addEventListener('click', () => voteNotSlop(channelId));
      channelActions.appendChild(notSlopBtn);
    }

    item.appendChild(channelInfo);
    item.appendChild(channelActions);
    container.appendChild(item);
  });
}

async function unblockChannel(channelId) {
  const data = await chrome.storage.local.get('blockedChannels');
  const blockedChannels = data.blockedChannels || {};

  delete blockedChannels[channelId];

  await chrome.storage.local.set({ blockedChannels });

  // Also decrement the Firebase vote (undo)
  if (window.FirebaseService) {
    await window.FirebaseService.decrementVote(channelId);
    console.log('SlopBlock: Decremented Firebase vote for', channelId);
  }

  showToast('Channel unblocked successfully');
  loadBlockedChannels();
}

async function whitelistChannel(channelId, channelName) {
  await StorageManager.whitelistChannel(channelId, channelName);
  showToast('Channel whitelisted - you will always see videos from this channel');
  loadBlockedChannels();
}

async function voteNotSlop(channelId) {
  if (window.FirebaseService) {
    const success = await window.FirebaseService.submitUnblockVote(channelId);
    if (success) {
      showToast('Vote submitted - channel flagged for review');

      // Trigger sync to update local data
      setTimeout(async () => {
        await chrome.runtime.sendMessage({ action: 'syncFirebase' });
        loadBlockedChannels();
      }, 500);
    } else {
      showToast('Failed to submit vote', true);
    }
  } else {
    showToast('Firebase not available', true);
  }
}

// Load Firebase status
async function loadFirebaseStatus() {
  const data = await chrome.storage.local.get(['lastFirebaseSync', 'crowdData']);
  const lastSync = data.lastFirebaseSync || 0;
  const crowdData = data.crowdData || {};

  // Check if Firebase is configured
  const configStatus = document.getElementById('firebaseConfigStatus');
  const isConfigured = window.firebaseConfig && window.firebaseConfig.apiKey !== 'YOUR_API_KEY_HERE';

  if (isConfigured) {
    configStatus.textContent = 'Configured';
    configStatus.style.color = '#4caf50';
  } else {
    configStatus.textContent = 'Not Configured';
    configStatus.style.color = '#ff9800';
  }

  // Last sync time
  const lastSyncEl = document.getElementById('firebaseLastSync');
  if (lastSync > 0) {
    const timeSince = Date.now() - lastSync;
    const minutes = Math.floor(timeSince / 60000);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      lastSyncEl.textContent = `${hours} hour${hours !== 1 ? 's' : ''} ago`;
    } else if (minutes > 0) {
      lastSyncEl.textContent = `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
    } else {
      lastSyncEl.textContent = 'Just now';
    }
  } else {
    lastSyncEl.textContent = 'Never';
  }

  // Crowd database size
  document.getElementById('firebaseCrowdSize').textContent = `${Object.keys(crowdData).length} channels`;
}

// Event listeners
function setupEventListeners() {
  // Settings
  document.getElementById('strictModeToggle').addEventListener('change', handleStrictModeChange);
  document.getElementById('thresholdSlider').addEventListener('input', handleThresholdChange);
  document.getElementById('clearAllData').addEventListener('click', handleClearAllData);

  // Firebase
  document.getElementById('syncNowBtn').addEventListener('click', handleSyncNow);

  // Import/Export
  document.getElementById('exportDataBtn').addEventListener('click', handleExportData);
  document.getElementById('importDataBtn').addEventListener('click', () => {
    document.getElementById('importFileInput').click();
  });
  document.getElementById('importFileInput').addEventListener('change', handleImportData);

  // Search
  document.getElementById('searchBlocked').addEventListener('input', (e) => {
    filterChannelList('blockedChannelsList', e.target.value);
  });
  document.getElementById('searchCrowd').addEventListener('input', (e) => {
    filterChannelList('crowdChannelsList', e.target.value);
  });
}

async function handleStrictModeChange(e) {
  const strictMode = e.target.checked;

  const data = await chrome.storage.local.get('settings');
  const settings = data.settings || { strictMode: false, threshold: 2 };

  settings.strictMode = strictMode;

  await chrome.storage.local.set({ settings });

  // Show/hide threshold setting
  document.getElementById('thresholdSetting').style.display = strictMode ? 'none' : 'block';

  showToast(strictMode ? 'Strict mode enabled' : 'Non-strict mode enabled');
}

async function handleThresholdChange(e) {
  const threshold = parseInt(e.target.value);

  document.getElementById('thresholdDisplay').textContent = threshold;

  const data = await chrome.storage.local.get('settings');
  const settings = data.settings || { strictMode: false, threshold: 2 };

  settings.threshold = threshold;

  await chrome.storage.local.set({ settings });
}

async function handleClearAllData() {
  const confirmed = confirm('Are you sure you want to clear ALL data? This will remove all blocked channels, crowd data, and reset your stats. This action cannot be undone.');

  if (!confirmed) return;

  await chrome.storage.local.clear();

  // Reinitialize with defaults
  await chrome.storage.local.set({
    blockedChannels: {},
    crowdData: {},
    whitelistedChannels: {},
    userStats: {
      channelsReported: 0,
      videosBlocked: 0,
      lastUpdated: Date.now()
    },
    settings: {
      strictMode: false,
      threshold: 2,
      showStats: true
    }
  });

  showToast('All data cleared successfully');
  loadStats();
  loadSettings();
  loadBlockedChannels();
}

async function handleExportData() {
  const data = await chrome.storage.local.get(['blockedChannels', 'crowdData', 'userStats', 'settings']);

  const exportData = {
    version: '1.0.0',
    exportedAt: Date.now(),
    blockedChannels: data.blockedChannels || {},
    crowdData: data.crowdData || {},
    userStats: data.userStats || {},
    settings: data.settings || {}
  };

  const dataStr = JSON.stringify(exportData, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `slopblock-export-${Date.now()}.json`;
  a.click();

  URL.revokeObjectURL(url);

  showToast('Data exported successfully');
}

async function handleImportData(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = async (event) => {
    try {
      const importedData = JSON.parse(event.target.result);

      // Validate data structure
      if (!importedData.version) {
        throw new Error('Invalid data format');
      }

      const mergeBlocked = document.getElementById('mergeBlockedCheck').checked;
      const mergeCrowd = document.getElementById('mergeCrowdCheck').checked;

      const data = await chrome.storage.local.get(['blockedChannels', 'crowdData']);

      const updates = {};

      // Import blocked channels
      if (importedData.blockedChannels && mergeBlocked) {
        updates.blockedChannels = {
          ...(data.blockedChannels || {}),
          ...importedData.blockedChannels
        };
      }

      // Import crowd data
      if (importedData.crowdData && mergeCrowd) {
        const existing = data.crowdData || {};
        const merged = { ...existing };

        for (const [channelId, info] of Object.entries(importedData.crowdData)) {
          if (!merged[channelId] || info.votes > merged[channelId].votes) {
            merged[channelId] = info;
          }
        }

        updates.crowdData = merged;
      }

      await chrome.storage.local.set(updates);

      showToast('Data imported successfully');
      loadStats();
      loadBlockedChannels();

      // Reset file input
      e.target.value = '';
    } catch (error) {
      showToast('Error importing data: ' + error.message, true);
    }
  };

  reader.readAsText(file);
}

function filterChannelList(listId, query) {
  const list = document.getElementById(listId);
  const items = list.querySelectorAll('.channel-item');

  const lowerQuery = query.toLowerCase();

  items.forEach(item => {
    const channelName = item.querySelector('.channel-name').textContent.toLowerCase();
    const channelId = item.querySelector('.channel-id').textContent.toLowerCase();

    if (channelName.includes(lowerQuery) || channelId.includes(lowerQuery)) {
      item.style.display = 'flex';
    } else {
      item.style.display = 'none';
    }
  });
}

async function handleSyncNow() {
  const syncBtn = document.getElementById('syncNowBtn');
  syncBtn.disabled = true;
  syncBtn.textContent = 'Syncing...';

  try {
    // Trigger sync via background worker
    const response = await chrome.runtime.sendMessage({ action: 'syncFirebase' });

    if (response.success) {
      showToast('Sync completed successfully');
      loadFirebaseStatus();
    } else {
      showToast('Sync failed. Check console for details.', true);
    }
  } catch (error) {
    console.error('Sync error:', error);
    showToast('Sync failed: ' + error.message, true);
  } finally {
    syncBtn.disabled = false;
    syncBtn.textContent = 'Sync Now';
  }
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = 'toast show' + (isError ? ' error' : '');

  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}
