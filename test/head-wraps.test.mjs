import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { pressHair, tie, wearer, wraps } from "../v2/card-game/render/head-wraps.mjs";
import { panelEnds } from "../v2/card-game/render/portrait-ink.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const seen = vi.hoisted(() => ({ kits: [] }));
vi.mock("../v2/card-game/shore-wraps.mjs", async (original) => {
  const real = await original();
  return {
    wrapKit(gl, mesh, slot, update) {
      const sent = [];
      seen.kits.push({ mesh, slot, sent });
      return real.wrapKit(gl, mesh, slot, (where, offset, values) => {
        sent.push(values.slice());
        update(where, offset, values);
      });
    },
  };
});
afterEach(() => {
  seen.kits.length = 0;
  vi.unstubAllGlobals();
});

const read = (file) => readFileSync(new URL("../v2/card-game/" + file, import.meta.url));
const greek = greekModels((file) => new Response(read(file)));
const load = (id) => id.startsWith("greek-") ? greek(id) : new Uint8Array(read(`assets/black-pond/${id}.glb`)).buffer;
async function open(id) {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const rig = await shoreRig(new Proxy({}, { get: () => () => ({}) }), await load(id));
  return { rig, ...seen.kits.at(-1) };
}

const people = ["vale", "mara", "nell", "ash", "greek-tiresias", "greek-creon", "greek-spartan-guard"];
const axis = [-0.0791, 1.6398, 0.0023], up = [-0.09994666, 0.98970905, -0.10240441];
const forward = [0.51376706, 0.13947167, 0.84651702];
const along = (points, i, dir) => dir.reduce((sum, d, k) => sum + d * (points[3 * i + k] - axis[k]), 0);

it.each(people)("ties each band outside the face of %s", async (id) => {
  const { mesh, rig } = await open(id), head = wearer(mesh);
  for (const name of Object.keys(wraps)) {
    const piece = tie(head, name), face = mesh.positions.slice(0, 3 * panelEnds.lids);
    piece.fit(face);
    expect(piece.position.every(Number.isFinite)).toBe(true);
    expect(Math.max(...piece.indices)).toBeLessThan(piece.position.length / 3);
    const front = [];
    for (let i = 0; i < piece.band; i++) if (along(piece.position, i, forward) > 0.06) front.push(i);
    const heights = front.map((i) => along(piece.position, i, up));
    const inside = (i) => along(face, i, up) > Math.min(...heights) && along(face, i, up) < Math.max(...heights);
    if (name === "blindfold") for (const eye of [2850, 3450]) expect(inside(eye)).toBe(true);
    else expect(inside(2504)).toBe(true);
    piece.press(face);
    const reach = Math.max(...front.map((i) => along(piece.position, i, forward)));
    const covered = Array.from({ length: panelEnds.lids }, (_, i) => i).filter(inside);
    if (name === "mouth-wrap") for (const i of covered.filter((i) => i >= panelEnds.skin && i < panelEnds.lips))
      expect(along(face, i, forward)).toBeLessThan(reach);
    const again = face.slice();
    piece.press(again);
    expect(Math.max(...again.map((v, i) => Math.abs(v - face[i])))).toBeLessThan(1e-4);
  }
  rig.dispose();
});

it("presses hair only while a band is worn", async () => {
  const { mesh, rig } = await open("greek-tiresias"), head = wearer(mesh);
  const first = head.strands[0], rest = mesh.positions.slice(3 * first), hair = rest.slice();
  const pieces = Object.keys(wraps).map((name) => tie(head, name));
  expect(pressHair(head, pieces, hair, first)).toBe(true);
  expect(hair).not.toEqual(rest);
  expect(pressHair(head, pieces, hair, first)).toBe(false);
  expect(pressHair(head, [], hair, first)).toBe(true);
  expect(Math.max(...hair.map((v, i) => Math.abs(v - rest[i])))).toBeLessThan(1e-4);
  rig.dispose();
});

it("follows curses on a live rig and lets go when they lift", async () => {
  const { rig, sent } = await open("orin");
  const pose = (turn) => rig.pose(0, "Idle", null, 1, null, null, { turn, portraitWeights: null });
  pose(0.2);
  expect(rig.dress([])).toEqual([]);
  expect(sent).toHaveLength(0);
  const [band] = rig.dress(["blindfold", "walking-staff"]);
  expect(band.piece.name).toBe("blindfold");
  pose(0.2);
  expect(sent.length).toBeGreaterThan(0);
  const frontal = band.piece.position.slice();
  expect(rig.dress(["blindfold"])).toEqual([band]);
  pose(1.2);
  expect(band.piece.position).not.toEqual(frontal);
  const worn = sent.length;
  expect(rig.dress([])).toEqual([]);
  pose(1.2);
  expect(sent.length).toBe(worn + 1);
  rig.dispose();
});

it.each(["cast/pip", "cast/keeper"])("leaves %s bare", async (id) => {
  const { rig } = await open(id);
  expect(rig.dress(Object.keys(wraps))).toEqual([]);
  rig.dispose();
});
