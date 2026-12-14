# Building a landscape for a card world

A run of CosyWorld has one Black Pond. Walk to the station, walk back or
reload that save and the same trees stand on the same shoreline. Start
another seed and the channel, ridges, groves and lilies can change. Vale can
still reach the station. The same rule keeps the Theban harbor, uphill road
and court connected while the headland, planting and paving vary.

The three regions use **Painted + Ink** with **3D travel** on by default.
The game still owns pack exits, movement costs, story props and saves.
The generator reads the run seed. It writes no state to the save.

## From a route to a region

1. **Mark the fixed places.** Start with legal pack exits and sight lines.
   Place landings, stairs, buildings, lights and camera marks in metres.
   Y points up. The reflection plane is Y = 0. Keep each path endpoint on
   the same landing when it serves more than one path.
2. **Reserve usable land.** In [surfaces.mjs](../card-game/landscape/surfaces.mjs)
   the bank grade, stair width, two tread heights, deck and yard serve the
   mesh and the walkers. Feet ease across each vertical riser over 16 cm.
   The harbor road runs level to Z = −2, climbs 13.4 cm per metre, then
   levels at Z = −9.6. Split paving at both changes of grade. The 6 mm recess
   under the slabs fills their joints.
3. **Shape the remaining land.** [pond.mjs](../card-game/landscape/pond.mjs)
   combines the far bank with an eastern headland and lowers the saddle in
   the direction of the moon. The station rail bed limits the raised ground
   to 25 cm and eases back into the hillside. Keep that reserve even when
   the player has yet to see the station. [coast.mjs](../card-game/landscape/coast.mjs)
   shapes a limestone spur on the far side of the berth.
4. **Plant on the triangles.** A candidate has a ground height and slope.
   Leave steep faces bare. Use shallow banks for stones and reeds, groves
   for pines and dry headlands for cypress. The lilies sit just above the
   waterline along the near bank. The ship, mirror, platform and lamps
   still depend on the scene's resolved story state.
5. **Upload once per visible change.** Return the seed in the region's
   description. The stage caches the region and serialized description.
   Selection, travel progress and the turn counter stay out of it.
   A different material, discovery or ship state can require a fresh upload.
   The seed keeps geography stable when the stage rebuilds.

## A valley shared by two packs

[Valley layout](../card-game/landscape/valley.mjs) assigns a position to each
of 12 Deep Wilderness places and four Lonely Forest places. It reads the
exits and crossings of both packs to find the 20 physical trails. The view
can draw a path in either direction. The card rules authorize a direction
and determine when a journey can start. The normal paintings remain in
use during expeditions, rescues, hidden scenes and special art variants.

[Watershed](../card-game/landscape/watershed.mjs) blends six biome colours
by distance to the sites. Noise varies the edges and hillside profiles.
Snow Brook feeds Mirror Tarn and passes beneath Willowbrook Footbridge.
A western branch comes down from the falls. The brook can bend between
crossings. Near a bridge it stays within the span. Both channels carve
through the height field before the ground is drawn. The bridge decks
share the same grade as the trails. Higher ground leaves room for the
camera along its whole sweep.

[Groves](../card-game/landscape/groves.mjs) chooses trees, stones and
ground cover by biome, height, slope and distance to the trails. The
canopy shades the ground vertices. [Hamlets](../card-game/landscape/hamlets.mjs)
builds on level, dry sites with space between neighbours and a short
path to each door. Cosy Cottage stays in place. The nearby roofs and
the eastern settlement vary by seed. The extra buildings are scenery.
They add no destinations, inventories, inhabitants or new game actions.

[Landmarks](../card-game/landscape/landmarks.mjs) adds the visible sites’
lanterns, arch, rowboat and other markers. Discovery and time of day can
change the scene. The heights and positions remain stable across a rebuild.

## Reusing the generator

[relief.mjs](../card-game/landscape/relief.mjs) is independent of the camera
and renderer. A sample is keyed by the generation version, region, seed,
layer name and two integer coordinates. Use a separate layer per decision.
Dropping a candidate in one cell has no effect on another. Seed zero is
valid. Older games without a run seed use 143.

