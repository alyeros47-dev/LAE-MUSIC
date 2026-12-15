# Android App Links investigation

Status: fix prepared; blocked on the Google Play **App signing key certificate** SHA-256 fingerprint. No production deployment is claimed.

## Confirmed evidence

- Both `https://lae-music.com/.well-known/assetlinks.json` and `https://lae-music.onrender.com/.well-known/assetlinks.json` returned HTTP 404 during this investigation.
- The actual previously supplied `LAE-MUSIC-Closed-Testing-v4.aab` was inspected using bundletool, rather than relying on the older Android source on the website's main branch. Its merged manifest declares package `com.laemusic.listener`, version code `4`, version name `0.3.1-preview`.
- Its only verified HTTPS host is `lae-music.com`. Two data declarations cover `/discover` and `/listen`; the filter contains VIEW, DEFAULT, BROWSABLE and `android:autoVerify="true"`. The Render hostname is not declared in that bundle. Do not add another host just to increase the association list.
- The later Android source also uses these canonical HTTPS declarations. The application handles a numeric `track` or `play` query parameter; no authentication, payment, or unrelated web routes need to be intercepted.
- Available signing evidence identifies `57:BF:80:CE:98:DE:ED:A0:F8:76:42:6C:30:B5:51:86:00:36:59:CF:C6:B5:CB:5D:FA:33:95:9F:8C:F1:59:A2` as the **upload certificate**, CN=LAE-MUSIC Android Upload. This is not evidence of Google Play's separate app-signing identity.
- No Play app-signing fingerprint was found in the inspected repository, previous Android release evidence or production environment-variable inventory. Connected tools do not provide Play Console app-integrity access.

## Prepared change

`server.js` routes `/.well-known/assetlinks.json` before authentication and application routing. `lib/android-app-links.js` validates and serves `web/assetlinks.json` as public JSON with HTTP 200, no redirect or session requirement, GET/HEAD support, MIME type `application/json`, and a short public cache lifetime. The same backend serves both requested domain URLs, without adding the Render hostname to Android intent filters.

The unconfigured `web/assetlinks.json` intentionally contains no certificate. The handler fails closed with a non-cacheable 503 until a verified Play identity is entered. **Do not merge or deploy this pending file as a completed fix.** Never substitute an upload/debug certificate and describe it as the Play signing certificate.

## Essential owner input

Google Play Console → LAE-MUSIC → App integrity → App signing → **App signing key certificate → SHA-256 certificate fingerprint**. The fingerprint is public. Neither the private key, keystore nor any password is needed. If Play shows separate certificates for a signing-key upgrade, include each relevant app-signing certificate and its Android-version scope.

Populate `web/assetlinks.json` with one statement granting `delegate_permission/common.handle_all_urls` to the exact production package and the independently obtained Play app-signing fingerprint(s). Re-run the route tests, commit/push, deploy only the existing LAE-MUSIC Render service and execute `node scripts/verify-android-app-links.cjs` against the live endpoints.

## Verification and release boundary

Isolated tests cover identity validation, both hostnames, JSON/MIME/GET/HEAD, missing-certificate failure, unauthorized method rejection and actual server routing before authentication. Synthetic certificate fixtures are confined to tests and must never enter the live statement.

Final verification must also use the Play-signed application: reset/reverify App Links, inspect Android domain-verification status and open supported HTTPS song links with the app closed and already running. A sideloaded upload-signed APK is a different signing identity and cannot establish Google Play verification. No device verification or completed live repair is claimed while the certificate is missing.

No Android manifest correction is currently indicated by the inspected uploaded AAB; therefore no version-code increment or replacement signed AAB is necessary for this server-side repair. Rebuild only if new Android defects are established. Website business logic, databases, credits, payments, streaming, subscriptions and the paused Ambassador draft are outside this change.

References: [Android App Links verification](https://developer.android.com/training/app-links/verify-android-applinks), [Digital Asset Links statements](https://developers.google.com/digital-asset-links/v1/getting-started), [Android website association](https://developer.android.com/training/app-links/configure-assetlinks).
