# LAE-MUSIC Android testing downloads

This delivery branch contains verified Android builds and earlier testing artifacts. It does not deploy the live website.

## Phone inspection: LAE-MUSIC Offline Test

[Download LAE-MUSIC-Offline-Test-v6.apk](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Offline-Test-v6.apk) · [Validation receipt](LAE-MUSIC-Offline-Test-v6-validation.json) · [Phone instructions](OFFLINE-TEST-APP.md)

Use this separately labelled inspection app when Android reports a conflict with an existing package. It installs alongside the earlier preview and official app, keeping their private data. Application ID: **com.laemusic.listener.offlinetest6**. Launcher name: **LAE-MUSIC Offline Test**. It uses the original owner upload certificate, the v6 offline engine and existing Premium/device/licence restrictions. It is non-debuggable and has its own private encrypted library. Sign in normally and save the song anew; old local queues are not copied across app sandboxes.

The official Google Play package remains **com.laemusic.listener**, with the existing version 6 AAB and signing identity. Do not upload this separate inspection package to the existing Play listing. Website, backend, payments and production account settings are unchanged.

Verified: 28 unit tests, zero lint errors, nine Android 15 checks on this actual isolated package including real download progress/cancel/retry/removal and encrypted playback after force-stop/reboot with HTTP blocked. The owner-signed delivery APK also passed clean install, reinstall and launch alongside both existing packages, preserving the earlier preview's private test marker. [Isolated device CI](https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/48110876066) · [Exact signed installer CI](https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/48113924935) · [Development PR #74](https://github.com/alyeros47-dev/LAE-MUSIC/pull/74).

SHA-256: `2039e3f1de350dcc83d51fbce02ba397533733f877cc71063ebdd22b2a213967`. Size: **18,350,662 bytes**. Previous APKs and AABs remain available below.

## Latest update — version 6: offline download recovery

**Phone installer compatibility package:** `LAE-MUSIC-v6-Install.apk` adds a traditional JAR signature alongside the existing APK v2/v3 signatures. Its application code, resources, manifest, package, version and original signing certificate match the original v6 APK exactly. This is a packaging compatibility attempt; the supplied phone’s exact generic installer rejection is not yet confirmed. The official AAB and original APK remain unchanged.

The exact installer file passed Android 15 clean installation, reinstall, update in both directions with the original v6 APK, and launch. The earlier Preferences Preview remained installed and its private test data was preserved. [Installation CI](https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/48106498424) · [Installer validation receipt](LAE-MUSIC-v6-Install-validation.json) · [Original v6 APK](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Android-v6.apk).

[Phone installer APK](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-v6-Install.apk) · [AAB for Play Console](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Closed-Testing-v6.aab) · [Validation receipt](LAE-MUSIC-Closed-Testing-v6-validation.json) · [Testing guide](OFFLINE-DOWNLOAD-V6.md)

Package **com.laemusic.listener** · version code **6** · version name **0.3.3-preview** · target API **36**. The APK and AAB use the original upload certificate. The APK is generated from this same tested AAB.

Fixes deferred/stale offline queues, reports real transfer percentages in Downloads and notifications, and offers Pause, Cancel, Retry and Remove. Premium/device checks, daily signed licences and private Keystore-encrypted files are preserved. After installing v6, sign in normally and tap Retry on an old queued entry, or choose Save offline from a song’s menu. Profile shows build 6 so the installed build can be checked.

