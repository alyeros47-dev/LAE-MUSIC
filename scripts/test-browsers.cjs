"use strict";
const { spawnSync } = require("node:child_process");
const { engines } = require("../tests/browser-engine.cjs");
const selected = (
  process.env.LAE_TEST_BROWSERS ||
  process.env.LAE_TEST_BROWSER ||
  "chromium"
).split(",");
if (
  !selected.length ||
  selected.some((engine) => !engines.includes(engine)) ||
  new Set(selected).size !== selected.length
) {
  throw Error(
    "LAE_TEST_BROWSERS must select unique supported browser engines.",
  );
}
for (const engine of selected) {
  for (const file of ["tests/customer-payment-visibility-browser.cjs", "tests/public-information-browser.cjs", "tests/branding-browser.cjs", "tests/artist-membership-browser.cjs", "tests/affiliate-purchase-year-browser.cjs", "tests/player-sound-browser.cjs", "tests/player-focus-browser.cjs", "tests/continuous-playback-browser.cjs", "tests/background-playback-browser.cjs", "tests/controlled-publishing-browser.cjs", "tests/description-clarification-browser.cjs", "tests/owner-studio-entry-browser.cjs", "tests/description-studio-browser.cjs", "tests/referral-demo-browser.cjs", "tests/artist-packages-browser.cjs", "tests/artist-access-browser.cjs", "tests/artist-launch-browser.cjs", "tests/account-roles-browser.cjs", "tests/voice-recorder-browser.cjs", "tests/social-sign-in-browser.cjs", "tests/song-sharing-browser.cjs", "tests/listening-preferences-browser.cjs", "tests/studio-interface-browser.cjs", "tests/artist-interface-browser.cjs", "tests/upload-gallery-browser.cjs", "tests/account-destinations-browser.cjs", "tests/offline-browser.cjs", "tests/artist-downloads-browser.cjs"]) {
    const result = spawnSync(process.execPath, [file], {
      stdio: "inherit",
      env: { ...process.env, LAE_TEST_BROWSER: engine },
    });
    if (result.status !== 0) {
      process.exitCode = result.status || 1;
      process.exit(process.exitCode);
    }
  }
}
