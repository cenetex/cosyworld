# A 3D cast for CosyWorld

**Keep the eight travellers art-directed. Give background residents a stable recipe and assemble only the people in view.** New characters should usually cost a row of data. New silhouettes, garments and movements should benefit every compatible actor.

![The eight travellers posed together in Blender](assets/travellers/ensemble.jpg)

[Compare all eight studio models](assets/travellers/cast.jpg) · [Compare the two versions of Vale](assets/travellers/vale.jpg) · [See four generated residents](assets/travellers/residents.jpg)

## What you can try today

Run `npm run play:cards` and open [the studio](http://127.0.0.1:4177/card-game/black-pond/travellers.html). The Black Pond demo also links to it. Pick a name, drag to turn, switch to Portrait or pause. With reduced motion enabled the studio starts paused. Each selection fetches one GLB and releases the previous model's GPU resources.

| Actor ID | Traveller | Recognition cues |
| --- | --- | --- |
| vale | Vale | Amber eyes, swept fringe, freckles, teal drop earring and dark long coat |
| mara | Mara | High curls, gold hoops, rosette and tied crimson tails |
| ash | Ash | Broad frame, greying coils, beard and orange work clothes |
| nell | Iris | Straw brim, long silver braid and a flower pocket on her yellow apron |
| tavi | Tavi | Windswept hair, green hood, loose tails and short trousers |
| rue | Rue | Close curls and a blue conductor's coat with brass braid |
| orin | Cass | Tied copper hair, round spectacles, waistcoat and watch chain |
| ada | Sage | White bob, violet bow and a seated silhouette with a brass hand-powered chair |

The eight GLBs total 13,493,328 bytes. Each fits the existing three material groups and 40,000-triangle ceiling, including the Lamp. The seven standing models share ten animation clips. The studio exposes idle and walk. Sage has a seated idle and a fixed chair. Her upper body and face move while the seat and wheels stay grounded. She still needs a propulsion cycle and wheel rig for travel.

The Lamp is a common **studio prop** for testing grip and lighting. Choosing a character has no effect on inventory or saves. Vale remains the player in the pond puzzle. Existing card stages continue to use authored illustrations.

## How the prototype works

The [master GLB](../../v2/card-game/assets/black-pond/vale.glb) carries the named panel ranges, camera framing, 21-joint skin, facial shape keys, hand grip and clips. Keep its vertex order and local head basis stable when editing. A fresh export needs labels and anchor checks. The compiler reads this specific pattern and its tightly packed attributes.

[Recipes](../../v2/scripts/travellers/recipes.json) use the IDs in [shared-cast.json](../../v2/card-game/shared-cast.json). The five face values control width, length, jaw, smile width and eye tilt. The lid scale controls eye opening. Colours are six-digit RGB. The cut selects a compatible outfit and the details list adds reusable pieces.

1. [Sculpt the head](../../v2/scripts/travellers/portrait.py) and transform each expression through the same deformation. Adjust the normals so light follows the blink. Preserve the hand grip separately.
2. [Fit the outfit](../../v2/scripts/travellers/wardrobe.py). Remove covered panels and their hardware together. A pocket can hide a hand. A short jacket needs visible fingers. The apron blends between both thighs and the waist.
3. [Sweep the details](../../v2/scripts/travellers/geometry.py) around named joints. One set of mesh tools makes curls, rims, buckles, cords, cuffs and the woven braid.
4. [Pack the GLB](../../v2/scripts/travellers/glb.py). Remap indices and sparse morphs after cuts, remove unused animation tracks and store the recipe and framing with the mesh.

Run from the repository root with Python 3 and NumPy 2. The reference build used Python 3.14 and NumPy 2.4.4. The browser needs only WebGL 2.

```sh
python3 -B v2/scripts/travellers/build.py --output output/travellers
python3 -B v2/scripts/travellers/residents.py shore guest-17 --output output/residents
python3 -B v2/scripts/travellers/test_build.py
npx vitest run test/black-pond-demo.test.mjs test/black-pond-travellers.test.mjs test/card-assets.test.mjs
```

Omitting `--output` on the cast builder regenerates the seven checked-in visitors. The resident preview always writes separately. It hashes version, pack, actor ID and slot separately. Reordering the input rows preserves the result. Keep the version's choice lists and source values frozen when adding options or ship a new version.

A local sweep of `shore` with IDs `guest-0` through `guest-9999` produced 10,000 distinct recipe records. Small parameter differences count here. Visual variety still depends on the part library. The test builds one sample for each pairing of four hair styles and five standing outfits. These samples cover the geometry budget. Artists should still review motion and likeness before promoting any combination.

## Moving from eight to thousands

At the current average, 1,000 standalone exports would cost about 1.69 GB before transfer compression. Most would repeat the skeleton, clips and common panels. **The next investment should be a shared parts library.** Keep full GLBs for the studio, handoff and regression tests. Ship reusable meshes once per family and cache assembled actors for active rooms.

The [world catalogue](../../v2/card-game/world/catalog.mjs) at `da7c1383d` contains 252 actor IDs. Twenty-eight have 59 conditional poses. Those counts include nonhumans, Fates and scenery. Use an explicit compatibility list for each rig.

| Layer | Owns | Proposed game connection |
| --- | --- | --- |
| Identity | Pack, actor ID, appearance version, rig family, fixed overrides | Sidecar keyed by stable IDs. Keep [pack validation](../../v2/card-game/pack-schema.mjs) and saves unchanged. Preserve named faces across roles and shared seats. |
| Body and parts | Proportions, hair, garments, face shapes, covered panels and sockets | Start with standing and seated families. Author shared binding and fit rules. Give creatures and unusual bodies their own rigs when justified. |
| Performance | Gaze, gesture, action, expression, locomotion and contact cues | Translate the decisions in [scene.mjs](../../v2/card-game/scene.mjs). Drive boot contacts from rig landmarks and turn wheels by travel distance divided by radius. Bind a held prop at its grip cue. |
| Temporary state | Held items, earned scarves, sleep, mood, shade, fate, tier and transformation | Use the existing [scarf resolver](../../v2/card-game/scarves.mjs), visible held item and resolved portrait. Avoid seeding identity from turn, clothing or mood. |
| Presentation | Visibility, staging, lighting, focus, picking and fallback | Add a renderer behind [stage-view.mjs](../../v2/card-game/stage-view.mjs). Respect blindness, covered cards, reduced motion, user drawings and existing accessible controls. |

### First integration to ship

1. **Pilot one room behind an opt-in setting.** Resolve `visibleStageCast`, `sceneStaging` and the selected cutout first. Never render a hidden figure. Use the existing illustration when a state, custom drawing or requested pose has no matching mesh. Test the same save with 3D on and off.
2. **Split common data from instance data.** Export immutable rig, clip and part bundles, each with a content hash. Validate socket, joint and coverage compatibility at build time. Save the resolved appearance version alongside the content catalogue. Bake named overrides for recurring characters. Preview a crowd before accepting a new palette.
3. **Assemble only visible actors.** Load a shared family once. Cache immutable assembled geometry by family version, recipe, visible equipment and detail level. Give each actor its own bone and expression state. Keep faces at portrait detail for the speaker, reduce geometry for other figures and retain illustrated cards for small views. Evict unused geometry as rooms change.
4. **Check story states and performance.** Cover lamp transfers, scarf ownership, sleep, blindness, shade, movement, seating, history and two clients looking at the same actor. Require identical rules and save output. Measure first frame, peak memory and repeated room changes on a physical phone. Use 30 fps for four visible actors as a proposed pilot target. Fall back immediately if the context fails or an asset is missing.

Wheels, additional rig families, runtime part assembly, automatic casting in saves and main-stage replacement remain future work. The current compiler and gallery let artists review a recipe before any of those changes.
