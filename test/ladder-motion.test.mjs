import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const pitch = .255;
afterEach(() => vi.unstubAllGlobals());

async function actor(id) {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const gl = new Proxy({}, { get: () => () => ({}) });
  const file = new URL("../v2/card-game/assets/black-pond/" + id + ".glb", import.meta.url);
  const bytes = readFileSync(file);
  return shoreRig(gl, Uint8Array.from(bytes).buffer);
}

it.each(["vale", "mara", "ash", "tavi", "rue", "nell", "orin"])(
  "plants %s on alternating rungs and retraces the same pose on descent", async id => {
    const rig = await actor(id);
    const sample = (steps, weight = 1) => {
      const climb = { weight, height: steps * pitch, pitch };
      rig.pose(0, "Ground Idle", null, 1, null, null, null, climb);
      expect(rig.skin.every(Number.isFinite)).toBe(true);
      return rig.soles.map(foot => [...foot()]);
    };
    rig.pose(0, "Ground Idle");
    const idle = rig.skin.slice();
    const ascent = [];
    for (let i = 0; i < 8; i++) {
      for (const part of [.25, .5, .75]) {
        const feet = sample(i + part);
        const planted = feet[(i + 1) % 2];
        const contact = planted[2] - .32 * planted[1];
        expect(contact).toBeGreaterThan(.12);
        expect(contact).toBeLessThan(.22);
        expect(planted[1] + part * pitch).toBeCloseTo(pitch, 2);
        if (part === .5) expect(planted[2] - feet[i % 2][2]).toBeGreaterThan(.05);
        ascent.push([i + part, rig.skin.slice()]);
      }
    }
    for (const [steps, expected] of ascent.reverse()) {
      sample(steps);
      expect(rig.skin).toEqual(expected);
    }
    sample(0, 0);
    expect(rig.skin).toEqual(idle);
    rig.dispose();
  },
);

it("braces Vale's right palm on the fifth, seventh and final rung", async () => {
  const rig = await actor("vale");
  for (const [step, rung] of [[.1, 5], [.3, 5], [1.9, 7], [2.2, 7], [3.7, 8], [4, 8]]) {
    const climb = { weight: 1, height: step * pitch, pitch };
    const palm = rig.pose(0, "Ground Idle", null, 1, null, { inRight: true }, null, climb);
    expect(palm[13] + climb.height).toBeCloseTo(rung * pitch, 2);
    expect(palm[14] + .32 * climb.height).toBeCloseTo(.22 + .32 * rung * pitch, 2);
  }
  rig.dispose();
});

it("keeps the lamp in Vale's left hand without displacing his feet", async () => {
  const rig = await actor("vale");
  const pose = carrying => {
    const climb = { weight: 1, height: 2.5 * pitch, pitch, carrying };
    return rig.pose(0, carrying ? "Idle" : "Ground Idle", null, 1, null, null, null, climb);
  };
  pose(false);
  const feet = rig.soles.map(foot => [...foot()]);
  const lamp = pose(true);
  expect(lamp[12]).toBeGreaterThan(.28);
  expect(lamp[13]).toBeGreaterThan(.95);
  expect(lamp[14]).toBeLessThan(.6);
  for (const [i, foot] of rig.soles.entries())
    foot().forEach((v, j) => expect(v).toBeCloseTo(feet[i][j], 4));
  rig.dispose();
});
