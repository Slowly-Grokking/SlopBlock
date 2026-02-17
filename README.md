I was unsuccessful in getting anyone else to use or even test this with me, so I never added it to the chrome store, and haven't been maintaining this repo.
If you want to use this extension please post an issue to express interest, and I'll continue working on this. It's just not worthwhile to make it for only me. 

# SlopBlock

Block slop videos on YouTube using crowd-sourced voting, similar to SponsorBlock.

## What is SlopBlock?

SlopBlock helps you reclaim your YouTube feed by blocking low-quality content channels. Using community voting, channels identified as "slop" are automatically hidden from your YouTube experience. Slop is not relegated to only 'AI Slop' but can be used to block any and all slop from bot accounts, accounts that steal content, corporate shill accounts, etc. We are hopeful that the community can set and maintain the quality bar as to what is considered Slop or not.

## Features

- **Crowd-Sourced Blocking** - Community votes determine which channels are slop
- **Two Modes**
  - **Strict Mode**: Block channels with 1+ votes
  - **Non-Strict Mode**: Block channels that meet vote threshold (default: 2 votes)
- **Personal Controls**
  - Mark channels as slop directly from video or channel pages
  - Whitelist channels you want to see (even if flagged)
  - View all your blocked channels in the dashboard
- **Real-Time Syncing** - Votes sync via Firebase to share data across the community
- **Import/Export** - Share blocklists with friends or backup your data
- **Privacy First** - No authentication required, no user tracking

## Installation

### From Source (Recommended)
1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top-right)
4. Click "Load unpacked"
5. Select the SlopBlock folder
6. Done! The extension is now active

## How to Use

### Marking Channels as Slop

**On a video page:**
- Look for the "Mark as Slop" button next to like/dislike buttons
- Click it to block the channel and submit a vote to the community database

**On a channel page:**
- Visit any channel
- Click "Block This Channel (Slop)" button
- The channel is blocked and vote is submitted

### Managing Your Blocks

Open the dashboard by clicking the SlopBlock icon in your toolbar:

- **Stats Tab**: See how many videos you've blocked and channels you've reported
- **Blocked Channels Tab**: 
  - View "Channels You Marked as Slop" (your personal blocks)
  - View "Crowd-Sourced Flags" (community-flagged channels)
  - Vote "Not Slop" if you disagree with a flag
  - Whitelist channels you want to see (personal preference)
- **Settings Tab**: 
  - Toggle Strict/Non-Strict mode
  - Adjust vote threshold
  - Manually sync with Firebase
- **Import/Export Tab**: Share blocklists or backup your data

## How It Works

1. **You mark a channel** → Vote submitted to community database
2. **Others sync** → They download the latest vote counts
3. **Threshold met** → Channel videos are hidden for everyone
4. **Abuse protection** → Users can vote "Not Slop" for manual review

### Voting System

- When you mark a channel as slop, it adds 1 vote to the community database
- In non-strict mode, channels need multiple votes (default: 2) to be blocked
- In strict mode, any channel with 1+ vote is blocked
- You can "whitelist" any channel to always see it (personal preference)
- Unblocking a channel you marked removes your vote from the database

## Privacy & Data

- **No authentication required** - No login, no user accounts
- **No tracking** - We don't track who votes for what
- **Firebase database stores**:
  - Channel IDs that have been flagged
  - Vote counts for each channel
  - Channel names (for display purposes)
- **Locally stored**:
  - Your personal blocked channels list
  - Your whitelist
  - Your stats (videos blocked, channels reported)

## Firebase Setup (For Community Database)

This extension uses Firebase Realtime Database to share vote data across users. The Firebase configuration is already included in `firebase-config.js`.

**All users connect to the same Firebase database** - this is how the community voting works! The API key is public and safe to share.

### Sync Schedule
- On first install
- On browser startup  
- Every 24 hours automatically
- After you mark a channel
- Manual sync via dashboard

## FAQ

**Q: Will this block non-AI channels by mistake?**  
A: The community voting system helps prevent false positives. You can always vote "Not Slop" or whitelist channels you trust.

**Q: What happens if I whitelist a flagged channel?**  
A: Whitelisted channels will NEVER be blocked for you, even if they have 1000 votes. It's your personal override.

**Q: Can I see who voted for what?**  
A: No - votes are anonymous. The database only stores channel IDs and vote counts.

**Q: How do I contribute to the blocklist?**  
A: Just use the extension! Every time you mark a channel as slop, you're contributing to the community database.

**Q: What if someone abuses the voting system?**  
A: Users can vote "Not Slop" on channels they think are wrongly flagged. These votes are stored for manual review.

## Contributing

Found a bug or have a feature request? [Open an issue](../../issues)!

## License

MIT License - feel free to fork and modify!

## Credits

Inspired by [SponsorBlock](https://github.com/ajayyy/SponsorBlock)
