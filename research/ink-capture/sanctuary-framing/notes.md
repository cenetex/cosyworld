# Sanctuary framing study (2026-12-18)

Ten frames of `greek-sanctuary` with the ink painter (`?ink=1`), five
framings by day and by night. Local server of main at 421a69132, Chromium on
Metal, 1280x800 stage, 1830x1144 canvas, reduced motion. Script:
`v2/scripts/capture-ink-sanctuary-framing.mjs`. No game file is changed; the
camera is overridden in the served `shore-view.mjs` inside the browser.

The painter painted every frame ("Ink painter: painting" in the console, no
fallback message, no page error).

## Setup

- Tiresias does not exist at the opening: Ismene becomes him. The save hands
  her token to the keeper at Colonus and runs the game's own `settleForms`,
  so the becoming is the real rule. Then Vale and Tiresias are set down at
  the sanctuary. Ismene is therefore not in the scene.
- Creon is also there. The sanctuary is his place in this save; I did not
  move him.
- Main at 421a69132 does not start in a browser: `world/resting-place.mjs`
  and `world/grave-obols.mjs` are imported but missing from the server's
  list (404). The script serves those two from disk.

## Cameras

Head points, same by day and by night: T = (-43.71, 7.36, -17.85),
V = (-45, 7.4, -17.85). They do not move when the camera does.

| | C0 |
|---|---|
| day | [-43.533, 6.88, -14.15, 0, 1, 0] |
| night | [-43.533, 6.381, -14.15, 0, 0.86, 0.217] |

Night C0 is lower and wider because the game tilts up to the sky at night.
Framings 2 and 4 start from each hour's own C0, so their y differs by 0.5
between day and night. Framings 3 and 5 are the same by day and by night.
Exact cameras and screen positions are in `day/camera.json` and
`night/camera.json`.

## What looked wrong

1. **today**: nothing wrong. By day a black line runs along the bottom edge
   on the left half.
2. **level-distance**: the figures are about 88 px tall on an 800 px stage,
   too small to read. The terrace ends on the left and nothing is beyond it:
   blank paper by day, a hard black shape by night. Part of a dark ring is
   cut by the right edge.
3. **high-distance**: the name does not fit the numbers. T.y - 0.6 is 6.76,
   only 0.12 below day C0 and 0.38 above night C0, so the camera is not
   high. The frame is today's shot zoomed out and pushed down. All three
   figures are whole.
4. **one-corner**: used yaw0 - 0.35. Vale and Tiresias are in frame on the
   right. Creon is cut by the right edge. The left 60% is empty ground. At
   night the figures' heads are near the top (Vale's head at 99 px).
5. **back-figure**: not a back view. Figures turn with the camera yaw, so
   Vale stands in three-quarter view facing the lens. Vale is cut off below
   the thighs (feet at 898 px on an 800 px stage). Tiresias and Creon stack
   up directly behind Vale. By day a pale flat slab with a straight edge
   stands in the sky above the far porch. By night the right half of the
   sky is flat black with no stars. The camera is not inside a wall.

Not checked: how any of this moves. These are single stills.

# Round two (2026-12-18)

Same setup, script and hour settings. Absolute cameras, the same by day and
by night. No figure is cut by the frame edge in any of the eight frames, so
no x was nudged. The painter painted every frame.

| Frame | Camera |
|---|---|
| 6-sea-arrival | [-42.3, 9.0, -10.4, -0.5, 0.9, -0.10] |
| 7-look-up | [-43.6, 6.1, -15.2, 0, 0.8, 0.25] |
| 8-corner | [-41.8, 7.6, -12.6, -0.55, 0.85, -0.06] |
| 9-sea-arrival-wide | [-42.3, 9.0, -10.4, -0.5, 0.75, -0.10] |

Figure positions below are on the 1280x800 stage.

6. **sea-arrival**: close to the brief. The figures stand 140 to 170 px
   tall, between a sixth and a fifth of the height. They sit right of
   centre, at x = 734 to 964, not fully in the right third (which starts at
   853). Sea and terrace edge are open on the left. By night the sea is flat
   black with a hard edge against the terrace.
7. **look-up**: only partly. The portico and cypresses do rise above the
   figures. But the horizon is not near the bottom: the ground still fills
   the lower 38% of the frame and the feet are at y = 571. The figures are
   large, about 365 px, 46% of the height. Vale's foot overlaps the bowl on
   the ground.
8. **corner**: the figures are not in the lower-right corner. They stand in
   the middle band, x = 642 to 911, heads at y = 245, feet at y = 410 to
   460, with 40% of the frame below them. The sea does lie across the upper
   left.
9. **sea-arrival-wide**: as 6, with figures 117 to 140 px tall, about a
   sixth to a seventh of the height, at x = 719 to 910.

One thing is wrong in 8 and 9, and faintly in 6: the far backdrop (hills
and clouds) is a flat panel, and its left edge shows as a straight vertical
line about 65 to 75 px in from the left. By day it is a soft step in tone.
By night it is a hard edge with plain black to the left of it.

## Do figures always turn to face the camera?

A standing figure always shows the same side to the lens, wherever the
camera is. A walking figure does not: it keeps its heading in the world.

Measured: besides the frames above I shot the group from the side (yaw
1.571) and from straight behind (yaw 3.142). In every frame the stored
turn is the same (Vale 0.79, Tiresias -0.97, Creon -0.97) and each figure
shows the same three-quarter front view. From behind I still saw faces,
not backs. Those two test frames are not committed.

Why: the turn is an angle relative to the camera, not to the world.

- `v2/card-game/shore-company.mjs:468` sets the standing direction from the
  slot alone: 0.79 for slot 0, -0.97 for the others.
- `v2/card-game/shore-company.mjs:498` stores it as `restTurn`. Nothing
  there reads the camera yaw.
- `v2/card-game/shore-actors.mjs:236` picks `route.restTurn` for a figure
  that is not walking, and `route.turn` for one that is.
- `v2/card-game/shore-actor-render.mjs:50` spins the model by `turn` in the
  figure's own camera-aligned frame. Lines 522 and 591 of that file take
  `turn - route.yaw` when they need a world heading, which is how I read
  that `turn` is relative to the camera.
- Walking: `v2/card-game/shore-company.mjs:495` adds the camera yaw
  (`foot.yaw`) to the walk heading, so a walker's heading stays fixed in
  the world as the camera turns.

States that set a different standing turn, all in the same camera-relative
angle:

- `v2/card-game/shore-company.mjs:29-34` (`stanceTurn`): stance "out" gives
  pi, a back view; stance "away" turns the figure mostly away; stance
  "beast" turns it toward the traveller.
- `v2/card-game/shore-company.mjs:238-261`: meetings and fights turn the
  pair toward each other.
- `v2/card-game/shore-view.mjs:579` (shoulder shot) and `:594` (a lone
  framed subject) set a turn and add `camera[3]`.

So a back-figure shot needs the turn set for it, for example pi plus the
angle wanted. Moving the camera behind a standing figure is not enough. I
did not trace the shader further than the lines above; the measurement is
what I am sure of.
