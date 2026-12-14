# Black Pond in ink

Start the card server from the repository root with `node v2/card-game/serve.mjs`. Open [Black Pond](http://127.0.0.1:4177/card-game/black-pond/ink/index.html). This standalone study uses the demo's room rules. It never reads or writes a player's save.

Select **Set down** or click the Lamp. The camera cuts from the bank to the grip and then to Vale's eyes. Drag the timeline to see the handle emerge from behind the fingers. Lock a camera to watch one drawing throughout the movement. The pencil button redraws the same pose on paper. Music is optional.

Leave the lit Lamp on the bank, enter the mirror and come back. Try the crossing while holding the light. In the attic, douse it to reopen the mirror. If the Lamp stays in the attic, **Start over** restores the opening. With reduced motion, actions jump to their final state. The play button and timeline still permit deliberate inspection.

## Across the Glass

Open [Across the Glass](http://127.0.0.1:4177/card-game/black-pond/ink/glass.html) on the same server. Press **Play story**. Vale holds a lamp at Black Pond while Mara searches the Academy steps. Choose **Hold it high** to see Mara’s reaction and try again. **Set it down** sends light across the pond. You can pause, mute the music, restart or replay. Dialogue is subtitled. The short has its own timeline and never opens a save.

The two rigs use separate depth buffers. Mara's animated portrait feeds the oval mirror and the reflection below it. The lamp touches the bank at the same grip cue as the ink study. The scene uses the drawing fallback when WebGL 2 is unavailable.

To make a single file with both rigs, three paintings and the music, choose a new output path and run `node v2/scripts/build-black-pond-glass.mjs Across-the-Glass.html`. Open the result directly in a browser. Run `node v2/scripts/smoke-black-pond-glass.mjs Across-the-Glass.html` to test it with all HTTP requests blocked.

For Pip's flight, use a checkout with the shore spirit renderer from #4564 and pass `--pip` after the output filename. The packer animates the wings and legs on its private copy of Pip’s idle clip. The installed model stays unchanged. The light follows the hand socket as Pip flies across the pond. Without the optional renderer, a spark crosses on its own.

## Socrates’ Porch

Choose **Socrates’ Porch** next to the cast button or [open the porch directly](http://127.0.0.1:4177/card-game/black-pond/ink/index.html?place=academy). **Listen** frames the speaker and animates his response silently. Douse the Lamp, then relight it and set it down for the approaching traveller. The light on the steps changes as the scene reaches its ending. **Replay** resets the porch. **Back** returns to the previous scene, actor, camera and timeline position.

The five shots are **Place**, **Wide**, **Mid**, **Face** and **Hand**. **Auto** cuts between them. The existing shortcuts 1 through 4 select Auto, Wide, Hand and Face. Keys 5 and 6 select Place and Mid. The URL accepts `shot=vista` and `shot=talk` for those two views.

## The rest of the map

Choose **Settings → Play → Stage → Painted + Ink**. A fixed camera frames each room. Arrival eases from a wider view into the cast mark. Reduced motion cuts directly to the mark. **3D travel** keeps the continuous walks on connected routes. Turn it off to see the fixed views along those routes too.

Each place uses a procedural set, depth contours and brush paths. The painted cards, custom drawings, earned scenes, special story art and covered objects retain their original artwork. **pond-stage.mjs** selects the set and its sky. **pond-world.mjs** mounts the same item meshes for the floor and hands. **test/atlas-ink.test.mjs** checks the live catalog against both builders.

The illustrated stage, fixed sets and travel use the same clock in **stage-light.mjs**. Edit its hourly keys to change daylight across all views. **stage-palette.mjs** converts that light to colors for the landscape, air, water and cast. Keep local materials in the set builders. The weather layer adds rain, mist and light pools over shaded geometry. The fixed sky supplies its own moon and stars.

Keep **stage-palette.mjs** independent of the world so standalone previews can share it. Sky darkness ranges from zero in daylight to one at midnight. The fourth components of the air and water vectors set fog density and wave speed during travel.

Windows, rain and lamps follow the outdoor sky even in a warm room. The walk to the cottage uses outdoor light up to the door. The reflected shore and the Theban night skyline already have their lighting painted in. Apply the time of day once, before fog, to the remaining surfaces.

Run `CASES=harbor node v2/scripts/smoke-greek-stage.mjs` to check the fixed camera at noon, dusk and midnight. Rebuild the travel shader with `node v2/scripts/build-card-shore.mjs` after changing its GLSL or the shared lamp color.

**stage-floor.mjs** casts the existing floor marks through the final fixed camera. It checks the nearby triangles for ground height and tests sightlines past leaves and railings. On the train, side props can rest on the benches. The objects keep those world coordinates during arrival. Their faces and tapered paths share the landscape depth buffer. **stage-shadows.mjs** caches a light-space depth map for the set and props. A lit floor lamp illuminates nearby surfaces.

The game keeps the original item cards and the existing limits of six floor items on desktop and three on narrow screens. Held items and continuous walks use the separate item previews. Hiding the fixed scene restores the illustrated fallback.

**pond-paint.mjs** uses the cast's mipmapped brush texture. The strokes follow the surface as the camera moves. Fixed sets use material 1 for boards, 8 for upright timber and 2 for foliage. Material 9 lets light through sails and awnings. Keep 3 for the switchable flame, 4 for steady light, 5 for reeds and 7 for floor props. `g.light(x, y, z, power)` adds warm light around a fixture. Each set can supply up to four fixtures in addition to the movable Lamp.

Continuous travel uses a separate material list in **v2/shore/surface.frag**. In the valley, 25 follows the bark and 26 paints the canopy. Rebuild the travel renderer with `npm run v2:card:shore:build` after editing GLSL.

Run `CASES=lamplight,gift,carry,river,school,temple,archive,radio,cottage,brook,clearing,station,attic MOTION=1 node v2/scripts/smoke-greek-stage.mjs` for the fixed views and moves. Replace `MOTION=1` with `WIDTH=390 HEIGHT=844` to check touch with reduced motion.

## Cast

Select Vale's name or open [Mara in the cast panel](http://127.0.0.1:4177/card-game/black-pond/ink/index.html?actor=mara&shot=face&studio=1). Drag the 3D face horizontally to turn and vertically to tilt. The Turn slider also works with a keyboard. Smile adjusts the mouth and eyelids. Talk animates the mouth without audio. Switch the camera or cross the mirror to take the current actor with you. Changing actors keeps the current pose and Lamp state.

- `?actor=ada&shot=wide` shows Sage's seated movement. Use `?actor=greek-antigone&shot=face` for a veiled portrait or `?resident=242&shot=hand` for a seeded resident's grip. Append `&studio=1` for the controls. The plain URL opens the traced Vale rig. Use `?classic=1` for the original drawings.

The game defaults to **Settings → Play → Stage → Painted + Ink**. On [connected routes](../../../shore/README.md), Shore draws the cast and landscape together. The Ink brush and pen follow each pose through walking, conversation, gifts and combat. Every location has a fixed camera for use off those routes. An arrival moves toward the actors’ mark while the last view fades. Reduced motion cuts straight to that mark. Turn off **3D travel** to keep the fixed stage even on the Theban coast. Choosing illustrated art pauses 3D travel. The game remembers both preferences. Covered actors, custom drawings and special story portraits keep their authored artwork.

### Cast and sleep poses

Run `node v2/scripts/build-cast-study.mjs /tmp/cosy-cast.html` from the repository root with an unused output path. Open that file in a WebGL 2 browser. Choose a character and drag to turn. It contains the new models, the eight travellers, both spirits and a sample of the Greek and Void cast. All meshes and shaders are embedded in the file.

- **stage-cast.mjs** loads the Fate, Solar, Ruby and visitor packs from a shared mesh library and one compressed packet per model. Each Solar character has a second model outside the temple. The game selects the model from the portrait chosen by the rules.
- **stage-figures.mjs** builds woodland animals, tree faces, archive residents and the two brass mechanisms. Shapes use metres with the feet at Y = 0 and the nose toward +Z. Each view specifies yaw in radians and projected width in metres. The painter belongs to the current WebGL device. Texture unit 7 stores posed vertices and unit 8 holds the shadow map.
- **shore-rest.mjs** bends the rig from its first idle frame. The hands and knees use different angles on each side. Long skirts wrap the seated knees in place of the normal walking deformation. Sage rests in her chair. The sleep pose breathes when motion is enabled. Repose holds still. Sculpted figures have separate awake and resting geometry and use the resting shape for both states.

Run `node_modules/.bin/vitest run test/stage-cast.test.mjs test/card-shore-rest.test.mjs` to check roster coverage, sleep routing and model data. Run `CASES=fates,school,temple,gift,clearing,oak,archive,radio,sleep node v2/scripts/smoke-greek-stage.mjs` for prepared local game scenes.

The game builds Greek scenery from the location, saved seed, light and berth or gate state. Void terraces also use the saved coordinate scenery. The same WebGL painter traces faces and strokes for both landscapes and renders the item models at their grips or floor positions. Covered objects, custom art and story paintings with an embedded character retain their existing presentation. These choices do not change discoveries or game rules.

Open [Pip](index.html?actor=moth&shot=face&studio=1), [Clockface](index.html?actor=keeper&shot=face&studio=1) or [a Void resident](index.html?actor=elysium-claude&shot=face&studio=1) in the studio. The Spirits collection uses the shore skeletons. Talk plays a gesture. The studio lamp is drawn at the hand joint and moves to the floor on cue. Spirit marks reference vertices in the shipped models. Recheck the paths if the mesh topology changes.

- **Trace 3D** renders the posed geometry with the shared WebGL 2 paint shaders. **rig.mjs** loads the traveller GLBs and Greek stage meshes. It uses the painted face correction, iris and lip regions, swept hair highlights, secondary motion and cloth. It anchors the close cameras to the Head and LampSocket bones. The standing clip reaches its grip cue at 42 percent. **seated.mjs** solves the upper body, elbow and wrist for Sage, whose rig has idle and roll clips.
- **Paths** isolates the attached marks on a paper silhouette. Try turning Mara, then scrub Hand across the release. The number shown in the panel counts the complete set bound to that actor and prop, including hidden marks. The same paths appear over the painted model in **Trace 3D**. Use `?actor=mara&shot=face&finish=paths&studio=1` to open the study.
- **portrait-paths.mjs**, **fiber-paths.mjs** and **lamp-paths.mjs** bind marks to ordered mesh vertices once per actor. The current exporter provides the facial landmarks, sparse grip order and Lamp mesh. Fiber tags and connected panels locate locks and cloth. The beard uses the current panel layout. Recheck these anchors when changing the exporter.
- **surface-ink.mjs** uses WebGL 2 transform feedback to capture clip positions from the same vertex shader as the paint. This includes morph targets, skinning, cloth and the Lamp socket. The shader expands paired vertices into tapered ribbons, rounds bends in hair and fabric, and clips fragments against model depth. Pigment grain uses the stroke identifier and position along the stroke.
- **tracing.mjs** compares the visible depth, opacity and luminance on both sides of each sample. A second shader follows the tangent in both directions, weighting short runs and stopping at abrupt turns or silhouette changes. Ink weight adjusts the marks on desktop. The pencil treatment adds paper and hatching. The camera recomputes these visible contours each frame. **Paint 3D** bypasses the line pass. **Drawn** switches to the independent Canvas drawings. The drawing also covers missing models and browsers without WebGL 2.
- **cast.mjs** reads seven traveller recipes and an ink interpretation of Vale. The Greek snapshot has 110 roles and 106 shared models. A packed table stores the existing generator's choices for `shore` IDs `guest-0` through `guest-9999` with version 4. Expand **3D wardrobe** to see each piece and its rarity. The 2D drawings use the same face, haircut, cut and colours. Fine locks, embroidery and jewellery belong to the 3D models. The wardrobe is hidden for Pip and the Keeper, who use their own rigs. The card server serves 3D for all eight travellers, 110 Greek roles, 79 Void residents and two spirits. The numbered Residents collection uses drawings on the card server. For the full 3D resident generator, run `python3 -B v2/scripts/travellers/studio.py` and open its printed Ink URL. This loopback preview generates a requested guest model and caches the last eight.
- **model.mjs** places the rear hair, neck and garments, skull, locks and accessories in drawing order. **face.mjs** varies the silhouette and foreshortens the features with the turn. **hair.mjs** uses the same head transform and **costume.mjs** solves a moving sleeve around the shared grip. The Hand camera uses the actor's palette and either a tailored cuff or a Greek wrist band.

The Greek generator and stage manifest come from #4538. Use Python 3.10 or newer with NumPy. Omit `--check` to refresh the JSON.

```sh
python3 -B v2/scripts/travellers/ink_cast.py --check
```

## Drawing and motion

- **brush.mjs** takes samples of x, y and full width. Each tapered line is one filled ribbon. Pressure stays attached to the original curve as the foreground covers part of it. Pencil mode draws the boundaries of painted regions and uses opaque paper at silhouettes.
- **painting.mjs** samples brightness in the Pond, Attic and Academy artwork. Brush paths grow in both directions perpendicular to the brightness gradient. They end at sharp turns and material changes. The painted pass retains the original image under the marks. The pencil pass retains a faint wash. Both are cached per room. Animated reeds, light, dust and water are drawn separately.
- **academy.mjs** frames the two Porch paintings and adds marble edges, olive leaves, dust and moving light. The rooms remain painted sets. Only the character and Lamp use 3D vertex capture.
- **pose.mjs** supplies a reversible timeline shared by the five views. The Lamp stops descending before the hold changes at 42 percent. **figure.mjs** keeps Vale's feet planted and solves the sleeve from the moving shoulder to the wrist. **hand.mjs** bends the fingers in front of the wire and puts the thumb behind it. **lamp.mjs** draws the same prop at both scales, from the handle at zero to the base at 330 local units.
- **portrait.mjs** draws the reaction with eye, mouth, hair and light controls. **shore.mjs** composes those drawings and projects the interaction targets. The mirror shows a clipped view of the other room. The transition uses a cut under a flash of light.
- The rooms use the original paintings. The character and Lamp share one rig and a depth buffer in all three 3D treatments. The separate drawing mode uses authored vector paths.

## Checks

Run from the repository root with the project dependencies installed.

```sh
python3 -B -m unittest discover -s v2/scripts/travellers
npx vitest run test/black-pond-*.test.mjs test/card-assets.test.mjs test/greek-models.test.mjs test/greek-stage.test.mjs
npm run v2:card:assets:check
node v2/scripts/smoke-black-pond-ink.mjs
node v2/scripts/smoke-black-pond-glass.mjs
```

The browser check uses Playwright Chromium and WebKit. Pass an optional standalone HTML file path to test an offline build.
