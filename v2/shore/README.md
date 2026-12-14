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

Open [Wine-Dark Harbor](http://127.0.0.1:4186/shore.html?region=thebes)
to create or resume `thebes-preview`. It uses the Greek pack landing at
seed 17. Take the Theban Harbor Road to the Theban Courtyard. Return to
the road and then the harbor. Both preview saves are browser-local.

## Ismene's walk

Open [the Hillside Sanctuary](http://127.0.0.1:4186/shore.html?region=ismene)
for a separate local table called `ismene-preview`. The first visit replays
eleven legal card plays from the Greek landing at seed 17. Vale has traded
water for the Household Token, given it to Ismene and gone with her to meet
Creon. She now wants to give it to Oedipus. The game saves each choice.

1. Pair Ismene with the Theban Palace Forecourt, Market Well, Courtyard and
   City Gate in order. Choose **Accompany** for each destination.
2. Give the Wine to the Gate Guard. Play the City Gate card to **Wait** twice.
   The guard leaves and the gate opens.
3. Accompany Ismene to the Exposed Battlefield, Cithaeron Road, the Hillside
   Sanctuary of Cithaeron, the Seventh Gate, Cadmea Street and Oedipus’s
   Palace Forecourt.

On this route the final play takes the token to Oedipus on turn 24. Watch
Ismene enter the court before she becomes Tiresias. Other choices can change
the outcome. Returning to the preview resumes that browser’s save.
Add `&take=2` to start a second practice table. Takes 1 through 99 each
have a separate save, so the first trip remains available.

## Valley walks

Start at [Mossy Crossroads](http://127.0.0.1:4186/shore.html?region=wilderness)
and walk over Willowbrook Footbridge. Continue to Blossom Meadow, Whispering
Glade and Mirror Tarn, then head back to the bridge. Try the turn toward
Fern’s Hollow to reach the arch and the high country.

[Cosy Cottage](http://127.0.0.1:4186/shore.html?region=forest) opens the
other end of the valley. The cottage keeps its painted interior. Walk outside
to the garden and Oak, then return to the room.
Each link starts a separate local save at seed 23. Return to resume it.
The Earth Door, expeditions and rescues follow the usual game rules.

### Try a conversation, a gift, a trade or a fight

[Open the City Gate](http://127.0.0.1:4186/shore.html?region=gate) to start
a separate save after the first four escort plays. Select the guard and
play **Talk**. Select Wine and the guard, then play **Give**. Vale carries
the Wine over. Both hands meet at the handle and the guard takes it back
to his post. To try combat, choose
the Wine and play **Ask**, then choose it again and play **Threaten**.
Select the guard and play **Strike**. Add `&take=2` for another practice table.

For a two-way exchange, [start a fresh gate table](http://127.0.0.1:4186/shore.html?region=gate&take=5).
Select **Wine** and **Ash Spear**, then play **Trade**. Both characters bring
their items forward, accept the other item in their free hand and return
to their posts. Select the two items again to trade back.

## Existing games

The game uses **Painted + Ink**. On a registered route, the camera follows
the cast through the landscape. Turn off **Settings → Play → 3D travel**
to keep the camera fixed. The game remembers that choice on this device.
For previews, `shore=3d` follows the cast and `shore=painted` keeps the camera still.
A normal game still starts in the attic.

Only a committed move or accepted invitation starts a walk. Registered
trails keep the same terrain under both endpoints. Other routes load the
origin and destination together and release the first set at arrival.
The camera follows the traveler across the join in either direction.
The hand returns when the crossing ends. Reduced motion skips the walk.

The stage uses the same projection and depth buffer for room meshes,
residents and props. Room builders use metres, with the floor at Y = 0.65.
The rear landing lines the lens up with the open door until it clears the
jamb. Covered rooms stay hidden. The Hollow uses its own camera during
the rites. Dream sequences and concealed places keep their own artwork.

## How a region works

See the [landscape guide](LANDSCAPE.md) for run seeds, shared grades,
building footprints, terrain patches, planting and route checks.

Each region owns a group of places that can share one model. The model stays
in place while the camera moves along a path. The game still owns decisions
about movement, company, visibility and time.

| Part | Responsibility |
| --- | --- |
| `realm-routes.mjs` | Indexes active exits, crossings and berths. Joins endpoint coordinates with reversible paths and continuous camera positions. |
| `realm-scenes.mjs` | Selects the authored region or individual room and checks card previews. |
| `realm-geometry.mjs` | Places the two sets, cuts away near walls, adds thresholds and uploads visible room meshes and props. |
| `shore-scenes.mjs` | Maps a place and its resolved artwork to a region. Describes the materials, light sources, water and current story props. |
| `shore-terrain.mjs` | Builds quads, grids, rocks, boxes, cylinders and beams. Batches triangles by material. |
| `landscape/` | Generates relief, shoreline, planting and paving. Shares grades with the routes. |
| `shore-valley.mjs` | Combines the two packs’ trails, river system, planting, hamlets and discovered landmarks. |
| `shore-forest.mjs` | Assembles the pond bank, mirror, station, tracks and rear yard. |
| `shore-thebes.mjs` | Builds the quay, moored vessel, arcades, hillside road, table and courtyard well. |
| `shore-escort.mjs` | Locates the eleven inland stops and defines the grade shared by the road and the walkers. |
| `shore-company.mjs` | Keeps the Theban cast in world space and moves both partners into a conversation or a fight. |
| `shore-cadmea.mjs` | Builds the temples, market, gates, valley, hillside paths and palace around that road. |
| `shore-route.mjs` | Interpolates positions in metres and projects the camera, feet and portrait anchors. |
| `shore-view.mjs` | Loads the selected module, prepares its materials and submits frames. |
| `shore-materials.mjs` | Gives each Theban material its daytime color and effect number in `hellas.glsl`. |

### Add a place

1. Use the real place ID, its pack ID and all supported **resolved** image
   paths. Include day, night and transport variants where appropriate.
   Declare supported overlays explicitly. Unrecognized variants, blocked
   places and unsupported overlays keep the regular illustrated view.
2. For a new area, add a region with a unique `id`, a `pack`, `sites`,
   `paths`, a `describe` function and a lazy `load` returning its builder.
   Register the descriptor in `sceneRegistry` and the module and assets in
   `public-assets.mjs`. For a new stop in an existing area, extend that
   descriptor and its builder. No change to the C pipeline is required.
3. Use `trailRoutes(paths)` for a waypoint walk or supply a custom `mark`
   and `camera` pair for multi-actor blocking. A path has `from`, `to`
   and ordered `[x, y, z]` points. Y is up. Water is at zero and a camera
   with zero yaw looks along negative Z. Set the feet on the same grade
   used to build the ground. Adjacent paths must share the exact position
   and framing at a junction. The first incident edge defines the resting
   shot. `departureX` and `arrivalX` are optional horizontal screen fractions.
   Set `follow` to keep the camera level with the walker on long trails.
   A path can be sampled in either direction. Only a legal move or accompany
   action can start a walk.
4. Return stable visual state from `describe`. Keep the current place,
   selection and time counter out of that state unless they change the
   model. The region ID and serialized state identify the GPU upload.
   The same key lets both directions of a walk use the same buffers.
   Pass momentary cues through frame uniforms. Unsupported scenes fall
   back to the normal stage, and leaving cancels pending scene preparation.
5. Author one world in `build(kit, state)`. Give each surface a material
   name from `state.materials`, a solid hex color or a procedural material
   with `color` and `effect` fields. Use normalized image
   rectangles `[left, top, right, bottom]` or four UV pairs for a quad.
   The builder emits XYZ, UV, RGB tint and an effect number per vertex.
   The current C upload accepts 16 batches of up to 200,000 vertices each.
   Each scene has up to eight local lights as `[x, y, z, intensity]`.
6. Extend `test/card-shore-terrain.test.mjs` with the pack exits, art states,
   junction positions, camera agreement and mesh limits. Use legal actions
   to walk both ways in `v2/scripts/smoke-card-shore.mjs`. Watch feet,
   silhouettes and the actual hand at desktop and portrait widths.

### Scope

The coast meets Ismene’s route at the Theban Courtyard. The buildings
and distances are compressed to keep a single travel card to one short
walk. Both gates take their state from the resolved artwork. The ship at
its berth is a scenic prop.
Boarding, sailing and other unsupported places use their original artwork.
A voyage needs its own deck, horizon and transport poses. Standalone places
without a walking edge will need an explicit resting camera before registration.
The normal stage also handles transitions between separate regions.

## Rendering

Use the same Ink finish wherever a rig appears. The stage assigns each
actor to Shore or the portrait view before either starts fetching geometry.
Keep authored story forms such as blind Oedipus visible. A slow load can
show the illustration while the model finishes. A lost context or failed
terrain load returns the stage to the painting without changing the save.

- The regular backdrop stays hidden throughout a supported walk.
  The forest and valley use the source paintings. Thebes uses the upper
  part of the open berth painting as a fixed day or night skyline. The
  ship and the nearby buildings stay in the 3D scene.
  The fragment shader uses world coordinates for road stones, timber,
  plaster, foliage, grass, hills and clouds. Local surface coordinates keep
  the fluting, banners and bronze decorations attached to each piece.
  The same geometry appears during rest and travel.
  The background is authored for these camera paths. A free camera
  could see the backs of walls and the ends of distant scenery.
- `shore.c` uses Sokol for color and depth targets in a single WebGL 2
  context. `terrain.vert` and `surface.frag` draw the scenery. The rigged
  cast writes to the same depth buffer. Sokol resets its cached state
  around raw WebGL work. The second pass mirrors the terrain and actors
  across the water at half the width and height.
- The [Ink engine](../card-game/black-pond/ink/README.md) runs on the main
  view after every visible body writes its depth. `sceneTracer` reads
  the Sokol attachments and takes the log of inverse distance to compare
  nearby and distant surfaces. Alpha distinguishes actors from terrain.
  The brush traces the strongest contours on the actors. The pen uses
  transform feedback from those same posed vertices to draw smaller marks
  on faces, hands, wings, clothes and the Lamp. Only the finished color
  returns to Sokol. The material channel and depth stay intact for water
  and focus. The reflection uses the painted models without a second trace.
- `shore.frag` compares the water plane with the nearest solid depth.
  Ripples distort the mirrored view. The edge of the screen and strong
  ripples can clip reflected detail. The surface shader adds local light,
  footsteps, low mist, foliage detail and wet glints. `lens.frag` softens
  distant edges and adds bloom at the higher quality setting.
- At the pixel cap, the main pair of targets costs about 10 MB and the
  mirrored pair takes about 2.5 MB. The higher setting adds a 5 MB RGBA8
  target. The two RGBA8 Ink targets add about 10 MB. Texture mipmaps,
  stroke buffers and mesh buffers are additional. Only the active
  terrain occupies the renderer's material slots.
- `shore-view.mjs` sets the camera from the scene and viewport. Raising
  the hand leaves the lens and the cast in place. The landscape targets 30
  updates per second at rest and up to 60 during a walk. It starts below
  1.25 million pixels and scales down under load. Reduced motion skips the
  trip and holds still frames.
- `shore-route.mjs` samples the bank and courtyard paths in both directions.
  A Theban resident stays at a world position as the camera passes. Known residents
  at the next stop come into view on approach. Face-down cards still have
  to be revealed before a new resident walks in. The cast keeps its marks
  across replies and trades. A short dim and lift keeps this cast
  in place. A dream or a change of light uses the normal sleep presentation.
  Each character has a lane and a standing mark. Movement and rest use the
  same perspective projection. On narrow screens the actors stand closer
  together. The camera holds while they turn, then rounds the corner as they
  climb the steps. Each move takes 5.2 seconds including a pause
  for the turn. Pip starts a little later when following. Keep the paths
  aligned with the region geometry and check `test/card-shore-route.test.mjs`.
- The rig samples vertices under each shoe and grounds the supporting foot.
  Contact shadows fade with the height of each sole. Long shadows use a
  softer estimate based on the character's height and position. The two
  nearest lamps blend as the walker moves. The carried wick lights the
  holder, nearby characters and the ground.
- `shore-combat.mjs` applies six poses to the card game's existing beats.
  Hip movement leads the strike. Hands, wings and feelers follow. The legs
  bend to hold the ankles still, using lengths from these cast exports.
  Thebes uses the same scene during an exchange. The bank uses a separate
  close-up. Cards decide the outcome.
- Vale uses the Ink rig, with its facial landmarks and fiber tags.
  Pip, the Keeper and the shared Lamp use the [cast exports](../card-game/black-pond/CAST.md).
  The Lamp follows the grip of the active model.
  Other visible props keep their card art at that grip. If a rig fails,
  the corresponding portrait stays painted.

The HTML portraits keep the hit areas, labels, fallback art and combat
layout. Residents without GLB rigs use illustrated portraits and separate
standing marks. They do not write to the depth or reflection textures. For rigged actors the projected foot is 88% down each hit area. The shared mesh
shader uses the same lens, horizon and foot ray as `projectFoot`. The
combat close-up at Black Pond creates portrait canvases on demand.

Keep the uniforms from `castLights` in sync with `shore.c` and the shader.
Vectors 4 through 7 hold three bodies and a wick. Six more
vectors describe the left and right shoes in that order for each character.
Each shoe carries world X, world Z, lift and heading in radians.
Vectors 24 through 32 hold up to three more residents, each with one body
and two feet. Only the separate combat close-up clears the shadows.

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
node v2/scripts/smoke-card-realm.mjs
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

## Attica rendering notes

The practice table trades water for the Household Token and visits Creon
with Ismene. Replay the route with legal card actions. The browser check
switches to reduced motion for the middle legs, then restores animation
for the final approach. It also reviews an earlier line at the gate.

- **Ground and materials.** The waterfront meets the inland route at the
  courtyard. Keep level landings for turns and share the same slopes with
  the walkers. Leave the foreground clear through the valley and the arcade.
  The skyline continues behind the gates. The material numbers select
  branches in `hellas.glsl`. Their colours represent daylight before weather
  and night lighting.
- **Cast and light.** A white texture preserves the Greek models' `COLOR_0`.
  Omit the packed Lamp mesh from the two body passes. Attach the shared Lamp
  at the handle and preserve its scale across actors. Give the rigs a
  bounded wait on first load. The shared library loads once. Release each
  departing rig after the camera passes or the character walks offscreen.
- **Residents.** Talk uses the target of a new witnessed action. A combat
  beat waits for the pair to approach before the first telegraph. A reply
  from the same pair keeps both in reach. Bystanders step aside and return.
  The hand tucks away during the approach. Reviewing dialogue keeps the
  current cast in place. Reduced motion skips the approach.
- **Gifts.** The stage checks for an accepted, witnessed Give and confirms
  custody before starting the walk. The new owner already has the item in
  the save. For two live Theban rigs, keep its single visible prop at the
  giver's grip until both arms reach the same spot. The receiving hand
  carries it from there. Both palms stay at the handle from 950 to 1350 ms
  after arrival. The item switches grips halfway through that pause. Wait
  for the giver to withdraw before showing their next held item.
  `shore-rig.mjs` rotates the shoulder and elbow toward the hand target.
  This preserves the bone lengths, planted feet and the rest of the pose.
  Other stages keep their existing gestures.
- **Trades.** Check both items on the witnessed action. During the approach,
  project each prop from its new owner onto the outgoing hand of the other
  actor. The two pairs of hands meet at different heights. Each actor takes
  their new item in the right hand and brings it into the left before walking
  back. A same-turn craft can consume the offered ingredient immediately.
  Show it for the exchange only when the linked craft confirms its use.
- **Identity changes.** The save and action log can already name Tiresias
  while the two departing models still walk to the court. Keep their street
  positions for the approach. Allow the court a frame to replace the cast
  under the cut. Restore the hand after the old cards leave and show the
  new identity on the same mark.
