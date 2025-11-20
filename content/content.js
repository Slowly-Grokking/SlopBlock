// Content script for SlopBlock
// Detects, blocks, and highlights slop videos on YouTube

(async function() {
  'use strict';

  // Initialize Firebase service (now loaded as content script)
  console.log('SlopBlock: Checking for FirebaseService...');
  if (window.FirebaseService) {
    console.log('SlopBlock: FirebaseService found, initializing...');
    const success = await window.FirebaseService.initialize();
    console.log('SlopBlock: Firebase initialization result:', success);
  } else {
    console.error('SlopBlock: FirebaseService not available!');
  }

  // Initialize storage
  await StorageManager.initialize();

  let settings = await StorageManager.getSettings();
  let processedVideos = new Set();

  // Update settings cache when they change
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) {
      settings = changes.settings.newValue;
      // Reprocess all videos when settings change
      processedVideos.clear();
      processAllVideos();
    }
  });

  // Extract channel ID from various YouTube elements
  function extractChannelId(element) {
    // Try to find channel link
    const channelLink = element.querySelector('a[href*="/channel/"], a[href*="/@"]');
    if (channelLink) {
      const href = channelLink.getAttribute('href');

      // Handle /channel/UC... format
      const channelMatch = href.match(/\/channel\/([^/?]+)/);
      if (channelMatch) return channelMatch[1];

      // Handle /@channelname format - need to get actual ID later
      const handleMatch = href.match(/\/@([^/?]+)/);
      if (handleMatch) return '@' + handleMatch[1];
    }

    // Try ytInitialData for watch page
    if (window.ytInitialData) {
      try {
        const channelId = window.ytInitialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents?.[1]?.videoSecondaryInfoRenderer?.owner?.videoOwnerRenderer?.navigationEndpoint?.browseEndpoint?.browseId;
        if (channelId) return channelId;
      } catch (e) {
        // Silent fail
      }
    }

    return null;
  }

  // Extract channel name
  function extractChannelName(element) {
    const channelLink = element.querySelector('a[href*="/channel/"], a[href*="/@"]');
    if (channelLink) {
      const text = channelLink.textContent.trim();
      if (text) return text;
    }

    const channelNameEl = element.querySelector('#channel-name, .ytd-channel-name, #text.ytd-channel-name');
    if (channelNameEl) {
      return channelNameEl.textContent.trim();
    }

    return 'Unknown Channel';
  }

  // Create "Mark as Slop" button
  function createMarkButton(channelId, channelName, videoElement) {
    const button = document.createElement('button');
    button.className = 'slopblock-mark-button';
    button.innerHTML = '&#128683;'; // Shield emoji
    button.title = 'Mark as Slop';

    button.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      await StorageManager.blockChannel(channelId, channelName);

      // Show feedback
      button.innerHTML = '&#10004;'; // Checkmark
      button.disabled = true;
      button.classList.add('marked');

      // Reprocess videos to hide this channel
      setTimeout(() => {
        processedVideos.clear();
        processAllVideos();
      }, 500);
    });

    return button;
  }

  // Create confirm/deny buttons for flagged videos
  function createConfirmDenyButtons(channelId, channelName, videoElement, votes) {
    const container = document.createElement('div');
    container.className = 'slopblock-confirm-deny';

    const label = document.createElement('span');
    label.className = 'slopblock-flag-label';
    label.textContent = `Flagged as Slop (${votes} vote${votes !== 1 ? 's' : ''})`;

    const confirmBtn = document.createElement('button');
    confirmBtn.className = 'slopblock-confirm-button';
    confirmBtn.textContent = 'Confirm';
    confirmBtn.title = 'Confirm this is slop';

    const denyBtn = document.createElement('button');
    denyBtn.className = 'slopblock-deny-button';
    denyBtn.textContent = 'Not Slop';
    denyBtn.title = 'This is not slop';

    confirmBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      // Submit vote to Firebase
      if (window.FirebaseService) {
        await window.FirebaseService.submitVote(channelId, channelName);
      }

      // Update local crowdData immediately (will be overwritten by next sync)
      const crowdData = await StorageManager.getCrowdData();
      if (crowdData[channelId]) {
        crowdData[channelId].votes += 1;
        crowdData[channelId].lastUpdated = Date.now();
        await chrome.storage.local.set({ crowdData });
      }

      // Reprocess videos
      processedVideos.clear();
      processAllVideos();
    });

    denyBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      await StorageManager.denyFlag(channelId);

      // Reprocess videos
      processedVideos.clear();
      processAllVideos();
    });

    container.appendChild(label);
    container.appendChild(confirmBtn);
    container.appendChild(denyBtn);

    return container;
  }

  // Process a single video element (for home/search pages - only block, don't add buttons)
  async function processVideo(videoElement) {
    // Skip if already processed
    if (videoElement.hasAttribute('data-slopblock-processed')) {
      return;
    }

    const channelId = extractChannelId(videoElement);
    if (!channelId) {
      return; // Can't process without channel ID
    }

    // Mark as processed
    videoElement.setAttribute('data-slopblock-processed', 'true');
    processedVideos.add(videoElement);

    const channelName = extractChannelName(videoElement);
    const blockStatus = await StorageManager.isChannelBlocked(channelId);

    // Remove any existing SlopBlock UI
    const existingUI = videoElement.querySelectorAll('.slopblock-mark-button, .slopblock-confirm-deny, .slopblock-overlay');
    existingUI.forEach(el => el.remove());
    videoElement.classList.remove('slopblock-flagged', 'slopblock-blocked');

    if (blockStatus.blocked) {
      // Block/hide the video
      videoElement.classList.add('slopblock-blocked');
      videoElement.style.display = 'none';

      // Track videos blocked locally
      // Check if we've already counted this video to avoid duplicates
      if (!videoElement.hasAttribute('data-slopblock-stat-counted')) {
        videoElement.setAttribute('data-slopblock-stat-counted', 'true');
        await StorageManager.incrementUserStat('videosBlocked', 1);
      }
    } else if (blockStatus.flagged) {
      // Highlight the video in non-strict mode
      videoElement.classList.add('slopblock-flagged');

      // Create overlay with confirm/deny buttons
      const overlay = document.createElement('div');
      overlay.className = 'slopblock-overlay';

      const buttons = createConfirmDenyButtons(channelId, channelName, videoElement, blockStatus.votes);
      overlay.appendChild(buttons);

      // Insert overlay at the beginning of the video element
      videoElement.insertBefore(overlay, videoElement.firstChild);
    }

    // Note: No button added here - only on watch page and channel page
  }

  // Find all video elements on the page
  function findVideoElements() {
    const selectors = [
      'ytd-video-renderer',           // Home page videos
      'ytd-grid-video-renderer',      // Grid layout
      'ytd-compact-video-renderer',   // Sidebar
      'ytd-playlist-video-renderer',  // Playlist
      'ytd-rich-item-renderer',       // Rich grid
      'ytm-video-with-context-renderer' // Mobile
    ];

    const videos = [];
    selectors.forEach(selector => {
      videos.push(...document.querySelectorAll(selector));
    });

    return videos;
  }

  // Process all videos on the page
  async function processAllVideos() {
    const videos = findVideoElements();

    for (const video of videos) {
      await processVideo(video);
    }
  }

  // Handle watch page - add block button below video
  async function processWatchPage() {
    if (!window.location.pathname.includes('/watch')) {
      return;
    }

    // Try to add button immediately if actions bar already exists
    const tryAddButton = async () => {
      const actionsBar = document.querySelector('.ytp-right-controls');

      // Also check if channel owner info is available (wait for video metadata to load)
      const channelOwner = document.querySelector('ytd-video-owner-renderer a[href*="/channel/"], ytd-video-owner-renderer a[href*="/@"]');

      if (actionsBar && channelOwner && !actionsBar.hasAttribute('data-slopblock-watchpage-processed')) {
        actionsBar.setAttribute('data-slopblock-watchpage-processed', 'true');
        console.log('SlopBlock: Actions bar and channel info found, adding button');

        // Extract channel ID from page data
        let channelId = null;
        let channelName = 'Unknown Channel';

        try {
          // Try to get from ytInitialData
          if (window.ytInitialData) {
            const videoOwner = window.ytInitialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents?.[1]?.videoSecondaryInfoRenderer?.owner?.videoOwnerRenderer;
            if (videoOwner) {
              channelId = videoOwner?.navigationEndpoint?.browseEndpoint?.browseId;
              const ytName = videoOwner?.title?.runs?.[0]?.text;
              if (ytName) channelName = ytName;
            }
          }

          // Fallback: get from channel link (for both ID and name)
          const channelLink = document.querySelector('ytd-video-owner-renderer a[href*="/channel/"], ytd-video-owner-renderer a[href*="/@"]');
          if (channelLink) {
            const href = channelLink.getAttribute('href');
            const channelMatch = href.match(/\/channel\/([^/?]+)/);
            const handleMatch = href.match(/\/@([^/?]+)/);

            // Only set channelId if not already set from ytInitialData
            if (!channelId) {
              if (channelMatch) {
                channelId = channelMatch[1];
              } else if (handleMatch) {
                channelId = '@' + handleMatch[1];
              }
            }

            // Always try to get channel name from link text if available
            const linkText = channelLink.textContent.trim();
            if (linkText && linkText !== 'Unknown Channel') {
              channelName = linkText;
            }
          }

          console.log('SlopBlock: Extracted watch page info:', { channelId, channelName });
        } catch (e) {
          console.error('SlopBlock: Error extracting channel info', e);
        }

        if (!channelId) return;

        // Check if already blocked
        const blockStatus = await StorageManager.isChannelBlocked(channelId);

        // Remove existing button if any
        const existingButton = document.querySelector('.slopblock-watch-button');
        if (existingButton) existingButton.remove();

        if (blockStatus.blocked) {
          // Show notice that channel is blocked
          const notice = document.createElement('button');
          notice.className = 'slopblock-watch-button slopblock-watch-blocked';
          notice.textContent = 'Channel Blocked by SlopBlock';
          notice.disabled = true;
          actionsBar.appendChild(notice);
        } else {
          // Add "Mark as Slop" button
          const markButton = document.createElement('button');
          markButton.className = 'slopblock-watch-button';
          markButton.innerHTML = '<span class="slopblock-icon">&#128683;</span> Mark as Slop';
          markButton.title = 'Mark this channel as Slop content';

          markButton.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();

            console.log('SlopBlock: Watch page mark button clicked');
            console.log('SlopBlock: Channel ID:', channelId, 'Channel Name:', channelName);
            console.log('SlopBlock: FirebaseService available?', !!window.FirebaseService);

            // Block locally
            await StorageManager.blockChannel(channelId, channelName);
            console.log('SlopBlock: Channel blocked locally');

            // Submit vote to Firebase
            if (window.FirebaseService) {
              console.log('SlopBlock: Calling FirebaseService.submitVote()...');
              const success = await window.FirebaseService.submitVote(channelId, channelName);
              console.log('SlopBlock: submitVote() result:', success);

              // Trigger sync to update local data with new vote
              if (success) {
                setTimeout(() => {
                  chrome.runtime.sendMessage({ action: 'syncFirebase' });
                }, 500);
              }
            } else {
              console.error('SlopBlock: FirebaseService is not available!');
            }

            markButton.innerHTML = '<span class="slopblock-icon">&#10004;</span> Marked!';
            markButton.disabled = true;
            markButton.classList.add('marked');

            // Show toast notification
            showToast('Channel marked as Slop and blocked');
          });

          actionsBar.appendChild(markButton);
          console.log('SlopBlock: Button successfully appended to actions bar');
        }
        return true;
      }
      return false;
    };

    // Try immediately
    const added = await tryAddButton();

    // If not found, watch for it with MutationObserver
    if (!added) {
      const observer = new MutationObserver(async (mutations) => {
        const success = await tryAddButton();
        if (success && observer) {
          observer.disconnect();
        }
      });

      // Observe the entire watch page container
      const watchContainer = document.querySelector('ytd-watch-flexy, ytd-watch-grid');
      if (watchContainer) {
        observer.observe(watchContainer, {
          childList: true,
          subtree: true
        });

        // Stop observing after 10 seconds
        setTimeout(() => {
          if (observer) {
            observer.disconnect();
            console.log('SlopBlock: Watch page observer timeout');
          }
        }, 10000);
      }
    }
  }

  // Handle channel page - add block button to channel header
  async function processChannelPage() {
    if (!window.location.pathname.includes('/channel/') && !window.location.pathname.includes('/@')) {
      return;
    }

    // Clear any existing interval
    if (window.slopblockChannelInterval) {
      clearInterval(window.slopblockChannelInterval);
    }

    // Wait for channel header to load
    window.slopblockChannelInterval = setInterval(async () => {
      const header = document.querySelector('ytd-channel-tagline-renderer, #channel-header, ytd-c4-tabbed-header-renderer');

      if (header && !header.hasAttribute('data-slopblock-processed')) {
        clearInterval(window.slopblockChannelInterval);
        header.setAttribute('data-slopblock-processed', 'true');

        // Extract channel ID from URL
        let channelId = null;
        const channelMatch = window.location.pathname.match(/\/channel\/([^/?]+)/);
        const handleMatch = window.location.pathname.match(/\/@([^/?]+)/);

        if (channelMatch) {
          channelId = channelMatch[1];
        } else if (handleMatch) {
          channelId = '@' + handleMatch[1];
        }

        if (!channelId) return;

        // Try multiple selectors to get channel name
        let channelName = 'Unknown Channel';
        const nameSelectors = [
          '#channel-name',
          '.ytd-channel-name',
          'ytd-channel-name #text',
          'yt-formatted-string.ytd-channel-name'
        ];

        for (const selector of nameSelectors) {
          const nameEl = document.querySelector(selector);
          if (nameEl) {
            const text = nameEl.textContent.trim();
            if (text && text !== 'Unknown Channel') {
              channelName = text;
              break;
            }
          }
        }

        console.log('SlopBlock: Extracted channel page info:', { channelId, channelName });

        // Check if already blocked
        const blockStatus = await StorageManager.isChannelBlocked(channelId);

        if (blockStatus.blocked) {
          const notice = document.createElement('div');
          notice.className = 'slopblock-channel-blocked-notice';
          notice.textContent = 'This channel is blocked by SlopBlock';
          header.appendChild(notice);
        } else {
          const markButton = document.createElement('button');
          markButton.className = 'slopblock-channel-mark-button';
          markButton.textContent = 'Block This Channel (Slop)';

          markButton.addEventListener('click', async () => {
            console.log('SlopBlock: Channel page mark button clicked');
            console.log('SlopBlock: Channel ID:', channelId, 'Channel Name:', channelName);
            console.log('SlopBlock: FirebaseService available?', !!window.FirebaseService);

            // Block locally
            await StorageManager.blockChannel(channelId, channelName);
            console.log('SlopBlock: Channel blocked locally');

            // Submit vote to Firebase
            if (window.FirebaseService) {
              console.log('SlopBlock: Calling FirebaseService.submitVote()...');
              const success = await window.FirebaseService.submitVote(channelId, channelName);
              console.log('SlopBlock: submitVote() result:', success);

              // Trigger sync to update local data with new vote
              if (success) {
                chrome.runtime.sendMessage({ action: 'syncFirebase' });
              }
            } else {
              console.error('SlopBlock: FirebaseService is not available!');
            }

            markButton.textContent = 'Channel Blocked!';
            markButton.disabled = true;

            showToast('Channel marked as Slop and blocked');

            // Go back to home after blocking
            setTimeout(() => {
              window.location.href = 'https://www.youtube.com/';
            }, 1000);
          });

          header.appendChild(markButton);
        }
      }
    }, 500);

    // Clear interval after 10 seconds if header not found
    setTimeout(() => {
      if (window.slopblockChannelInterval) {
        clearInterval(window.slopblockChannelInterval);
      }
    }, 10000);
  }

  // Show toast notification
  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'slopblock-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('show');
    }, 10);

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Watch for dynamic content changes (YouTube is a SPA)
  const observer = new MutationObserver((mutations) => {
    // Debounce: process videos after a short delay
    clearTimeout(window.slopblockProcessTimeout);
    window.slopblockProcessTimeout = setTimeout(() => {
      processAllVideos();
    }, 300);
  });

  // Start observing
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  // Initial processing
  await processAllVideos();
  await processWatchPage();
  await processChannelPage();

  // Listen for YouTube's navigation events on multiple targets
  const handleYouTubeNavigation = () => {
    console.log('SlopBlock: YouTube navigation detected');
    processedVideos.clear();

    // Remove watch page processed flag
    const actionsBar = document.querySelector('.ytp-right-controls');
    if (actionsBar) {
      actionsBar.removeAttribute('data-slopblock-watchpage-processed');
    }

    // Clear channel page processed flags
    const headers = document.querySelectorAll('[data-slopblock-processed]');
    headers.forEach(h => h.removeAttribute('data-slopblock-processed'));

    // Process new page immediately (MutationObserver will handle timing)
    processAllVideos();
    processWatchPage();
    processChannelPage();
  };

  // Listen on both document and window for YouTube events
  document.addEventListener('yt-navigate-finish', handleYouTubeNavigation);
  window.addEventListener('yt-navigate-finish', handleYouTubeNavigation);
  document.addEventListener('yt-navigate-start', () => console.log('SlopBlock: yt-navigate-start fired'));

  // Also listen for URL changes as fallback
  let lastUrl = location.href;
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      console.log('SlopBlock: URL changed from', lastUrl, 'to', url);
      lastUrl = url;
      handleYouTubeNavigation();
    }
  }).observe(document, { subtree: true, childList: true });

  // Listen for sync requests
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'syncFirebase') {
      if (window.FirebaseService) {
        window.FirebaseService.syncCrowdData().then((success) => {
          sendResponse({ success });
        });
        return true; // Keep channel open for async response
      } else {
        sendResponse({ success: false, error: 'Firebase not initialized' });
      }
    }
  });

  console.log('SlopBlock initialized');
})();
