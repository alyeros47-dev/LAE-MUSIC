# Artist Profile and Music Upload inspection — 12 December 2026

The approved Studio and Creator Dashboard design are retained. This change is isolated to artist profile editing and music upload presentation, plus inspection-only simulations and focused tests. Production merge/deployment requires approval of these two interfaces.

## Artist Profile

One compact form replaces the separate profile and photo panels: 104/112-pixel circular photo, Change Profile Photo, name, biography and Save Profile. The actual native file picker is used. A selected photo can be previewed locally; Save Profile uses the existing authenticated `/api/artist/photo` and `/api/platform/profile` APIs. JPEG/PNG/WebP, 700,000-byte photo limit, signatures, 2–100-character name and 1,200-character biography rules remain enforced; backend validation is unchanged.

If a photo succeeds but saving details fails, the form reports the partial outcome, retains edits and avoids re-uploading that same saved photo on retry. Saved images are refreshed without waiting for the existing public photo cache. Local preview URLs are released on replacement or navigation.

Profile editing is a dedicated page within the existing main website navigation, with a small Account Settings return link. Repeated dashboard actions, multiple profile headings, separate photo-submit form and oversized panel columns are removed from this editing page. The dashboard's approved overview, navigation and primary buttons are unchanged.

## Music Upload

The existing dashboard Upload Music link opens the dedicated upload form directly. The fields are song title, upload code, audio, optional cover artwork, music category, optional description, rights confirmation and Upload & publish. Optional fields remain optional. Existing names/payload keys, file limits and accepted MIME types remain intact; no category was removed.

Lengthy eligibility explanations are in one expandable section. Storage unavailability remains visibly reported. The existing account/package checks, Studio and external code formats, code ownership/title verification, external-recording SHA-256, rights checks, audio/cover validation, storage transfer, interrupted-upload resumption and final publishing handler are retained. No upload allowance, price, package, database schema or storage integration was changed.

## Verification and safeguards

- The approved Studio component files, workflow and Creator Dashboard JS/CSS hashes match the rollback snapshot. The Studio and generation-result functions inside `web/app.js` match the approved source exactly.
- Mobile (393) and desktop (1440): photo picker and local preview; invalid format/signature/size rejection; name/biography save/reload; photo-save/details-failure retry; direct dashboard-to-upload navigation; every upload field; missing consent, invalid code, mismatched title, invalid audio/artwork rejection; successful simulated publication; active external-package code and unavailable-storage states; accessibility and no horizontal overflow.
- Existing upload-resume browser checks pass at 390/1440, with both reuse of already stored original audio and re-upload of missing audio, including replacement JPEG artwork. No duplicate generation or payment call occurs.
- Existing artist-access browser checks pass at 390/1440: free/Premium/legacy plan names cannot bypass verified artist-package eligibility.
- Existing upload-resume, upload signature, controlled-publishing and music-route unit checks pass.
- A source archive before editing and approved-file checksums are in `/workspace/.private/artist-interface-rollback-20261212`; the approved source remains committed at `2a6a3f2ad85dcba6dbba921f2849f10534570553`.

## Inspection environment

The same free isolated Render inspection service is reused. `/inspection` keeps sample-account controls outside customer-facing pages. Profile changes/photos are held only in the per-session preview memory. Music upload bytes are validated and discarded, and publishing is labelled as a simulation. No real song is published and no production storage, database, provider, payment or credit balance is connected to the simulation.

The simulation helper is separate from the approved Studio simulation module, and is not imported by production. Existing mutation blocking for unknown/account/payment actions remains in place. Production backend files, upload-code services, music generation, Studio UI, payments, royalties, affiliate calculations, Android and AdSense handling are not changed.

Inspection destinations:
- `/inspection?role=artist&next=profile`
- `/inspection?role=artist&next=upload`

Live hosted verification and the exact inspection deployment are recorded in the draft review after deployment. These checks do not constitute production publishing or a full production release certification.
