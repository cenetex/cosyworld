# Black Pond character models

Load these files from `/card-game/assets/black-pond/cast/`. They use meters, +Y up and +Z forward. The scene origin is on the ground between the feet. Place the scene root at the character’s landscape position with scale 1. Each GLB contains its own PNG surface texture, vertex paint and PBR materials. A custom shader should multiply the base color texture by `COLOR_0` and the material base color factor.

| File | Approx. height at rest | Idle | Walk | Additional actions |
| --- | ---: | ---: | ---: | --- |
| `vale.glb` | 1.78 m | 8 s | 1.167 s | Douse, Light, Set Down, Pick Up, Ground Idle, Walk Empty, Douse Low, Light Low |
| `pip.glb` | 1.69 m with antennae | 3 s | 1 s | Offer |
| `keeper.glb` | 1.97 m with cap | 4 s | 1 s | Hush |
| `lamp.glb` | 0.273 m below its grip | | | Separate prop |

## Movement

All three rigs have separate `Idle` and `Walk` clips sampled at 24 fps. Loop either clip and move the scene root along the route. The walks run in place. When switching poses, blend over about 0.2 seconds. Pip opens his wings in `Offer`. Allow at least 0.8 m on either side for the tips.

Vale’s `Idle` and `Walk` use the carrying pose. Use `Ground Idle` and `Walk Empty` when his hands are free. His face and grip use morph targets with position and normal changes. Keep those channels active alongside skeletal animation.

## Lamp placement

Attach the root of `lamp.glb` to the named node `LampGrip` on the holder. The handle pivot sits at the origin. Each rig controls its own attachment orientation, so the renderer can use the same local transform on all three.

```js
const socket = actor.scene.getObjectByName("LampGrip");
socket.add(lamp.scene);
lamp.scene.position.set(0, 0, 0);
lamp.scene.quaternion.identity();
lamp.scene.scale.setScalar(1);
```

For a lamp on the ground, reparent it to the scene, put its pivot 0.273 m above the surface and keep its local up axis vertical. A point light can sit at (0, −0.191, 0) relative to the handle. The renderer owns the light and its on/off state.

Vale's `Set Down` and `Pick Up` clips have `extras.cue` in seconds. At that moment, transfer the Lamp between the hand and the ground while preserving its world transform. `LampPlacement` marks the base of the Lamp in those authored actions. Use `LampGrip` for the handle. The separate handoff model contains no Lamp geometry.

The playable demo and the game’s Painted + Ink stage share `assets/black-pond/vale.glb`. The demo uses its embedded Lamp. Shore reads the body mesh with its Ink attributes, uses `Pond Idle` as the idle clip and attaches the separate Lamp at the grip computed from `LampSocket`. Use the four files in `cast/` together in a general glTF renderer.
