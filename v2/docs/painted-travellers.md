# Painted travellers

Open `/card-game/black-pond/travellers.html` to see the eight existing travellers. The studio starts with a painted portrait. Choose **Compare** to see the same performance under both treatments. Drag horizontally to turn or vertically to tilt. The arrow keys also work after focusing the canvas. Home resets the view. **Direct** controls expression, moonlight, motion and cloth. The Black Pond game scene keeps its previous lighting.

## Reviewing the playable cast

The seven visitors use authored face slots in `v2/scripts/travellers/recipes.json`. Vale supplies the pattern. The resident generator inherits only the original outfit fields so edits to the visitors’ new facial features leave guest identities intact. Rebuild the visitors with `python3 -B v2/scripts/travellers/build.py`, then refresh the ink catalogue with `python3 -B v2/scripts/travellers/ink_cast.py`. Changes to Greek headwear use `python3 -B v2/scripts/travellers/greek_pack.py`.

Check Ash’s smile under the moustache, Cass’s profile behind the lenses and Iris’s nose shadow in both directions. The two spare skin bytes in `portrait-ink.mjs` encode the rest heights of the nose tip and lower lip over a ten-centimetre range. On Shore the camera ray is measured at the animated head. Moving the camera updates the expression mesh and normals without changing the grip.

Run `CASES=framing node v2/scripts/smoke-greek-stage.mjs` to check both directions with and without the Lamp. The fixed view leaves space below the foot joint for toes and wheels and extra space to the left of a trailing hood. Positive pitch raises the chin. Sage looks up from the chair.

## Making a turn read

The portrait in the rest mesh already has pitch and yaw relative to the Head bone. The axes in `face-view.mjs` match `v2/scripts/travellers/geometry.py`. We transform the viewing direction through the stage turn, projection shear and posed head. This works during a blink or a head turn even when the camera holds still.

Every traveller keeps the first 4,491 vertices of the body for the portrait. This includes the chin, face paint and lids outside the sparse expression targets. The same continuous field moves the face, lash and lip vertices after expression blending. In portrait centimetres, positive local x in the reflected field points to the near cheek. The mouth moves toward that cheek as the nose hides the far side. The far eye recedes while the near aperture remains readable. The socket dips behind the cheekbone. The fitted jaw width controls the taper under the chin. Skin, lips and lids use two deformed tangents to correct the surface normal. The eye paint keeps its animated normals because the pigment follows local ink coordinates. Each pupil contracts around its first vertex after the gaze and blink poses, exposing a wider ring of iris colour. At the back the correction fades away. A change to the source topology needs new panel boundaries, axes and rig tests.

In the close view the frame compensates for the rest head's lean so the face stays centered as the stage turns. The greeting samples its arm and head accents at 12 Hz when holds are enabled. Walking, the camera, planted feet and Lamp contacts continue to use continuous time. Compare mode uses one clock and advances cloth and springs once. The second pass has zero elapsed time.

## Painting the material

`paint.mjs` assigns portrait panel IDs only on the skinned body. A shared noise tile supplies a broad wash and finer strokes with mip filtering. The strokes use rest coordinates recorded before animation. The shader samples these coordinates before material branches so a smile or a changing silhouette keeps stable texture derivatives.

The skin picks up warm light on the cheekbones and a cool reflection along the jaw. The lower iris reflects the eye colour while the upper pupil reflects the sky. Two broken bands follow the groom across the crown and temples.

The cloth shader uses the same two brush samples as the hair. Fabric with a fibre weight below −0.95 gets a stitched border. The two mark coordinates below the face carry the pattern phase and distance from the shoulder or hem. The screen footprint fades the diamond stitches as the camera moves away. To check the border at game scale, compare Vale, Mara and Rue in the wide shot. Turn them both ways to check that the thread stays attached to the fabric.

## Generating a cast locally

Run `python3 v2/scripts/travellers/studio.py` with NumPy installed and open the printed loopback URL. Choose **Residents** for eight examples of the tiered wardrobe. In **Direct**, enter an ID from 0 to 9999 and choose **Open eight from this ID**. Each strip wraps at 9999. The server generates requested GLBs and caches eight. The public game server has no generation endpoint.

To save one model, run `python3 v2/scripts/travellers/residents.py shore guest-655 --version 4 --output /tmp/travellers`. The studio and CLI use version 4. The Python function keeps its version 2 default for existing callers. [Wardrobe rarity](../../docs/design/procedural-travellers.md#wardrobe-rarity) explains how to read each piece in the studio and in a GLB. Version 3 independently selects head family, jaw, eyes, spacing, brow, nose and mouth. Keep the identity, pack and generator version together. The WebGL paint and camera correction live in the renderer. Exported GLBs carry the base model and clips.

Run `python3 -B -m unittest discover -s v2/scripts/travellers`, `npx vitest run test/black-pond*.test.mjs test/card-assets.test.mjs` and `node v2/scripts/smoke-traveller-studio.mjs` for the integration checks. `audit_faces.py` compares neutral landmark projections in three views. Use it to find neighbours for visual review. It does not measure recognition by people.

## Ink, eyes and silhouette

The second pass uses local coordinates for each eye, lash, brow, mouth and lip region. `portrait-ink.mjs` fits those coordinates to the actor's rest shape. The first body primitive stores two coordinates and a region ID as three unsigned bytes per vertex. The left pupil has one extra triangle, so its end and the landmarks beyond it shift by three vertices. The panel tests check every triangle of every named head.

The near eye opens into a turn and tapers at the lash corners. Jaw taper follows face width. The animated mouth seam at vertices 2503–2505 determines how far to round a pointed smile. Hair gets a shared dark base, broken highlights over several locks and a hue adjustment for pale and copper hair. The brush follows the existing strand directions. Test the highlight response with `node v2/scripts/smoke-traveller-hair.mjs`.

For art review, compare both profiles under daylight and moonlight, then test a front-facing wink. In the local generator, look at a full smile on 8638 and 8599. Those two residents have strongly bowed lip shapes. Check 242 and 3001 for a more gradual curve.
