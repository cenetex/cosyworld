import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { pressHair, tie, wearer, wraps } from "../v2/card-game/render/head-wraps.mjs";
import { panels } from "../v2/card-game/render/fiber-paths.mjs";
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

const tails = ["orin", "nell", "mara", "greek-baker"];
it.each([...people, ...tails])("keeps ties, ornaments and hanging tails of %s in shape", async (id) => {
  const { mesh, rig } = await open(id), head = wearer(mesh);
  const parts = panels(mesh).filter(({ start }) => start >= panelEnds.lids);
  const moves = new Set(head.strands);
  const onHead = (i) => mesh.names[mesh.joints[4 * i]] === "Head";
  for (const { start, size, stride, rings } of parts) {
    const ids = Array.from({ length: size }, (_, k) => start + k);
    const beard = rings === 12 && stride === 6, hair = mesh.fibers[4 * start + 3] > 0 || beard;
    if (!hair || !ids.every(onHead)) expect(ids.some((i) => moves.has(i))).toBe(false);
  }
  const first = head.strands[0], rest = mesh.positions.slice(3 * first), hair = rest.slice();
  pressHair(head, Object.keys(wraps).map((name) => tie(head, name)), hair, first);
  const changed = Array.from({ length: hair.length / 3 }, (_, k) => k).filter((k) => [0, 1, 2].some((q) => hair[3 * k + q] !== rest[3 * k + q]));
  expect(changed.length).toBeGreaterThan(0);
  expect(changed.every((k) => moves.has(k + first))).toBe(true);
  rig.dispose();
});

it.each(["orin", "nell"])("leaves the gather of the tail of %s full", async (id) => {
  const { mesh, rig } = await open(id), head = wearer(mesh);
  const first = head.strands[0], hair = mesh.positions.slice(3 * first);
  pressHair(head, [tie(head, "mouth-wrap")], hair, first);
  const point = (i) => [0, 1, 2].map((q) => along(mesh.positions, i, [[0.8520, 0.0318, -0.5226], up, forward][q]) * 100);
  const near = [...head.strands].filter((i) => {
    const [x, y, z] = point(i);
    return head.anchors.some(([a, b, c]) => Math.hypot(x - a, y - b, z - c) < 1);
  });
  expect(near.length).toBeGreaterThan(0);
  for (const i of near) {
    const [a, b] = [mesh.positions.subarray(3 * i, 3 * i + 3), hair.subarray(3 * (i - first), 3 * (i - first) + 3)];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.02);
  }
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
