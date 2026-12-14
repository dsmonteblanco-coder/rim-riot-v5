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
