# Phase 1 verification — 30 November 2026

> Historical record of PR #63. See [the current inspection guide](natural-production-inspection.md) for migration 051, CPU separation, recording and finishing.

Development branch: `codex/natural-recording-phase-one`.
Base production commit: `ef4d9d3681255212117ec5bdfc12307df1e88771`.

No live settings, database, accounts, recordings or media were changed.
No paid API call, Music AI connection, merge or deployment was performed.

## Passed locally

- `npm test`: 1,245 passed, zero failed, one pre-existing skipped test.
  Includes six new provider/parser/audio/worklet tests plus existing generation,
  playback, payments, publishing, subscriptions and affiliate regressions.
- `tests/natural-recording-postgres.cjs`: nine passing tests, using the existing
  guarded disposable local `lae_music_ci` database and isolated temporary schema.
  Eight subtests cover authorization/consent, simultaneous submissions,
  ownership, serialized polling, uncertain responses, unknown results, process
  crash reservations, polling cooldowns and private routes/files.
- Existing artist-membership and bank-receipt migration suites: both passed.
  Only the expected new migration name was added to their inventories.
- New real Chromium browser workflow: passed at 390 and 1440 pixels. Actual
  AudioContext and AudioWorklet captured a synthetic microphone tone into WAV;
  checked audio samples, sample rate, duration, permission-denial recovery,
  explicit consent, automatic instrumental import, preview, timing controls,
  voice/mix downloads, reload reuse, paid-off state, zero browser errors,
  no horizontal overflow and zero axe accessibility violations.
- Existing four-minute voice-profile recording browser regression: passed at
  both widths. The original Studio workflow was not edited.
- `git diff --check`: passed.

Mobile and desktop images: `artifacts/natural-recording-390.png` and
`artifacts/natural-recording-1440.png` (local/CI artifacts).

One UI issue found during visual verification—negative elapsed time when
stopping before the scheduled audio start—was corrected and the affected browser
test rerun successfully. The narrower timeline label spacing was also corrected.

## Not yet verified

- A paid, real MusicAPI separation result and its actual stem response schema.
- Real microphone quality/acoustic timing on desktop and physical Android Chrome,
  wired/Bluetooth headphones, and a full four-minute natural recording session.
- Hosted CI will run after a draft PR is opened; local results do not imply hosted
  CI completion.

The implementation is ready for development review, not approved for public
activation. Real provider testing requires separate API-credit authorization.
No automated test is represented as proof of a real user's processed song.
