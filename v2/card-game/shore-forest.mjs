import { effects } from "./shore-materials.mjs";
import { inSteps } from "./shore-terrain.mjs";
import { buildBank, wall } from "./landscape/bank.mjs";
import { lampPost, platform } from "./landscape/station-platform.mjs";
import { courtyard } from "./landscape/station-yard.mjs";
import { lookingGlass } from "./realms/looking-glass.mjs";

function reflection({ quad }) {
  const lower = ([x, y, z]) => [4.26 + (x - 4.04) * 1.49, .02 + .402 * (y + .15), z];
  const edge = (i, r) => lower([4.04 + .873 * r * Math.sin(i * Math.PI / 48),
    1.97 + 1.82 * r * Math.cos(i * Math.PI / 48), .35]);
  for (let i = 0; i < 96; i++) {
    for (const [r, w, color] of [[1.015, .033, "#74dfef"], [1.1, .042, "#ffe197"], [1.24, .018, "#87bcb1"]]) {
      if (r > 1.2 && i % 12 < 3) continue;
      quad(color, [edge(i, r), edge(i + 1, r), edge(i + 1, r + w), edge(i, r + w)], undefined, 1, effects.reflection);
    }
  }
  for (const [a, b, c, color] of lookingGlass().triangles) {
    const p = lower(a);
    quad(color, [p, lower(b), lower(c), p], undefined, 1.36, effects.reflection);
  }
}

export const buildShore = inSteps(function* (kit, state) {
  buildBank(kit, state);
  yield;
  if (state.ship)
    wall(
      kit.quad,
      "ship",
      -0.55,
      3.81,
      1.4,
      0.014,
      3.24,
      [0.409, 0.0, 0.695, 0.386],
      1.27,
      effects.ship,
    );
  if (state.mirror) reflection(kit);
  if (state.station) platform(kit);
  yield;
  if (state.back) courtyard(kit, state.doors);
  yield;
  for (const light of state.lights.slice(0, 7)) lampPost(kit, light);
});
