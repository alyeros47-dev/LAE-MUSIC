# Music Credits — final visual inspection

Superseded visually by the later [reference-based finance dashboards](REFERENCE-FINANCE-DASHBOARDS-INSPECTION.md). The financial protections below remain.

Status: inspection only. No production deployment, database migration, pricing change or financial activation is performed by this visual update.

- [Music Credits](https://lae-music-dashboard-inspection.onrender.com/inspection?role=artist&next=credits)
- [Approved Affiliate Dashboard](https://lae-music-dashboard-inspection.onrender.com/inspection?role=affiliate&next=affiliate)
- [Purchase History](https://lae-music-dashboard-inspection.onrender.com/credits?tab=history) — open the Music Credits sample first, or use its Purchase History link.

## What changed visually

The Music Credits page now has compact Studio/Purchase History navigation, a black-and-gold balance card, a Buy Credits section, six selectable package cards, custom quantity/payment-currency controls and a concise payment summary. Cards have exactly two items: credit quantity and USD price. They remain two columns by three rows on both desktop and mobile.

| Credits | USD base price |
|---:|---:|
| 50 | $1.50 |
| 75 | $2.25 |
| 125 | $3.75 |
| 250 | $7.50 |
| 500 | $15.00 |
| 1,250 | $37.50 |

The single line “25 credits per music generation” sits directly beneath Buy Credits. No generation/song equivalents appear in the cards, available-balance card, payment summary or purchase-history table. Custom purchases still start at 50 credits in steps of 25, including larger custom quantities. Credit denomination, consumption, independent 30-day validity, no rollover, no automatic renewal and affiliate terms are unchanged.

The previously approved Affiliate Dashboard component is unchanged; its source was compared with the approved preceding release. Both dashboards are served by the same existing inspection deployment. Studio forms/tabs, input preservation, generation and Persona integration are not redesigned.

## Currency and exact payment review

USD remains the product and accounting base. Country preference comes from the existing account country, or browser region for visitors, with a manual currency override retained across reloads. Payment choices are restricted to the connected payment-method capability list and existing supported currency definitions. Unsupported local currencies are not offered as payment currencies; the customer retains USD base pricing and the supported checkout choices. No extra location-tracking service is added.

Local estimates use the existing ExchangeRate-API snapshot/conversion implementation. The hosted inspection now also uses this live rate implementation rather than a fixed inspection rate. Browser/financial tests inject labelled isolated rate fixtures for reproducibility; those rates are never the hosted or production rate source. A fresh public live snapshot was verified during implementation. When conversion is unavailable, the USD product price remains visible and no guessed converted amount is displayed.

Before final payment confirmation, the server-issued quote displays USD credit value, converted credit value where applicable, service charge and exact total payable in the selected supported currency. The selected currency carries into checkout. An inconsistent or missing payable breakdown blocks final confirmation.

**Existing charge policy:** the current checkout has no configured additional customer purchase surcharge. Its separately displayed service charge is therefore zero and total payable equals the existing verified merchant quote. The 3% affiliate withdrawal charge is not a purchase fee and is not added. No new fee rate, bank tariff or provider surcharge has been invented. Any future extra purchase charge requires an explicitly approved policy and corresponding server/receipt accounting; it cannot be introduced by a browser calculation. Existing commission calculations remain based on the credit purchase value.

## Verification

- Unit/integrity suite: 1,264 passed; one existing skip. Includes the server-owned purchase-total breakdown and invalid monetary-input rejection.
- Chromium journeys at 393px and 1440px verify six two-item cards in a 2×3 grid; all six prices; custom and invalid quantities; balance labels; local conversion; manual currency persistence; exact quote totals; no generation counts in purchase summaries; successful simulated checkout; Purchase History navigation; retained Studio generation balance/drafts; approved affiliates and owner controls.
- Additional browser scenarios verify Nigerian browser-country detection, unsupported-country currency fallback, unavailable FX and refusal of inconsistent final totals without checkout submission.
- Existing four-tab Studio, 14/70/17 catalogue, lyrics transfer, drafts, Persona selection/consent, audio download, history, upload codes and accessibility regression journeys passed on mobile and desktop.
- The existing isolated financial/migration suite and full inspection regression workflow also run for this branch. No paid music generation, real payment, live withdrawal or production data write is used for inspection tests.

## Screenshots

| Interface | Mobile | Desktop |
|---|---|---|
| Music Credits | [Mobile](prepaid-inspection/credits-393.png) | [Desktop](prepaid-inspection/credits-1440.png) |
| Approved Affiliate Dashboard | [Mobile](prepaid-inspection/affiliate-393.png) | [Desktop](prepaid-inspection/affiliate-1440.png) |
| Exact payment review | [Mobile](prepaid-inspection/checkout-393.png) | [Desktop](prepaid-inspection/checkout-1440.png) |
| Purchase History | [Mobile](prepaid-inspection/history-393.png) | [Desktop](prepaid-inspection/history-1440.png) |

Inspection identities, balances, orders, payments and generated audio are labelled simulations, separate from production data. Rates on the hosted inspection use the real existing public exchange-rate source. Management approval remains necessary before production merger or financial migration. The earlier membership/reserve/provider-capacity/payout-readiness decisions remain as recorded in the original financial inspection report.
