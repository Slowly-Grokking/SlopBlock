// Storage utility functions for SlopBlock
// Handles all data management and persistence

const STORAGE_KEYS = {
  BLOCKED_CHANNELS: 'blockedChannels',
  CROWD_DATA: 'crowdData',
  USER_STATS: 'userStats',
  SETTINGS: 'settings',
  WHITELISTED_CHANNELS: 'whitelistedChannels'
};

const DEFAULT_SETTINGS = {
  strictMode: false,
  threshold: 2,
  showStats: true
};

const DEFAULT_USER_STATS = {
  channelsReported: 0,
  videosBlocked: 0,
  lastUpdated: Date.now()
};

class StorageManager {

  // Initialize storage with defaults if needed
  static async initialize() {
    const data = await chrome.storage.local.get([
      STORAGE_KEYS.BLOCKED_CHANNELS,
      STORAGE_KEYS.CROWD_DATA,
      STORAGE_KEYS.USER_STATS,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.WHITELISTED_CHANNELS
    ]);

    const updates = {};

    if (!data[STORAGE_KEYS.BLOCKED_CHANNELS]) {
      updates[STORAGE_KEYS.BLOCKED_CHANNELS] = {};
    }

    if (!data[STORAGE_KEYS.CROWD_DATA]) {
      updates[STORAGE_KEYS.CROWD_DATA] = {};
    }

    if (!data[STORAGE_KEYS.USER_STATS]) {
      updates[STORAGE_KEYS.USER_STATS] = DEFAULT_USER_STATS;
    }

    if (!data[STORAGE_KEYS.SETTINGS]) {
      updates[STORAGE_KEYS.SETTINGS] = DEFAULT_SETTINGS;
    }

    if (!data[STORAGE_KEYS.WHITELISTED_CHANNELS]) {
      updates[STORAGE_KEYS.WHITELISTED_CHANNELS] = {};
    }

    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }

