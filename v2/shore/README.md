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
- `shore-view.mjs` interpolates the camera and fits the ground to the cast as
  cards rise. The landscape targets 30 updates per second at rest and up to
  60 while moving. It starts below 1.25 million pixels and scales down under
  load. Reduced motion skips travel animation and keeps still frames.
- `shore-route.mjs` samples two authored paths in both directions. Traveled
  distance drives the walk cycle. The actors turn with the path and climb
  the platform steps. The camera follows the group on narrow screens.
  Each move takes 4.4 seconds. When changing the bank, steps or station wall,
  update the waypoints and check `test/card-shore-route.test.mjs` too.
- `shore-combat.mjs` maps battle events to six poses for Vale, Pip and the
  Keeper. Local joint rotations blend between ready, threat, attack, guard,
  hit and defeat. Pip also moves his wings and feelers. The card engine
  decides the outcome. The renderer does no collision detection.
- Each visible rig uses its own transparent WebGL 2 layer in the existing
  portrait. The stage still controls layering, staging, accessible labels and
  interaction. Selection lights the figure’s outline. Soft shadows anchor the feet.
  These characters do not cast shadows into the world or appear
  in water reflections. Contact shadows are local to the portraits.
- The [cast exports](../card-game/black-pond/CAST.md) use one mesh per file,
  a single PNG, vertex colors, linear tracks at fixed intervals and up to 36
  bones. The loader targets those files. The shared Lamp follows LampGrip.
  Other visible props keep their card art at that grip. If a rig fails,
  the corresponding portrait stays painted.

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
