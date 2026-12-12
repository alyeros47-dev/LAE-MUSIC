# Studio interface inspection — 12 December 2026

Inspection only; production deployment and merge require the owner's Studio approval. The approved Creator Dashboard design is retained. Its inspection banner and account-switch buttons have moved to `/inspection`; customer-facing preview pages contain neither.

## Implemented

- Four separate, keyboard-accessible tabs: Lyrics, Music, My Voice and Library. Inactive panels are hidden, not appended to a continuous page. Tab switches retain live DOM/input values; existing per-artist browser drafts survive reloads. Tabs are not sticky and cannot cover form fields.
- Lyrics fields follow the requested order. Credits are compact; the approved 14 groups, 70 styles and 17 lyrics types are unchanged. Department and separate mood controls are removed from view; blank mood override leaves the approved profile's native mood/energy/atmosphere authoritative. Voice and multilingual choices remain independent.
- Lyrics and arrangement outputs are separately editable and copyable. Transfer carries title, lyrics, style and supported duration, confirms before replacing an edited music draft, then opens Music.
- Music accepts personal lyrics and arrangement directly through the existing normal generation contract, without a lyrics API call or predefined DNA. Generic male/female choices become production-style instructions; Persona uses the existing owned-profile flag. Duration, consent, quota reservations, audio playback/download, progress, history and one-use upload-code services are retained.
- My Voice retains actual microphone capture, complete mono WAV encoding, preview, consented upload, provider training/status and retry protection. Timer and waveform use captured audio samples; they are not a decorative animation. The provider/backend currently supports **one saved voice per artist**. Names are browser-local labels; replacing a profile preserves the existing single-profile behaviour. No fake multi-profile store or delete API was added.
- Library groups saved lyrics, saved styles/current music draft, generated recordings, generation history and upload codes, using existing account records and browser drafts. Server-side retention rules and storage are unchanged. Earlier description-generation services and their saved database records are unchanged; the structured artist form uses the existing Gospel/DNA lyrics endpoint. Owner description tools remain intact.

## Model and voice evidence

The public production capabilities endpoint reports music and lyrics integrations configured, `lyrics_model: gpt-6.1-sol`, voice uploads available, and **voice_upload_verified: false**. The model selector is internal: the current configured supported model is used. The existing server model verifier still checks availability before reserving/spending a lyrics credit. No model fallback, provider or credit-accounting changes were made. A successful production generation was not claimed or purchased during this task.

`musicapi-sonic.js` reads the authenticated artist's ready `persona_id` from PostgreSQL and submits `task_type: persona_music`, that owned `persona_id`, `audio_weight: 0.8`, `variety: off`, and the existing `sonic-v6` model. It does not trust a client-supplied foreign persona. Existing handler tests verify this payload and reject a missing ready persona before reserving a generation. Provider failure/verification handling is retained. This verifies the integration contract; it does not establish a new live voice-similarity or ownership-verification result.

## Inspection safety

The existing **free** Render service remains isolated, with no production database, credentials, payment connection or outbound provider client. `/inspection` contains sample-account controls, reset allowances and an explanation of simulation. No yellow/orange notice or sample-account controls are injected into customer-facing pages.

Lyrics/music generation and voice training in this preview are explicit **in-memory simulations**, labelled in their results. Audio is a synthetic MP3 tone; generated upload codes are labelled unusable in production. Uploaded voice bytes are validated then discarded, never sent to a voice provider. Real microphone capture/preview remains local until the explicit create action. Unknown mutation endpoints, including purchases, remain blocked. Production does not load the inspection simulation module.

## Verification

- Existing integrity suite: 1,260 passed, one existing skip.
- Existing Sonic HTTP tests: 31 passed, including authenticated persona selection, quotas, reservations, idempotency and refunds; all provider responses mocked.
- Desktop/mobile Studio journeys: all four tabs, 14/70/17 choices, every requested form field, independent copying, transfer/overwrite consent, reload-safe drafts, direct music without lyrics credit usage, real MP3 saving and playback, library rows, history/upload-code retrieval, consented sample upload and persona selection. Accessibility audits pass for the four panels.
- Existing recording fixture: complete four-minute WAV upload at 390/1440 pixels; actual audio-driven timer/waveform; explicit saved-voice choice and unavailable/failed-profile retry protection.
- Live hosted verification passed at 393/1440 pixels on source `6bcb8d0f324124df265ad25402cdf8471671dac4`, including simulated generation and persona flows, real preview MP3 playback/download, draft preservation and accessibility. The test waits for the refreshed credit balance before asserting it. Browser HTTPS transport used a local relay with Node system-CA verification; TLS verification was not disabled. The public user link uses normal HTTPS. Screenshots are saved under `artifacts/studio-interface` and in the focused CI artifact.
- Only the existing free inspection service was deployed (`dep-dceknjmk1f9s73ala880`). Redundant automatic branch workflows were cancelled, respecting the request to stop unnecessary checks. Full release-wide CI is not claimed as passed for this inspection. No live provider generation, production database change, production merge or production deployment is authorized by this inspection.

Rollback: production remains `9c4a607594a12e3bf8dd23b675ac191371a1e66d`; approved dashboard source is retained on the inspection branch. A source archive before Studio edits is in `/workspace/.private/studio-interface-rollback-20261212`, in addition to the earlier dashboard rollback archive. No general reset was performed.
