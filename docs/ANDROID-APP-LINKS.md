# Android App Links investigation

The association uses the Google Play App Signing SHA-256 fingerprint supplied by the owner from Play Console:

`46:BA:61:5A:60:15:CF:D6:E9:B5:2A:8E:E0:78:4A:CD:9D:41:24:A0:CC:0B:09:A2:6C:DD:04:DC:E0:70:8E:F4`

Package: `com.laemusic.listener`. The upload certificate below is deliberately excluded. Deployment and Google association results are recorded in the release verification report.

## Confirmed evidence

- Both `https://lae-music.com/.well-known/assetlinks.json` and `https://lae-music.onrender.com/.well-known/assetlinks.json` returned HTTP 404 during this investigation.
- The actual previously supplied `LAE-MUSIC-Closed-Testing-v4.aab` was inspected using bundletool, rather than relying on the older Android source on the website's main branch. Its merged manifest declares package `com.laemusic.listener`, version code `4`, version name `0.3.1-preview`.
- Its only verified HTTPS host is `lae-music.com`. Two data declarations cover `/discover` and `/listen`; the filter contains VIEW, DEFAULT, BROWSABLE and `android:autoVerify="true"`. The Render hostname is not declared in that bundle. Do not add another host just to increase the association list.
- The later Android source also uses these canonical HTTPS declarations. The application handles a numeric `track` or `play` query parameter; no authentication, payment, or unrelated web routes need to be intercepted.
- Available signing evidence identifies `57:BF:80:CE:98:DE:ED:A0:F8:76:42:6C:30:B5:51:86:00:36:59:CF:C6:B5:CB:5D:FA:33:95:9F:8C:F1:59:A2` as the **upload certificate**, CN=LAE-MUSIC Android Upload. This is not evidence of Google Play's separate app-signing identity.
- The Play app-signing fingerprint was unavailable in the repository, previous Android evidence and production environment inventory. The owner subsequently supplied it in response to the specific request for the App signing key certificate. It differs from the independently inspected upload certificate.

## Prepared change

`server.js` routes `/.well-known/assetlinks.json` before authentication and application routing. `lib/android-app-links.js` validates and serves `web/assetlinks.json` as public JSON with HTTP 200, no redirect or session requirement, GET/HEAD support, MIME type `application/json`, and a short public cache lifetime. The same backend serves both requested domain URLs, without adding the Render hostname to Android intent filters.

`web/assetlinks.json` contains the exact production package and owner-provided Play app-signing fingerprint. Invalid or missing configuration fails closed with a non-cacheable 503. Synthetic, upload and debug certificates are not published.

## Certificate provenance and future rotation

The certificate was obtained through Google Play Console → LAE-MUSIC → App integrity → App signing → **App signing key certificate → SHA-256 certificate fingerprint**. A certificate fingerprint is public; this change requires no private key, keystore or password. If Play upgrades the app-signing key, obtain the applicable app-signing certificates and Android-version scope before changing the statement. Do not substitute the AAB upload signature.

## Verification and release boundary

Isolated tests cover identity validation, both hostnames, JSON/MIME/GET/HEAD, missing-certificate failure, unauthorized method rejection and actual server routing before authentication. Synthetic certificate fixtures are confined to tests and must never enter the live statement.

Run `node scripts/verify-android-app-links.cjs` after the intended commit becomes live. This checks public GET/HEAD, HTTP 200, MIME type, exact package/certificate statements and redirects for both domains. Google Digital Asset Links checks independently confirm the association.

Physical-device verification must use a Play-signed installed application: reset/reverify App Links, inspect Android domain-verification status and open supported HTTPS song links with the app closed and already running. A sideloaded upload-signed APK has a different signing identity. Successful web and Google association checks must not be misreported as a physical-device test.

No Android manifest correction is currently indicated by the inspected uploaded AAB; therefore no version-code increment or replacement signed AAB is necessary for this server-side repair. Rebuild only if new Android defects are established. Website business logic, databases, credits, payments, streaming, subscriptions and the paused Ambassador draft are outside this change.

References: [Android App Links verification](https://developer.android.com/training/app-links/verify-android-applinks), [Digital Asset Links statements](https://developers.google.com/digital-asset-links/v1/getting-started), [Android website association](https://developer.android.com/training/app-links/configure-assetlinks).
