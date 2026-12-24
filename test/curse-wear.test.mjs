import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { curseSet, curseWear, gauge, worldToHead } from "../v2/card-game/render/curse-wear.mjs";
import { tie, wearer, wraps } from "../v2/card-game/render/head-wraps.mjs";
import { actorFates, wornAccessories } from "../v2/card-game/shore-accessories.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const seen = vi.hoisted(() => ({ kits: [] }));
vi.mock("../v2/card-game/shore-wraps.mjs", async (original) => {
  const real = await original();
  return {
    wrapKit(gl, mesh, slot, update) {
      seen.kits.push({ mesh, slot });
      return real.wrapKit(gl, mesh, slot, update);
    },
  };
});
afterEach(() => {
  seen.kits.length = 0;
  vi.unstubAllGlobals();
});

const read = (file) => readFileSync(new URL("../v2/card-game/" + file, import.meta.url));
const greek = greekModels((file) => new Response(read(file)));
async function open(id) {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const bytes = id.startsWith("greek-") ? await greek(id) : new Uint8Array(read(`assets/black-pond/${id}.glb`)).buffer;
  const rig = await shoreRig(new Proxy({}, { get: () => () => ({}) }), bytes);
  return { rig, ...seen.kits.at(-1) };
}
const heads = ({ position }, count = position.length / 3) =>
  Array.from({ length: count }, (_, i) => worldToHead([0, 1, 2].map((k) => 100 * position[3 * i + k])));
const middle = (values) => values.sort((a, b) => a - b)[values.length >> 1];

it.each(["vale", "mara", "nell", "ash", "greek-tiresias", "greek-creon", "greek-spartan-guard"])("fits all curse wear to %s", async (id) => {
  const { mesh, rig } = await open(id), head = wearer(mesh), body = gauge(mesh);
  const pieces = curseSet(body, head, curseWear, Object.keys(wraps).map((name) => tie(head, name)));
  expect(pieces.map(({ name }) => name)).toEqual(curseWear);
  for (const piece of pieces) {
    expect(piece.position.every(Number.isFinite)).toBe(true);
    expect(piece.normal.every(Number.isFinite)).toBe(true);
    expect(Math.max(...piece.indices)).toBeLessThan(piece.position.length / 3);
    expect(piece.indices.length / 3).toBeLessThan(6000);
    for (const bone of piece.bones) expect(mesh.names).toContain(bone);
  }
  const [veil, cord, laurel, oar] = pieces;
  for (const [x, y, z] of [...heads(veil), ...heads(oar)])
    expect(z > 6 && Math.abs(x) < 4 && y > -7 && y < 4).toBe(false);
  expect(middle(heads(laurel).map(([, y]) => y))).toBeGreaterThan(middle(heads(cord).map(([, y]) => y)) + 0.8);
  expect(middle(Array.from(oar.position).filter((_, i) => i % 3 === 2))).toBeLessThan(-0.05);
  const left = curseSet(body, head, ["carried-oar"], [], false)[0], right = curseSet(body, head, ["carried-oar"], [], true)[0];
  const blade = ({ position }) => middle(Array.from({ length: position.length / 3 }, (_, i) => 3 * i).filter((i) => position[i + 1] > 1.7).map((i) => position[i]));
  expect(blade(right)).toBeGreaterThan(blade(left) + 0.1);
  rig.dispose();
});

it.each(["vale", "mara", "ash", "greek-creon"])("arches the veil over %s without a corner", async (id) => {
  const { mesh, rig } = await open(id);
  const [veil] = curseSet(gauge(mesh), wearer(mesh), ["mourning-veil"]), spots = heads(veil);
  const edge = veil.paths.find((path) => path.id.startsWith("veil-edge-")).points.map((i) => spots[i]);
  const bends = edge.slice(1, -1).flatMap((p, i) => {
    if (p[1] < 6) return [];
    const [a, b] = [[edge[i], p], [p, edge[i + 2]]].map(([from, to]) => to.map((v, k) => v - from[k]));
    return Math.acos(Math.min(1, a.reduce((sum, v, k) => sum + v * b[k], 0) / (Math.hypot(...a) * Math.hypot(...b))));
  });
  expect(bends.length).toBeGreaterThan(8);
  expect(Math.max(...bends)).toBeLessThan(0.4);
  rig.dispose();
});

it("puts curse wear on a live rig and lets go of the hair when the curse lifts", async () => {
  const { rig, slot } = await open("mara");
  const pose = () => rig.pose(0, "Idle", null, 1, null, null, { turn: 0.2, portraitWeights: null });
  pose();
  const free = slot.full.slice();
  expect(rig.dress(curseWear).map(({ piece }) => piece.name)).toEqual(curseWear);
  pose();
  expect(Math.max(...slot.full.map((v, i) => Math.abs(v - free[i])))).toBeGreaterThan(0.01);
  expect(rig.dress(["red-cord"]).map(({ piece }) => piece.name)).toEqual(["red-cord"]);
  pose();
  expect(rig.dress([])).toEqual([]);
  pose();
  expect(Math.max(...slot.full.map((v, i) => Math.abs(v - free[i])))).toBeLessThan(1e-4);
  rig.dispose();
});

it.each(["cast/pip", "cast/keeper"])("leaves %s bare", async (id) => {
  const { rig } = await open(id);
  expect(rig.dress(curseWear)).toEqual([]);
  rig.dispose();
});

it("follows each curse by name and never doubles a Fate's own emblem", () => {
  const wear = { exile: "carried-oar", mad: "red-cord", raving: "laurel-wreath", death: "mourning-veil", blind: "blindfold", mute: "mouth-wrap" };
  for (const [curse, piece] of Object.entries(wear)) {
    const world = { actors: { someone: { place: "somewhere", curses: { [curse]: {} } } }, items: {} };
    const fates = actorFates(world, "someone");
    expect(wornAccessories("someone", fates, "lamp")).toEqual([piece]);
    world.actors.someone.curses = {};
    expect(wornAccessories("someone", actorFates(world, "someone"), "lamp")).toEqual([]);
    if (curse !== "blind") expect(wornAccessories("fate-" + curse, fates, "lamp")).toEqual([]);
  }
  const all = Object.fromEntries(Object.keys(wear).map((curse) => [curse, true]));
  expect(new Set(wornAccessories("someone", all, "lamp"))).toEqual(new Set(Object.values(wear)));
  expect(wornAccessories("someone", { exile: true }, null)).not.toContain("walking-staff");
  expect(wornAccessories("someone", { blind: true }, null)).toContain("walking-staff");
});
