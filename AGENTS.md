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

## Round 4: frame rate, iPhone WebKit check, v2 mocap retarget
- Perf (844x390 DPR3, 4x CPU, Chrome swiftshader): old v5 athletes ~15.4-16.5 fps; hoopers before ~6.9; after ~8.7-9.0. Changes in hooper-rig.mjs: skip v5's per-vertex body posing for hidden v5 bodies (keep its smoothing/facing/jump/shadow placement); opaque hooper parts use FrontSide instead of DoubleSide. Tried without gain: mesh decimation (body/jersey/shorts/teeth to 40%), lower pixel ratio, hiding teeth/hair.
- iPhone check (Playwright WebKit, iPhone 13, portrait + landscape): menu, team select, tip, offense/defense controls, free throw, pause, period break, end of game. Fixed one blocker: at period breaks and game over, START Q2 / PLAY AGAIN opened the v2 team select instead of continuing, because the menu treated any overlay with MENU hidden as the start menu. v2-menu.mjs now treats it as the menu only when the main button says PLAY 5 ON 5. Leftover cosmetic: period/end text still says VOLT/FORGE.
- Mocap: dist/hooper-retarget.mjs is v2's applyMx2/applyBb/armClampClip copied from builds/game-v4f.js. hooper_bb.glb and hooper_mx2.glb are baked onto the hooper rig at load. Jump shots, pull-ups, free throws, layups, dunks and crossovers play bb_jump/bb_lay/bb_dunk/bb_xo (mirrored by hand), synced to v5's shot timing; dribbles use the Rohr dribble. Bone quaternion normalize kept, plus a bone-scale reset to 1. Head height stayed <= 1.73 and bone scale 1 across a play sample. Dunk clip not captured in screenshots.
- Tests 218/218. Deployed to CF test, md5 matched.

## Round 5: labels, favicon, overlay team names (Dec 14 2026)
- Labels: title "Rim Riot v5"; header small "5-ON-5 BASKETBALL"; kicker "V5 · 5-ON-5"; court floor/scoreboard "PLAY NOW LAB" textures in scene.mjs -> "5-ON-5" / "RIM RIOT".
- Favicon: dist/favicon.svg (original basketball) + dist/apple-touch-icon.png (180px), linked in index.html.
- Period-break/end overlays use chosen team abbrs via teamLabels() from v2-menu.mjs (same as scoreboard). Tests: no test asserted these strings. 218/218. CF test md5 ok.