Validation: 28 unit tests passed, lint zero errors, and nine device checks each on Android 15 and 16. The real WorkManager transfer was tested with Android’s storage-low flag forced on despite ample actual disk space, followed by encrypted offline playback after force-stop/reboot with network rejected. Signature, bundletool and 16 KB alignment checks passed. [Verified CI](https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/48090718174) · [Source PR #73](https://github.com/alyeros47-dev/LAE-MUSIC/pull/73).

The APK uses the official release package; an older inspection APK can be a separate package with its own saved library. No uninstall or app-data reset is required by this change. The AAB is for Play Console; APK is for phone installation. Data sync remains required for foreground downloads; the existing declaration/video guide still applies. No billing, website, backend or production account settings are changed in this Android release.

## Earlier inspection preview

Download: https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Android-Preview.apk

Source commit: 0da3f273f8434e2a8f72f93fdc2f0788d46c67c5
Draft PR: https://github.com/alyeros47-dev/LAE-MUSIC/pull/59
Verified build and device tests: https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/44237351958
APK SHA256: 73746070f537836de44481064451dc8a1882c2dd8e2c77958f6ca31959709419

This is an internal listening preview, not a Google Play release. Google Play purchases remain disabled. Real-account/device testing and the documented release requirements remain pending.

## Music preferences preview — 18 November 2026

Download: https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Preferences-Preview.apk

App label: **LAE-MUSIC Preferences Preview**. Package: `com.laemusic.listener.preview.preferences`. Installs separately from the original tested preview, preserving that app and its saved downloads. Sign in normally in the new app; local downloads do not migrate between separate packages.

Source: `bc1a68da22f8551a0095bb7628d2d37927ae2d9d` · Draft PR #59.
Verified CI: https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/44276739178
28 JVM tests; lint zero errors; seven device tests each on Android 15 and Android 16, including preferences/account isolation, locked-screen transitions and protected playback after reboot.
APK SHA256: `43830f57b2bf789c1aaf4f132f82e61fce6202690b598a27c7ae5354079be2e9`.

This is an owner inspection APK. Play purchases remain disabled. Google Play Console, signing, billing/deletion/moderation integration and policy/metadata review remain release requirements. The live website, existing payments and tested playback engine were not changed. This download branch is not merged into production.

## Signed Google Play draft upload — 18 November 2026

[Download the signed AAB](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Closed-Testing-v3.aab) · [Upload instructions and remaining release gates](LAE-MUSIC-CLOSED-TESTING-GUIDE.md) · [Public upload certificate](LAE-MUSIC-Upload-Certificate.pem) · [Validation receipt](LAE-MUSIC-Closed-Testing-v3-validation.json)

Package `com.laemusic.listener`, version code `3`, version name `0.3.0-preview`, target API 36. SHA-256: `4f4dbe55f4cd7162ee5ab842809e1d93d110747631a369dd91735a48d3fae55e`.

The existing CI-tested release bundle was signed with a dedicated upload key; all original application entries remain byte-identical. Fresh strict signature, bundletool/APK-generation and 16 KB alignment checks passed. Existing 28 unit tests and seven device tests each on Android 15/16 are reused for unchanged application code.

**Ready for draft AAB upload, not a declaration that the closed test has been published or is policy-approved.** Google-managed app signing, required app-content/compliance work and review, and 12 eligible testers' continuous opt-in are still required. Google Play purchases remain disabled. An owner-controlled upload-key backup also remains outstanding; private key/passwords are excluded from this branch. See the guide. The original APK downloads and live website are unchanged.


## Latest recovered signed bundle — version 4

[Download LAE-MUSIC-Closed-Testing-v4.aab](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Closed-Testing-v4.aab)

This is the existing signed Android closed-testing bundle, recovered and reverified without rebuilding the app. Package: `com.laemusic.listener`; version code: **4**; version name: `0.3.1-preview`; target API: **36**; minimum API: **26**; size: **9,048,035 bytes**.

The original upload certificate is preserved. Strict signature verification, bundletool validation, native 16 KB ELF alignment and 16 KB bundle page configuration passed. All application entries match the successful source CI build; only build metadata differs. Source commit `0d7483de99f43d62cba24458443fead62b3cb0ac` has the same Android tree as the latest Android branch. Successful unit/lint and Android 15/16 device checks: https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/47132680130.

SHA-256: `44cd6126da10bf3e861ca372d416ae63c8c721c3ee95f5da06e292aa22752665`. [Validation receipt](LAE-MUSIC-Closed-Testing-v4-validation.json).

Use the `.aab` file in Google Play Console → Closed testing → Create new release. An AAB is uploaded to Play Console, not installed or opened as a phone app. Version code 4 follows the previous code 3; Google Play must not already have used code 4. Play Console's existing upload certificate must match the preserved LAE-MUSIC certificate. Console state and policy-review acceptance cannot be verified from this repository.

The previous version 3 and preview downloads are preserved. No website, backend, music, billing or payment code was changed or deployed by this recovery.


## Latest closed-testing update — version 5

[Download LAE-MUSIC-Closed-Testing-v5.aab](https://raw.githubusercontent.com/alyeros47-dev/LAE-MUSIC/android-preview-downloads/LAE-MUSIC-Closed-Testing-v5.aab)

Package **com.laemusic.listener** · version code **5** · version name **0.3.2-preview** · target API **36**. This update corrects silent sign-in failures: errors appear inside the sign-in panel, the password remains available for retry, and unrelated background loading cannot disable Sign in. Passwords are not persisted or logged by this change. JSON requests have a bounded timeout; existing offline download timeouts and the playback engine are preserved.

Signed with the existing LAE-MUSIC upload key. Strict signature and bundletool checks, 16 KB native alignment and 16 KB bundle page configuration passed. All original CI bundle entries remain byte-identical after signing. Unit tests: **28 passed**; lint: **0 errors**; Android 15/API 35 and Android 16/API 36: **9 checks passed each**, including rejected/network-failed login retry, locked-screen playback and protected-download/reboot checks. [Successful CI](https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/47919990704) · [Validation receipt](LAE-MUSIC-Closed-Testing-v5-validation.json) · [Android fix PR](https://github.com/alyeros47-dev/LAE-MUSIC/pull/71).

`FOREGROUND_SERVICE_DATA_SYNC` is retained because the existing WorkManager protected-download worker actively requires it. [Data-sync declaration wording and separate video checklist](GOOGLE-PLAY-DATA-SYNC-DECLARATION.md). Keep the existing media-playback demonstration; also demonstrate a user-triggered download for Data sync / Network transfer: Upload or download.

This is an AAB for Play Console, not a directly installable APK. Upload it to Closed testing → Create new release; it does not update an older separately installed inspection APK by opening the file. Google Play's upload-certificate and unused-version-code checks still apply. Repository/build checks do not establish Google policy approval or verify a particular production account's credentials.

No production account was upgraded, no payment was charged, and no website/backend code was changed or deployed in this Android update. Temporary owner Premium testing access requires the owner account to be identified and verified separately. Earlier version 3/4 bundles and inspection downloads remain available.
