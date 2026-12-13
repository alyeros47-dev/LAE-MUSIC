# Signed-in account destinations

Rollback point: `88b01959b44b211a40e0dd0984c5704da8a7bef1`.

## Confirmed issue and correction

The My Music navigation always linked Notifications and Account Settings to the listener role. An artist account without a listener profile therefore entered the listener signup/linking screen despite having an authenticated artist session.

Common account links now select a role the authenticated user actually owns. Artists open the existing Creator notification centre and Artist Profile; listeners retain their existing notification and settings interfaces. Old account URLs that request an unowned role fall back to the authenticated role. Accounts with both roles still honor an explicit owned role.

Explicit Linked Accounts requests keep their intended role and referral/purchase context. This change does not create profiles, grant permissions, expose private pages, or change server authentication. The artist inbox continues to use existing account notifications and LAE-MUSIC announcements. Inspection messages are sample fixtures; production messages remain backend data.

## Verification

- Focused unit coverage: artist-only, listener-only, dual-role, anonymous and invalid requested roles.
- Chromium at 393px and 1440px: reproduced the reported artist-on-My-Music route; clicked Notifications and Account Settings; checked old wrong-role notification/profile/security URLs; free and Premium listener destinations; explicit role linking with referral context; anonymous sign-in protection.
- Existing Creator dashboard browser regression and application regression suite run before publication.
- CI includes the focused browser journey and screenshots as `creator-dashboard-desktop-mobile` artifacts under `account-destinations`.

## Publication boundary

Publish to the existing free inspection service only. No production branch update, production database migration, or production deployment is authorized by this correction. Revert the routing commit on the inspection branches to restore the rollback point if necessary; do not reset unrelated work.