    return true;
  }

  // Get settings
  static async getSettings() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    return data[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS;
  }

  // Update settings
  static async updateSettings(newSettings) {
    const current = await this.getSettings();
    const updated = { ...current, ...newSettings };
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: updated });
    return updated;
  }

  // Block a channel (user's personal block)
  static async blockChannel(channelId, channelName) {
    const data = await chrome.storage.local.get(STORAGE_KEYS.BLOCKED_CHANNELS);
    const blocked = data[STORAGE_KEYS.BLOCKED_CHANNELS] || {};

    blocked[channelId] = {
      channelName: channelName || 'Unknown Channel',
      blockedAt: Date.now(),
      blockedBy: 'user'
    };

    await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED_CHANNELS]: blocked });

    // Update user stats
    await this.incrementUserStat('channelsReported');

    return true;
  }

  // Unblock a channel
  static async unblockChannel(channelId) {
    const data = await chrome.storage.local.get(STORAGE_KEYS.BLOCKED_CHANNELS);
    const blocked = data[STORAGE_KEYS.BLOCKED_CHANNELS] || {};

    delete blocked[channelId];

    await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED_CHANNELS]: blocked });
    return true;
  }

  // Whitelist a channel (personal exception - never block this channel)
  static async whitelistChannel(channelId, channelName) {
    const data = await chrome.storage.local.get(STORAGE_KEYS.WHITELISTED_CHANNELS);
    const whitelisted = data[STORAGE_KEYS.WHITELISTED_CHANNELS] || {};

    whitelisted[channelId] = {
      channelName: channelName || 'Unknown Channel',
      whitelistedAt: Date.now()
    };

    await chrome.storage.local.set({ [STORAGE_KEYS.WHITELISTED_CHANNELS]: whitelisted });
    return true;
  }

  // Remove from whitelist
  static async removeFromWhitelist(channelId) {
    const data = await chrome.storage.local.get(STORAGE_KEYS.WHITELISTED_CHANNELS);
    const whitelisted = data[STORAGE_KEYS.WHITELISTED_CHANNELS] || {};

    delete whitelisted[channelId];

    await chrome.storage.local.set({ [STORAGE_KEYS.WHITELISTED_CHANNELS]: whitelisted });
    return true;
  }

  // Get all whitelisted channels
  static async getAllWhitelistedChannels() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.WHITELISTED_CHANNELS);
    return data[STORAGE_KEYS.WHITELISTED_CHANNELS] || {};
  }

  // Check if channel is blocked
  static async isChannelBlocked(channelId) {
    const data = await chrome.storage.local.get([
      STORAGE_KEYS.BLOCKED_CHANNELS,
      STORAGE_KEYS.CROWD_DATA,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.WHITELISTED_CHANNELS
    ]);

    const blocked = data[STORAGE_KEYS.BLOCKED_CHANNELS] || {};
    const crowdData = data[STORAGE_KEYS.CROWD_DATA] || {};
    const settings = data[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS;
    const whitelisted = data[STORAGE_KEYS.WHITELISTED_CHANNELS] || {};

    // Check whitelist first - highest priority (never block whitelisted channels)
    if (whitelisted[channelId]) {
      return { blocked: false, whitelisted: true, votes: 0 };
    }

    // Check if user personally blocked this channel
    if (blocked[channelId]) {
      return { blocked: true, reason: 'personal', votes: 0 };
    }

    // Check crowd-sourced data
    const crowdInfo = crowdData[channelId];
    if (!crowdInfo) {
      return { blocked: false, votes: 0 };
    }

    // In strict mode, any vote blocks the channel
    if (settings.strictMode && crowdInfo.votes > 0) {
      return { blocked: true, reason: 'crowd-strict', votes: crowdInfo.votes };
    }

    // In non-strict mode, check against threshold
    if (!settings.strictMode && crowdInfo.votes >= settings.threshold) {
      return { blocked: true, reason: 'crowd-threshold', votes: crowdInfo.votes };
    }

    // Channel is flagged but below threshold
    if (!settings.strictMode && crowdInfo.votes > 0) {
      return { blocked: false, flagged: true, votes: crowdInfo.votes };
    }

    return { blocked: false, votes: 0 };
  }

  // Get all blocked channels
  static async getAllBlockedChannels() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.BLOCKED_CHANNELS);
    return data[STORAGE_KEYS.BLOCKED_CHANNELS] || {};
  }

  // Get crowd-sourced data
  static async getCrowdData() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.CROWD_DATA);
    return data[STORAGE_KEYS.CROWD_DATA] || {};
  }

  // Update crowd-sourced data (for import)
  static async updateCrowdData(crowdData, merge = true) {
    if (merge) {
      const existing = await this.getCrowdData();
      const merged = { ...existing };

      // Merge crowd data, taking the higher vote count
      for (const [channelId, info] of Object.entries(crowdData)) {
        if (!merged[channelId] || info.votes > merged[channelId].votes) {
          merged[channelId] = info;
        }
      }

      await chrome.storage.local.set({ [STORAGE_KEYS.CROWD_DATA]: merged });
    } else {
      await chrome.storage.local.set({ [STORAGE_KEYS.CROWD_DATA]: crowdData });
    }

    return true;
  }

  // Deny a flagged channel (decrement vote)
  static async denyFlag(channelId) {
    const crowdData = await this.getCrowdData();

    if (crowdData[channelId]) {
      crowdData[channelId].votes = Math.max(0, crowdData[channelId].votes - 1);
      crowdData[channelId].lastUpdated = Date.now();

      // Remove if votes reach 0
      if (crowdData[channelId].votes === 0) {
        delete crowdData[channelId];
      }

      await chrome.storage.local.set({ [STORAGE_KEYS.CROWD_DATA]: crowdData });
    }

    return true;
  }

  // Get user stats
  static async getUserStats() {
    const data = await chrome.storage.local.get(STORAGE_KEYS.USER_STATS);
    return data[STORAGE_KEYS.USER_STATS] || DEFAULT_USER_STATS;
  }

  // Increment user stat
  static async incrementUserStat(statName, amount = 1) {
    const stats = await this.getUserStats();
    stats[statName] = (stats[statName] || 0) + amount;
    stats.lastUpdated = Date.now();
    await chrome.storage.local.set({ [STORAGE_KEYS.USER_STATS]: stats });
    return stats;
  }

  // Export all data
  static async exportData() {
    const data = await chrome.storage.local.get([
      STORAGE_KEYS.BLOCKED_CHANNELS,
      STORAGE_KEYS.CROWD_DATA,
      STORAGE_KEYS.USER_STATS,
      STORAGE_KEYS.SETTINGS
    ]);

    return {
      version: '1.0.0',
      exportedAt: Date.now(),
      blockedChannels: data[STORAGE_KEYS.BLOCKED_CHANNELS] || {},
      crowdData: data[STORAGE_KEYS.CROWD_DATA] || {},
      userStats: data[STORAGE_KEYS.USER_STATS] || DEFAULT_USER_STATS,
      settings: data[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS
    };
  }

  // Import data
  static async importData(importedData, options = {}) {
    const {
      mergeBlocked = true,
      mergeCrowd = true,
      overwriteSettings = false,
      overwriteStats = false
    } = options;

    const updates = {};

    // Import blocked channels
    if (importedData.blockedChannels) {
      if (mergeBlocked) {
        const existing = await this.getAllBlockedChannels();
        updates[STORAGE_KEYS.BLOCKED_CHANNELS] = { ...existing, ...importedData.blockedChannels };
      } else {
        updates[STORAGE_KEYS.BLOCKED_CHANNELS] = importedData.blockedChannels;
      }
    }

    // Import crowd data
    if (importedData.crowdData) {
      if (mergeCrowd) {
        const existing = await this.getCrowdData();
        const merged = { ...existing };

        for (const [channelId, info] of Object.entries(importedData.crowdData)) {
          if (!merged[channelId] || info.votes > merged[channelId].votes) {
            merged[channelId] = info;
          }
        }

        updates[STORAGE_KEYS.CROWD_DATA] = merged;
      } else {
        updates[STORAGE_KEYS.CROWD_DATA] = importedData.crowdData;
      }
    }

    // Import settings
    if (importedData.settings && overwriteSettings) {
      updates[STORAGE_KEYS.SETTINGS] = importedData.settings;
    }

    // Import stats
    if (importedData.userStats && overwriteStats) {
      updates[STORAGE_KEYS.USER_STATS] = importedData.userStats;
    }

    await chrome.storage.local.set(updates);
    return true;
  }

  // Clear all data
  static async clearAllData() {
    await chrome.storage.local.clear();
    await this.initialize();
    return true;
  }
}

// Make StorageManager available globally for content scripts
if (typeof window !== 'undefined') {
  window.StorageManager = StorageManager;
}
