# Account deletion — operation and release

Public Google Play URL: https://lae-music.com/delete-account

The public form accepts email without app installation or sign-in. Existing
SMTP sends an encrypted-outbox, random 256-bit, single-use 30-minute link.
Opening or previewing it never deletes; the customer must explicitly confirm.
Current credential and proven linked-role fingerprints are checked again in a
transaction. A signed-in alternative requires the current password. An email
match alone never links unrelated role records. Linked artist, partner and
listener roles are explained before confirmation.

Confirmed accounts lose sessions, social identities and public profile data.
Personal listening data and comments are deleted/anonymized; owned songs are
removed from the catalog; lyrics and voice profiles are erased. Tombstone IDs
remain for referential integrity of legally retained financial records.
Offline grants are revoked; cryptographic verification evidence is preserved
for past eligible streams. Financial balances, referrals, transactions and eligible streaming evidence are
not forfeited, reassigned, paid or recalculated by deletion. Immutable artist
notifications contain fixed status text and no personal message content.

Owned R2 media is erased with retryable, leased jobs. An initial 15-minute
window and prefix sweeps cover in-flight/orphan uploads. Failure never means
success. Other published tracks sharing a key block erasure for review.
New/late track and release writes cannot republish a deleted artist's content.
No paid API calls are made by this feature.

## Staff obligations

Owner console → Account-deletion shows processing requests, outstanding files
and provider follow-ups. MusicAPI task/persona references and local OpenAI
request references are retained for erasure enquiries. **This release does not
claim automatic third-party erasure:** authorized staff must contact the
processor and record its verified erasure or lawful-retention response. Do not
record an acknowledgement as confirmed erasure. Completion requires all file
jobs/prefix scans and provider confirmations. Aim to complete within 30 days;
investigate overdue requests. The provider-reference evidence field requires
fresh owner MFA under named administration.

Necessary identity is encrypted only for financial/rights obligations. The
minimum cutoff is after six full years following the relevant tax year;
longer legal holds apply where required. The separate encrypted identity
archive expires automatically after that cutoff unless held. Existing legal
financial/rights evidence remains governed by its legal retention obligations.
Confirm exact backup retention with Render/Neon before making a shorter
public promise; it has not been independently verified in this release.
Backups are restricted, and restoration must reapply confirmed erasures before
customer traffic resumes. Do not restore a deleted identity into normal use.

A disconnected phone cannot be remotely wiped: offline licenses/devices are
revoked server-side, the current web session removes local offline data, and
other devices refresh on reconnect. Customer-owned exports must be removed by
the customer. Google Play billing cancellation is separate and linked publicly.

## Verification

- `npm run test:deletion`: public page, secure origin/admin handling, SMTP template.
- `LAE_DB_TESTS=true DATABASE_URL=<disposable local DB> npm run test:deletion:postgres`:
  real PostgreSQL, captured mail, linked accounts, expiry/replay/credential
  changes, concurrent confirmation, financial preservation and storage failure.
- `npm run test:deletion:browser`: mobile/desktop form and explicit confirmation.
- Existing password-recovery, payment, publishing and regression checks.
- Optional main-only `account-access-tests.yml` live smoke creates/deletes one
  disposable listener and sends its link to the configured owner's Gmail plus
  alias. Read-only database inspection checks real SMTP acceptance, not inbox
  placement. It consumes no artist promotion or paid generation/payment.

## Android

The Android listening branch adds Profile → Delete account and data, opening
the same public verified flow. Google allows an in-app web link for this action:
https://support.google.com/googleplay/android-developer/answer/13327111
Version 4 retains `com.laemusic.listener` and the existing upload certificate.
The v3 AAB is preserved. Upload the new signed v4 AAB to Play; already installed
v3 builds do not gain the new Profile action until updated. No player changes.

## Safe rollback

Migration 043 is additive except narrow erasure guards on non-financial content.
Do not roll back to code missing this migration: startup rejects unknown DB
history. A rollback must keep migration 043 byte-identical and forward-disable
new routes/jobs if required. Never restore erased personal data from backup.
The separate unmerged natural-recording PR #63 also uses migration number 043;
rebase/renumber that pending migration before merging it into this main line.
