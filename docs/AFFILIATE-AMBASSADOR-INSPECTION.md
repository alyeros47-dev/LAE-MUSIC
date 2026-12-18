# Affiliate upgrade and Founding Ambassadors — inspection release

Management approved production merge and deployment on December 18, 2026. The release preserves live baseline `dabebbf9ea9434c79efbb1a8cc1f494838ea1e78`, including PR #84 instrumental generation. The application tree matches the verified inspection commit `e3eb0dea1babb2764bb0050f670573fec2f40726`; the release adds only backup/deployment safeguards and this documentation. Before merging, the release workflow must prove an encrypted database backup, full restoration and migration without changes to historical records. The prospective regular first/repeat policy is approved for activation, with existing lifetime commitments protected. Special Ambassador accrual and milestone payouts remain gated until management finalizes their previously reserved counting and withdrawal rules. No disbursement switch is enabled.

## Implemented business rules

- New regular referral relationships under the approved prospective policy: 20% of the customer's first verified successful credit purchase; 15% of subsequent verified purchases. The permanent account attribution survives devices and browsers. Regular affiliates have no second-level credit reward.
- Existing referral relationships established before the first policy activation retain their recorded lifetime commitment, at least the previously promised 20%. Previously quoted orders, paid receipts, accrued balances and historical commissions are not rewritten. Management should review existing affiliate terms before activating the prospective policy.
- A purchase's first/repeat slot is serialized by buyer and accounting book and persisted with verification. Concurrent payments cannot both take the first slot. A refunded first purchase is reversed financially but does not reset that slot; this prevents repeated first-purchase bonuses. Test and live sequences are separate.
- Invitation-only Founding Ambassadors: free, existing-account enrollment; 20% lifetime direct commission and a separate temporary 10% reward exactly two referral edges below the Ambassador. A direct sale does not also earn the same Ambassador the indirect reward. No third-level reward or recruitment payment exists.
- The existing maximum of 100 founding positions remains enforced through immutable membership, 100 database slots and serialized single-use invitation redemption. Management can issue batches. Codes are email-bound, hashed at rest, expiring, revocable before use and revealed only on issuance. Ordinary accounts cannot issue invitations or write programme settings.
- Regular activation under the prospective policy requires a verified purchase of at least 50 credits, a completed generation after purchase, publication of a recording belonging to that generation, and explicit acceptance of the programme terms. Existing activated accounts are preserved. The separately requested email-verification gate is removed; activation does not mark an email verified. Existing publishing entitlements still apply; buying credits does not silently grant publishing membership.

## Milestones and money

Default cumulative targets: 1,000 / 10,000 / 100,000 qualifying indirect purchases. The default counts distinct verified purchase orders, including repeat purchases. Registrations and duplicate notifications do not count. Management can choose a unique-paying-customer alternative and configure three increasing targets **before accrual**. Once activity exists, a database guard prevents retrospective reinterpretation; a reviewed forward transition is required.

The reward is 10% of each actual eligible credit purchase value. Fixed minimum milestone cash amounts are not used. Processing charges are excluded. Cash earnings remain in their original USD/NGN payment currency. USD network totals and milestone audit totals use the original USD base price and are labelled as accounting references, never represented as converted withdrawable cash.

The final milestone permanently stops new special allocations. Refunds can reduce net progress but cannot reopen graduation. Direct 20% commissions continue after graduation and programme closure. Prior legitimate rewards remain recorded. The inherited 2027 programme dates remain configurable; the default is January 1 through December 31, 2027.

Each purchase, allocation, adjustment, milestone, approval, native earning and withdrawal allocation has a unique durable identity. Refunds/chargebacks append adjustments and reverse the applicable direct and indirect native earnings. Reserved/paid amounts enter the existing recovery-hold process; historical records are not deleted. Management risk holds block withdrawals without erasing earned balances.

Milestone counting approval, programme terms approval and withdrawal-condition approval are separate administrator controls. Both the regular upgrade and Ambassador programme default **off** in migrations. Milestone withdrawal approval defaults **off**. No automatic bank transfer is enabled.

Milestone approval selects only unique valid earnings within the achieved milestone cohort, deducting previously approved lots. Approval does not invent wallet funding or declare bank payment successful. Original Monnify settlement, merchant, payment, quote, currency and paid totals must still pass the existing funding gate before withdrawal. Existing withdrawal minimums, bank verification, review and transparent 3% processing fee remain in use.

A verified customer payment is not rolled back because recoverable cash-commission allocation fails: the verified first/repeat sequence and milestone entitlement persist, and the existing durable reconciliation outbox retries native earnings exactly once. A reward earned before graduation can be reconciled afterward without a new purchase or extra accrual.

## Interfaces

The compact black-and-gold Ambassador workspace has exactly five main sections:

1. Overview: original-currency available balance, direct earnings, accumulated rewards, recruited/active affiliates, direct/indirect customers, qualifying purchases, USD base network sales, three milestone progress cards, referral link/code, copy and share.
2. My Affiliate Network: direct affiliates, direct customers and indirect customers, with pagination and aggregate statuses. No email, bank, password or private customer balances are exposed.
3. Commissions and Rewards: separate direct/indirect earnings and transaction history.
4. Marketing Materials: a functional referral-message copy action and concise promotion guidelines.
5. Withdrawals: the existing bank-verification/request APIs, minimums, exact fee/net preview and withdrawal history.

