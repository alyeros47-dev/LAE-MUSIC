# Credit and referral production readiness — 13 December 2026

The owner approved the design and authorized a production merge **if payment,
credit delivery and referrals are working**. Production cutover is held because
the remaining live financial prerequisites below are not satisfied. This report
supersedes earlier statements that design approval alone was outstanding.

## Verified

- Existing production Render service: `srv-db84s7m89jmc73c7l9rg`, branch `main`.
  Its live release remains `0f7b88d019f6a87e7126f8066f01e2a186285624`.
- A fresh production inspection used a PostgreSQL READ ONLY transaction and
  retrieved an existing paid Monnify receipt from the authenticated live API.
  Monnify configuration and public acceptance checks passed. Two live listener
  receipts exist; there are no live artist-credit receipts yet.
- No pending legacy orders, historical team/milestone awards, commissions
  requiring review, conflicting linked-role referrals or open affiliate
  withdrawals were found in the scoped migration inventory.
- Real disposable PostgreSQL + actual Monnify adapter/checkout code, with only
  provider HTTP responses simulated: registration through an activated referral,
  NGN checkout, payment signature and exact-amount checks, immediate lot delivery,
  one 20% pending commission, duplicate protection, persistent repeat-purchase
  attribution, restart recovery, and rejection of unpaid/mismatched attempts pass.
- Full local application suite: 1,265 passed, one pre-existing skip.
  Combined PostgreSQL credit/Monnify/reconciliation suite: 30 passed, none skipped.
  These do not claim a new live purchase, paid generation or real bank transfer.

## Defect corrected

The existing automatic Monnify recovery worker covered Premium listener
payments only. Artist checkout could depend on the webhook or customer returning
to verify payment. The worker now also checks owned live artist attempts through
the existing server-side verifier. It never initiates a payment. It preserves
amount, currency, merchant, order, expiry and idempotency checks. Unpaid or
mismatched attempts are not counted as confirmations. Recovery reuses the
existing worker and introduces no paid infrastructure.

Normal signed webhook confirmation delivers the lot and commission in the same
transaction. The fallback worker checks eligible attempts on its existing
one-minute cadence; it is not an instant-delivery guarantee when the provider or
webhook is unavailable. Expired quotes/orders retain their existing review
requirements rather than bypassing the original financial terms.

## Remaining production prerequisites

1. **Withdrawals:** `config/affiliate-payouts.json` keeps sending disabled.
   Merchant-disbursement confirmation, sandbox verification and controlled-live
   verification flags are false. Production environment names contain neither
   `MONNIFY_DISBURSEMENT_SOURCE_ACCOUNT` nor `MONNIFY_WALLET_ACCOUNT_NUMBER`, and
   no sandbox payment credentials. Receiving money through Monnify does not
   establish authorization or a source wallet for sending money. A merchant must
   identify its approved payout wallet and supply sandbox credentials through
   secure service configuration; then the existing bank/settlement/payout checks
   and a separately authorized controlled transfer can verify sending. Do not
   flip approval flags or claim withdrawals work without that evidence.
2. **Provider capacity:** read-only balance is 1,300 subscription API units.
   Current official [cost guide](https://docs.musicapi.ai/credits-usage-guide.md)
   and [Sonic guide](https://docs.musicapi.ai/sonic-instructions.md), fetched on
   13 December, specify 20 API units for `create_music` and `persona_music` on
   Sonic v6, returning two songs. That is an upper bound of 65 requests before
   existing/promotional obligations, other provider operations and a safety
   reserve. No 1:1 conversion to customer credits is valid. The feature still
   needs its audited, conservative capacity snapshot and a staff refresh process
   (snapshots expire within 24 hours). No provider renewal or top-up was requested.
3. **Financial cutover:** production currently has migrations 001–045 only.
   Migrations 046/047 and programme activation have not run. Before approved
   cutover, take the encrypted database backup, prove isolated restoration,
   compare existing balances/entitlements/referrals and apply the additive
   migrations with the feature disabled. Activate through audited owner controls
   only after the above prerequisites are satisfied. Preserve annual publishing
   entitlements and historical Premium reserves as documented in the original
   inspection report; no additional financial-policy change is implied.

The read-only audit report is encrypted in GitHub Actions run `49111427923`;
the decrypted operational copy is private and contains no exported credentials.
Production writes, created payments and paid generations during this check: zero.

## Withdrawal configuration follow-up

The owner subsequently authorized configuring withdrawals. Read-only run
`49115013939` (13:23 UTC) confirmed live Monnify authentication, the configured
bank-details encryption key and the merchant's original payment settlement
binding. The live source wallet is absent, and sandbox credentials/wallet are
absent. No transfer was submitted and no production variable or approval flag
was changed.

The current official [Single Transfers guide](https://developers.monnify.com/docs/disbursements/single-transfers)
requires the account holder to request third-party disbursements under
**Settings → Preferences → Disbursements → Enable Disbursements to third party
accounts**. Monnify reviews the request and requires the sending server's IPs
to be whitelisted. OTP authorization remains enabled by default. We have not
verified that those merchant-side prerequisites are completed.

Corrected the audit's transfer-list URL to the documented `/single/list` and
accepted documented alphanumeric provider transfer references while retaining
full reference/amount/currency/recipient matching. The live list URL returned
HTTP 404; that response alone proves neither approval nor denial of transfers.
Withdrawal unit tests and all 22 disposable PostgreSQL affiliate lifecycle
tests passed, including reservations, review, settlement, duplicate protection,
OTP, reversals and uncertain outcomes. Simulated responses do not establish a
successful live withdrawal.

The next required input is the merchant's ten-digit payout wallet account number
and its actual disbursement approval status. Do not substitute a customer's
wallet, the business settlement bank account, or an invented account number.
Configure the verified wallet securely as `MONNIFY_DISBURSEMENT_SOURCE_ACCOUNT`,
preserving other service variables, then verify wallet identity/balance, sending
IP authorization and sandbox behavior. A controlled live test also needs an
identified recipient and explicit test amount; do not move real funds merely to
discover whether the account is enabled. No paid static-IP service is authorized.

## Rollback

Production has not changed. The candidate remains on the isolated feature and
inspection branches. The prior inspection rollback point is `f074a08`.
After an eventual financial launch, use the documented pre-write rollback only
before new financial activity; otherwise retain ledgers and correct forward.
