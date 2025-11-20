// Firebase Service for SlopBlock
// Handles all Firebase Realtime Database operations using REST API (no SDK needed!)

class FirebaseService {
  constructor() {
    this.databaseURL = null;
    this.initialized = false;
    this.lastSync = 0;
    this.syncInterval = 24 * 60 * 60 * 1000; // Sync every 24 hours
  }

  // Initialize Firebase
  async initialize() {
    if (this.initialized) return true;

    try {
      // Get database URL from config
      if (!window.firebaseConfig || !window.firebaseConfig.databaseURL) {
        console.warn('SlopBlock: Firebase not configured. Using local-only mode.');
        return false;
      }

      this.databaseURL = window.firebaseConfig.databaseURL;
      this.initialized = true;
      console.log('SlopBlock: Firebase initialized (REST API mode)');
      return true;
    } catch (error) {
      console.error('SlopBlock: Firebase initialization failed', error);
      return false;
    }
  }

  // Submit a vote for a channel
  async submitVote(channelId, channelName) {
    console.log('SlopBlock: submitVote() called with:', { channelId, channelName });

    if (!this.initialized) {
      console.log('SlopBlock: Firebase not initialized, initializing now...');
      await this.initialize();
      if (!this.initialized) {
        console.error('SlopBlock: Failed to initialize Firebase');
        return false;
      }
    }

    try {
      const url = `${this.databaseURL}/slopblock/votes/${channelId}.json`;
      console.log('SlopBlock: Submitting vote to URL:', url);

      // Get current data
      console.log('SlopBlock: Fetching current vote data...');
      const getResponse = await fetch(url);
      console.log('SlopBlock: GET response status:', getResponse.status);

      const currentData = await getResponse.json();
      console.log('SlopBlock: Current data:', currentData);

      // Prepare new data
      const newData = {
        channelName: channelName,
        votes: currentData ? (currentData.votes + 1) : 1,
        unblockVotes: currentData ? (currentData.unblockVotes || 0) : 0,
        lastUpdated: Date.now()
      };
      console.log('SlopBlock: New data to submit:', newData);

      // Update Firebase using PATCH (like SponsorBlock)
      console.log('SlopBlock: Sending PATCH request...');
      const patchResponse = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newData)
      });

      console.log('SlopBlock: PATCH response status:', patchResponse.status);
      const responseData = await patchResponse.json();
      console.log('SlopBlock: PATCH response data:', responseData);

      if (!patchResponse.ok) {
        throw new Error(`HTTP ${patchResponse.status}`);
      }

      console.log(`SlopBlock: Vote submitted successfully for ${channelId}`);
      return true;
    } catch (error) {
      console.error('SlopBlock: Failed to submit vote', error);
      console.error('SlopBlock: Error details:', error.message, error.stack);
      return false;
    }
  }

  // Submit an unblock vote (channel is not slop)
  async submitUnblockVote(channelId) {
    console.log('SlopBlock: submitUnblockVote() called for:', channelId);

    if (!this.initialized) {
      await this.initialize();
      if (!this.initialized) {
        console.error('SlopBlock: Failed to initialize Firebase');
        return false;
      }
    }

    try {
      const url = `${this.databaseURL}/slopblock/votes/${channelId}.json`;

      // Get current data
      const getResponse = await fetch(url);
      const currentData = await getResponse.json();

      // Prepare updated data
      const newData = {
        unblockVotes: currentData ? ((currentData.unblockVotes || 0) + 1) : 1,
        lastUpdated: Date.now()
      };

      // Update Firebase
      const patchResponse = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newData)
      });

      if (!patchResponse.ok) {
        throw new Error(`HTTP ${patchResponse.status}`);
      }

      console.log(`SlopBlock: Unblock vote submitted for ${channelId}`);
      return true;
    } catch (error) {
      console.error('SlopBlock: Failed to submit unblock vote', error);
      return false;
    }
  }

  // Decrement vote (undo - when user unblocks a channel they voted for)
  async decrementVote(channelId) {
    console.log('SlopBlock: decrementVote() called for:', channelId);

    if (!this.initialized) {
      await this.initialize();
      if (!this.initialized) {
        console.error('SlopBlock: Failed to initialize Firebase');
        return false;
      }
    }

    try {
      const url = `${this.databaseURL}/slopblock/votes/${channelId}.json`;

      // Get current data
      const getResponse = await fetch(url);
      const currentData = await getResponse.json();

      if (!currentData || !currentData.votes || currentData.votes <= 0) {
        console.warn('SlopBlock: Cannot decrement vote - no votes exist');
        return false;
      }

      const newVotes = currentData.votes - 1;

      // If votes reach 0, delete the channel entry
      if (newVotes <= 0) {
        const deleteResponse = await fetch(url, { method: 'DELETE' });
        if (!deleteResponse.ok) {
          throw new Error(`HTTP ${deleteResponse.status}`);
        }
        console.log(`SlopBlock: Channel removed from database (votes reached 0)`);
      } else {
        // Update vote count
        const newData = {
          votes: newVotes,
          lastUpdated: Date.now()
        };

        const patchResponse = await fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newData)
        });

        if (!patchResponse.ok) {
          throw new Error(`HTTP ${patchResponse.status}`);
        }
        console.log(`SlopBlock: Vote decremented for ${channelId}`);
      }

      return true;
    } catch (error) {
      console.error('SlopBlock: Failed to decrement vote', error);
      return false;
    }
  }

  // Fetch all crowd-sourced votes
  async fetchCrowdData() {
    if (!this.initialized) {
      await this.initialize();
      if (!this.initialized) return null;
    }

    try {
      const url = `${this.databaseURL}/slopblock/votes.json`;

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data && typeof data === 'object') {
        console.log(`SlopBlock: Fetched ${Object.keys(data).length} channels from Firebase`);
        return data;
      }

      return {};
    } catch (error) {
      console.error('SlopBlock: Failed to fetch crowd data', error);
      return null;
    }
  }

  // Sync crowd data (with rate limiting)
  async syncCrowdData() {
    const now = Date.now();

    // Only sync if enough time has passed
    if (now - this.lastSync < this.syncInterval) {
      console.log('SlopBlock: Skipping sync (too soon)');
      return false;
    }

    const crowdData = await this.fetchCrowdData();

    if (crowdData) {
      // Update local storage
      await StorageManager.updateCrowdData(crowdData, false);
      this.lastSync = now;

      // Save last sync time
      await chrome.storage.local.set({ lastFirebaseSync: now });

      return true;
    }

    return false;
  }

  // Check if Firebase is configured
  isConfigured() {
    return window.firebaseConfig &&
           window.firebaseConfig.apiKey !== 'YOUR_API_KEY_HERE';
  }

  // Get sync status
  async getSyncStatus() {
    const data = await chrome.storage.local.get('lastFirebaseSync');
    const lastSync = data.lastFirebaseSync || 0;

    return {
      configured: this.isConfigured(),
      initialized: this.initialized,
      lastSync: lastSync,
      nextSync: lastSync + this.syncInterval
    };
  }
}

// Create singleton instance
const firebaseService = new FirebaseService();

// Make available globally
if (typeof window !== 'undefined') {
  window.FirebaseService = firebaseService;
}