Owner management includes invitations/revocations, prospective regular policy, programme dates/counting/targets, review switches, member performance, payment/rate audit records, risk review and milestone approval. Live/test books are selected explicitly. Sensitive writes require fresh owner authorization. Existing finance, content and support roles cannot perform Ambassador-policy writes.

The regular Affiliate Dashboard retains its approved layout, with corrected prospective rate/terms copy. Its eligibility action points to credits, generation or publication according to the missing step rather than inviting another payment unnecessarily. Public affiliate, FAQ and terms content follows the enabled prospective policy; legacy copy remains while the upgrade is disabled.

## Database migrations

`049-founding-ambassadors.sql` adds programme settings, 100 slots, invitation/revocation records, membership, risk reviews, immutable per-purchase USD audit allocations/adjustments, cumulative milestones and approvals. Derived customer/progress counters are transactionally maintained from immutable reward entries so each payment does not rescan a 100,000-purchase network. Counter reconciliation is tested against the underlying entries.

`050-affiliate-first-repeat.sql` adds prospective policy revisions, immutable customer/order contracts, verified purchase sequences, rate calculations, original-currency indirect reward links and unique approval-to-earning links. It extends the existing earnings-source/outbox enums, preserving prior rows, and extends the existing commission guard to verify the saved contract and fee-exclusive amount. The payment collection, customer credit denomination/expiry, MusicAPI provider costs, streaming royalties, memberships and Premium billing are not repriced or replaced.

All schema changes and legacy-preservation tests run only against disposable local/CI PostgreSQL. No production database has been migrated, copied into the public inspection site or modified for this task.

## Verification and inspection isolation

The existing inspection service is reused: `https://lae-music-dashboard-inspection.onrender.com` (`srv-dceinh2fngtc73d80oa0`, free Docker service). It has no database, provider/payment credentials or live financial records. Displayed accounts, invitation examples, bank verification, balances and withdrawals are explicitly simulated, scoped to the inspection session. Its audio is the existing synthetic inspection fixture.

Backend financial tests separately execute the real commerce, credit, commission, invitation, milestone, original-currency settlement and withdrawal code against disposable PostgreSQL, with provider/payment transports mocked. No paid generation, live collection, disbursement, provider upgrade or new paid infrastructure is used.

The deploy guard allows an exact commit only on `inspection/affiliate-ambassadors-review`, validates the existing free keyless service, and verifies that production's deploy ID/commit remain unchanged. This inspection integration branch preserves the existing unmerged Instrumental Studio preview. The financial implementation branch remains independent of PR #84; neither feature is merged into production.

Inspection entry points:

- `/inspection?role=ambassador&next=ambassador`
- `/inspection?role=ambassador-graduate&next=ambassador`
- `/inspection?role=ambassador-invitee&next=ambassador` — sample invitation `DEMO-FOUNDING-2027`
- `/inspection?role=admin&next=ambassadorAdmin`
- `/inspection?role=affiliate&next=affiliate`

## Production deployment and rollback — only after management approval

1. Review the code, programme terms, original-currency financial examples, grandfathered obligations and inspection screens. Finalize counting/targets and withdrawal conditions. Confirm the 2027 dates or approve alternate dates.
2. Pin the approved financial candidate separately from unapproved features. Take an encrypted production backup and prove restoration/migration on an isolated copy. Re-run the legacy-account/balance/referral preservation checks against that copy. No production backup or migration has been executed by this inspection release.
3. Apply additive migrations with policies disabled, verify zero historical differences, then deploy only the explicitly approved production merge. Preserve all existing secrets and disbursement safety switches.
4. Activate the prospective regular policy/appropriate programme dates only through fresh authorized owner actions, with audit reasons and reviewed terms. No backdated regular cutover or automatic provider spending is introduced.
5. Before any new financial activity, the protected down migrations can run in reverse order: `050`, then `049`. Both guard against erasing contractual/financial activity; existing `048`/`047`/`046` rollbacks are tested only after the new clean down migrations.
6. After invitations, contracts, purchases, rewards or policy activation exist, retain the schema and ledgers. Disable prospective accrual through administrator policy, preserve earned entitlements, reconcile pending outbox work and use a reviewed forward correction. Never reset balances, delete history or blindly restore an older application version that does not know migrations 049/050.

Remaining management decisions before production: counting interpretation and targets, milestone withdrawal conditions, final programme dates, review of inherited lifetime commitments and legal/compliance acceptance of programme terms. Live disbursements remain governed by the existing independently authorized Monnify configuration.

## Authorized production procedure

Use `prepaid-inspection.yml`, `release_family=ambassadors`, `production_operation=backup`, at the exact release branch and current live baseline. The private key for the encrypted backup is retained outside source control; only its matching public key is committed. Backup contains a consistent snapshot, original-table fingerprints and a verified restored copy. Migrations 049/050 are rehearsed, idempotent replay checked, and prospective policy activation is exercised on the restored copy only. Existing production records are not mutated by the backup workflow.

After success, merge the exact tree into main. The existing Render service applies the additive migrations during startup. Run `activate` on the exact live main commit with `backup_run` pointing to the successful rehearsal. It requires identical source trees and unchanged environment configuration and activates only the regular prospective policy, through the audited business module. Special Ambassador settings and existing Monnify disbursement switches must remain off. Run `verify` with the same backup evidence for read-only final checks. All private reports and dumps are encrypted; the aggregate release summary contains no customer records or credentials.

If a post-release issue occurs, preserve migrations 049/050 and financial history. Disable prospective policy through the existing owner control, then deploy a forward correction. Do not restore an old code revision that rejects these migrations or overwrite live data with the pre-release backup after new customer activity.
