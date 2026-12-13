# Music credit denomination — inspection update

The later [final visual inspection](MUSIC-CREDITS-VISUAL-INSPECTION.md) supersedes this document’s package-card presentation; prices, denomination and entitlement protections remain.

The approved Affiliate Dashboard structure and four-tab Studio layout are retained. This update changes customer music-credit denomination and labels; production merge, payment activation and database migration still require management approval.

[Inspect Music Credits](https://lae-music-dashboard-inspection.onrender.com/inspection?role=artist&next=credits) · [Inspect Music Studio](https://lae-music-dashboard-inspection.onrender.com/inspection?role=artist&next=studio) · [Approved Affiliate Dashboard](https://lae-music-dashboard-inspection.onrender.com/inspection?role=affiliate&next=affiliate)

## Prices

| LAE-MUSIC credits | Standard generations | USD credit value |
|---:|---:|---:|
| 50 | 2 | $1.50 |
| 75 | 3 | $2.25 |
| 125 | 5 | $3.75 |
| 250 | 10 | $7.50 |
| 500 | 20 | $15.00 |
| 1,250 | 50 | $37.50 |
| 2,500 | 100 | $75.00 |

Current unit equivalence: one LAE-MUSIC credit = $0.03; one generation = 25 credits = $0.75. Custom credit quantities start at 50, in multiples of 25. The backend validates quantities and calculates integer payment amounts from generation quantities and the snapshotted generation price. Frontend calculations are previews only. Every quick option displays credits, generation equivalent and price.

Available credits and equivalent generations appear in Music Credits and in the existing Studio balance. The generation action and consent identify the 25-credit spend; the balance updates after generation and survives page reload in the inspection session. Lyrics credits remain separate. The existing five-requests-per-day safeguard and capacity checks stay in generation-request units, not customer credits.

## Existing balances and migration

Migration `047-music-credit-denomination.sql` adds generated customer-credit quantities to immutable prepaid purchase terms/lots, and a generated 25-credit amount to usage records. The ledger continues to hold canonical generation quantities. For example, an old lot of ten generations with two reserved/completed requests has 200 available LAE-MUSIC credits, representing the same eight generations. Existing restored, pending, expired and consumed entries acquire the equivalent denomination without changing their original values. Expired credits stay expired; additional purchases do not extend old lots. Re-running migrations cannot multiply balances again.

No historical order amount, price, payment identity, commission, validity, lot expiry or reservation state is rewritten. Existing annual, promotional and older pack entitlements remain in their original accounting systems; the Studio displays the 25-credit equivalent of their remaining generation allowance. Generated columns make the denomination explicit without altering those financial contracts.

The lossless denomination down migration is `feature-migrations/047-music-credit-denomination.down.sql`. It removes only derived columns and its migration marker. Canonical entitlements and financial history survive. When reverting an entirely unused new programme, run denomination down before the guarded migration-046 down. Existing production-cutover backup/reconciliation requirements still apply; no production migration was performed for this inspection update.

## Payments and affiliates

Thirty-day validity for each new purchase, no rollover, no automatic renewal and 20% lifetime direct commissions remain. Payment prices are unchanged. The commission base is the verified original-currency credit purchase value. Existing quote/presentment foreign-key constraints bind it to that product value; separate payment-provider charges do not increase purchased credits or the affiliate commission. Existing payment-provider charging behaviour is preserved; no new platform fee or paid service has been introduced.

Thus a 50-credit purchase has a $1.50 credit value and a $0.30 eligible commission, even if a separate permitted payment-provider charge applies. The same rule holds in a verified local-currency quote. Bank settlement and fraud-release gates remain unchanged.

Owner pricing controls explicitly label the USD cents per generation. The minimum-purchase field shows customer credits in steps of 25. Underlying future-price snapshots remain generation based so old pending/paid prices cannot be changed by the denomination update. Provider API units, capacity verification, Persona integration and provider subscription limits are unchanged.

## Verification

- All 19 isolated PostgreSQL lifecycle tests pass, covering verified/duplicate payments, all package totals, expiry order, 25-credit reservations/restoration, concurrent requests, refunds/chargebacks, exact commissions, separate fee metadata, permanent referrals and actual Studio/Lyrics account endpoints.
- Migration tests preserve original payments/expiries and verify old paid, pending, expired, reserved, completed and restored entitlements, repeat application, denomination rollback and reapplication. The earlier legacy-package/referral/balance migration and guarded rollback also pass.
- Chromium checks at 393px and 1440px validate every package's credit/generation/price combination, custom quantities, invalid nonmultiples, simulated local-currency checkout, purchase completion, 25-credit generation consumption, balance after reload, Studio drafts/tabs, unchanged affiliate structure and prospective owner settings.
- Unit/integrity and existing Studio regression checks are run before deployment. Inspection payment and generation results are clearly simulated; no paid provider call or live customer payment is made.

## Screenshots

| Screen | Mobile | Desktop |
|---|---|---|
| Music Credits | [Mobile](prepaid-inspection/credits-393.png) | [Desktop](prepaid-inspection/credits-1440.png) |
| Preserved Studio | [Mobile](prepaid-inspection/studio-393.png) | [Desktop](prepaid-inspection/studio-1440.png) |
| Approved Affiliate Dashboard | [Mobile](prepaid-inspection/affiliate-393.png) | [Desktop](prepaid-inspection/affiliate-1440.png) |
| Financial controls | [Mobile](prepaid-inspection/admin-393.png) | [Desktop](prepaid-inspection/admin-1440.png) |

The earlier membership-overlap, Premium reserve, verified provider-capacity conversion and payout-readiness decisions remain prerequisites for a production financial release, as documented in [the original inspection report](PREPAID-CREDITS-INSPECTION.md). This denomination update does not silently resolve or alter those policies.
