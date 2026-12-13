# The reflected shore

Run `npm run play:shore` from the repository root and open
[Black Pond](http://127.0.0.1:4186/shore.html). This local launcher prepares a
separate table named `shore-preview`. On its first visit it stows the Lamp
and plays the move to Black Pond with seed 23. Later visits resume that save.
The launcher files stay out of the public asset list.

Select Pip to see his wings open. Clear the selection, select **Empty Station**
and use the travel action. Reveal new cards as they arrive. Choose the Keeper
to see his Hush gesture. Go **Behind the Station**, return to the station, and
choose the **Lamp** and **Black Pond** together to carry the light back.

## Existing games

Use **Settings → Play → 3D shore** to save a preference on this device. The
default is painted. The query parameter `shore=3d` or `shore=painted` takes
precedence on page load. A normal game still starts in the attic.

The view follows the existing stage, legal card choices and committed moves.
Three connected locations have cameras in one scene. Other locations, special
paintings, hidden scenes and dreams use the existing artwork. The existing
combat beats drive the 3D rigs. The cards, resolve pips, visibility, Lamp
and turn rules work as before.

## Rendering

- Exploration uses a single WebGL 2 context. `shore.c` allocates Sokol color
  and depth targets. The first pass draws the visible skinned meshes. On the
  pond leg, a second pass mirrors those meshes across the water at half the
  width and height. The two passes reuse the same bones, morphs and Lamp
  grip. Sokol resets its state cache after each WebGL callback.
- `shore.frag` traces the terrain. It converts the mesh depth to distance
  along the current ray, then resolves the nearest surface. This lets lamp
  posts, steps, water, reeds and other walkers cover the cast. The reflected
  ray samples the mirrored view with ripple distortion. Water and bank
  depth tests reject reflections outside the visible water. This is a planar
  approximation. Large ripples and the edge of the screen can clip detail.
- `painting.glsl` projects the original illustrations from a fixed camera
  at each stop. The ground carries the actors' shadows and light. The
  distant scenery stands upright. Mist, lamps, the mirror and water move
  in the shader. The crossing uses its own painting with the ship when
  the game supplies that overlay. No new story flags are needed.
- Travel eases out of the painting into the traced world. The path picks
  up its surface texture from the lower part of the nearest painting.
  These views share a camera and walking marks. Details in the paintings
  can shift against the simpler geometry during the transition.
- `terrain.glsl` places the station
  beside a forest pond. A narrow strip of shore carries the path around the
  inlet. `materials.glsl` shades the path, platform, windows and paving.
  `forest.glsl` draws trees and mist. No ray tracing hardware is required.
- At the pixel cap, the main pair of targets costs about 10 MB. The mirror
  takes about 2.5 MB. Unused passes shrink to a single pixel. The higher
  setting adds a 5 MB RGBA8 target for focus and bloom in `lens.frag`.
  Each visited illustration uses one RGBA8 texture in the WebGL context,
  up to 6.3 MB per view or about 2.1 MB using the narrow image variant.
  Slots 1 through 4 hold the pond, station, courtyard and ship. Slot 0
  keeps the traced world available without an illustration. Context
  recovery reloads the current painting and rigs.
- `shore-view.mjs` sets the camera from the scene and viewport. Raising
  the hand leaves the lens and the cast in place. The landscape targets 30
  updates per second at rest and up to 60 during a walk. It starts below
  1.25 million pixels and scales down under load. Reduced motion skips the
  trip and holds still frames.
- `shore-route.mjs` samples the bank and courtyard paths in both directions.
  Each character has a lane and a standing mark. Movement and rest use the
  same perspective projection. On narrow screens the actors stand closer
  together. The camera holds while they turn, then rounds the corner as they
  climb the steps. Each move takes 5.2 seconds including a pause
  for the turn. Pip starts a little later when following. Keep the paths
  aligned with `terrain.glsl` and check `test/card-shore-route.test.mjs`.
- The rig samples vertices under each shoe and grounds the supporting foot.
  Contact shadows fade with the height of each sole. Long shadows use a
  softer estimate based on the character's height and position. The two
  nearest lamps blend as the walker moves. The carried wick lights the
  holder, nearby characters and the ground.
- `shore-combat.mjs` applies six poses to the card game's existing beats.
  Hip movement leads the strike. Hands, wings and feelers follow. The legs
  bend to hold the ankles still, using lengths from these cast exports.
  Combat uses a separate close-up. Cards decide the outcome.
- The [cast exports](../card-game/black-pond/CAST.md) use one mesh per file,
  a single PNG, vertex colors, linear tracks at fixed intervals and up to 36
  bones. The loader targets those files. The shared Lamp follows LampGrip.
  Other visible props keep their card art at that grip. If a rig fails,
  the corresponding portrait stays painted.

The HTML portraits keep the hit areas, labels, fallback art and combat
layout. The projected foot is 88% down each hit area. The shared mesh
shader uses the same lens, horizon and foot ray as `projectFoot`. The
combat close-up creates its own portrait canvases on demand.

Keep the 40 floats from `castLights` in sync with `shore.c` and the shader.
The first four vectors are Vale, Pip, the Keeper and the wick. Six more
vectors describe the left and right shoes in that order for each character.
Each shoe carries world X, world Z, lift and heading in radians.
Combat clears all ten vectors.

## Staging references

The [Disney Animation layout guide](https://www.disneyanimation.com/process/layout/)
and [animation guide](https://disneyanimation.com/process/animation/) informed
the shot design. The traveler looks down the route on selection. The hand
moves aside for the crossing. The destination enters the shot before the
party settles and the cards return.

## Building and checking

The generated module and Wasm ship in the card client. Normal game builds
need no C toolchain. For shader or C changes, put Emscripten on PATH and run

```sh
npm run v2:card:shore:build
npm run v2:card:shore:build -- --check
npm run v2:card:shore:smoke
npm run v2:card:assets:check
```

The builder checks both Sokol headers against a pinned revision and SHA-256
hashes. Set `SOKOL_DIR` to a matching header directory to build offline.
The committed artifacts were built with emcc 7.0.0-git. Other compiler
builds can produce different bytes. The smoke scripts use Playwright Chromium.

The browser check hides each traveler in turn and reads the shared canvas
above and below the bank. It also triggers a WebGL reset when the browser
provides the extension. To check occlusion by eye, leave Empty Station for
the courtyard and watch Vale cross behind the foreground lamp.
