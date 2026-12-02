# AdSense readiness review — 2 December 2026 (Africa/Lagos)

Development branch: `codex/adsense-readiness`, based on production `ef4d9d3`.
Publisher supplied by the owner: `ca-pub-6243429746271166`.
This is a readiness correction, not approval from Google or activation of ads.

## Confirmed production findings

The official site serves HTTPS with normal certificate verification. HTTP sends
a **301** redirect to `https://lae-music.com/`, which returns **200**. Public
information pages, the catalog and streaming are working. No live accounts,
financial records, payments, songs or settings were changed during this review.

| Check | Live result before this change | Development correction |
| --- | --- | --- |
| Privacy Policy | `/privacy` returned 404 | Public, server-rendered policy and canonical aliases |
| Terms of Service | `/terms` returned 404 | Summary of existing rules; links to the unchanged Creator Agreement and full refund policy |
| Customer support | `/contact` returned 404 | Verified support email, Help guidance and copyright/privacy contact process; no public WhatsApp number |
| Footer | No privacy, terms or contact links; mobile text 8px | Added links, 14px text and usable touch targets; existing design retained |
| Ownership verification | No AdSense script or publisher meta tag | Correct publisher meta tag and exact requested loader prepared in the shared head renderer |
| `ads.txt` | Root returned 404 | Correct declaration, plain text, GET/HEAD 200; other legitimate entries preserved |
| Copyright explanation | Incorrectly required a Studio generation record for every publication | Distinguishes Studio records from separately purchased external-upload codes and rights declarations |
| External packages | No individual canonical title, sitemap entry or server-rendered description | Information sourced from the existing $5/10-song, $10/30-song and $20/100-song annual configuration; existing purchase UI retained |
| Affiliate qualification copy | Mentioned only artist packages starting at $6 | Explains qualifying Studio packages and separate external-upload packages, matching the existing eligibility code |
| Homepage before JavaScript | Loading skeleton only | Useful platform introduction and links; normal interactive Discover remains unchanged |

### Exact live URLs checked

All of the following were requested directly without logging in:

- `https://lae-music.com/`
- `https://lae-music.com/about`
- `https://lae-music.com/how-it-works`
- `https://lae-music.com/affiliate-program`
- `https://lae-music.com/start`
- `https://lae-music.com/premium`
- `https://lae-music.com/external-upload-packages`
- `https://lae-music.com/publishing-policy`
- `https://lae-music.com/faq`
- `https://lae-music.com/privacy` — currently 404, pending deployment
- `https://lae-music.com/terms` — currently 404, pending deployment
- `https://lae-music.com/contact` — currently 404, pending deployment
- `https://lae-music.com/ads.txt` — currently 404, pending deployment
- `https://lae-music.com/robots.txt`
- `https://lae-music.com/sitemap.xml`
- `https://lae-music.com/discover`
- `https://lae-music.com/artists`
- `https://lae-music.com/creator-agreement`
- `https://lae-music.com/api/platform/capabilities`
- `https://lae-music.com/api/music/tracks`
- `https://lae-music.com/api/music/tracks/28/audio` — **206**, MP3,
  `bytes 0-1023/8236953`; 1,024 bytes received without a play/royalty event
- `http://lae-music.com/` — verified **301** to HTTPS using Python's standard
  certificate-verifying client. Node's HTTP probe encountered a proxy/socket
  transport error; this is not evidence of a website redirect failure.

The public catalog contained 19 published songs at inspection. This metadata and
prefix check is not a copyright clearance or a complete listening assessment.

## Actual Render configuration checked (read-only)

- Confirmed existing workspace `tea-das55rjbc2fs739ccegg` and service
  `srv-db84s7m89jmc73c7l9rg` (`LAE-MUSIC`).
- Repository `alyeros47-dev/LAE-MUSIC`, branch `main`, Node runtime,
  `npm install` / `npm start`, one running instance, not suspended.
- Latest live deploy `dep-dc2n81avcj2c73fg0i30`, commit
  `ef4d9d3681255212117ec5bdfc12307df1e88771`.
- Auto-deploy is enabled **on commit to main**. Merging is therefore a production
  action and has not been done for this task.
- No HTTP health-check path is configured; Render uses its default TCP check.
  Independent website, catalog, capability and ranged-audio responses were checked.
- The live response has no staging noindex/block-all setting. Its robots file
  permits public crawling, and its sitemap contains the existing canonical pages.

## Verification, consent and advertising status

The shared head renderer prepares the exact requested asynchronous script and
publisher ID. It is disabled by default until the owner's AdSense account
settings are confirmed. The publisher **meta tag and ads.txt** provide Google-
documented ownership-verification alternatives without starting advertising code.

Do not set `LAE_ADSENSE_SCRIPT_ENABLED=1` in production before confirming:

