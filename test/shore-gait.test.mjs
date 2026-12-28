import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { gaitOf, gaitPose, idleTime, strideReach, strideStretch } from "../v2/card-game/shore-gait.mjs";
import { jointPoints, overlap, silhouette } from "./helpers/figure-outline.mjs";

const walkers = ["vale", "ash", "mara", "nell", "orin", "rue", "tavi"], cycle = 28 / 24;
const ceiling = .85, spare = .01;
const alike = {
  "vale mara": .904, "vale orin": .894, "vale rue": .948,
  "mara orin": .886, "mara rue": .91, "orin rue": .875,
};
const models = {};

beforeAll(async () => {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  for (const id of [...walkers, "ada"]) {
    const bytes = Uint8Array.from(readFileSync(new URL(`../v2/card-game/assets/black-pond/${id}.glb`, import.meta.url))).buffer;
    const file = bytes.slice(0);
    models[id] = { file, rig: await shoreRig(new Proxy({}, { get: () => () => ({}) }), bytes) };
  }
}, 60000);
afterAll(() => vi.unstubAllGlobals());

function strideOf(id, name = "Walk Empty") {
  const { rig, file } = models[id], at = jointPoints(file, rig.skin), rows = [];
  for (let i = 0; i < 28; i++) {
    const time = i / 24;
    rig.pose(time, name, null, 1, null, null, null, null, null, gaitPose(gaitOf(id), { walk: 1, time, left: +(name === "Walk Empty") }));
    const angle = (a, b) => { const p = at(a), q = at(b); return Math.atan2(q[2] - p[2], p[1] - q[1]) * 180 / Math.PI; };
    rows.push({ left: angle("UpperArm.L", "Forearm.L"), right: angle("UpperArm.R", "Forearm.R"), leg: angle("Thigh.L", "Shin.L"), lean: -angle("Chest", "Hips") });
  }
  const wave = key => {
    const mean = rows.reduce((sum, row) => sum + row[key], 0) / 28;
    const part = f => rows.reduce((sum, row, i) => sum + (row[key] - mean) * f(2 * Math.PI * i / 28), 0) / 14;
    return { mean, cos: part(Math.cos), size: Math.hypot(part(Math.cos), part(Math.sin)) };
  };
  return Object.fromEntries(["left", "right", "leg", "lean"].map(key => [key, wave(key)]));
}

describe("each traveller's own way of moving", () => {
  it.each(walkers)("swings %s's arms against the legs and against each other", id => {
    const { left, right, leg } = strideOf(id);
    expect(leg.cos).toBeGreaterThan(0);
    expect(left.cos).toBeLessThan(-5);
    expect(right.cos).toBeGreaterThan(5);
    expect(Math.abs(left.size - right.size)).toBeLessThan(6);
  });

  it("leaves an arm that carries the Lamp to its own clip", () => {
    const { rig, file } = models.nell, at = jointPoints(file, rig.skin);
    const pose = gaitPose(gaitOf("nell"), { walk: 1, time: .3, left: 0, right: 0 });
    expect(pose["UpperArm.L"][0]).toBeCloseTo(0);
    expect(pose["UpperArm.R"][0]).toBeCloseTo(0);
    rig.pose(.3, "Walk", null, 1, null, null, null, null, null, pose);
    expect(at("Hand.L").every(Number.isFinite)).toBe(true);
  });

  it("gives no two walkers the same gait", () => {
    const seen = walkers.map(id => { const { left, lean } = strideOf(id); return [left.size, lean.mean, 60 * strideReach(id)]; });
    for (const [i, a] of seen.entries()) for (const b of seen.slice(i + 1))
      expect(Math.hypot(...a.map((v, k) => v - b[k]))).toBeGreaterThan(3);
    expect(strideOf("nell").lean.mean).toBeGreaterThan(strideOf("rue").lean.mean + 6);
    expect(strideOf("tavi").left.size).toBeGreaterThan(2 * strideOf("nell").left.size);
  });

  it("matches the drawn step to the ground each cycle covers", () => {
    for (const id of [...walkers, "greek-creon", "moth"])
      expect(1 + .26 * strideStretch(id)).toBeCloseTo(1.26 * strideReach(id));
    expect(strideStretch("greek-creon")).toBeCloseTo(1);
  });

  it("keeps the feet, the wheels and other casts as they were", () => {
    for (const id of walkers) expect(Object.keys(gaitPose(gaitOf(id), { walk: 1, time: .2 })).join()).not.toMatch(/Hips|Thigh|Shin|Foot|Root/);
    expect(gaitPose(gaitOf("greek-creon"), {})).toBeNull();
    expect(gaitPose(gaitOf("vale"), { poise: 0, walk: 1 })).toBeNull();
    expect(Object.values(gaitPose(gaitOf("ada"), { walk: 1, time: .2 })).flat().every(v => Math.abs(v) < 1e-9)).toBe(true);
  });

  it("starts idles apart, and holds one frame for reduced motion", () => {
    const starts = [...walkers, "ada"].map(id => idleTime(gaitOf(id), "Ground Idle", 0, false));
    expect(new Set(starts).size).toBe(starts.length);
    expect(idleTime(gaitOf("tavi"), "Pond Idle", 0, true)).toBe(0);
    expect(idleTime(gaitOf("tavi"), "Walk", .4, false)).toBe(.4);
    expect(cycle).toBeCloseTo(models.vale.rig.clips.get("Walk Empty").duration);
  });
});

describe("the cast in black", () => {
  const outline = (id, turn) => {
    const { rig, file } = models[id], gait = gaitOf(id);
    rig.pose(0, id === "ada" ? "Pond Idle" : "Ground Idle", null, 1, null, null, null, null, null, gaitPose(gait, {}));
    return silhouette(file, rig.skin, turn);
  };

  it("lets no two travellers share an outline, and known likenesses only shrink", () => {
    const ids = [...walkers, "ada"], drawn = Object.fromEntries(ids.map(id => [id, [0, Math.PI / 4, Math.PI / 2].map(turn => outline(id, turn))]));
    const found = {}, wrong = [];
    for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) {
      const pair = `${a} ${b}`, most = Math.max(...drawn[a].map((mask, k) => overlap(mask, drawn[b][k])));
      if (most > ceiling) found[pair] = +most.toFixed(3);
      if (most > (alike[pair] ?? ceiling) + (alike[pair] ? spare : 0)) wrong.push(`${pair} overlap ${most.toFixed(3)}`);
      if (alike[pair] && most < alike[pair] - 2 * spare) wrong.push(`${pair} now overlap ${most.toFixed(3)}: lower the recorded ${alike[pair]}`);
    }
    expect(wrong, JSON.stringify(found)).toEqual([]);
  });
});
