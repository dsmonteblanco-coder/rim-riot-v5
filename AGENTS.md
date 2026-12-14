# Rim Riot v5 handoff notes

## balance-v43 (from courtside-v42, Dec 14 2026)
Balance round: Forge scored too easily, largely from free throws.

Cause: in dist/foul-contact.mjs, a shooting foul was called when a defender and shooter overlapped
(space < .035 with contact load > .15). After the ball was released, Volt defenders standing near the
shooter under the rim were whistled even when they were not moving into him. Many of those became
free throws, and Forge got into the bonus.
Also: when the user taps STEAL a lot, the user's own reach-in fouls send Forge to the line.

Change (one line): that overlap shooting-foul check now applies only before the shot is released
(`&&!shot.released`). Contact during the gather can still be a shooting foul.

Measured with tools/soak-match.mjs-style simulated games (scripted player on Volt):
- No steal spam: Forge free-throw points/game 31.2 -> 21.5; Forge total 80.7 -> 78.3; Volt 50.1 -> 45.4.
- With steal spam: Forge free-throw points/game 55.1 -> 49.3; Forge total 86.8 -> 82.6.
All 218 tests pass.

Not changed: camera, labels, movement, status text. Reach-in fouls from STEAL spam are still open.

## Round 2: camera (on balance-v43, Dec 14 2026)
dist/broadcast-camera.mjs:
- Free throws: the camera picked the rim from g.team, so Volt (team 0) free throws at the far
  rim were framed on the other end. The camera pulled back across the court, tilted, and showed a
  dark band. The free-throw rim and direction now come from the free-throw shooter position.
- Baseline defense: in match defense, the look point now stays at least 2.6 m toward midcourt from
  the rim, so the baseline crowd no longer crowds the view.
- The joystick is hidden during free throws on purpose (tests/mobile-layout.test.mjs requires it), so it was left as is.
All 218 tests pass. Test: https://test.rim-riot-v5.pages.dev

## Round 3: Rim Riot v2 players, controls, menu/team select
- Players: dist/hooper-rig.mjs wraps v5 athletes with v2 hooper.glb (assets/v2/hooper.glb, 93591f0e) via vendor/addons GLTFLoader+meshopt+SkeletonUtils; hides v5 body, jersey/shorts tinted from vertex colors by kit, bone quaternion normalize each frame (v2 v4d4 arm fix). Uses hooper.glb clips only (bb/mx mocap not retargeted yet).
- Controls: dist/v2-controls.css places v5 buttons in v2 layout; SWIPE div added in index.html, wired in game.js to dribble move. Labels DUNK/CROSS.
- Menu: dist/v2-menu.mjs + v2-menu.css + v2-roster.mjs (copy of v2 web/roster.js). PLAY opens v2 team select (30 teams), START GAME starts; kits + HUD logos/abbr follow choice (localStorage rimriot5.matchup).
- Test change: tests/mobile-layout.test.mjs dock regex now ends at the meter, because the SWIPE <div> sits inside #actions.
- Round 3 done: tests 218/218 (1 layout test regex updated), soak issues 0. Perf iPhone landscape 844x390 DPR3, Chrome swiftshader, 4x CPU: ~6.9 fps with hoopers vs ~15 fps with ?hooper=0 (regression). Deployed to https://test.rim-riot-v5.pages.dev, md5 matched.
