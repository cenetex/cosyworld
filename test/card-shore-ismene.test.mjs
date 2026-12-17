import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { greekCast, greekModels } from "../v2/card-game/greek-models.mjs";
import cast from "../v2/card-game/shared-cast.json" with { type: "json" };
import { actorHeight } from "../v2/card-game/shore-route.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { shoreStrokes } from "../v2/card-game/shore-actor-render.mjs";

function checkInk(id) {
  return (material, vao, mesh) => {
    const paths = shoreStrokes(id, material, mesh);
    if (material !== 0) return expect(paths).toHaveLength(0);
    expect(paths.length, id).toBeGreaterThan(20);
    const count = mesh.positions.length / 3;
    expect(paths.every(({ points }) => points.length >= 2 &&
      points.every(i => Number.isInteger(i) && i >= 0 && i < count)), id).toBe(true);
  };
}

it("grounds every packed Greek resident on two feet with a walk cycle", async () => {
  const load = greekModels((path) =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))),
  );
  const gl = new Proxy({}, { get: () => () => {} });
  for (const id of Object.keys(greekCast)) {
    const rig = await shoreRig(gl, await load(id), checkInk(id), actorHeight(id));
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

it("puts Vale's and the guard's grips at the same point without moving their feet", async () => {
  const load = greekModels(path =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))));
  const gl = new Proxy({}, { get: () => () => {} });
  const vale = new Uint8Array(readFileSync(
    new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url)));
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  try {
    for (const [bytes, height, side] of [
      [vale.buffer, undefined, -1], [await load("greek-guard"), 1.84, 1],
    ]) {
      const rig = await shoreRig(gl, bytes, checkInk(side < 0 ? "vale" : "greek-guard"), height);
      const angle = -side * 1.32 - .38, c = Math.cos(angle), s = Math.sin(angle);
      const target = [-side*.47*c - .045*s, 1.21, .045*c - side*.47*s];
      const pose = weight => rig.pose(.5, "Idle", null, 1, null, { target, weight });
      const rest = pose(0).slice(12,15);
      const soles = rig.soles.map(foot => [...foot()]);
      for (const weight of [.25, .5, 1, .5, 0]) {
        const grip = pose(weight);
        for (let i = 0; i < 3; i++)
          expect(grip[12+i]).toBeCloseTo(rest[i] + weight * (target[i] - rest[i]), 4);
        expect(rig.soles.map(foot => [...foot()])).toEqual(soles);
      }
      const turn = -side*1.45 - .30;
      const arm = (x,y,z) => ({
        target: [x*Math.cos(turn) - z*Math.sin(turn), y, z*Math.cos(turn) + x*Math.sin(turn)],
        weight: 1,
      });
      const send = arm(-side*.476, side < 0 ? 1.12 : 1.415, side*.11);
      const receive = arm(-side*.284, side < 0 ? 1.415 : 1.12, -side*.11);
      for (const inRight of [false, true]) {
        const grip = rig.pose(.5, "Idle", null, 1, null, { ...send, receive, inRight });
        const hand = inRight ? receive : send;
        for (let i = 0; i < 3; i++) expect(grip[12+i]).toBeCloseTo(hand.target[i], 4);
        expect(rig.soles.map(foot => [...foot()])).toEqual(soles);
      }
      rig.dispose();
    }
  } finally {
    vi.unstubAllGlobals();
  }
});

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
  rig.draw("part", "offset");
  expect(gl.drawElements).toHaveBeenCalledTimes(3);
  expect(gl.uniform1i.mock.calls.filter(([loc]) => loc === "offset").map(([, v]) => v)).toEqual([0, 4491, 0, 0]);
  rig.dispose();
});

it("refits only the painted face when the camera crosses a stationary actor", async () => {
  const load = greekModels(path =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))));
  let bound;
  const uploads = [];
  const gl = new Proxy({
    createBuffer: () => ({}),
    bindBuffer: (_, buffer) => { bound = buffer; },
    bufferData: (_, values) => {
      if (values instanceof Float32Array && values.length >= 4491 * 3)
        uploads.push({ buffer: bound, points: values.slice() });
    },
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const model = await shoreRig(gl, await load("greek-ismene"), null, 1.7);
  const face = (x) => {
    uploads.length = 0;
    const hand = model.pose(.45, "Idle", null, 1, null, null, { turn: .51, ray: [x, -.54, .36] });
    return { hand, writes: uploads.slice() };
  };
  const first = face(.25);
  const original = [...new Map(first.writes.filter(w => w.points.length === 4491 * 3).map(w => [w.buffer, w])).values()];
  expect(original).toHaveLength(2);
  expect(face(.25).writes).toHaveLength(0);
  const profile = face(-.25);
  expect(profile.hand).toEqual(first.hand);
  expect(profile.writes).toHaveLength(2);
  const restored = face(.25);
  for (const [i, { points }] of profile.writes.entries()) {
    expect(points.length).toBeGreaterThanOrEqual(4491 * 3);
    expect(points.every(Number.isFinite)).toBe(true);
    expect(restored.writes[i].points.every((v, k) => v === original[i].points[k])).toBe(true);
    expect(points.slice(0, 4491 * 3).some((v, k) => Math.abs(v - restored.writes[i].points[k]) > .001)).toBe(true);
    expect(points.slice(4491 * 3).every((v, k) => v === restored.writes[i].points[4491 * 3 + k])).toBe(true);
  }
  model.dispose();
});

it("grounds Sage on the rear wheels and keeps the Lamp on the rail through propulsion", async () => {
  const gl = new Proxy({}, { get: () => () => {} });
  const bytes = readFileSync(new URL("../v2/card-game/assets/black-pond/ada.glb", import.meta.url));
  const rig = await shoreRig(gl, new Uint8Array(bytes).buffer);
  const cycle = rig.clips.get("Roll").duration;
  rig.pose(0, "Ground Idle");
  const idle = rig.skin.slice();
  for (const name of ["Walk", "Walk Empty"]) {
    const grip = rig.pose(cycle / 20, name, { name: "Idle", time: 0 }, 1);
    expect(rig.soles.map(f => f())).toEqual([[.3, 0, 0], [-.3, 0, 0]]);
    expect(rig.skin.every(Number.isFinite)).toBe(true);
    expect(rig.skin).not.toEqual(idle);
    expect(grip[12]).toBeCloseTo(.22, 3);
    expect(grip[13]).toBeCloseTo(.407 + .273, 3);
    expect(grip[14]).toBeCloseTo(.27, 3);
  }
  rig.dispose();
});

it("loads each shared player's own face, grip, motion and ground contacts", async () => {
  const gl = new Proxy({}, { get: () => () => {} });
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  try {
    for (const { id } of cast.avatars) {
      const file = new URL(`../v2/card-game/assets/black-pond/${id}.glb`, import.meta.url);
      const bytes = new Uint8Array(readFileSync(file));
      const rig = await shoreRig(gl, bytes.buffer, checkInk(id));
      expect(rig.soles, id).toHaveLength(2);
      expect(rig.stride, id).toBeGreaterThan(0);
      for (const clip of ["Ground Idle", "Walk", "Walk Empty", "Douse", "Light"]) {
        const grip = rig.pose(.25, clip);
        expect(grip.every(Number.isFinite), id).toBe(true);
        expect(rig.skin.every(Number.isFinite), id).toBe(true);
        expect(rig.soles.every(f => f().every(Number.isFinite)), id).toBe(true);
      }
      rig.dispose();
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
