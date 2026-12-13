import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { greekCast, greekModels } from "../v2/card-game/greek-models.mjs";
import { actorHeight } from "../v2/card-game/shore-route.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

it("grounds every packed Greek resident on two feet with a walk cycle", async () => {
  const load = greekModels((path) =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))),
  );
  const gl = new Proxy({}, { get: () => () => {} });
  for (const id of Object.keys(greekCast)) {
    const rig = await shoreRig(gl, await load(id), null, actorHeight(id));
    expect(rig.soles, id).toHaveLength(2);
    for (const name of ["Walk", "Walk Empty"]) {
      const cycle = rig.clips.get(name).duration;
      rig.pose(cycle / 4, name);
      const [left, right] = rig.soles;
      expect(right()[1] - left()[1], id).toBeGreaterThan(.03);
      rig.pose(3 * cycle / 4, name);
      expect(left()[1] - right()[1], id).toBeGreaterThan(.03);
      expect(rig.skin.every(Number.isFinite), id).toBe(true);
    }
    rig.dispose();
  }
}, 15000);

it("grounds Ismene's packed walk and keeps the shared Lamp at her hand", async () => {
  const load = greekModels((path) =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))),
  );
  const gl = new Proxy({}, { get: (target, key) => (target[key] ??= vi.fn()) });
  const rig = await shoreRig(gl, await load("greek-ismene"), null, 1.7);
  expect(rig.soles).toHaveLength(2);
  const [left, right] = rig.soles;
  const grip = rig.pose(0, "Idle");
  expect(grip[13]).toBeGreaterThan(1);
  expect(Math.hypot(...grip.slice(0, 3))).toBeCloseTo(1);
  for (const walk of ["Walk", "Walk Empty"]) {
    const cycle = rig.clips.get(walk).duration;
    expect(cycle).toBeCloseTo(28 / 24);
    rig.pose(cycle / 4, walk);
    expect(left()[1]).toBeCloseTo(0);
    expect(right()[1]).toBeGreaterThan(0.05);
    rig.pose(3 * cycle / 4, walk);
    expect(left()[1]).toBeGreaterThan(0.05);
    expect(right()[1]).toBeCloseTo(0);
    expect(rig.skin.every(Number.isFinite)).toBe(true);
  }
  rig.draw("part");
  expect(gl.drawElements).toHaveBeenCalledTimes(2);
  rig.dispose();
});
