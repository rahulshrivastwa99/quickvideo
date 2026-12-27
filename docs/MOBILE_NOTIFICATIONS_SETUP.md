# Notifications

Path: worker, Expo push service, Firebase (Android) or Apple (iPhone), phone. Setup steps are in [SETUP_GUIDE.md](../documentation/SETUP_GUIDE.md), part 4.

- The app asks for permission only after the first reel starts, never at first open.
- Three messages: check the details, reel ready, reel failed. They carry only the reel's id.
- Android channel: `reels`.
- When Expo says a phone is gone, its token is removed. Delayed receipts are not read yet.
- Without `EAS_PROJECT_ID`, or on a simulator, everything about notifications is off and the app works the same.

Not tested yet: needs your Expo, Firebase and Apple accounts and a real phone.
