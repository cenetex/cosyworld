# A 3D cast for CosyWorld

**Keep the eight travellers art-directed. Give background residents a stable recipe and assemble only the people in view.** New characters should usually cost a row of data. New silhouettes, garments and movements should benefit every compatible actor.

![The eight travellers posed together in Blender](assets/travellers/ensemble.jpg)

[Compare all eight studio models](assets/travellers/cast.jpg) · [Compare the two versions of Vale](assets/travellers/vale.jpg) · [See four generated residents](assets/travellers/residents.jpg)

## What you can try today

Run `npm run play:cards` and open [the studio](http://127.0.0.1:4177/card-game/black-pond/travellers.html). The Black Pond demo also links to it. Pick a name, drag to turn, switch to Full figure or pause. With reduced motion enabled the studio starts paused. Use Group for a quartet, Walk to see them travel together and Direct to inspect the materials or perform a gesture. Sage has a Roll control. The studio reuses models that stay on screen and releases the rest.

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

The Lamp is a common **studio prop** for testing grip and lighting. Choosing a character has no effect on inventory or saves. Vale remains the player in the pond puzzle. Card stages start with the authored illustrations. The [Greek Drama pilot](greek-stage.md) adds an optional 3D cast in Greek locations.

## Building a traveller

The [master GLB](../../v2/card-game/assets/black-pond/vale.glb) carries the named panel ranges, camera framing, 21 core joints, facial shape keys, hand grip and clips. Keep its vertex order and local head basis stable when editing. A fresh export needs labels and anchor checks. The compiler reads this specific pattern and its tightly packed attributes.

[Recipes](../../v2/scripts/travellers/recipes.json) use the IDs in [shared-cast.json](../../v2/card-game/shared-cast.json). The five face values control width, length, jaw, smile width and eye tilt. The lid scale controls eye opening. Colours are six-digit RGB. The cut selects a compatible outfit and the details list adds reusable pieces.

1. [Sculpt the head](../../v2/scripts/travellers/portrait.py) and transform each expression through the same deformation. Adjust the normals so light follows the blink. Preserve the hand grip separately.
2. [Fit the outfit](../../v2/scripts/travellers/wardrobe.py). Remove covered panels and their hardware together. A pocket can hide a hand. A short jacket needs visible fingers. The apron blends between both thighs and the waist.
3. [Sweep the details](../../v2/scripts/travellers/geometry.py) around named joints. One set of mesh tools makes curls, rims, buckles, cords, cuffs and the woven braid.
4. [Bind moving details](../../v2/scripts/travellers/garments.py) to the core skeleton and extra joints. These eight use 21 to 27 joints per traveller. The shader accepts up to 48.
5. [Pack the GLB](../../v2/scripts/travellers/glb.py). Remap indices and sparse morphs after cuts, remove unused animation tracks and store the recipe and framing with the mesh.

## Shared rendering and motion

[Surface data](../../v2/scripts/travellers/surfaces.py) adds four signed bytes per body vertex. Positive W identifies hair. XYZ holds the rest direction along a lock, projected onto its surface. Negative W identifies textiles. Its magnitude controls the sheen. The first two components weight the left and right joints. A positive value marks an elbow and a negative value marks a knee. The third marks fabric that can move in a breeze. A zero tag keeps the original paint. This uses the existing opaque body pass.

[WebGL lighting](../../v2/card-game/black-pond/light.mjs) rotates the hair direction with the skin and shapes a broad highlight along it. Fabric uses a soft, tinted Charlie sheen. The lead also samples a small [procedural normal texture](../../v2/card-game/black-pond/weave.mjs) in rest coordinates. Bending a joint increases the local crease contrast. Toggle **Hair and fabric** to compare the light on the same pose.

[The animation library](../../v2/card-game/black-pond/motion.mjs) checks joint order, bind transforms, sample timing and face channels. It copies the standing tracks into one shared cache so that releasing a traveller also releases the original GLB buffer. It keeps each actor's pose, blinks and gestures separate. The rig records the standing stride, soles, stance windows and grip socket. Lamp release and pickup use clip cues. Sage's separate [rolling cycle](../../v2/scripts/travellers/locomotion.py) uses two-link arm IK and wheel radii. The handrims carry the palms during the push and release them for recovery. The 15-second loop covers ten pushes, five rear wheel turns and seventeen caster turns. The studio hides the Lamp during Roll. The exported animation stows its socket on the chair rail.

[Loose parts](../../v2/card-game/black-pond/secondary.mjs) use damped joints with length and swing limits and simple body capsules. A fitted correction folds Iris's apron at the knees. The braid follows the correction even when springs are disabled. The spring uses a semi-implicit update and preserves its integrated velocity when enforcing the tip constraints. The pose check samples the skirt against the trousers. It excludes the waistband, boot and sleeve contacts, transitions and GPU wind deformation. A GLB viewer can play the base clips. The additional fit, lighting and springs run in the pond renderer.

**Breeze** moves loose hems on the lead traveller. The [cloth solver](../../v2/card-game/black-pond/cloth.mjs) uses 32 points in four rings, including a fixed waist. It solves compliant distance constraints on outward displacements with three iterations per 1/60 second step. It caps catch-up at four steps and resets on jumps. This is a fitted surface approximation. It cannot resolve arbitrary contact between fabric layers. Ash's overalls and Sage's seated outfit have no free hem. Reduced motion starts paused and disables springs and wind.

**WebGPU cloth** is optional. The [compute implementation](../../v2/card-game/black-pond/cloth-compute.mjs) dispatches a single workgroup and reads the result asynchronously for the next WebGL frame. Each batch groups constraints that share no points. The solver can update them in parallel. Only one readback runs per device. A paused view keeps the last displayed offsets until playback resumes. The CPU version runs by default and covers adapter failures and device loss. Keep it as the default until a device profile shows a benefit from the GPU round trip. Both paths allow the lighting toggle to work independently.

## Cost and checks

The eight full models total 13,770,160 bytes. Each stays under 40,000 triangles with the Lamp. The seven standing actors share ten clips. Once one complete file has supplied the last 202,852 bytes, the [loader](../../v2/card-game/black-pond/traveller-assets.mjs) can request the unique prefix for each of the next six. This saves up to 1,217,112 bytes for one pass through the cast before compression. Node and Rust accept these range requests. A failed hash check retries the full file. Sage uses her own animation data.

A four-traveller Walk test over 60 frames after warmup reduced face and grip transfers from 29,252,160 to 312,624 bytes. The head follows the pose continuously while eye movements settle between glances. Released hands keep a steady grip weight. This test counts WebGL uploads. Measure frame times on a physical device before setting a performance budget.

Run from the repository root with Python 3, NumPy 2, Node and the project's installed dependencies. The smoke test also needs Playwright Chromium. It checks WebGL rendering, partial downloads, group controls, reduced motion and 30 CPU versus WebGPU steps of varying duration on a software adapter.

```sh
python3 -B v2/scripts/travellers/build.py --output output/travellers
python3 -B v2/scripts/travellers/residents.py shore guest-17 --output output/residents
python3 -B -m unittest discover -s v2/scripts/travellers -p 'test_*.py'
python3 -B v2/scripts/travellers/check_apron.py
npx vitest run test/black-pond*.test.mjs test/card-assets.test.mjs
node v2/scripts/smoke-traveller-studio.mjs
```

Omitting `--output` on the cast builder refreshes the labelled Vale master, seven visitors and the track manifest. The resident preview writes separately. Each appearance slot hashes version, pack and actor ID independently. Version 2 separates the portrait, hair variation, earrings, headpiece and eyewear. Use `--version 1` to reproduce the former slot selections with current geometry. Freeze a version's choice lists and recipe values when extending the library.

## Wardrobe rarity

Choose **Wardrobe** on a solo portrait in the [traveller studio](http://127.0.0.1:4177/card-game/black-pond/travellers.html#rue) or the [Greek gallery](http://127.0.0.1:4177/card-game/black-pond/travellers.html?cast=greek#greek-story-aeschylus-agamemnon-second). In the ink studio, open **Cast** and expand **3D wardrobe**. Rue wears the astrolabe circlet. Cassandra wears eclipse drops. Socrates keeps the plain mantle from his card.

![The eight travellers and four Greek portraits with their new finishes](assets/travellers/wardrobes.jpg)

The [catalogue](../../v2/scripts/travellers/finery.py) assigns a tier to each garment, hairstyle, hair finish, weave, jewel, palette and costume detail. A GLB carries the equipped list at `meshes[0].extras.pieces`. Use the pair `(slot, id)` as a stable reference. Each entry also includes the name and rarity. Facial features, skin, age, conditions and mobility aids stay outside this system. Tiers have no effect on game rules or saves.

[Version 4](../../v2/scripts/travellers/residents.py) retains each resident's version 3 face. Every wardrobe draw uses the pack, actor and slot as its seed. First filter for available fits, then [draw a tier](../../v2/scripts/travellers/rarity.py) by its weight. Split the tier equally among eligible pieces. Absent tiers drop out of the denominator. Adding a second piece in a tier keeps its total weight unchanged.

| Tier | Base weight | Shore palette draws in 10,000 |
| --- | ---: | ---: |
| Common | 60 | 5,969 |
| Uncommon | 25 | 2,577 |
| Rare | 10 | 991 |
| Epic | 4 | 376 |
| Legendary | 1 | 87 |

Palettes offer all five tiers. Embroidery has a separate 66% chance to appear. A compatible jewellery slot has a 48% chance. Glasses exclude additional jewellery with full ringlets or a braided uniform. Veils exclude earrings, and headwear cannot cover a receding crown with a circlet. Directed costumes can select a piece explicitly. Garment details such as a sash stay attached to the cut that supports them. The population contained 15 astrolabe circlets and 34 eclipse drops.

A local build of `shore` residents 0–9,999 produced 10,000 distinct recipes, 26,258–39,256 triangles and at most 27 joints per model. Counting only cut, hairstyle and variant, hair finish, weave, jewel, four clothing colours and details yielded 8,126 combinations, up from 5,982 in version 3. This measures styling choices. Two recipes can still look alike at card scale.

To extend the catalogue, add the tier and optional display name in `finery.py`, fit the geometry in [lock_finish.py](../../v2/scripts/travellers/lock_finish.py), [weaves.py](../../v2/scripts/travellers/weaves.py) or [regalia.py](../../v2/scripts/travellers/regalia.py), and check compatibility before sampling. Preserve existing versioned choices. Bake the four outputs together after a catalogue change. The 79 Void residents keep their assigned shore IDs and use the same version 4 recipes as the ink studio.

```sh
python3 -B v2/scripts/travellers/build.py
python3 -B v2/scripts/travellers/greek_pack.py
python3 -B v2/scripts/travellers/void_pack.py
python3 -B v2/scripts/travellers/ink_cast.py
python3 -B v2/scripts/travellers/ink_cast.py --check
```

## Moving from eight to thousands

At the current average, 1,000 standalone exports would cost about 1.74 GB before transfer compression. Most would repeat the skeleton, clips and common panels. **The next investment should be a shared parts library.** Keep full GLBs for the studio, handoff and regression tests. Ship reusable meshes once per family and cache assembled actors for active rooms.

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

Chair steering, additional rig families, runtime part assembly, automatic casting in saves and main-stage replacement remain future work. The current compiler and gallery let artists review a recipe before any of those changes.
