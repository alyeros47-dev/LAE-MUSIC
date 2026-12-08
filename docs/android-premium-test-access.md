# Temporary Android closed-testing access

An authorized operator can grant one existing listener up to 14 days of
non-renewing Premium test access for the December 2026 Android closed test.
There is no public enrollment endpoint. Existing account passwords, role links,
sessions, subscription terms, prices and provider settings are preserved.

The grant is stored separately from purchased Premium terms. It creates no
orders, checkout attempts, receipts, paid entitlements, commissions or ledger
transfers. Paid subscriptions take precedence whenever already active. Retry
and concurrent grant requests return the original expiry instead of extending
or duplicating access. A separate append-only revocation record can end access.

The existing device-proof, signed-licence, private media-ticket, encryption,
size limits, device ownership and maximum 24-hour offline lease apply. Migration
045 lets each offline save reference exactly one purchased entitlement or one
operator test grant, with the same listener enforced by foreign keys. Expiry
and revocation stop new grants and pending media requests. Previously downloaded
songs retain the existing maximum offline-lease/reconnection limits.

Test access never enters purchased-subscription playback accounting. Signed
offline test events are recorded as `test_access`, preserving sequence and replay
checks without manufacturing Premium streams, royalty allocations or plays.
Free registration and every existing Studio/artist promotion are unchanged.

Android version 5 already understands the unchanged Premium-status and offline
protocol; this backend capability requires no additional Android rebuild.

## Operator activation

Deploy the tested additive migration/code to the verified existing production
service. Identify the owner-authorized existing listener unambiguously; do not
create an account or link roles merely because emails match. Call the internal
`premium-test-access.grant` with an explicit authorized operator, the exact
listener ID and a durable request key. Verify active status and expiry afterward.
No password or payment verification should be invented to activate a test grant.

Production account diagnosis and activation use privileged access and must not
publish account metadata, connection strings, password material or credentials
in CI logs. A short-lived private Render environment request can run the operation
inside the existing service after migrations, with a two-hour maximum request
lifetime and RSA-OAEP/AES-GCM encrypted results in private Render logs. It does
not expose a public endpoint, send account data to GitHub Actions, or reset
passwords/link roles. Clear the operator environment flag after verification.
The checked-in GitHub workflow uses only a disposable localhost PostgreSQL
fixture and has no production credentials.