1. The publisher ID and domain match the owner's actual AdSense Sites entry.
2. **Auto ads is off** in AdSense. This code never enables Auto ads or adds slots.
3. A suitable Google-certified CMP is published/configured and its consent flow
   is tested for the relevant traffic. Google's own European regulations message
   is an available certified option: AdSense → Privacy & messaging → European
   regulations → select `lae-music.com` → configure choices → publish.
4. The enabled Google loader and CMP work with the real account and the site's
   CSP. Fixture success is not evidence of a published CMP or real Google setup.

No access to the owner's AdSense account was available, so these account settings
and the declaration's match against the account remain unverified. The owner confirmed that no European consent message has been published and
that they have not changed the Auto ads setting. Auto ads is therefore
unverified; its default is not assumed. No custom cookie banner is
represented as a Google-certified CMP.

The default CSP is unchanged. Opting into the loader adds exact Google
verification/CMP origins only for the relevant rendered public pages, while
retaining hashes, same-origin forms, object blocking and frame protection.
Advertising frame origins are not enabled. Private tools and music discovery
entry pages receive no Google loader. Do not treat the verification flag as
approval for placements on any song, comment or other user-generated content.

## Business and copyright checks

Studio prices/allowances remain $6/3 generations/6 tracks, $10/6/12 and $20/15/30,
annually. External packages remain separate. The existing limited first-200
one-generation offer is described conditionally; no remaining allocation is
invented. The two-track generation engine and upload-code checks are untouched.

Premium commissions remain 20% direct/10% quarterly second-level team amounts.
Artist purchases retain 20% direct and creator milestones. No percentages,
monetization calculations, records or financial configuration were changed.
Bank disbursements remain disabled under the existing configuration; neither
pending earnings nor an approved withdrawal is presented as a completed payout.

Live capabilities show Monnify payments enabled in live mode, customer manual
payments hidden, text/music providers configured, email delivery configured and
offline listening enabled. These flags do not prove every remote-provider job
or device succeeds. No live purchase or paid generation test was performed.

Existing routes accept song reports and provide authorized moderation/removal.
External uploads retain rights declarations and document approval before first
royalty withdrawal. Studio audio retains ownership/provenance checks. No songs
were deleted. Ads remain disabled, including on unreviewed or disputed content.

Privacy copy explains accounts, submissions, voice consent, payment records,
cookies/local storage, optional Meta measurement, relevant service providers,
Google advertising technology, international processing, retention purposes and
privacy requests. It does not invent a company address, registration number,
fixed retention period, guaranteed earnings or immediate deletion promises.

## Verification and release checklist

- [x] Public/legal pages render without accounts, JavaScript or a database.
- [x] Approved prices, allowance sources, copyright/refund rules preserved.
- [x] Correct ads.txt line, plain-text responses, HEAD/method handling and
  preservation of other legitimate seller entries tested.
- [x] Script-on fixture: exact loader once in head; scoped CSP; no ad slots.
- [x] Default/staging/private pages: no Google advertising script traffic.
- [x] Mobile/desktop legal navigation, persistent player element, accessibility
  and responsive footer tested using Chromium.
- [x] Existing public-information and community campaign browser suites passed.
- [x] Full local regression suite: 1,243 passed, zero failed, one existing skip.
- [ ] Publisher account identity, Auto ads setting and certified CMP confirmed.
- [ ] Merge/deployment authorization for these changes confirmed.
- [ ] Changes merged/deployed and new URLs rechecked on production.
- [ ] Owner submits the AdSense review request when satisfied. This task does
  not submit it or guarantee approval.

To repeat the read-only production check after deployment:

```sh
LAE_PUBLIC_HTTP_CHECKS=1 node scripts/check-adsense-public.cjs
```

The script writes `artifacts/adsense-production-check.json`. It intentionally
fails the current pre-deployment check because the four required URLs are still
404 and the new sitemap/meta information is absent. Use a normal HTTPS-capable
client to independently check any transport error instead of treating it as a
confirmed website failure.

## Deployment and rollback

Keep this development branch separate from Draft PR #63 (natural recording).
No database migration or dependency change is required. After authorization and
passing candidate checks, merge through the existing process and verify the
specific Render deploy becomes live. Repeat all public URLs, ads.txt, canonical
metadata, robots/sitemap, mobile navigation and ranged streaming checks.

Leave the Google loader disabled until the account/CMP checks above pass. All
automatic ad placements and listening-ad configuration remain unchanged/off.
Rollback can redeploy the previous build: no database or financial rollback is
needed for this change. Do not change billing, payment secrets or user data.

Official references checked:

- https://support.google.com/adsense/answer/7584263?hl=en
- https://support.google.com/adsense/answer/1348695?hl=en
- https://support.google.com/adsense/answer/13554116?hl=en
- https://support.google.com/adsense/answer/10502938?hl=en
- https://render.com/docs/deploys.md
- https://render.com/docs/health-checks.md
