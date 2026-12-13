# Prepaid credits and lifetime direct referrals — inspection release

Status: isolated development and keyless inspection only. **Not approved for production merger or financial migration.**

Base: approved production release `0f7b88d019f6a87e7126f8066f01e2a186285624`. Development branch: `feature/prepaid-credits-lifetime-affiliates`. Production and its database are not used by the inspection service.

## Inspect the interfaces

Existing free inspection service: https://lae-music-dashboard-inspection.onrender.com

- [Music credits — artist sample](https://lae-music-dashboard-inspection.onrender.com/inspection?role=artist&next=credits)
- [Active affiliate sample](https://lae-music-dashboard-inspection.onrender.com/inspection?role=affiliate&next=affiliate)
- [Unqualified affiliate sample](https://lae-music-dashboard-inspection.onrender.com/inspection?role=inactive-affiliate&next=affiliate)
- [Administration sample](https://lae-music-dashboard-inspection.onrender.com/inspection?role=admin&next=admin)
- [Existing Studio](https://lae-music-dashboard-inspection.onrender.com/inspection?role=artist&next=studio)

These links choose labelled sample accounts. Financial examples, provider balances, generation, bank quotes, payment completions and account activation in this service are simulations. They use session memory and synthetic audio, no real database, payment credentials or generation credentials. Preview changes may reset after a restart. Production has separate authenticated handlers and durable PostgreSQL records; the inspection helpers are never imported by `server.js`.

## Implemented

- One standard music request costs 25 LAE-MUSIC customer credits, including the provider's returned song versions. MusicAPI API units remain a distinct administrative measure.
- Initial selling price: 75 US cents per generation, equivalent to 3 US cents per customer credit; minimum 50 credits (two generations). Quick credit quantities 50/75/125/250/500/1,250/2,500 represent 2/3/5/10/20/50/100 generations. Custom quantities are multiples of 25. The existing five-requests-per-24-hours Studio limit is retained and disclosed. Purchase limits consider that limit and overlapping credit commitments as well as global provider capacity. Amounts are calculated on the server in integer minor units.
- The existing exchange-rate service supplies local estimates. The existing payment checkout supplies and verifies the exact original-currency charge. Monnify and retained approved bank-payment paths are reused; no new payment provider is introduced.
- A terms acceptance and settings version accompany purchase preparation. A settings change during purchase preparation requires renewed review. The immutable order terms fix quantity, unit price, validity and commission rate.
- Each verified new purchase creates its own 30-day lot. New lots are consumed in expiry order. New purchases never extend older lots. Expired credits are excluded without deleting their records. Legacy balances remain in their original books and retain their contractual validity.
- Actual MusicAPI creation reserves the allowance in the existing transaction, attaches the returned task, and finalizes once. Definite errors restore once to the original lot; uncertainty retains the reservation for reconciliation. Idempotency and creator locks prevent double spending and concurrent negative balances.
- The existing companion Lyrics allowance continues through the same verified source-order mechanism. Music credits and Lyrics credits remain separately displayed and accounted. Gospel configuration, DNA styles, personas, model integration and audio workflow remain intact.
- A compact Buy Credits link is added to Music Studio. The accepted four-tab Studio and Creator Dashboard are retained. New credits unlock generation without requiring annual membership; publishing continues to use the existing publishing entitlement checks.
- Expiration reminders enter the existing in-app notification centre seven days and one day before expiry, with unique source keys. The existing notification worker is reused; no separate paid scheduler or email delivery claim is added.
- New affiliate participation requires a verified email, genuine verified music-credit purchase, a successful owned generation after that purchase through the existing generation handler and explicit programme-terms acceptance. No membership or recruitment fee is charged.
- Existing direct relationships are preserved; registration through a currently eligible referral link/code stores the relation in the database. Cookies are only pre-registration context, initially valid for 90 days. Manual code entry is available. Once recorded, a relationship cannot be overwritten by another link, device, browser or customer request.
- Only new eligible generation-credit purchases earn the new direct commission, initially 20%. No new indirect/team/milestone accrual applies after the approved transition. Older financial records and historical awards remain intact.
- Direct commissions use the actual verified charge currency and snapshotted percentage, not a frontend amount or a second USD cash balance. Duplicate receipts and events do not create another award. A qualifying purchase subsequently held or refunded cannot be used to activate fresh referrals or earn fresh awards.
- Commissions start pending. Recorded fraud review and independently verified payment settlement are required before existing original-currency withdrawal funding can release them. Source refunds and chargebacks reverse pending/available commissions or create recovery holds when funds are already reserved/paid. Partial/uncertain reversals stay under review rather than guessing a refund.
- The affiliate screen exposes direct referrals, paying customers, real original-currency balances, histories, withdrawal access and referral sharing. Historical native commissions remain in history; legacy source-accounting references are not fabricated into new cash.
- Owner controls append prospectively effective price, minimum quantity, validity, direct percentage and cookie-period settings with audit events. Owners can record financial checks, read provider API balance, and record verified capacity. Financial changes require the existing owner authorization and fresh-session protection.
- Provider monitoring reuses the existing read-only `get-credits` endpoint. Zero available API units halt new sales/generation; all sales are also capped against verified standard-request capacity, outstanding credits, pending purchases and known legacy obligations. Capacity expires unless reverified. Provider attempts are conservatively counted even when customer credits are restored. No provider upgrade, top-up or early renewal is requested.

## Financial decisions and production prerequisites

1. **Membership overlap:** annual Starter $6/3 generations, Growth $10/6 and Premium $20/15 still include generation/publishing entitlements. Existing purchases are preserved. New prepaid music does not require membership. Management must decide how future annual memberships should be sold alongside prepaid credits before any retirement or repricing of those memberships. The old separate $6 Generation Pack and single-generation top-ups stop accepting new orders when the approved new programme is enabled; already purchased benefits remain.
2. **Historical affiliate obligations:** older Premium 20% direct/10% quarterly-team contracts, artist direct/milestone contracts, open withdrawals, settlement holds and historical source-reference balances require review before transition. A read-only production inventory has been completed; its encrypted artifact was retrieved privately and its findings are supplied separately to management. This does not establish that every contractual obligation has been cleared. New accrual stops prospectively, not by deleting historical records. Active legacy pending orders and conflicting linked-role referrals block first activation until reconciled. The owner report includes these inventories.
3. **Premium royalty accounting conflict:** current approved Premium accounting reserves 30% for affiliate/team budgets and divides the remaining pool 50/50 between artists and platform. Stopping new individual Premium/team awards does not automatically release that reserved liability. This branch preserves the existing streaming calculations and historical reserves. Management must approve the prospective treatment of that reserve before production cutover; it must not be silently counted as new cash or redistributed.
4. **Provider capacity:** the balance endpoint reports API units; it does not prove how many standard/Persona requests those units can fulfill. Staff must verify that mapping for the connected plan/model and record conservative generation capacity and a safety reserve before selling credits. No actual paid generation or provider subscription operation is used for inspection testing.
5. **Payout readiness:** the existing production payout configuration was disabled/unconnected before this work. It is not silently enabled. Real withdrawals still require the existing verified merchant wallet, encryption/bank configuration, settlement evidence, and sandbox/controlled-live verification. The inspection does not demonstrate a real bank transfer.
6. **Publishing:** existing artist membership/publishing limits remain. Prepaid generation is not a new unlimited-publishing entitlement. Changing publishing fees or annual benefits requires separate approval.
7. **Grandfathered usage:** new prepaid purchases use earliest-expiring-lot order. Grandfathered annual/promotional/old-pack allowances remain in the existing consumption paths. Management should review any mixed legacy/new annual allowance cases before the final cutover; no old expiry is shortened or converted to a 30-day term.

## Customer credit denomination

The customer unit is now 25 LAE-MUSIC credits per standard generation. The immutable accounting ledger continues to store generation requests; it is not a provider-credit ledger. Customer APIs multiply generation entitlements by 25 and report both units explicitly. Migration 047 adds generated customer-credit quantities to existing purchase terms/lots and a generated 25-credit amount to every reserved/completed/restored usage record. This converts existing balances exactly once without editing historical prices, quantities, payments, timestamps, expiries or generation entitlements. Pending payments keep their original price and deliver the equivalent new denomination. No fractional generation purchases are accepted. The denomination rollback drops only the derived columns; canonical financial history stays intact. Apply its down migration before any clean migration-046 rollback.

See [denomination inspection report](CREDIT-DENOMINATION-INSPECTION.md) for current prices, verification and screenshots.

## Database migration and rollback

`migrations/046-prepaid-direct-referrals.sql` is additive: versioned settings and provider capacity, immutable order terms and credit lots, reservation usage, affiliate activation, permanent referrals, commissions linked to the existing native wallet, risk events, provider observations and payment-fraud reviews. It expands supported product/source/notification checks and installs ownership, quantity, amount, expiry and commission guards. It does not convert, delete, reprice or expire older purchased credits, and does not recompute existing commissions or balances. The feature starts disabled.

The normal application startup automatically applies migrations. Therefore **do not merge or run this branch with production credentials until the owner approves the financial release**.

Before that approved release, the operator will take an encrypted PostgreSQL custom-format backup and schema snapshot using the existing database access, record the source/deploy ID, and prove restore into an isolated local database. No extra paid database is required. Compare live balances, entitlements, receipts, pending orders, withdrawal allocations and original referrals before/after migration. Keep a reconciliation export of any legacy obligations needing special treatment.

`feature-migrations/046-prepaid-direct-referrals.down.sql` is a transaction-scoped **pre-write rollback**. It refuses to run after any new credit order, usage, affiliate activation, commission or new expiry notification. A clean migration/down/reapply cycle is tested against a database containing legacy paid credits, referrals and balances.

After new financial activity, do not drop the new tables, restore an old database over later legitimate payments, or reset Git. Freeze new sales using an audited settings change, retain the compatible application/migration inventory, reconcile in-flight provider/payment requests, and correct forward. New records and pending reservations must remain available. Turning the feature off temporarily restricts new-credit use as well as sales; schedule any such maintenance and resolve customer obligations before reopening.

## Verification and limits

- The unit/integrity run passed 1,263 checks with one pre-existing skip. All 19 actual disposable PostgreSQL financial tests pass, including activation through an existing generation entitlement after a genuine credit purchase.
- New checks cover minimum/custom quantities, prospective prices, verified/rejected/duplicate payments, actual-currency commissions, activation, durable attribution, expiry and consumption order, reminder deduplication, concurrency, refunds/disputes, existing settlement/withdrawal accounting, real MusicAPI handler reservation/restoration, and actual account/Studio/Lyrics access without membership.
- Migration tests preserve a pre-existing paid ten-generation pack, referral relationship and affiliate balance, and test clean rollback/reapplication.
- Chromium covers mobile (393 px) and desktop (1440 px) purchasing, local-currency sandbox quotes, explicit expiry review, completed purchase display, Studio draft/tab preservation, inactive/active affiliates and owner settings.
- The same mobile and desktop financial-interface scenarios passed against the hosted inspection deployment. Approved Studio, artist profile/upload and continuous-player regression checks also passed. [GitHub verification run](https://github.com/alyeros47-dev/LAE-MUSIC/actions/runs/49043378479) records the full suite and the earlier 17-test financial run; the subsequent activation case is included in the financial lifecycle result and subsequent branch verification.
- Payment, provider, storage and payout responses are mocked where required; no real payment, paid music generation or real withdrawal is claimed.
- Production migration, programme activation and production deployment await management inspection and approval.

## Screenshots

| Interface | Mobile | Desktop |
|---|---|---|
| Credits | [Mobile](prepaid-inspection/credits-393.png) | [Desktop](prepaid-inspection/credits-1440.png) |
| Affiliate | [Mobile](prepaid-inspection/affiliate-393.png) | [Desktop](prepaid-inspection/affiliate-1440.png) |
| Administration | [Mobile](prepaid-inspection/admin-393.png) | [Desktop](prepaid-inspection/admin-1440.png) |
