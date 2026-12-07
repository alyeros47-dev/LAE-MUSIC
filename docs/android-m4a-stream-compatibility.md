# Android M4A streaming compatibility

## Confirmed production failure

The owner identified **Can't Chain Our Praise**, published track **33**, by
Joshua Womplu. The website's stream response points to the published recording,
and a bounded 64-byte range request returned HTTP **206**, MIME
`audio/x-m4a`, total length **6,044,325 bytes**.

The Android v4 application's `Song.item()` uses
`/api/music/tracks/33/audio`. The same 64-byte request to that endpoint returned
HTTP **502** with `This recording is unavailable.` Three MP3 controls (tracks
32, 31 and 24) returned matching HTTP 206 audio from both routes.

The upload API already accepts `audio/x-m4a`. The public audio relay accepted
only `audio/mpeg` and `audio/mp4`, so it rejected this valid upload before
reading storage. This explains the website/app difference for this recording.

Read-only inspection of the original published file with ffprobe found an M4A
container with stereo Opus audio at 48 kHz, duration 372.32 seconds, and a text
subtitle track. Media3 extractor **1.7.1**, already used by Android v4, includes
Opus-in-MP4 handling (`BoxParser`, `TYPE_Opus`, `TYPE_dOps`). No conversion or
playback-service replacement is proposed. Physical Android playback after
deployment remains to be verified; no Android emulator was available here.

## Narrow correction

`lib/public-audio.js` normalizes the existing M4A alias to canonical `audio/mp4`
when checking the saved format and storage response. It returns the standard
MIME with unchanged original bytes. It continues to reject unrelated MIME
types and preserves size checks, range handling, backpressure, abort behavior
and published-recording checks.

No Android file, APK/AAB, recording, database row, migration, subscription,
price, payment, commission, royalty or listening-meter rule is changed.

## Verification

- Regression reproduced before correction: M4A range requests were rejected.
- Five relay tests pass, including all combinations of saved/storage M4A
  aliases with full GET, partial GET and HEAD, unchanged bytes and strict
  rejection of unrelated content types.
- Eight music-route tests pass, including the actual published M4A route,
  original MP3 behavior and no music-play/account writes during audio reads.
- Full application suite: **1,251 passed**, zero failed; one separately enabled
  PostgreSQL discovery test skipped.
- Git whitespace checks passed.

## Release status

Prepared separately in `/workspace/lae-m4a-stream-fix`, branch
`fix/android-m4a-stream-compat`, based on main
`02112c18088cd41ee7f0c8316f2efc6a9cb6a142`.

The owner authorized publication of this narrow correction. The separate pending
upload-workflow patch remains in `/workspace/lae-upload-fetch-fix` and is not
included in this release.

Release verification must confirm live track 33 returns canonical M4A audio
with HTTP 200/206, matching byte lengths/ranges, and working MP3 controls.
Reopening that song in the installed app remains the final physical-device check.