## Round 6: movement polish (Dec 14 2026)
- dist/hooper-rig.mjs only: new lean() layer after the mixer update. Root tilt (55%) + Spine1/Spine2 bend (45%), axes taken once from the bind pose; layered on the clips, no assets. Armfix, bone-scale reset and quaternion normalize unchanged and still run after it.
- Sprint lean: forward pitch = .05 rad per m/s above 2 m/s of forward speed, max .22 rad (~13 deg).
- Cuts/brakes: smoothed accel (clamped 16 m/s2) leans into it (back when braking, sideways into sharp turns, max ~8 deg); a "plant" (spine crouch, .22 s decay) fires on a reversal at speed (heading dot < -.2) or a quick stop from >3.2 m/s.
- Defensive slides: slide_r vs slide_l picked from lateral velocity in the facing frame (v2's rule: velS>=0 -> slide_r), hysteresis .25 m/s, timeScale = lateral speed/1.6 (.35-1.5), low stance (+.12 rad crouch).
- Skipped while shooting, jumping, crossing over or on bb_ clips. Debug: hooperDebug() exported for QA.
- fps A/B, 844x390 DPR3 swiftshader 4x throttle, same box, before/after back to back: 3.1-3.6 vs 3.5-3.7 idle, 3.3-3.6 vs 3.6-3.7 holding sprint (no regression). The box was loaded by other work (load avg ~6.5/8), so absolute fps was ~3.5, not the ~8.8 of round 4.
- Tests: targeted 23/23, then full 218/218. CF test md5 matched. Screenshots: /workspace/rim-riot-notes/round6/{sprint,slide,cut}.png. Not pushed.

## Round 7: player mocap and build refinement (Dec 14 2026)
- Bug fix (biggest win): while a shot, layup, dunk or crossover was scrubbed, hooper-rig called mixer.update(0), so the crossfade into the bb_ clip never advanced and the shot mocap stayed buried under the previous clip (arms out, no set point). It now advances by dt, so the full jump-shot form (set point, release, follow-through) shows.
- Bug fix: hooper-retarget.mjs had `export let MX2;` (never initialised), so applyMx2 threw on load and the Mixamo dribble never applied. MX2 is now initialised as in v2.
- Athletic layer (hooper-rig.mjs, no assets, no extra draw calls): hip/knee/ankle bend on the clips. Low dribble .34 rad, on-ball defense .42, slides .2, idle .12; landing absorb on touchdown (quick dip then ease over .32 s; the old landT path never fired). Chest hinges forward a little to keep weight over the feet. Follow-through held .45 s after release, then fades over .2 s.
- Build: longer thighs/shins (+6/+7%), forearms/hands +4%, shoulders wider (Arm offset +18%) via bone rest offsets; hips raised so the feet stay on the floor. Clips now keep only rotations + Hips.position. A/B flags: ?build=0, ?stance=0.
- Note: three's mixer skips writing a bone whose track value is unchanged, so additive layers must be undone before mixer.update (done for legs, Spine1/2, arms, Hips.position).
- fps (844x390 DPR3, 4x CPU, swiftshader; box ran ~3 fps this session): before 2.4-3.7, after 2.5-3.4, within noise. No perf gain this round.
- Tests 218/218. CF test md5 matched. Screens: /workspace/rim-riot-notes/round7/{before,after,cmp}-{dribble,defense,shot,follow,land}.png, game-sprint.png. Viewer: round7/viewer7.html (copy into dist to use; not deployed). Not pushed.


## Round 8: crossed arms + movement physics (Dec 14 2026)
- Cause of crossed arms: the source clips themselves (not armfix, build or stance; ?armfix=0/?build=0 changed nothing). idle folds both hands 32-35 cm past the body midline, slide_l/slide_r cross one hand 37 cm, run crosses the right hand 31 cm, walk/run/sprint elbows flex 140-157 deg.
- Fix (hooper-rig.mjs armsAndFeet): procedural arm layer over the clip for idle, walk/run/sprint and defense (aim upper arm + forearm in world, weight blended in/out at 10/s). Idle: relaxed hang (~25 deg elbow). Defense/slides: ready hands out and forward. Locomotion: counter-swing driven by the thigh phase (left arm with right leg), amp walk/run/sprint .35/.55/.72 rad, elbow .35/1.3/1.35 rad, never crossing the midline. Off when on-ball, shooting, airborne or crossing over. ?arms=0 disables.
- Foot sliding: playback = ground speed / clip foot speed measured at load (window.__gait: walk .78, run 2.79, sprint 4.25, slides 1.97 m/s); old fixed divisors (1.6/3.6/5.6, slides 1.6) skated 1.5-3x.
- Grounding: lowest foot (ankle or toe vs its standing height) pinned to the floor while grounded (25/s filter). Removes the run clip floating 12 cm and the slide's two-feet-off-the-floor hop. ?ground=0 disables.
- Turn rate: visual yaw now 14/s with a 12 rad/s cap (was 37/s snap). Gameplay facing unchanged.
- Jumps (rules.mjs): same apex, real gravity via time scale sqrt(9.81/13.6): jumper hang .39 -> .46 s, layup .50 -> .59 s, dunk .74 -> .87 s (reference footage: ~.5 / ~.8 s).
- Audited, unchanged: acceleration/decel already has momentum in v5's sim, plus round 6's brake/plant lean; player-to-player contacts already solved by player-contact.mjs (support radii), and the in-game screenshot shows no clipping.
- Tests: no test covers the rig, so the targeted check was the pose viewer screenshots + gait/arm measurements; full suite 218/218. In-game smoke: no page errors. CF test md5 matched. Screens: /workspace/rim-riot-notes/round8/{before,after}-{idle,guard,walk,run,sprint,defense,dribble,shot,land}.png, grid-before.png, grid-after.png, game-sprint.png, game-cut.png. Not pushed.


## Round 9: player looks + arena graphics (Dec 14 2026)
- Players (hooper-rig.mjs profile/bodyMat/hairMat): deterministic per roster slot. 8 skin tones (v2's CC0 MPFB skin maps light/tan/mid/dark x tint), weighted toward deeper tones. Hair: fade (fadebase cap), short, high-top (afro mesh), crop, bald, with 6 hair colours. Beards (none/stubble/short/full) as v2's stubble layer in the skin shader (beard meshes stay hidden; they read as a collar). Skin: colour + normal + roughness maps (normal map adds face and muscle detail), roughness remap .42-.8, warm subsurface-ish emissive wrap. Hair: alpha-blend changed to alpha-test cutout (no sorting artefacts).
- Not used: the twists, cornrows and dreads meshes in hooper.glb. At close range they render as a side-swept bob, a long bob and a neck collar.
- Graphics: arena-env.mjs is a procedural PMREM arena environment, applied as envMap on player materials only (on the floor and crowd it halved fps). Court: CC0 ambientCG WoodFloor051 grain (assets/wood-grain.jpg, 38 KB) multiplied over the plank layout, roughness .46.
- Lite mode (automatic on touch/iPhone; force with ?lite=1, or turn off with ?lite=0): no env, no grain, skin colour map only, hair FrontSide. The existing auto budget (setBudget) now also drops player env at level >= 2. Other flags: ?looks=0, ?env=0, ?tone=N, ?hairs=a,b.
- fps (844x390 DPR3, 4x CPU, swiftshader): before 3.4-4.0 idle / 3.4-3.9 moving. After, lite (the iPhone path): 3.3-3.4 / 3.2-3.4, about 10% lower. After, full desktop path: 2.1-2.2 (env 2.1 vs 2.8-3.0 without).
- Tests 218/218. CF test md5 matched. Screens: /workspace/rim-riot-notes/round9/{before,after}-{faces,full,game,game2}.png, after-faces-lite.png, viewer9.html. Not pushed.
- Left: braids/locs/twists need new hair meshes (or v2's procedural cornrow shader). No bloom/AO (fps). Jersey numbers render as a dark patch on the chest in close-up (existing). Lite path is still ~10% under the old fps.

## Round 9b: phone sharpness ("Looks pixely", Dec 14 2026)
- Cause: on phones the renderer capped at 1.26x and MSAA was off. The auto budget then stepped to .61 of that within ~3 s (frames over 34 ms) and only recovered at 42+ fps, which phones never hit, so it stayed at 0.77x on a 3x iPhone. WebKit iPhone 13 emulation: canvas 576x262 for a 750x342 CSS view.
- Fix: scene.mjs: antialias on for touch; phone cap 1.75x (maxPixels 1.0M); budget scales [1,1,.86,.74]; level 1 only drops player reflections (cut other costs first); phone floor 1x. Canvas textures anisotropy 4. frame-flow.mjs observeFrame: also recovers when frames are steady at 30 fps (<8% slow) after N good seconds; hysteresis doubles N (3 -> 24 s) each time a recovery bounces back down.
- Result (same emulation): canvas 971x442 (1.29x) at level 3, vs 576x262 before (2.85x the pixels), with MSAA. Emulator fps 13.0 -> 11.9 (software WebKit, not representative of a real iPhone GPU).
- Tests: frame-flow 5/5, full 218/218. CF test md5 matched. Screens: /workspace/rim-riot-notes/round9b/{before,after}-{full,zoom}.png, compare-zoom.png. Not pushed.

## Round 9c: ball in the hands + contest arms (Dec 14 2026, from David's iPhone video)
- hooper-rig.mjs ballContact (visual only; the sim ball is unchanged):
  - Holds, inbounds, free-throw setup, catches and rebounds: 2-bone IK drives both palms to the ball's sides. For the holder, the drawn ball is the midpoint of the palms.
  - Dribbles: the ball is kept at least .30 m to the side and .16 m in front (no clipping through the thigh), and the ball hand reaches to its top (.62-1.02 m).
  - Shot/layup/dunk clips: the ball is pinned to the hands until release.
  - scene.mjs blends the drawn ball back to the sim path over ~.1 s after release or a pass. ?ballhand=0 disables.
- Contest jumps: a new 'contest' arm mode (both arms up and apart) replaces the 'jump' clip arms that crossed into the head.
- QA: playNowQA.snapshot().ball gives the projected ball screen position (used for zoomed in-game crops).
- Cache: CF serves modules with max-age=0, must-revalidate, so there is no stale-module problem and no cache-busting is needed.
- Ball shadow already exists (scene.mjs ballShadow, in bounds only); unchanged.
- Not done this round: free-throw arm blend snap, off-ball jitter, an fps pass, a re-check of foot skating on the phone path (the round 8 code runs on all paths; no phone-specific branch).
- Screens: /workspace/rim-riot-notes/round9b/ball-compare.png (top before, bottom after), {before,after}-b*-z.png zoomed in-game crops (WebKit iPhone 13 landscape, DPR 3).
## Round 10a — team defense AI + movement feel (Dec 14, 2026)
- New dist/defense-ai.mjs: moveProfile (per-player top/accel/quick from body mass: guards quicker, bigs heavier), onBallCushion (sag outside range, tighter late clock / near rim), defSpot (on-ball between man and rim; one-pass-away deny; weak-side help on man-ball line sagged toward rim, capped 4 m), boxOutSpot, offBallMove (v-cut / relocate / hold, deterministic).
- rules.mjs: defenders use defSpot in live + match defense (help/rotate/screen/closeout overrides still apply after); handUp + defRole flags; box-out on shots after flight t>.35; seek has arrival braking + settle hysteresis ONLY in match live/match defense (calmSeek) — FT setup needs the shooter within .13 m, so settle is .09/.3.
- athletic-motion.mjs: CPU players (p.prof && !p.ctl) get a momentum model (accel ~7 m/s² tapering with speed, brake 9·quick, lateral turn limit by speed, hard cut => plant + burst). User-controlled player (p.ctl, set in startMatch + every tick) keeps the old crisp integration.
- hooper-rig.mjs: phase-synced walk/run/sprint crossfades; defender backpedal (run/walk clip reversed) vs lateral slide; 'handup' arm mode for on-ball D; shoulder-hip counter-rotation from gait phase (spine twist, damped).
- Tests: new tests/defense-ai.test.mjs (4). Adjusted: player-contact diagonal-clear thresholds (.95->1.05, 1.12/1.07->1.2/1.15) because the braced defender is now harder to beat; possession-replay passes to teammate 3 (post entry to 1 is now fronted -> loose) and accepts either rebound (box-outs decide). 222/222.
- Sim cost +~11 us/tick (node). WebKit iPhone lite fps before 11.6 / after 11.5 (emulated, box-bound).
## Round 11 — steady camera, team colours, hoop, arms, gait (Dec 14, 2026)
- steady-camera.mjs (new): v2 v3k-style broadcast cam. Fixed height/distance/pitch along the old rail; only the look point slides. Dead zone 1.35 m + exact critically damped springs (z .62 Hz, x .42 Hz), clamped to the court (z -1.4..COURT_MIRROR+1.4, x ±1.1). Focus = handler leaned 34% toward the attacked rim; inbound = receiver (never the out-of-bounds spot); flight = ball/rim mix; FT = fixed. scene.mjs uses it instead of cameraDisc/followBroadcast (those stay for tests). ?qacam=x,y,z,lx,ly,lz pins the camera for QA shots.
- Team-colour bug: hooper clones share one jersey/shorts geometry and BufferGeometry.clone() copies userData, so every recolor after the first painted the same buffer (last team wins → everyone gold/black). recolor() now owns a buffer per mesh (WeakMap). Shorts material colour reset to white (GLB blue multiplied kits to black). Two light kits => away team goes dark (v2-menu matchupKits).
- Hoop rebuilt (scene.mjs addHoop): padded stanchion + arm + brace, clear glass (opacity .16, depthWrite off), white border, shooter's square, bottom pad, orange breakaway flange + rim, textured alpha-tested mesh net (same node layout idea, 5x13, updateNet still deforms it).
- Arms: guard pose no longer A-pose (hands at the hips), run/walk elbow flex reduced (.85/.22 rad; 1.3 read as zombie forearms), idle hang closer to the body. Dribble ball kept at the hip (front .1-.3 m).
- Gait: thresholds with hysteresis (sprint 4.8/4.2, run 1.9/1.45, idle .45/.25), 0.3-0.34 s fades between locomotion and stops (was .16), timeScale clamp .4-1.8. Defensive stance deeper (slide .4, guard/handUp .5). On-ball cushion tightened (.66-.82 m, 1.25 outside range).
- Ball: rim COR .58 / tangential .82 (was .66/.93 superball), glass .6/.9.
- _headers: no-cache for html/js/mjs (revalidate every load), assets/vendor 1 day.
- fps (WebKit iPhone 13 landscape lite, emulated): before 12.7/12.3/12.1, after 11.4/11.9/12.3 (noise ±0.5).
## Round 12 — phone look (Dec 14, 2026)
- Phone/lite now keeps: skin normal maps (roughness map still desktop-only), maple grain multiply on the floor, anisotropy 8 on floor + grain (was 4 / grain off) so planks don't smear at the broadcast angle.
- Jersey numbers: front (15 cm) + back (22 cm) alpha-tested planes, kit-contrast colour, placed each frame from the Spine2 world position + yaw (attach() to the cm-scaled mixamo bone drifted). onKits recolours them.
- fps WebKit lite: before 11.6/12.0, after 11.9/11.1 (noise).
## Round 13 — ball physics (Dec 14, 2026)
- ball-physics.mjs: shots leave with ~2.4 rev/s backspin (launchBall adds wx/wz). bounce() is now an impulse contact for a hollow ball (I=2/3 mR²): restitution on the normal, Coulomb friction (mu .42) on the contact-point slip incl. spin, capped by mu·normal impulse, spin updated from the friction impulse. Gives soft rim bounces, kick-back on the floor, rolling on the ring, bites on the glass. Rim e .58 (round 11), glass .6.
- scene.mjs shows the real spin in flight. Net reaction (netImpulse/updateNet) unchanged but drives the new mesh net.
- tests/ball-contact.test.mjs (3): rim drop rebound < .45 m, backspin sense + checks up on the bounce vs spinless, glass bank loses speed. 225/225.
## Round 14 — freelance offense AI (Dec 14, 2026)
- dist/offense-ai.mjs (new): CPU half-court actions as a small state machine, picked from reads (on-ball pressure, passing windows): pnr / pop (big screens the handler's defender on the middle side, handler comes off shoulder-to-shoulder, big rolls to the rim or pops to the arc; reads two-on-the-ball or a sagging screener-defender => feeds the screener), dho (wing runs at the ball, hand-off, handler cuts), giveGo (pass + hard cut, pass back when the cutter's man trails), swing (reverse to the weak side). Starts after 1.4 s of shot clock in the half court, one action per ~6.5 s. Everyone else keeps spacedDriveLane/offBallMove spacing and the existing drive/kick/weakside-cut reads.
- rules.mjs matchDefense: offenseTick → pass, handler aim, per-player spots.
- Tests: tests/offense-ai.test.mjs (6 seeded 4-min games must show pnr, screen set, hand-off, give-and-go, swing and a roll/pop pass). full-court scrimmage window 12 s → 16 s (the CPU now runs a set before scoring). 226/226.
## Round 15 — dribble moves, mocap variety, ball contact, net (Dec 15, 2026)
- dist/dribble-moves.mjs (new): MOVES cross/btl/btb/hesi/spin/stepback (dur, hand switch, ball path fwd offset), moveSteer (hesi stutter+burst, step-back ~0.5 m+, spin roll-off with a 360 deg face turn), moveTick (mid-move read: nearest defender < 1.9 m may stumble; chance .06-.5 from base + (handler quick - defender quick)*.7 + defender moving + close), cpuMovePick, swipeMove (gesture -> move).
- rules.mjs: dribbleMove(g, kind, dir); beginMove for user + CPU; startCross takes a kind/duration (p.crossDur, p.crossKind; crossBounce/crossProgress scale); ballAt adds the kind's forward offset (btl under hips, btb behind) and in-and-out lateral show; steer applies moveSteer + p.stumble; CPU handlers in matchDefense use a move when a defender is within 1.35 m (~0.9/s chance, cooldown .3 s).
- game.js: SWIPE zone tap = crossover, double tap = behind the back, up = hesitation, down = step-back, diagonal down = between the legs, sideways = crossover, long sideways (>110 px) = spin. Keys Digit1-6 (QA). Cue label shows the move name. QA params: qaslow=, window.__qaslow, qamiss=1 (drills miss), window.__qacam (runtime camera pin).
- hooper-rig.mjs: during a move the ball keeps the sim path (no more snap across the midline); in the upper half of every bounce the ball is carried by the palm (hand bone + palm offset blend). ?qagap=1 logs palm-ball gap (window.__rrGap / __rrGapLog). Life layer: per-player arm carriage/cadence/lean, head + neck track the ball (off-ball players), idle breathing + weight shift, step-turns (walk cycle when turning on the spot), knee/hip sink with speed, push-off crouch at takeoff. Neck/Head added to the restored layer bones.
- Quaternius UAL (CC0) walk/jog/sprint/idle/jump start/land: tools in /workspace/rim-riot-notes/round15/tools/ual_pack.py -> dist/assets/v2/hooper_ual.glb (171 KB, mixamorig names). hooper-retarget.mjs: baker() shared by applyBb + new applyUal (full body, heading removed, loop-fixed, arm clamp). Half the players (i*7+3)%10<5 run on UAL cycles (?ual=all / ?ual=0 for QA). GAIT floor for UAL clips (probe under-reads).
- ball-physics: floor bounce .64/.86 -> .69/.86 mu .5; rolling ball spin matches travel. scene shows loose-ball spin. Net: updateNet(net,rest,force,t) depth-weighted stretch/pinch + 1.5 s damped swing that outlives the flight (was a rigid shift). Runs on lite.
- Tests: tests/dribble-moves.test.mjs (6). Full 232/232. fps WebKit lite: before 11.9/11.5/10.6, after 11.9/11.9/11.1.
- Screens: /workspace/rim-riot-notes/round15/*-strip.png. Not pushed to main; test deploy only.
## Round 16 — smooth play pass: camera, collisions, transition D, mocap locomotion, ball feel (Dec 15, 2026)
- "Camera zoom" in David's video was iOS Safari page zoom (double-tap/pinch on rapid taps). index.html viewport maximum-scale=1,user-scalable=no; style.css touch-action:none on the game surface; game.js blocks gesture*, dblclick, a second touchend inside 380 ms and multi-touch moves. Camera itself: steady-camera RAIL y .435 -> .49 (~25 deg down, 2K broadcast), STEADY.dist 10.2 -> 10.9; QA logs window.__rrCamNow when window.__rrCamOn (distance 10.9 / fov 49 constant through drive, inbound, rebound).
- player-contact.mjs hardSeparate(): after the 3 soft passes, up to 3 positional passes so no two bodies stay inside each other's support radius (no velocity kick, no jitter).
- defense-ai.mjs getBack(): in transition only (ball > 10 m from the defended rim, or the defender beaten up the floor) off-ball defenders sprint straight back to a spot at least 3 m goal-side of the ball; the on-ball man sprints only while > 2.5 m off the ball. rules.mjs sprintTo(); used by live CPU defenders, the user's AI teammates and inbound defenders (own rim = the inbounding team's target). Retreat speed (tr6 metric) CPU 3.30 -> 4.24 m/s, AI teammates 2.85 -> 3.54 m/s.
- offense-ai: hand-off triggers at 1.25 m (1.05 often stalled at ~1.03-1.27 m) and tight on-ball pressure no longer always forces a pick (62%), so DHO/give-and-go still show against the faster D. Test now samples 10 seeds (was 6, too few CPU possessions).
- Mocap locomotion: tools/cmu_to_glb.py (Blender) cuts one stride cycle (left-foot lift-off to lift-off) from CMU BVH, renames to mixamorig, exports anim-only GLB + manifest.json (real root speed + actor leg length). hooper-retarget.mjs applyMocap(rig, gltf, clips, {name:{mirror}, meta}, fileName) is the generic path (a Mixamo FBX exported to GLB with mixamorig names drops in the same way). bake(...,'mean') removes only the average heading. hooper-rig: run/jog = cmu_run/cmu_jog (switch 3.6/3.2 m/s), backpedal = cmu_back (arms from idle), slides = cmu_side / cmu_side_m (direction from measured foot sweep, GDIR). Playback rate = ground speed / (take speed x our leg / actor leg). ?mocap=0 turns it off.
- Locomotion blending: phase sync on measured left-foot lift-off (GPH) instead of raw normalized time; inertialization (switch at once, decay old-minus-new pose offset over ~.24 s, smoothstep) for idle/loco/slide changes (?inert=0 = old crossfade). IMPORTANT: the frame restore uses the clean clip pose s.lc (three's mixer skips unchanged bones; restoring an offset pose compounded it and crumpled players).
- footLock(): planted feet lock in world xz with two-bone leg IK, release on lift or > .26 m stretch (?footlock=0). No full-model updateMatrixWorld, early exit when off.
- UAL (round 15) is opt-in again (?ual=1|all): mixing clip families looked inconsistent.
- Ball: floor COR .76/.88 (was .69). Rebound: once the ball has hit the floor (or after .9 s) the nearest player of each team chases it at 4.9 m/s; loose balls glance off legs (0.13-1.0 m height, 0.2 m capsule). tests/ball-feel.test.mjs: no tunnelling through floor/glass at 10 fps, energy falls every bounce (first rebound 50-66% height), rim roll (>= 6 contacts, > 25 deg around), mid-range release 45-55 deg ~7 m/s with backspin.
- QA: playNowQA.snapshot().ballW (world ball). Notes/harnesses: /workspace/rim-riot-notes/round16/ (cap16.mjs modes drive|layup|camera|transition|rim|drill|portrait, clipcap.mjs, fps16.mjs, probe16.mjs). Tests 236/236.
## Round 17 — Mixamo skeleton + locomotion, pose sanity, broadcast camera (Dec 15, 2026)
- Root cause of the crouched/kneeling/twisted run: not the clip data but in-game layers on retargeted CMU takes (trunk pitch 35-41 deg in 208 of ~1100 in-game samples) plus, after the re-rig, a CUBICSPLINE export (legHold read key 0 = in-tangent zeros, so hips sank to 0.33 m when the dribble clip blended).
- Re-rig: tools/rerig_mixamo.py (Blender 4.2 headless) re-rests the hooper skeleton onto the Mixamo X Bot rest pose/frames (same mixamorig names); mesh is posed + armature applied, skin weights kept by bone name (no auto weights, so face/hair/jersey weights are untouched); the 11 native clips are re-keyed (M_new = M_old P^-1 R). Samplers converted CUBICSPLINE -> LINEAR (/tmp/gt lin.mjs) then meshopt; hooper.glb 2.7 MB as before.
- Mixamo clips: tools/mixamo_to_glb.py -> dist/assets/v2/mocap/mx_*.glb + manifest.json. Played natively (hooper-retarget nativeMocap; ?mixbake=1 = old baker, ?mixoff=a,b disables clips, ?mocap=0 = all off). Mapping: run <3.6 m/s mx_jog (Jogging), run >3.6 mx_run (Run), sprint mx_sprint (Sprint), defensive slides mx_strafe_l/r (Left/Right Strafe Walking, side picked from measured GDIR), backpedal = reversed native run/walk; idle/walk/dribble/jump/cheer = native hooper clips. cmu_*.glb removed.
- hooper-rig: kneeLimit() (hinge limit, no hyperextended knee after blends/inertialization, ?kneelim=0) and trunkLimit() (strafe clips: Spine1->Neck side lean capped at .24 rad).
- tests/pose-sanity.test.mjs (11): per-clip pelvis >= 80% standing while running, knee >= .22 m, trunk pitch <= 35 / roll <= 22 deg, knee/elbow not bent backward, and no CUBICSPLINE tracks in hooper.glb. In-game QA: /workspace/rim-riot-notes/round17/posecheck.mjs <port> (10 players x 120 samples, exits 1 on violations): before 215 violations, after 0-1 per run (rare elbow side .61 at the threshold).
- steady-camera.mjs: fixed distance 10.9 m, pitch 25.5 deg (PITCH_DEG), FOV only from orientation (49 landscape / 75 portrait, never during play), zoom 1. Follows the ball (not the handler); rim lean = 42% toward the attacked rim (62% portrait) through s.dir that eases over 1.5 s (no snap on turnovers); lead = .22 x handler vz (max 1.1 m, .8 s ease); dead zone .9 m; springs .4/.3 Hz; pan capped 5.5 m/s. Portrait aims 2.2 m toward the far sideline and may run 2.4 m further toward each rim. scene passes camera.aspect. tests/steady-camera.test.mjs (4).
- Full 251/251. Captures: /workspace/rim-riot-notes/round17/ (before-/after- strips, closeups, camera-*.png). Test deploy only.
## Round 18 — arm limits, jump ball, smoother motion, NBA-cut kits, shot physics (Dec 15, 2026)
- dist/arm-limits.mjs: per-arm shoulder back limit, humeral/forearm/hand twist clamps, elbow projected onto its hinge plane with flex 0-150 deg (no hyperextension, forearm never flips); alignHinge() twists the upper arm so the hinge plane contains the forearm target. Applied in armsAndFeet, ikArm and at the end of poseAthlete (?armlim=0 off).
- rateLimit(): per-bone slerp cap 22 rad/s on layered bones incl. hips (?rate=0 off), limits re-applied after it; ball-hand poses re-placed via a.ballFix. Root yaw: critically damped spring (w 18, cap 10 rad/s, ?yaw=0 = old).
- Ball hand: dribble side hysteresis 6 cm, eased elbow pole, IK weight ramps (.06 s in / .07 s out).
- Jump ball (rules TIP): referee (3rd kit, createAthlete(..., 2)) sets 0.85 s, tosses straight up to 3.62 m; centers crouch facing each other, jump .36 s before the tip (after apex), arms reaching (contest mode); tip to the wing, others hold the circle then react. Opening tip now ~2.6 s.
- dist/kit-look.mjs: jersey/shorts mesh topology -> neck/armhole loops (piping), shorts lengthened/baggier with waistband, hem stripe, side panels; chest wordmark; outlined block numbers; knit shading; one material per team+part (?kitlook=0 off).
- Shots: dist/shot-timing.mjs shotScrub (clip only moves forward; after an early release catches up to the release frame at 3x; h.shot.hold keeps the ball in the hands until the clip's release frame). RELEASE = drawn hand ball position; rules launch the shot from it. Jumpers launched at 45-52 deg (shotAngle; floaters inside 3.2 m up to 60 deg for a 42 deg entry), FT 51 deg, backspin. Regulation rim RIM_R .2286 + 8 mm rod, ball .12 (physics, rules, rig, mesh). Net drag after a make; ball parked on the rod > .3 s rolls off. Dunk: p.hang .3 s + rimHang() hand IK to the front rim. Scene keeps the drawn ball continuous when the hands let go.
- Tests: tests/arm-limits.test.mjs (5), tests/shot-physics.test.mjs (8). Tip-timing tests updated (lab/timed-game/pump-fake). QA: playNowQA.game(), qaBall().w, h.qa.{scrub,hold,ballGap,hang}. Harnesses: /workspace/rim-riot-notes/round18/ (motion18/ana18, shotcap/shotana, tipcap, kitcap, clipcap).


## Stage 1 — Rokoko/Rohr basketball mocap + animation-driven ball (Dec 15, 2026)
- Source: Anderson Rohr Free Mocap Pack 09 (iClone FBX, Mixamo bone names). Converted with tools/rohr_to_glb.py, cut with tools/slice_glb.mjs into dist/assets/v2/mocap/rk/ (27 segments, 30 fps).
- Clip map: dribble R/L rk_drib_r/l; crossover rk_xo_rl/lr; behind back rk_btb_*; between legs rk_btl_*; jumper rk_jump(_l); three rk_three(_l); free throw rk_ft(_l); layup rk_lay(_l); dunk rk_dunk(_l); set defender rk_def; block rk_block; chest pass rk_pass(_l). ?rk=0 falls back to the old clips.
- Release frames (RK_EV): lay 1.27, dunk .88, jump 1.12, three 1.55, ft 2.15.
- Animation-driven ball: dist/ball-paths.mjs holds the dribble ball path baked from the clip palm (held under the palm at contact, ballistic bounce to the floor between). Test: tests/anim-ball.test.mjs. Measured held gap 1.2 cm.
- Transitions into mocap shots/blocks from slides or rk_def fade over .4 s. Worst transition snap 21.1 deg (was 28.5).

## Stage 2 — lean motion matching / transitions (Dec 15, 2026)
- Pose database: the already retargeted locomotion and Rohr clips; feature used for matching is the left-foot lift-off phase (GPH) plus inertialization between locomotion states (round 16).
- Tried adding rk_drib/rk_def to phase sync and inertialization: worst transition got worse (46 and 50 deg), reverted.
- Kept: crossover clips (rk_xo/rk_btb/rk_btl) blend in and out over .22 s instead of .2 s hard swaps. Worst transition snap 19.0 deg (stage 1: 21.1).

## Stage 3 — polish and performance check (Dec 15, 2026)
- Reviewed play, dribble, crossover, layup, dunk and jumper renders: no new glitches found; shot ball stays on the hands (layup/dunk gap ~0 cm, jumper ~0 cm after the gather).
- Frame time in desktop WebKit (iPhone 13 landscape emulation, full quality): median 86 ms vs 88 ms on round 18 (e339984). No regression. Not a real iPhone measurement.
- No code change in this stage.

## Round 19 — iPhone playtest fixes (Dec 15, 2026)
- Backwards players: the Rohr (rk_) takes face -Z while the Mixamo clips face +Z, so dribblers, shooters, passers and free-throw shooters played facing away from the play ("shooting backwards"). dist/rk-facing.mjs turns each clip about the vertical at load (RK_YAW, measured at release/apex); dribble ball paths are rotated to match.
- iPhone A-pose: could not be reproduced in WebKit iPhone emulation (clips load, no 404s, legs animate). Hedges: quantized skin attributes expanded to floats at load; a GPU skinning self-test (bind vs swung limbs rendered to a 48 px target) falls back to the v5 CPU-deformed bodies if skinning does nothing (?skintest=fail forces it); asset URLs versioned (?v=r19) and _headers no-cache on /assets and /vendor; an on-screen red error badge shows load/runtime errors on phones.
- Moving dribbler walks (Rohr dribble is a standing take: legs slid). Jump ball: straight jump (idle legs), right arm straight up with IK to the ball, left arm down; toss apex 3.62 -> 2.94 m so the hand meets it at the peak (3-9 cm).
- Loose balls under the glass / on the baseline: chase target reaches z -6.02 (was -5.75) and a dead ball within 1.05 m is scooped (no forced inbound).
- Passes 11 m/s with range-scaled loft (.24-.85 m); "PASS IN FLIGHT" only while the ball is in the air; bigger net swish.
- Scoring audited with a sim harness (107/107 makes credited to the right hoop/team): rules were correct; the wrong-team reports match the backwards-facing clips. tests/round19.test.mjs.


## Round 20a (Dec 16, 2026)
- No spin on reversals (user-controlled player): athleticSteer holds the hips ~0.42 s when the stick turns >120 deg (backpedal/retreat dribble, reversed locomotion for offense too), then turns at <=5.2 rad/s; visual yaw spring cap 7.5 rad/s. Test tests/round20-turn.test.mjs.
- Open: defender separation/cushion, rk_drib hand lifts to ~1.6 m between bounces (clip), accel/latency tuning.

## Round 21 (Dec 16, 2026)
- CPU players get the reversal hip-hold too (p.ctl||p.prof). Locomotion timeScale floor .4->.22 (walk), backpedal .45->.25: less skating at slow speed.
- rk_drib free frames: IK the dribble hand to waist height over the ball (hand max 1.71 -> 1.13 m).
- Phones in portrait get a rotate-to-landscape overlay; orientationchange re-fires resize.
- Scoring audit: 96/96 increments explained by make events; FT credit guarded by shot.scored.
- Open: shot posture/timing vs reference, defender separation.
- Spacing: defenders steer out of teammates personal space (1.55 m) and keep ~1 m cushion off a slow handler; off-ball defender spots slide apart (spreadDest 1.75 m); contact solver resolves deep overlaps in one tick (handler-defender overlap pairs 38 -> 9 per 3 sim games).
- Skating: GAIT ground speeds re-measured from the clips (jog 2.7->1.68, sprint 5.5->3.91, strafe 1.4->1.92, walk 1.0->1.64); slide clip chosen by measured travel sign (GDIR); diagonal slides sweep at full speed. Planted-foot slide in emulation: jog p50 2.0 -> 0 m/s.
- Dribble tempo: rk_drib plays at 1.45x (0.62 s per bounce, NBA ~0.55-0.65 s). QA: soak 4 games x 4 quarters issues 0; 90 s iPhone-emulation run no console errors.
- Shot ball contact: sticky shooting hand in the cradle (clip side; the other only when >18 cm higher). Gap during jumper/layup/dunk hold max .31/.25/.50 m -> .026/.004/0 m.
- Foot lock: locks feet up to 3.6 m/s foot speed (was 1.4), keeps the lock for 0.35 m, and covers the standing dribble. Planted-foot slip p50: walk 2.1 -> .05, strafe 2.5 -> .07, run 2.0 -> .17, dribble .6 -> 0 m/s.
- Bunching: settled defenders now still make room (spacing used max=0 before); off-ball CPU offense keeps >=3.2 m from the ball unless screening (<1.4 m). Defender teammate pile-ups (>=2 mates within 1.6 m) 1919 -> 1348 per 3 sim games.
