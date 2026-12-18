# Instrumental and beat generation — inspection release

Status: feature branch only; production merge requires the owner's inspection and approval.

## Scope

Base production commit: `06f3d169630ccb7d2544eb93cecb33fbab1db53a`.
Branch: `feature/studio-instrumental-generation`.
Existing preview: https://lae-music-dashboard-inspection.onrender.com/inspection?role=artist&next=music-studio

The approved Studio gains one compact Song with Vocals / Beat / Instrumental selector. Instrumental mode shows title, description, supported duration, the existing rights/spending consent and Generate Instrumental. Lyrics, language, generic voice and persona controls are hidden and disabled. Switching modes preserves vocal and instrumental drafts; a Lyrics transfer or explicit persona selection returns to vocal mode. Consent is not silently carried between modes.

## Provider contract and prices

The existing `/api/music/sonic/create` endpoint continues to use MusicAPI.ai Sonic v6. Instrumental requests use the documented description format: `task_type=create_music`, `custom_mode=false`, `make_instrumental=true`, and `gpt_description_prompt`. They send no lyrics, voice persona, vocal-gender selection or auto-lyrics operation. Descriptions are limited to 350 characters, leaving room for the platform's Christian/Gospel and no-vocals direction within the provider's 400-character description limit. Input is rejected before reservation rather than silently shortened.

References checked on 18 December 2026:

- https://docs.musicapi.ai/sonic-instructions.md — Instrumental Mode.
- https://docs.musicapi.ai/credits-usage-guide.md — generation-type operations cost 20 provider credits, independent of the model.

Customer pricing remains 25 LAE-MUSIC credits per standard generation. Provider credits and customer credits remain separate. No Lyrics API request or lyrics-credit deduction occurs for an instrumental. Purchased lots, expiry order, reservations, confirmed-failure restoration, ambiguous-submission reconciliation, free-generation eligibility, capacity checks, commissions and publication eligibility use the existing code paths. Vocal provider requests and legacy request hashes retain their original format. Instrumental request hashes include the mode, preventing cross-mode request-key reuse.

## Completion and publishing

Instrumentals remain normal completed Sonic tasks, so existing playback, downloads, history, per-output authorization codes and audio-hash-bound publishing remain available. Generating an instrumental does not grant new artist membership or external-upload entitlements. Existing free-promotion publishing benefits and their limits remain in force.

No database migration or pricing/accounting configuration change is introduced. No Android change is required; creator production remains on the website.

## Verification

- Unit/integrity suite: 1,278 passed, one existing skip; includes five instrumental contract, validation, adapter and replay checks. Existing 31 mocked Sonic handler checks pass.
- Deployment guards: three tests confirm that only the existing free inspection service can receive a deployment; production, paid plans and an unapproved branch are rejected.
- Disposable PostgreSQL: 34 checks pass for paid-credit/payment/referral/expiry/concurrency/refund/capacity and launch-promotion behaviour. Instrumental requests reserve 25 customer credits once, confirmed provider rejection restores them, uncertain submission retains its reservation, and lyrics-credit ledger rows remain unchanged.
- Additional real-handler instrumentation covers both vocal and instrumental free generations, completion and exhaustion. An instrumental receives an owned, audio-bound upload code and publishes under its existing eligible launch allowance.
- Browser journeys at 320, 393 and 1440 pixels cover mode visibility, input/consent validation, draft persistence, missing-persona bypass for instrumentals, mode transfer, exact credit debit, replay without another debit, playback, MP3 download, upload code and history. Accessibility and horizontal-overflow checks pass.
- Existing 393/1440 Studio journeys pass: all four tabs, 14 Gospel groups, 70 DNA styles, 17 lyrics types, independent output copy/transfer, personal-lyrics generation and consented persona handling.

All provider, payment and storage responses in tests are simulated. No chargeable API request has been authorized or made. The inspection's generated audio is a synthetic fixture, clearly labelled after generation; it does not demonstrate the real provider's musical quality or prove an actual vocal-free recording. A paid provider acceptance test requires separate authorization.

## Inspection isolation and rollback

The existing free Render service `srv-dceinh2fngtc73d80oa0` uses `deploy/creator-inspection.Dockerfile`, no environment credentials and no database. The guarded Actions job can only POST a deployment for this service at the tested feature commit. It cannot create services, change plans, modify configuration or deploy production. It verifies the preview health/source commit and that the production deployment identifier stayed unchanged.

Previous inspection rollback commit: `2483aa358288b66245bfa7481a545b3ae84d113a`. Re-deploy that retained commit to the inspection service if necessary. Production remains on its existing release until approval; there is no production database rollback to perform.
