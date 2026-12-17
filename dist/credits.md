# Rim Riot v6: roster and motion

The face geometries and skin textures are CC0 MakeHuman / MPFB system assets
(Data Collection AB, Joel Palmius, Jonas Hauquier and contributors), adapted from the
earlier Rim Riot roster. These are fictional player characters, not NBA scans.
The geometry is rescaled and assembled with the Play Now Lab's own body
proportions, uniforms and grounded game rig.

Retargeted basketball capture data is based on Anderson Rohr's
[Free Mocap Pack 09: Basketball](https://andersonrohr.gumroad.com/l/mocap_pack9).
This game incorporates joint samples retimed to its gameplay; the original
mocap source pack is not redistributed.
License (pack page): free to use in personal and commercial projects; attribution not required; the pack may not be redistributed or resold as a standalone product. The shooting, layup and dunk arm and
body motion are game-specific blends; aiming, ball contact, and feet are
procedurally corrected. In Capture Sync, the existing recorded shooting, layup
and dunk takes are mirrored for the finishing hand and aligned to Mercer’s
physical landing. No additional source clips are distributed.

The data used in this project was obtained from mocap.cs.cmu.edu. The database
was created with funding from NSF EIA-0196217. Used for game-specific sprint
and defensive-slide motion. Defensive Footwork adds the stop sections of
trials 102_24 and 102_25, via the [CGSpeed BVH conversion](https://sites.google.com/a/cgspeed.com/cgspeed/motion-capture/the-motionbuilder-friendly-bvh-conversion-release-of-cmus-motion-capture-database/bvh-conversion-release-motions-list),
[public mirror](https://github.com/Shriinivas/cmubvh/tree/main/Sequence-102-111/102).
The runtime contains short pelvis, chest, and wrist offsets, not the original BVH
files. The game still determines speed, direction, and planted shoe positions.

The optional Mercer capture comparison uses a game-retargeted upper-body take
from [CMU subject 6, trial 14: crossover dribble and shoot](https://mocap.cs.cmu.edu/search.php?subjectnumber=6&trinum=14),
recorded at 120 Hz and sourced through the [CGSpeed BVH mirror](https://github.com/Shriinivas/cmubvh/tree/main/Sequence-001-009/06).
The source is a mostly grounded shot, not a sprinting jump shot. It supplies
the arm and torso motion for the comparison, not Mercer's root travel, footwork,
or ball physics. No source BVH, skeleton, or 2K gameplay footage is distributed.

The Mercer rebuild test uses [CMU subject 6, trial 15: dribble and shoot](https://mocap.cs.cmu.edu/search.php?subjectnumber=6&trinum=15)
through the same BVH conversion. It contains a captured airborne shot and landing.
Game-specific tracks fit the existing Mercer skeleton and are retimed to the
replay's simulated landmarks. This is not a capture of the exact sprint and
crossover in the test; the recording was not derived from 2K footage.

Three.js is distributed with its license in vendor/THREE-LICENSE.txt.

- `audio/on-fire.m4a`: original “He's on fire!” voice recording made for Rim Riot v4, reused unchanged from the earlier game. No NBA Jam voice sample is used.

## Athlete Fit reference pass
- [NBA 2K27 Arcade Edition on iPhone, publisher preview](https://apps.apple.com/us/app/nba-2k27-arcade-edition/id6760640090): observed close-fitting armholes, visible deltoids, clean hems above the knee, and a compact gather and low landing posture. Edited footage is a visual reference, not a measurement source.
- [Shai Gilgeous-Alexander drives, stops and hits the jumper, NBA.com](https://www.nba.com/watch/video/shai-gilgeous-alexander-drives-to-the-lane-stops-and-hits-the-jumper): observed a low dribble, a push step, and weight transferred through the stop rather than an upright instant pivot.
- No footage, game models, uniforms, or animation data from either publication are included. The updated fit and stride are original to Rim Riot.

## Full Body Flow reference
- [NBA 2K27 Arcade Edition App Store preview](https://apps.apple.com/us/app/nba-2k27-arcade-edition/id6760640090): around 0:01 and 0:23, the pickup stays close to the torso; around 0:17, the landing continues into a bent-knee, hips-back stance. Reference only. Full Body Flow blends the existing original and licensed poses through those state changes; no 2K media or motion files are included.

## Round 9 looks
- Player skin maps assets/v2/hooper_skin_{light,tan,mid,dark}{,_n,_r}.jpg and assets/v2/hooper_stubble.png: from the Rim Riot v2 hooper (MakeHuman / MPFB system assets, CC0). Hair meshes are the CC0 MPFB hair already in hooper.glb. All players are fictional; looks are generated per roster slot.
- assets/wood-grain.jpg: greyscale detail made from ambientCG WoodFloor051 (https://ambientcg.com/a/WoodFloor051), CC0 1.0.
- Arena reflections (arena-env.mjs): procedural, original.

## Round 11
- Hoop, stanchion, glass, net texture: procedural (code in scene.mjs), no external assets.
- Camera behaviour ported from Rim Riot v2 (own code).

## Round 15
- assets/v2/hooper_ual.glb: walk, jog, sprint, idle, jump start and jump land cycles from the **Universal Animation Library (Standard, free) by Quaternius**, CC0 1.0 (https://quaternius.com, https://quaternius.itch.io/universal-animation-library; glTF via https://github.com/J-Ponzo/gltf-universal-animation-library). Only the animation data was kept (mesh removed) and the bones were renamed to the game rig's names; baked at load in hooper-retarget.mjs. CC0 needs no attribution; credited anyway.
- Dribble moves (between the legs, behind the back, hesitation / in-and-out, spin, step-back): procedural ball paths and hand IK, original code. The crossover keeps the Rohr mocap credited above.
- Net sway, head tracking, idle breathing / weight shift, step-turns: procedural, original code.

## Round 16
- assets/v2/mocap/mx_jog.glb, mx_run.glb, mx_sprint.glb, mx_strafe_l.glb, mx_strafe_r.glb (round 17): locomotion cycles from **Adobe Mixamo** (https://www.mixamo.com; Jogging, Run, Sprint, Left/Right Strafe Walking on the X Bot rig), downloaded by the project owner. Mixamo animations are free to use royalty-free in personal and commercial projects; they are shipped here only inside the game build (animation-only GLBs, no Mixamo character meshes), not as a standalone animation pack. The hooper rig (assets/v2/hooper.glb) was re-rested onto the Mixamo X Bot skeleton proportions/rest pose with tools/rerig_mixamo.py (original code; mesh, skin weights and textures unchanged) so these clips play natively. The earlier CMU locomotion cycles (cmu_*.glb) are no longer shipped.
- Reference footage (broadcast and 2K camera framing, transition defense, drives) was watched only to calibrate camera height/distance and retreat timing; no frames or assets from it are in the game.

Round 18 (Dec 15, 2026): no new third-party assets. The uniform look (scoop neck/armhole piping, side panels, waistband,
chest wordmarks "Pines"/"Sunset", outlined block numbers, knit shading) is procedural (canvas textures + shader in
kit-look.mjs), the referee reuses the existing hooper model, and all team names/logos are original (no NBA marks).

## Rim Riot v6
The new court artwork, volume shaping, and finish and pull-up grip solvers are original.
[Jr. NBA crossover](https://jr.nba.com/video/in-and-out-crossover-and-shoot-drill/)
and [FIBA coaching guidance](https://assets.fiba.basketball/image/upload/documents-corporate-wabc-coaching-manual-level-2-eng.pdf#page=119)
were technique references only. No new footage, logos, body scans or motion tracks are bundled.
