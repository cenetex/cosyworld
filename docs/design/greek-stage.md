# Greek Drama in 3D

Greek Drama has 110 roles and 106 distinct appearances on the [traveller rig](procedural-travellers.md). Theseus appears in three stories. Andromache and Clytemnestra each appear twice. Each person keeps the same appearance across those stories. Each role keeps its own identity, place, history and relationships.

![Twelve portraits rendered with the game’s painted shader](assets/travellers/greek-cast.jpg)

## Try the cast

Run `npm run play:cards` and open [Greek Drama](http://127.0.0.1:4177/card-game/black-pond/travellers.html?cast=greek). Choose a role or step through the cast. **Wardrobe** lists the [pieces and their rarity](procedural-travellers.md#wardrobe-rarity). **Portrait** moves in, **Group** stages four neighbours in cast order, and **Compare** shows the original and painted versions of the same movement. Drag to turn and tilt. **Direct** controls expression, moonlight and breeze.

The game uses **Painted + Ink** for ordinary visible poses. Turn **Settings → Play → 3D travel** off to keep the camera fixed on connected routes. This camera preference stays on the device and has no effect on turns or saves. Visit the Wine-Dark Harbor or the Theban City Gate in Greek Drama.

![Vale, Myrto and the Bard at the Wine-Dark Harbor in a local game](assets/travellers/greek-harbor.jpg)

## How the game draws a scene

1. The [existing stage](../../v2/card-game/stage-view.mjs) still chooses who appears, where each actor stands and whom they face. The [eligibility check](../../v2/card-game/greek-stage-policy.mjs) allows a normal visible portrait in a Greek location during listening, speaking or arrival. A revealed traveller can appear with the Greeks.
2. [The renderer](../../v2/card-game/greek-render.mjs) loads on demand. One WebGL 2 context renders up to four transparent figures. A small canvas inside each portrait keeps the stage's existing ordering, animation and accessible label. The illustration stays visible until a frame is ready. A failed download or lost context restores it. A change of scene cancels obsolete loads and releases the old models.
3. Painted light follows day and night. The speaker and foreground actor receive the detailed face correction, woven material and hem simulation. The stage limits updates to 24 frames per second and pauses while settings are open or the page is hidden. Reduced motion uses still poses. The [studio](../../v2/docs/painted-travellers.md) also offers optional WebGPU cloth.
4. The existing artwork handles sleep, held props, combat, shades, special poses, custom drawings and history. Blindness, covered cards and dark trails retain the game's existing visibility rules.

## Add an appearance

Keep the pack's actor ID stable. Choose a build, age, complexion, hair, clothing and accessories in [greek_looks.csv](../../v2/scripts/travellers/greek_looks.csv). Use [IDENTITIES](../../v2/scripts/travellers/greek_cast.py) for a verified recurring person. The generator selects facial features from stable IDs and the shared version 3 face library. The same sculpt follows blink, brow and mouth movement. Polyphemus retains a single animated central eye.

[Socrates](http://127.0.0.1:4177/card-game/black-pond/travellers.html?cast=greek#greek-academy-socrates) combines a receding hairline with a rounded beard, heavy eyebrows and a broad nose. The ten roles with the `tonsure` hairstyle expose the head mesh and grow curls around the sides and back. Their foreheads use skin lighting without the fringe shadow.

The four reusable cuts are a chiton, peplos, himation and chlamys. The compiler also fits sandals, satyr legs, veils, diadems, beards, wings and crests. A new cut belongs in the garment library. A new actor usually needs only a row. Props that determine a story pose should stay with the authored illustration until the 3D model has a matching socket and gesture.

From the repository root with NumPy installed, run the following commands. The optional export writes ordinary rigged GLBs with animations. The painted shader, view-dependent corrections and cloth solver run in CosyWorld.

```sh
python3 -B v2/scripts/travellers/greek_pack.py --export /tmp/greek-models
python3 -B -m unittest discover -s v2/scripts/travellers
node v2/scripts/build-card-assets.mjs --check
npx vitest run test/greek*.test.mjs test/black-pond*.test.mjs test/card-assets.test.mjs
node v2/scripts/smoke-traveller-studio.mjs
MOTION=1 node v2/scripts/smoke-greek-stage.mjs
WIDTH=390 node v2/scripts/smoke-greek-stage.mjs
```

The stage checks use local saves and stub narration. They reveal a covered card, walk from the gate to the courtyard, check a sleeping actor and blindness, interrupt the shared download, disable WebGL and verify that an old illustrated preference clears without changing the turn on reload. Screenshots and a JSON report go to `output/greek-stage-<width>`.

## Download and storage costs

The [compiler](../../v2/scripts/travellers/greek_pack.py) splits each GLB on buffer boundaries, shares repeated blocks and delta-encodes body triangle indices. It groups bytes by position within a word before compression. The full set occupies 41.6 MB in game assets versus 155.2 MB as standalone GLBs. The gallery loads a 39 KB manifest, a 466 KB shared file and about 387 KB per distinct model on average. The main stage also loads any visible Pond traveller from its existing GLB.

The [loader](../../v2/card-game/greek-models.mjs) checks declared lengths, reconstructs the original bytes and verifies SHA-256 when Web Crypto is available. The [round-trip tests](../../test/greek-models.test.mjs) check every published model and run its idle and walk poses. Ship the manifest, shared bank and model packets together.

For a larger population, keep named appearances in this pack. Generate incidental residents by stable pack ID, actor ID and recipe version with the shared compiler. Cache only active models, measure first paint and frame cost on a physical phone, then decide how many actors can use full detail. The existing [local resident studio](../../v2/scripts/travellers/studio.py) demonstrates on-demand generation. Public game routes serve static files.
