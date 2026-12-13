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

- `shore.c` uses Sokol and WebGL 2 to draw a fullscreen triangle.
  `shore.frag` marches a distance field, samples soft shadows and traces a
  reflection across moving water. The build inlines three shader files.
  `terrain.glsl` places the station on the pond bank and the rear courtyard
  against the woods. `materials.glsl` shades the path, platform, windows and
  paving. `forest.glsl` draws the trees and mist. WebGL 2 needs no hardware
  ray tracing extensions.
- On the higher setting, a second triangle applies `lens.frag` to the
  landscape alone. A single RGBA8 target holds color and focus blur. At
  the pixel cap this costs about 5 MB. The lower setting skips this pass
  and releases the target.
- `shore-view.mjs` sets the camera from the scene and viewport. Raising
  the hand leaves the lens and the cast in place. The landscape targets 30
  updates per second at rest and up to 60 during a walk. It starts below
  1.25 million pixels and scales down under load. Reduced motion skips the
  trip and holds still frames.
- `shore-route.mjs` samples the bank and courtyard paths in both directions.
  Each character has a lane and a standing mark. Movement and rest use the
  same perspective projection. The camera rounds the corners as the cast
  turns and climbs the steps. Each move takes 5.2 seconds including a pause
  for the turn. Pip starts a little later when following. Keep the paths
  aligned with `terrain.glsl` and check `test/card-shore-route.test.mjs`.
- The cast and background share a frame clock during travel. The rig samples
  each shoe's lower vertices and adjusts the root to keep the supporting
  foot grounded. The landscape receives the visible cast positions and the
  lit Lamp's wick. This gives soft projected shadows and moving light.
  Each rig still draws in a transparent WebGL layer. It has local sole
  shadows and stays out of the pond reflection and scene depth buffer.
- `shore-combat.mjs` applies six poses to the card game's existing beats.
  Hip movement leads the strike. Hands, wings and feelers follow. The legs
  bend to hold the ankles still, using lengths from these cast exports.
  Combat uses a separate close-up. Cards decide the outcome.
- The [cast exports](../card-game/black-pond/CAST.md) use one mesh per file,
  a single PNG, vertex colors, linear tracks at fixed intervals and up to 36
  bones. The loader targets those files. The shared Lamp follows LampGrip.
  Other visible props keep their card art at that grip. If a rig fails,
  the corresponding portrait stays painted.

The CSS canvas origin sits 88% down its height. Its projected size uses
the stage height and each model's height in metres. A normal portrait
entrance would shift the body sideways, so only the fade applies to a
grounded actor. Keep the 16 floats from `castLights` in the order declared
in `shore.c`. During combat or graphics fallback, zeros clear these lights.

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
