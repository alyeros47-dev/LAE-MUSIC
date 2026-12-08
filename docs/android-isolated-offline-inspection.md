# Isolated owner offline inspection APK

Android reported an existing-package conflict when installing the official v6
APK. Play Protect accepted the file. This establishes the conflict category;
the exact on-phone signing/provider/permission subtype was not available.
The original and compatibility APKs install on Android 15 emulators, and the
historical APK files were recovered locally. Do not require the owner to search
for those earlier downloads again or delete an existing installation.

Add an explicitly separate `offlineInspection` build:

- Launcher label: LAE-MUSIC Offline Test.
- Application ID: `com.laemusic.listener.offlinetest6`.
- Version: 0.3.3-preview-offline-test / code 6.
- Distinct generated provider authorities, custom permission and private data.
- Same v6 offline pipeline, Premium/device ownership and licence checks, encrypted
  storage and daily expiry behavior. No billing enablement, account upgrade or
  entitlement bypass.
- Non-debuggable and not minified, so the actual inspection build can run the
  full instrumentation suite. Normal release shrinking and obfuscation are unchanged.

The official release remains `com.laemusic.listener`, version 6, LAE-MUSIC label,
original signing configuration and upload certificate. Existing signed AAB/APK
files remain unchanged. This is a phone inspection APK, not an additional Play
listing or a replacement AAB for the existing Play Console app.

CI uses a disposable debug certificate for the isolated instrumentation target
and test APK. The shipped APK must be signed with the existing owner upload key;
never distribute the CI-key artifact as the owner release. Verify the existing
certificate, unique package/provider/permission names, non-debuggable manifest,
16 KB native alignment and installation before publishing the phone file.

`-PofflineInspectionTests=true` targets instrumentation at the isolated package.
The standard debug checks retain their original package and behavior. CI
coexistence checks keep the older preview and official release installed and
verify that the earlier preview's private marker survives. Real worker tests
exercise actual progress, pause/cancel/retry/removal, forced storage-low scheduling
and encrypted playback after force-stop/reboot with HTTP rejected. Tests use
isolated accounts/audio and never purchase or invoke paid generation.

The phone signs in normally with its existing Premium test account. Its library
is private to this test app and is not copied from another app's sandbox. Preserve
all existing installations and local files. Use the official closed-testing AAB
for Play distribution; do not upload the separate inspection package to that app.