```js
const layer = samples(seed, "estuary");
const banks = layer("banks");
const field = heightField(
  { left: -12, right: 12, back: -16, front: 0, step: 0.5 },
  (x, z) => 0.12 * Math.abs(x) - 0.5 + 0.35 * noise(banks, x / 3, z / 3),
);
field.draw(kit, { material: "earth", uv: [0.2, 0.7, 0.4, 0.92] });
scatter(
  field, layer("willows"),
  { left: -6, right: 6, back: -8, front: 0, spacing: 1 },
  ({ x, y, z, slope }, roll) => {
    if (y < 0.2 && slope < 0.35 && roll > 0.65) willow(x, y, z);
  },
);
```

The example assumes an earth texture, a willow builder and a reserved
channel. Patch bounds are integer **cell coordinates**. Elevation receives
world coordinates in metres. The field evaluates one extra ring of heights
so shading matches at patch edges. Its surface query uses the same diagonal
as the two triangles emitted by the mesh kit. Outside the patch it returns
null. Fully submerged cells need no geometry above the water.

Keep adjacent patches on the same grid with the same elevation function,
material crop and light. Scatter bounds run from the first cell through the
cell before the upper bound. Assign each cell to exactly one patch. For
different resolutions or separate region origins, author a transition first.
The current runtime draws one bounded region at a time and uses a single
water level. It does not stream an unlimited world or simulate water flow.
A generator revision can change old scenery because saves only carry a seed.

## Travel meshes and lighting

Each material has one vertex buffer and one index buffer. The builders emit six
vertices per quad in the order 0, 1, 2, 0, 2, 3. The upload keeps four corners
and drops triangles with coincident points unless their UVs can separate them
in the wind. Keep the six-vertex format for the CPU surface queries and the
fixed Pond set.

The first corner assigns each quad to a five-metre cell. All four corners
extend its bounds, even on a wall that crosses several cells. The camera and
water reflection test those bounds separately. A little extra space covers
the movement of leaves and reeds. The renderer groups adjacent visible cells
and small gaps into runs to limit draw calls.

A depth pass draws the landscape from the sun once per terrain upload.
The light direction and projection in `shore.c` and `surface.frag` must agree.
Transparent cards, the distant skyline and swaying reeds stay out of that map.
Local lights occupy consecutive slots from the first light onward. The first
zero intensity ends the list. The clock at Empty Station uses the stage hour
without rebuilding the roof or tracks.

Seeded roofs and garden boxes give each village a distinct silhouette.
Window frames and leaded glass sit on the wall as shallow panels. The upper
city behind the Theban gate moves against the painted hills as the camera
moves. The stair, crossing and courtyard heights stay on their original grades.

## Check a region

Run `npm run play:shore` for the [pond](http://127.0.0.1:4186/shore.html)
and [harbor](http://127.0.0.1:4186/shore.html?region=thebes). Check the
station track behind the cast, the mirror's reflection, and the uphill road.
Watch the return trip on a narrow viewport. Confirm that hidden art stays
hidden and a painted fallback still works if WebGL fails.

```sh
npx vitest run test/card-shore*.test.mjs
npm run v2:card:shore:smoke
npm run v2:card:assets:check
```

The [landscape tests](../../test/card-shore-landscape.test.mjs) compare
generated vertex buffers across seeds, measure shared edges and check the
actual supporting triangles at 26,520 route samples. The
[valley tests](../../test/card-shore-valley.test.mjs) check stream continuity,
building footprints, daylight and night geometry, camera clearance and
phone framing. The triangle checks allow 7 mm of
clearance on paving and banks and half a riser at the station steps.
Keep each material below the renderer's 200,000 vertex limit and each region
within 16 batches. Register new modules in the public asset list and keep
region geometry behind the region's lazy loader.

## Design references

EA's [Create a World manual](https://www.thesims3.com/content/global/downloads/caw/help_en.pdf#page=7)
describes road grading and lot edges. Here those ideas informed the level
landings and grade changes. Ludeon's [world generation notes](https://ludeon.com/blog/2017/05/alpha-17-on-the-road-released/)
describe rivers and roads carrying through to local maps, while its
[terrain notes](https://ludeon.com/blog/2013/07/light-and-dark/) distinguish
terrain properties from the rendered mesh. CosyWorld starts with existing
story routes and applies those ideas to the scenery around them.
