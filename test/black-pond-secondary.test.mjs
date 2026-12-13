import { expect, it } from "vitest";
import { secondaryMotion } from "../v2/card-game/black-pond/secondary.mjs";

function rig(proxyX = 3) {
  const skin = new Float32Array(32);
  const spring = {
    joint: 1,
    parent: 0,
    start: [0, 0, 0],
    end: [0, -1, 0],
    swing: 0.19,
    radius: 0.04,
    collider: [0, [proxyX, -1.1, 0], [proxyX, -0.9, 0], 0.1],
  };
  const doc = { skins: [{ extras: { secondary: [spring] } }] };
  const move = secondaryMotion(doc, skin);
  function pose(x, dt, enabled = true, reset = false) {
    const translation = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
    skin.set(translation);
    skin.set(translation, 16);
    move(dt, enabled, reset);
    expect(skin.slice(0, 16)).toEqual(Float32Array.from(translation));
    return skin.slice(16);
  }
  pose(0, 0, true, true);
  return pose;
}

it("keeps the pivot, length and swing bound, including a paused redraw", () => {
  const pose = rig();
  const swing = pose(1, 1 / 60);
  expect(Array.from(swing.slice(12))).toEqual([1, 0, 0, 1]);
  expect(Math.hypot(...swing.slice(4, 7))).toBeCloseTo(1, 6);
  expect(swing[4]).toBeGreaterThan(0);
  expect(swing[5]).toBeGreaterThanOrEqual(Math.cos(0.19) - 1e-6);
  expect(pose(1, 0)).toEqual(swing);
  expect(pose(1, 0)).toEqual(swing);
});

it("projects the moving tip away from a body capsule", () => {
  const swing = rig(-0.08)(0, 1 / 120);
  expect(-swing[4]).toBeCloseTo(0.06, 3);
});

it("clears stale motion on swaps, seeks, disabled motion and long frames", () => {
  const rest = rig()(1, 0, true, true);
  for (const args of [[1 / 60, true, true], [1 / 60, false], [0.2], [-1]]) {
    const pose = rig();
    expect(pose(1, 1 / 60)).not.toEqual(rest);
    expect(pose(1, ...args)).toEqual(rest);
    expect(pose(1, 1 / 60)).toEqual(rest);
  }
});
