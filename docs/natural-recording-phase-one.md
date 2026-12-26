# Natural Recording Studio — Phase 1 (development only)

> Historical record of PR #63. See [the current inspection guide](natural-production-inspection.md) for migration 051, CPU separation, recording and finishing.

This adds a separate internal recording page. It does not change the existing
Studio, Music DNA, AI voices, two-track generation, prices, credits, publishing,
payments, royalties, affiliates or Android audio player. Music AI is not used.

## Approved instrumental handoff

“After successful separation, transfer the instrumental automatically into the recording timeline without requiring an external download and reupload.”

Implemented by an account-authenticated media route and browser audio decoding.
Only an explicitly identified full instrumental is accepted. Separate bass/drum
stems are not guessed to be complete backing tracks. Unknown provider schemas
remain held for review. Provider URLs must pass the existing public-host,
redirect, file-signature and 30 MB limits (MP3/M4A).

## Development access and spending controls

Nothing is enabled by default. Do not change production settings for review.
On an isolated development instance with an isolated database:

- `LAE_NATURAL_RECORDING_ENABLED=1`
- `LAE_RECORDING_TEST_ARTIST_IDS=<explicit existing test artist IDs, comma separated>`
- Keep `LAE_STEM_SEPARATION_PAID_ENABLED` **unset**. A new separation cannot be
  submitted until paid API usage is separately authorized and this is set to `1`.
- Existing `MUSICAPI_API_KEY` remains server-side; no Music AI credentials exist.
- Apply the normal migration runner. Migration 043 adds only its own job table.
- Use the normal artist sign-in, then open `/studio/recording`. No additional
  admin key is requested. Account ownership is checked for every song/job/file.
- Paid separation additionally requires existing artist-tool entitlement and the
  accepted Music Creator Agreement. No new pricing or generation deduction is
  invented. Customer pricing for separation is not decided by this implementation.

Local browser tests intercept every recording API request and use generated
test audio. PostgreSQL tests use an explicitly permitted disposable local
database. No test contacts the paid MusicAPI service.

## Workflow

1. Choose one of the signed-in artist's completed MusicAPI Studio songs.
2. Confirm permission. The server submits `/api/v1/sonic/stems/basic` with
   `clip_id`, after committing a unique account/song reservation.
3. Poll `/api/v1/sonic/task/{task_id}` no more frequently than every 20 seconds.
   Pending work survives reloads/restarts. Failed, ambiguous and uncertain
   submissions never automatically trigger another paid separation.
4. Import the instrumental into the timeline through the authenticated proxy.
5. Confirm voice ownership. Record the actual microphone against the backing
   track using one AudioContext clock and sample-frame-aligned AudioWorklet
   capture. Echo cancellation, automatic gain and noise suppression are
   explicitly disabled. Use headphones to avoid recording speaker bleed.
6. Preview instrumental/voice together; adjust levels and voice timing by up to
   one second in either direction for device latency. Preview/export share
   settings and lower the combined level only when necessary to prevent clipping.
7. Save the unprocessed voice WAV and/or combined song WAV locally. Recording
   ends at the song boundary or the existing four-minute recording ceiling.
   Microphone tracks are stopped/disconnected when recording ends or on exit.

Recorded voice stays in browser memory until saved; it is **not** sent for
training, cloning or cloud processing. Reloading loses unsaved voice recordings;
there is a leave-page warning. This phase does not auto-publish a modified
recording or weaken Studio upload-code audio fingerprints. Publishing derivatives
would require a separately reviewed provenance and authorization path.

## Verification and limitations

Run `npm run test:natural-recording`,
`npm run test:natural-recording:postgres`, and
`npm run test:natural-recording:browser`. Database tests require the same explicit
local-only `LAE_DB_TESTS=true` and disposable `lae_music_ci` URL as existing suites.

Browser verification exercises real AudioContext, AudioWorklet capture, synthetic
microphone tone, denied-permission recovery, automatic import, synchronized
preview, downloadable WAV content, reuse after reload, accessibility and mobile
layout. This is not a physical Android microphone or acoustic latency test.

Before enabling paid testing:

- Authorize a small MusicAPI stem-separation trial. Confirm its actual result
  labels, media host, supported duration and provider credit cost. Official stem
  result documentation does not fully specify the response shape.
- Verify a real owned song separates, imports and plays. If the actual schema
  differs, adapt from the observed response without guessing or retrying charges.
- Check a real desktop microphone and Android Chrome with headphones, including
  Bluetooth latency and a full four-minute session. Set timing manually where
  required; physical devices cannot be assumed to have zero latency.
- Confirm the preview/download sound and obtain the owner's review before merge
  or deployment. This is natural recording/mixing, not denoising or mastering.

References: https://docs.musicapi.ai/stems-basic and
https://docs.musicapi.ai/get-sonic-music .

## Rollback

On a development instance, remove the enable flag to close all new routes. No
existing media or account data is changed. Migration 043 is additive. Do not
roll a database back by deleting user data; the migration runner rejects older
code that does not recognize applied migrations, so retain migration 043 if
reverting application code after it has been applied.
