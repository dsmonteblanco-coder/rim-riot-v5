# Rim Riot v6
Original browser basketball built on the Rim Riot v5 Three.js runtime. No app install required. Use landscape on iPhone.

## Run and test
- Serve the game locally: `python3 -m http.server 4198 -d dist`.
- Play Now: `/`; motion lab: `/?view=guard` (add `&side=left`).
- Full-court contact-to-pull-up replay: `/?view=motion-possession`. Add `&side=left` to mirror the play or `&motion=classic` to compare the old presentation with the same motion inputs.
- Live finish practice: `/?view=finish-practice` (tap Dunk; add `&side=left` to mirror). The normal 5-on-5 control selects a layup when a dunk is not available.
- Original roster fit comparison: ./?body=athlete`.
- Unit and integration checks: `node --test tests/*.test.mjs`.
- Phone touch, score-to-defense and rotation: `CHROMIUM_BIN=/path/to/chromium node tools/v6-possession-touch.cjs` (set `RR_TEST_SIDE=left` to mirror).
- Simulated regulation games: `node tools/soak-match.mjs 12 90`.
- See `dist/credits.md` for character, motion, texture and third-party attribution.

This is a release candidate, not a claim of physical Safari validation or a complete roster motion rebuild.
