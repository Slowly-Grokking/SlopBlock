// Background service worker for SlopBlock
// Handles initialization, inter-component communication, and Firebase syncing

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    console.log('SlopBlock installed');

    // Initialize storage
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
      },
      lastFirebaseSync: 0
    });

    // Set up periodic sync alarm (every 24 hours)
    chrome.alarms.create('syncFirebase', { periodInMinutes: 1440 });

    // Do initial sync
    await syncFirebaseData();

    // Open options page on first install
    chrome.runtime.openOptionsPage();
  }

  if (details.reason === 'update') {
    console.log('SlopBlock updated to v2.0 with Firebase support');

    // Set up periodic sync alarm if not exists
    const alarm = await chrome.alarms.get('syncFirebase');
    if (!alarm) {
      chrome.alarms.create('syncFirebase', { periodInMinutes: 1440 });
    }
  }
});

// Handle messages from content scripts or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getStats') {
    chrome.storage.local.get(['userStats', 'blockedChannels', 'crowdData'], (data) => {
      const stats = {
        userStats: data.userStats || { channelsReported: 0, videosBlockedForOthers: 0 },
        blockedChannelsCount: Object.keys(data.blockedChannels || {}).length,
        crowdDataCount: Object.keys(data.crowdData || {}).length
      };
      sendResponse(stats);
    });
    return true; // Keep channel open for async response
  }

  if (request.action === 'exportData') {
    chrome.storage.local.get(['blockedChannels', 'crowdData', 'userStats', 'settings'], (data) => {
      const exportData = {
        version: '1.0.0',
        exportedAt: Date.now(),
        blockedChannels: data.blockedChannels || {},
        crowdData: data.crowdData || {},
        userStats: data.userStats || {},
        settings: data.settings || {}
      };
      sendResponse(exportData);
    });
    return true;
  }

  if (request.action === 'importData') {
    chrome.storage.local.get(['blockedChannels', 'crowdData'], async (existing) => {
      const updates = {};

      // Merge blocked channels
      if (request.data.blockedChannels) {
        updates.blockedChannels = {
          ...(existing.blockedChannels || {}),
          ...request.data.blockedChannels
        };
      }

      // Merge crowd data (take higher vote counts)
      if (request.data.crowdData) {
        const merged = { ...(existing.crowdData || {}) };

        for (const [channelId, info] of Object.entries(request.data.crowdData)) {
          if (!merged[channelId] || info.votes > merged[channelId].votes) {
            merged[channelId] = info;
          }
        }

        updates.crowdData = merged;
      }

      await chrome.storage.local.set(updates);
      sendResponse({ success: true });
    });
    return true;
  }
});

// Firebase sync function (using REST API)
async function syncFirebaseData() {
  console.log('SlopBlock: Starting Firebase sync...');

  try {
    // Fetch crowd data from Firebase
    const url = 'https://slopblock-d34bd-default-rtdb.firebaseio.com/slopblock/votes.json';
    console.log('SlopBlock: Fetching from', url);

    const response = await fetch(url);
    console.log('SlopBlock: Response status:', response.status);

    if (!response.ok) {
      console.error('SlopBlock: HTTP error', response.status, response.statusText);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const crowdData = await response.json();
    console.log('SlopBlock: Received data:', crowdData);

    if (crowdData && typeof crowdData === 'object') {
      // Update local storage with crowd data
      await chrome.storage.local.set({
        crowdData: crowdData,
        lastFirebaseSync: Date.now()
      });

      const count = Object.keys(crowdData).length;
      console.log(`SlopBlock: ✅ Synced ${count} channels from Firebase`);
      return true;
    } else {
      console.log('SlopBlock: No data or empty database');
      return false;
    }
  } catch (error) {
    console.error('SlopBlock: ❌ Firebase sync failed:', error);
    console.error('SlopBlock: Error details:', error.message, error.stack);
    return false;
  }
}

// Handle periodic Firebase sync
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'syncFirebase') {
    console.log('SlopBlock: Running scheduled Firebase sync');
    await syncFirebaseData();
  }
});

// Handle manual sync requests from options page
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'syncFirebase') {
    syncFirebaseData().then((success) => {
      sendResponse({ success });
    });
    return true; // Keep channel open for async response
  }
});

// Keep service worker alive
chrome.runtime.onStartup.addListener(async () => {
  console.log('SlopBlock service worker started');

  // Set up sync alarm if not exists
  const alarm = await chrome.alarms.get('syncFirebase');
  if (!alarm) {
    chrome.alarms.create('syncFirebase', { periodInMinutes: 1440 });
  }

  // Do initial sync
  await syncFirebaseData();
});
