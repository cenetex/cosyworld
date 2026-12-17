import { point, seatedReach } from "../v2/card-game/render/seated.mjs";
import { readFileSync } from "node:fs";
import { greekCast, greekModels } from "../v2/card-game/greek-models.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { portraitPaths } from "../v2/card-game/render/portrait-paths.mjs";
import {
  lampPaths,
  gripPaths,
} from "../v2/card-game/render/lamp-paths.mjs";
import { fiberPaths } from "../v2/card-game/render/fiber-paths.mjs";
import { packContacts } from "../v2/card-game/realms/pond-paint.mjs";
import { figureFootprint, sculpture } from "../v2/card-game/render/stage-figures.mjs";
import { ribbons } from "../v2/card-game/render/surface-ink.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { it, expect, afterEach, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

it("keeps immutable stroke IDs and valid body and prop anchors on the published rigs", async () => {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const read = (file) =>
    readFileSync(new URL("../v2/card-game/" + file, import.meta.url));
  const load = greekModels(async (file) => new Response(read(file)));
  const gl = new Proxy({}, { get: () => () => ({}) });
  const actors = [
    ...humanAvatarIds.map((id) => ({ id })),
    ...Object.keys(greekCast).map((id) => ({ id, greek: true })),
  ];
  for (const actor of actors) {
    const buffer = actor.greek
      ? await load(actor.id)
      : new Uint8Array(read("assets/black-pond/" + actor.id + ".glb")).buffer;
    const paths = [];
    const model = await shoreRig(gl, buffer, (material, vao, mesh) => {
      if (material !== 0) return;
      const marks = [
        ...portraitPaths(mesh),
        ...gripPaths(mesh),
        ...fiberPaths(mesh, { ...mesh.appearance, id: actor.id }),
      ];
      const n = mesh.positions.length / 3;
      expect(
        marks.every(
          ({ points, pressure }) =>
            points.length >= 2 &&
            points.every((i) => Number.isInteger(i) && i >= 0 && i < n) &&
            (!pressure || pressure.length === points.length),
        ),
        actor.id,
      ).toBe(true);
      paths.push(...marks);
    });
    const ids = paths.map((p) => p.id);
    expect(new Set(ids).size, actor.id).toBe(ids.length);
    expect(new Set(paths.map((p) => p.kind))).toEqual(
      new Set(["face", "hand", "hair", "cloth"]),
    );
    expect(ids).toContain("grip-index");
    const { data, order, bodyLength } = ribbons(paths);
    expect(bodyLength).toBe(order.length);
    expect(order[bodyLength - 1]).toBe(0xffffffff);
    expect(data.every(Number.isFinite)).toBe(true);
    if (actor.id === "mara" || actor.id === "greek-academy-socrates") {
      model.pose(0.2, "Idle", null, 1, null, null, {
        turn: 0.6,
        portraitWeights: [0, 0, 0, 1, 0, 0, 0, 1, 1],
      });
      expect(paths.map((p) => p.id)).toEqual(ids);
      const pairs = Array.from(order).filter((i) => i !== 0xffffffff);
      expect(pairs.every((i, j) => i === j)).toBe(true);
      expect(pairs.length * 11).toBe(data.length);
    }
    model.dispose();
  }
  const lampPathsList = [];
  const lamp = await shoreRig(
    gl,
    new Uint8Array(read("assets/black-pond/cast/lamp.glb")).buffer,
    (_m, _v, mesh) => lampPathsList.push(...lampPaths(mesh)),
  );
  expect(new Set(lampPathsList.map((p) => p.kind))).toEqual(new Set(["lamp"]));
  expect(lampPathsList.map((p) => p.id)).toContain("lamp-handle");
  lamp.dispose();
});

it("keeps the chair fixed while the wrist carries the lamp and leaves it grounded on release", () => {
  const rest = new Float32Array(25 * 16);
  for (let j = 0; j < 25; j++)
    rest.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.4, 0, 1], j * 16);
  const lamp = [0.416, 0.582, 0.332],
    wrist = [0.365, 1.23, 0.243];
  const start = point(rest, 10, wrist);
  const smooth = (t) => {
    const u = Math.max(0, Math.min(1, t));
    return u * u * (3 - 2 * u);
  };
  for (let i = 0; i <= 100; i++) {
    const skin = rest.slice();
    const u = i / 100;
    const lower = smooth(u / 0.42);
    const release = smooth((u - 0.42) / 0.26);
    const at = seatedReach(skin, lamp, lower, release);
    if (release > 0) expect(at).toEqual([0.598, 0, 0.332]);
    else
      point(skin, 10, wrist).forEach((value, k) =>
        expect(value - at[k]).toBeCloseTo(start[k] - lamp[k], 4),
      );
    expect(skin.every(Number.isFinite)).toBe(true);
    expect(skin.slice(15 * 16)).toEqual(rest.slice(15 * 16));
  }
});

it("projects contact shade from the supporting vertices at either camera width", () => {
  const footprint = figureFootprint(new Float32Array([
    -.3, .01, -.2, 0, 0, 0, 6,
    .3, .02, .2, 0, 0, 0, 6,
    1.2, 1.1, .4, 0, 0, 0, 6,
  ]));
  const camera = [0, 1, 4, 0, 2, .4, .5];
  const wide = footprint(camera, 1440 / 900);
  const narrow = footprint(camera, 390 / 844);
  expect(wide[0]).toBeCloseTo(.5);
  expect(wide[1]).toBeCloseTo(.1);
  expect(wide[2] * 1440 / 900).toBeCloseTo(.21);
  expect(narrow[2] * 390 / 844).toBeCloseTo(.21);
  expect(narrow[3]).toBeCloseTo(wide[3]);
  for (const id of ["listener", "badger", "oak", "ratiradio-raven"]) {
    const support = figureFootprint(sculpture(id, false).vertices)(camera, 2 / 3);
    expect(support.every(Number.isFinite), id).toBe(true);
    expect(support[2]).toBeGreaterThan(support[3]);
    expect(support[3]).toBeGreaterThan(0);
  }
});

it("skips empty cast slots and bounds the six shader contacts", () => {
  const source = new Float32Array(36);
  source.set([1, 2, 3, .5], 4);
  source.set([4, 5, 6, .25], 20);
  const target = new Float32Array(24);
  expect(packContacts(source, target)).toBe(2);
  expect(Array.from(target.slice(0, 8))).toEqual([1, 2, 3, .5, 4, 5, 6, .25]);
  expect(packContacts(source.fill(0), target)).toBe(0);
  expect(packContacts(source.fill(1), target)).toBe(6);
});
