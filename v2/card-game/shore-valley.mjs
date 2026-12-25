import { inSteps } from "./shore-terrain.mjs";
import { effects } from "./shore-materials.mjs";
import { watershed } from "./landscape/watershed.mjs";
import { landmarks } from "./landscape/landmarks.mjs";
import { hamlets } from "./landscape/hamlets.mjs";
import { groves } from "./landscape/groves.mjs";
import { raiseOak } from "./landscape/great-oak.mjs";

export const buildValley = inSteps(function* (kit, state) {
  const land = watershed(state.seed);
  yield;
  for (const i of [-1, 0, 1]) {
    const x = i * 156;
    const panel = (top, bottom, v, w, shading) => {
      kit.quad(
        "ridge",
        [
          [x - 78, top, -62],
          [x + 78, top, -62],
          [x + 78, bottom, -62],
          [x - 78, bottom, -62],
        ],
        i ? [0.97, v, 0.03, w] : [0.03, v, 0.97, w],
        shading,
        effects.sky,
      );
    };
    panel(32, -0.01, 0.01, 0.54, 1);
    panel(165, 32, 0, 0.01, [0.38, 0.38, 1, 1]);
  }
  const pigment = groves(kit, land);
  yield;
  yield* raiseOak(kit, land, state);
  yield;
  yield* land.field.steps(kit, {
    material: "earth",
    uv: [0.359, 0.213, 0.391, 0.24],
    pigment,
    follow: true,
  });
  hamlets(kit, land, state);
  yield;
  landmarks(kit, land, state);
});
