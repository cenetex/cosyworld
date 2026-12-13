# Black Pond in ink

Start the card server from the repository root with `node v2/card-game/serve.mjs`. Open [Black Pond](http://127.0.0.1:4177/card-game/black-pond/ink/index.html). This standalone study uses the demo's room rules. It never reads or writes a player's save.

Select **Set down** or click the Lamp. The camera cuts from the bank to the grip and then to Vale's eyes. Drag the timeline to see the handle emerge from behind the fingers. Lock a camera to watch one drawing throughout the movement. The pencil button redraws the same pose on paper. Music is optional.

Leave the lit Lamp on the bank, enter the mirror and come back. Try the crossing while holding the light. In the attic, douse it to reopen the mirror. If the Lamp stays in the attic, **Start over** restores the opening. With reduced motion, actions jump to their final state. The play button and timeline still permit deliberate inspection.

## Cast

Select Vale's name or open [Mara in the cast panel](http://127.0.0.1:4177/card-game/black-pond/ink/index.html?actor=mara&shot=face&studio=1). Drag the 3D face horizontally to turn and vertically to tilt. The Turn slider also works with a keyboard. Smile adjusts the mouth and eyelids. Talk animates the mouth without audio. Switch the camera or cross the mirror to take the current actor with you. Changing actors keeps the current pose and Lamp state.

- `?actor=ada&shot=wide` shows Sage's seated movement. Use `?actor=greek-antigone&shot=face` for a veiled portrait or `?resident=242&shot=hand` for a seeded resident's grip. Append `&studio=1` for the controls. The plain URL opens the traced Vale rig. Use `?classic=1` for the original drawings.
- **Trace 3D** renders the posed geometry with the shared WebGL 2 paint shaders. **rig.mjs** loads the traveller GLBs and Greek stage meshes. It uses the painted face correction, iris and lip regions, swept hair highlights, secondary motion and cloth. It anchors the close cameras to the Head and LampSocket bones. The standing clip reaches its grip cue at 42 percent. **seated.mjs** solves the upper body, elbow and wrist for Sage, whose rig has idle and roll clips.
- **tracing.mjs** compares the visible depth, opacity and luminance on both sides of each sample. A second shader follows the tangent in both directions, weighting short runs and stopping at abrupt turns or silhouette changes. Ink weight adjusts the marks on desktop. The pencil treatment adds paper and hatching. These strokes are rasterized each frame. **Paint 3D** bypasses the line pass. **Drawn** switches to the independent Canvas drawings. The drawing also covers missing models and browsers without WebGL 2.
- **cast.mjs** reads seven traveller recipes and an ink interpretation of Vale. The Greek snapshot has 110 roles and 106 shared models. A packed table stores the existing generator's choices for `shore` IDs `guest-0` through `guest-9999` with version 3. The card server serves 3D for all eight travellers and 110 Greek roles. Residents use the drawings there. For the full 3D resident generator, run `python3 -B v2/scripts/travellers/studio.py` and open its printed Ink URL. This loopback preview generates a requested guest model and caches the last eight.
- **model.mjs** places the rear hair, neck and garments, skull, locks and accessories in drawing order. **face.mjs** varies the silhouette and foreshortens the features with the turn. **hair.mjs** uses the same head transform and **costume.mjs** solves a moving sleeve around the shared grip. The Hand camera uses the actor's palette and either a tailored cuff or a Greek wrist band.

The Greek generator and stage manifest come from #4538. Use Python 3.10 or newer with NumPy. Omit `--check` to refresh the JSON.

```sh
python3 -B v2/scripts/travellers/ink_cast.py --check
```

## Drawing and motion

- **brush.mjs** takes samples of x, y and full width. Each tapered line is one filled ribbon. Pressure stays attached to the original curve as the foreground covers part of it. Pencil mode draws the boundaries of painted regions and uses opaque paper at silhouettes.
- **painting.mjs** samples brightness in the existing Pond and Attic artwork. Brush paths grow in both directions perpendicular to the brightness gradient. They end at sharp turns and material changes. The painted pass retains the original image under the marks. The pencil pass retains a faint wash. Both are cached per room. Animated reeds, light, dust and water are drawn separately.
- **pose.mjs** supplies a reversible timeline shared by the three views. The Lamp stops descending before the hold changes at 42 percent. **figure.mjs** keeps Vale's feet planted and solves the sleeve from the moving shoulder to the wrist. **hand.mjs** bends the fingers in front of the wire and puts the thumb behind it. **lamp.mjs** draws the same prop at both scales, from the handle at zero to the base at 330 local units.
- **portrait.mjs** draws the reaction with eye, mouth, hair and light controls. **shore.mjs** composes those drawings and projects the interaction targets. The mirror shows a clipped view of the other room. The transition uses a cut under a flash of light.
- The rooms use the original paintings. The character and Lamp share one rig and a depth buffer in both 3D treatments. The separate drawing mode uses authored vector paths.

## Checks

Run from the repository root with the project dependencies installed.

```sh
python3 -B -m unittest discover -s v2/scripts/travellers
npx vitest run test/black-pond-*.test.mjs test/card-assets.test.mjs test/greek-models.test.mjs test/greek-stage.test.mjs
npm run v2:card:assets:check
node v2/scripts/smoke-black-pond-ink.mjs
```

The browser check uses Playwright Chromium and WebKit. Pass an optional standalone HTML file path to test an offline build.
