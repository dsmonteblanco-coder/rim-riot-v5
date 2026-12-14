# Rim Riot v5: Play Now

Original, browser-based 5-on-5 basketball with an iPhone touch layout, a lower broadcast camera, four timed quarters, fouls and free throws, and a full practice lab.

- [Play Rim Riot v5](https://rim-riot-mercer-benchmark.lucentsalamander16.chatgpt.site/)
- [Playtest checklist](https://rim-riot-mercer-benchmark.lucentsalamander16.chatgpt.site/playtest-checklist.html)
- [Credits and asset provenance](dist/credits.md)

## Run locally

```sh
python3 -m http.server 8080 -d dist
node --test tests/*.test.mjs
node tools/soak-match.mjs 6 30
```

Open http://localhost:8080/ in a WebGL browser. No install or build is needed. Offense: left stick, Sprint, Pass, Shoot, Dunk/Layup, Dribble Move. Defense: left stick, Sprint, Steal, Block. Keyboard: WASD, Shift, P, Space, V and F. On a loose rebound, Block jumps for the ball.

Automated regression checks and a Chrome playtest are separate from physical iPhone verification. The checklist distinguishes completed code checks from open feel, animation and device checks.

## Earlier development notes

## Film-study pass
- [NBA: Shai drive, stop and jumper](https://www.nba.com/watch/video/shai-gilgeous-alexander-drives-to-the-lane-stops-and-hits-the-jumper) and [spin jumper](https://www.nba.com/watch/video/shai-gilgeous-alexander-spins-and-hits-the-jumper): sampled public broadcast frames; the ball stays low under pressure, then transitions upward into the shooting pocket.
- [EA NBA Live 19 official notes](https://news.ea.com/press-releases/press-releases-details/2018/Get-the-Squad-Ready-for-Global-Dominance-in-NBA-LIVE-19-Launching-September-7/default.aspx): smoother transitions rather than separate animation snaps.
- [2K27 official gameplay description](https://newsroom.2k.com/news/nbar-2k27-gameplay-unleashes-complete-on-court-control-in-a-balanced-two-way-era): directional cutoffs and physical contact. The EA and 2K video streams did not play in the test browser. No footage, likenesses, or animation data was extracted from any of these references.
- Rim Riot implementation: gravity-based dribble with a velocity change at floor contact, hand contact near pickup and push only, pickup continuity, rate-limited changes of velocity and directional defender contact. The watch mode has a half-speed button.

## Moving pull-up and Mercer detail pass
The default watch drill blends the ball pickup into the first two braking steps. A small amount of entry velocity carries through the release and dissipates after landing. **Watch Previous Stop** keeps the old timing in the same camera; **½×** is available for either replay. **Pull-Up Practice** and the 5-on-5 rep use the same moving-shot mechanics: hold Shoot while driving, then release in green. The ball trajectory begins at the actual ball position, and the pre-takeoff button release is buffered instead of snapping the pose.

Mercer's existing licensed face base was refined, not replaced with a real NBA player's scan. The skin has added surface response, the cheek and jaw shapes were adjusted, and his head leads his attention toward the ball. The local QA view checks portrait and landscape sizes in Chrome; it is not a physical iPhone performance test.


## Body, motion, and touch update
Mercer’s arms now use one rounded upper-arm-to-wrist surface. The Blender bake uses finer remeshing and smoother joint weights; unused vertices are stripped before export. The jersey and shorts interpolate between authored contour rings, and normals match across the garment seams. No paid tools or NBA likenesses are used.

**5 on 5 Rep:** Sprint, timed Shoot, Dunk / Layup, Dribble Move. Dunk requires a fast, open approach inside the lane; a slower or contested approach lays it in. **Defense Rep:** Sprint, Steal, Block. A well-timed block changes the ball’s trajectory. A successful steal returns the offense buttons. **Pull-Up Practice** and the previous-stop replay are still available.

## Flow update
The on-court controls now contain only Sprint, Shoot, Dunk / Layup, and Dribble Move on offense, and Sprint, Steal, and Block on defense. On a loose rebound, Block is the same button used to jump for the ball. Switch to the player close-up and toggle ½× to inspect individual movements.

## Full-court scrimmage
**5 on 5 Scrimmage** is a continuous solo playtest with two baskets and a sideline camera that pans across midcourt. A made basket or dead ball starts a short automatic inbound without teleporting either team. Live misses stay in play for rebounds; possession switches the touch layout. Forge runs to the far hoop and can be blocked or stripped. A missed close-out or rebound can lead directly to the next drive. This is an early scrimmage, not a complete NBA rule set or a timed quarter mode. Previous practice modes still use their half court.

### Hands and contact in 5-on-5
Both hands on each athlete are now anatomy meshes, not micro-details; finger curl follows the grip and the wrist stays attached in both Mercer body modes. The full-court solver uses stance and body width for contact, absorbs the closing component of motion on either team, and leaves lateral momentum available for a change of direction. Contact feeds into the visible shoulder turn and knee load. Defender matchups are read on a short cadence so a reversal can earn a recovery step. This is not a foul or injury simulation. Legacy benchmarks keep their original collision rules.
