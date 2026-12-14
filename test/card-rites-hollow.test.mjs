import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { hollow } from "../v2/card-game/rites-hollow.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const sister = "greek-antigone", brother = "greek-polynices-shade";
function frame(step, t, grip = [0, .6, 0]) {
  const actors = {}, props = { box: [], rod: [], tri: [], quad: [], ball: [] };
  const mesh = Object.fromEntries(Object.keys(props).map(key => [key, (...args) => props[key].push(args)]));
  let lens;
  hollow({
    mesh, shadow() {},
    camera(eye, target, fov) { lens = { eye, target, fov }; },
    actor(id, pose) {
      actors[id] = pose;
      return grip;
    },
  }, step, t);
  return { actors, lens, ...props };
}

it("keeps each resting view deterministic and retires the body with the grave", () => {
  for (const state of ["body", "oil", "cloth", "buried"]) {
    const settled = frame(state, 1);
    expect(frame(state, 1)).toEqual(settled);
    expect(settled.actors[sister].joints.Hips[3]).toBeLessThan(-.35);
    expect(settled.lens.eye).not.toEqual(frame(state, .17).lens.eye);
    if (state === "buried") {
      expect(settled.actors[brother]).toBeUndefined();
      expect(settled.box).toHaveLength(0);
    } else expect(settled.actors[brother].clip).toBe("Repose");
  }
});

it("drops the cloth from both hands to the bier before the earth covers it", () => {
  const crest = t => Math.max(...frame("cloth", t).quad.flatMap(q => q.slice(0, 4).map(p => p[1])));
  expect(crest(.38)).toBeGreaterThan(.6);
  expect(crest(1)).toBeLessThan(.5);
  expect(frame("buried", .37).actors[brother]).toBeDefined();
  expect(frame("buried", 1).actors[sister].face.slice(-2)).toEqual([1, 1]);
});

it("animates the skinned arms and keeps the flask and shovel attached to the grip", async () => {
  const greek = greekModels(file => new Response(readFileSync(new URL("../v2/card-game/" + file, import.meta.url))));
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const gl = new Proxy({}, { get: () => () => ({}) });
  try {
    const actor = await shoreRig(gl, await greek(sister), null, 1.66);
    for (const step of ["body", "oil", "cloth", "buried"]) {
      const poses = [];
      for (const t of [0, .18, .39, .51, .86, 1]) {
        const { at, seconds, joints, reach, face } = frame(step, t).actors[sister];
        const hand = actor.pose(seconds, "Idle", null, 1, joints, reach, { portraitWeights: face });
        const grip = at.map((v, i) => v + hand[i+12]);
        expect(actor.skin.every(Number.isFinite)).toBe(true);
        poses.push(grip);
        if (t === .51 && (step === "oil" || step === "buried")) {
          const { rod } = frame(step, t, grip);
          expect(rod.some(([a, b]) => {
            const f = (grip[1] - a[1]) / (b[1] - a[1]);
            return f > 0 && f < 1 && a.every((v, i) => Math.abs(v + f * (b[i] - v) - grip[i]) < 1e-5);
          })).toBe(true);
        }
      }
      expect(Math.max(...poses.map(p => p[1])) - Math.min(...poses.map(p => p[1]))).toBeGreaterThan(.05);
    }
    actor.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
