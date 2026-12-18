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
