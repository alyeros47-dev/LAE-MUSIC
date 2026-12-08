# Testing offline downloads in Android v6

1. Install `LAE-MUSIC-v6-Install.apk` (the compatibility-packaged phone APK) on the testing phone, or distribute the matching version 6 AAB through Play closed testing. Profile identifies version 0.3.3-preview / build 6.
2. Sign in normally to the existing Premium testing account while online. Use the existing password; no new purchase is required for an account with active test access.
3. In Downloads, tap Retry for a previously stuck queued entry. For a new song, open Discover, tap its (…) menu, then Save offline.
4. Open Downloads. Scheduler waiting and secure preparation have their own labels; transfer percentages come from actual encrypted bytes written. Pause or Cancel stops that work. Retry starts a fresh authorized transfer; Remove removes the entry and local audio.
5. Wait for Saved on this device / 100%. Turn both Wi-Fi and mobile data off, play the saved song from Downloads, then close and reopen the app and play it again.

The library stays inside LAE-MUSIC, in private encrypted storage. Existing device ownership, Premium checks, signed licence expiry and daily refresh requirements apply. Completed downloads are not converted into public MP3 exports.

Verified automated evidence: 28 unit checks and zero lint errors; nine device checks each on Android 15 and 16. The actual WorkManager worker, device signatures, server-signed fixture licence, media download, encryption, notification percentage, pause/cancel/retry/removal and real Media3 playback after reboot were exercised. Test HTTP transport rejects network for the reboot playback. The tests use isolated audio/accounts rather than creating real financial activity. The supplied phone has not been remotely controlled; its result should be confirmed on this updated build.

Source and test results: https://github.com/alyeros47-dev/LAE-MUSIC/pull/73 and https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/48090718174.

The APK and AAB contain the same release application code, package `com.laemusic.listener`, version code 6. The existing upload certificate is preserved. Previous inspection downloads and AAB versions remain available in this branch. Google Play Console controls the closed-test distribution and policy review.
