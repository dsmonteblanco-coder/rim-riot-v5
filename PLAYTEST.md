# Rim Riot v5: The Duel

A mobile-first 3D basketball playtest. Play to 11 against Forge or pick Shootaround to practice. Broadcast is the default camera. On iPhone, play in landscape for the best court view.

## Run locally

Run `python3 -m http.server 8080` from this directory, then open `http://localhost:8080`. No build step or API keys are required.

- **Touch:** left stick to move, hold and release SHOOT in the green, CROSS to change hands, and hold SPRINT to accelerate. On defense, tap CONTEST or STEAL.
- **Keyboard:** WASD/arrows to move, Space to shoot or contest, E to cross or steal, Shift to sprint, C to change cameras, Escape to pause.
- **Tests:** `node --test duel.test.mjs`.
- **Model and movement rig:** `athlete.mjs`. Three.js is bundled with its license in `THREE-LICENSE.txt`.

The new athlete uses original procedural geometry and animation; this is a one-on-one development test, not a full five-on-five release.

## Footwork update

The player holds a support foot in court space during sprints, cuts, and defensive slides. Reworked shoulders, neckline, shorts, socks, and landing motion. The animation is procedural, not motion capture. Run all eight checks with `node --test *.test.mjs`.
