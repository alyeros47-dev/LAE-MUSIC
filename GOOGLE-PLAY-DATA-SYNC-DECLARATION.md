# Android foreground-service declarations — version 5

## Actual data-sync use

Retain `android.permission.FOREGROUND_SERVICE_DATA_SYNC`. It is actively used,
not an unused transitive permission. `OfflineRepository.enqueue()` creates a
one-time, network-constrained `OfflineDownloadWorker` only after a signed-in
listener taps Save for offline (or explicitly retries a saved song).
`OfflineDownloadWorker.doWork()` calls `setForeground()` with
`FOREGROUND_SERVICE_TYPE_DATA_SYNC`. WorkManager hosts the transfer through
`androidx.work.impl.foreground.SystemForegroundService`, declared `dataSync`.
The worker verifies the account, device signature and current Premium licence,
fetches the protected song, encrypts it into account/device-bound local storage,
verifies its size, and marks it ready. It does not export an ordinary audio file.

This transfer is separate from `MusicPlaybackService`, which uses
`mediaPlayback` for listening. Removing data-sync while keeping this worker can
break offline downloads on recent Android versions. No new FGS permission or
background activity is introduced by the sign-in correction.

The transfer displays the Saved music / Saving music foreground notification.
The Downloads screen provides progress and pause/retry/delete controls. The
worker ends after completion or failure; pausing/signing out cancels its work.
The application does not directly launch this FGS from a boot receiver. Existing
WorkManager recovery and Android 15/16 interruption/reboot tests must continue
to pass; this audit does not change that scheduling behavior.

## Google Play Console declaration

Under foreground service types, declare **Data sync → Network transfer: Upload or download**.
The app uses the download part of this combined use case.
Keep the existing **Media playback** declaration and its existing demonstration
video. Do not declare recording, media processing, backup or location for this
song-download function.

Suggested description:

> A signed-in Premium listener explicitly saves a song for offline listening.
> The app downloads that selected song into protected local storage while
> displaying a Saving music notification and progress in Downloads. The user
> can pause or cancel the transfer. It ends when the download completes or
> fails, and enables listening without a network connection.

The justification for continuing while backgrounded is completion of the
specific user-requested download with visible progress. Do not claim downloads
cannot be paused: the app deliberately offers Pause.

## Separate data-sync video evidence

The media-playback video already provided does not by itself demonstrate a
song download. Capture the actual current app doing this sequence:

1. Sign in to the authorized temporary Premium testing account.
2. Select a published song and tap Save for offline.
3. Show Downloads changing from queued to downloading and displaying progress.
4. Background the app and show the Saving music foreground notification while
   the transfer is active; return to Downloads and show completion.
5. Optionally demonstrate pause/retry. Turn off network access and play the
   saved song inside LAE-MUSIC.

Use an unlisted/shareable video URL accessible to Google's reviewers. Hide
passwords and private account information. Do not represent simulated tests as
a video of production account access. This task does not submit declarations or
claim Google has approved them.

## Official reference checked

Android's service-type documentation explicitly lists **data upload or
download** under `dataSync`, with `FOREGROUND_SERVICE_DATA_SYNC` and the matching
foreground type. It also states the Android 15+ boot-receiver restriction.
https://developer.android.com/develop/background-work/services/fgs/service-types#data-sync


## User impact text for Console

**If deferred:** The selected song will not be available offline when the listener
expects it, for example before leaving network coverage. Starting promptly lets
the listener see and manage that requested download.

**If interrupted:** The protected song cannot be marked ready until its download
and integrity checks finish. The user can retry or pause the download; incomplete
files are never presented as playable offline songs. This is why the app keeps a
visible notification while the selected transfer runs.

**Video requirement:** Google Play asks for a video demonstrating each foreground
service feature and the steps the user takes to trigger it. The official Data
sync / Network transfer use case specifically asks to show a user initiating an
upload, download, data sync or server-side processing.
https://support.google.com/googleplay/android-developer/answer/13392821?hl=en
