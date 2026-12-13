# Customer-paid credit processing costs

The owner authorized passing Monnify processing costs to music-credit purchasers on 13 December 2026. Read-only production check 49146322087 verified one previously paid transaction: the merchant bore the deduction, the customer total did not exceed the requested amount, and the deduction matched the published local tariff. No new payment or customer information was logged.

The versioned policy in `config/credit-purchase-charges.json` uses Monnify's published local collection rate of 1.5%, capped at NGN 2,000 before 7.5% VAT, verified against https://monnify.com/pricing/. It covers the currently verified NGN credit checkout. Verify provider tariff changes or additional payment channels before changing this configuration; do not silently apply a local tariff to unverified products.

The server calculates the smallest total whose net after the fee and VAT preserves the converted credit value. Integer arithmetic rounds up by at most one kobo. Fees are calculated on the entire collected total, so simply adding a percentage of the credit price would leave a shortfall. Example: credit value NGN 2,214.35; processing charge NGN 36.30; total NGN 2,250.65.

Credit prices remain USD 0.75 per generation/25 customer credits. Premium, external-upload memberships and existing purchase quotes are unchanged. No withdrawal charge is added to a purchase. The single confirmation shows credit value, charge and full total before the customer authorizes payment.

Migration 048 creates immutable per-quote charge snapshots and validates product, original FX evidence, total and fee arithmetic. It updates the deferred commission guard so only the credit value earns a direct commission. The native earning gross amount still matches the complete original payment, preserving settlement verification. Older quotes without snapshots retain their original zero-surcharge contract. Receipts, purchased credits, prior commissions and expiry dates are not rewritten.

Verified collection must match the full quoted total. Underpayment grants no credits. Existing duplicate-notification, refund/chargeback and commission-reversal safeguards remain in use. Bank disbursements remain disabled.

Before deployment, use the existing encrypted production backup/restore rehearsal workflow on the exact candidate with the current live commit as baseline. After a successful restore and migration rehearsal, merge and let the existing Render service deploy. The clean down migration is permitted only before charge snapshots exist. After financial activity, retain the immutable snapshots and use a forward correction; do not delete paid invoices or restore an outdated database over newer transactions.
