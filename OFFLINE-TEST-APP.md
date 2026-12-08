# LAE-MUSIC Offline Test on your phone

Download and install `LAE-MUSIC-Offline-Test-v6.apk`, then tap Open in the installer. Its launcher label is **LAE-MUSIC Offline Test**. Keep the earlier LAE-MUSIC app installed; this app uses a separate package and private library.

1. Allow notifications when prompted so download progress can be shown.
2. Sign in normally with the existing account that has active Premium test access. No new account or payment is required for that access.
3. Open Discover, select a song, tap (…) and Save offline.
4. Open Downloads. Watch the actual percentage and wait for Saved on this device / 100%. Pause, Cancel, Retry and Remove are available.
5. Turn off Wi-Fi and mobile data, then play the song from Downloads. Close and reopen the app and verify playback again within the existing daily licence window.

The old app's local queued/downloaded files stay in its own sandbox. They are not migrated or deleted. The new app signs in to the same server account; Premium ownership, device limits, private encryption and licence checks remain active.

This is a phone inspection APK, not a replacement package for Google Play Console. The official app remains `com.laemusic.listener`, and its existing signed AAB is unchanged. Source changes remain in development PR #74 for review. CI uses a disposable test key only for instrumentation; this delivered APK uses the original owner upload certificate and was separately installation-tested.
