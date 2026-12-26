import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  heightField,
  noise,
  samples,
  scatter,
} from "../v2/card-game/landscape/relief.mjs";
import { pondBasin } from "../v2/card-game/landscape/pond.mjs";
import { coastline, jointAt, promontory } from "../v2/card-game/landscape/coast.mjs";
import { dryGround } from "../v2/card-game/landscape/countryside.mjs";
import { theban } from "../v2/card-game/shore-materials.mjs";
import {
  forestHeight,
  station,
  yard,
} from "../v2/card-game/landscape/surfaces.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { scenes } from "../v2/card-game/shore-scenes.mjs";
import { onStairs, stairRise } from "../v2/card-game/shore-cadmea.mjs";

const known = () => false;
const seeds = [0, 9, 23, 143, 0xffffffff];
const soil = { material: "earth", uv: [0.1, 0.2, 0.9, 0.8] };
function digest(batches) {
  const hash = createHash("sha256");
  for (const { material, vertices } of batches) {
    expect(vertices.length / 9).toBeLessThanOrEqual(200000);
    hash.update(material).update(vertices);
  }
  expect(batches.length).toBeLessThanOrEqual(16);
  return hash.digest("hex");
}

describe("Procedural landscape", () => {
  it("isolates layers, regions and opposite coordinates", () => {
    const pick = samples(0, "pond")("pines");
    const a = pick(-3, 1);
    for (let i = 0; i < 10; i++) pick(i, 5);
    expect(pick(-3, 1)).toBe(a);
    expect(pick(3, -1)).not.toBe(a);
    expect(samples(0, "pond")("reeds")(-3, 1)).not.toBe(a);
    expect(samples(0, "quay")("pines")(-3, 1)).not.toBe(a);
  });
  it("matches shared elevations, light and UVs when patches load in reverse order", () => {
    const rock = samples(7, "ridge")("rock");
    const patch = (left, right) =>
      heightField(
        { left, right, back: -1, front: 2, step: 0.1 },
        (x, z) => 1 + noise(rock, x * 4, z * 6),
      );
    const edge = (field) => {
      const rows = [];
      field.draw(
        {
          quad: (_, points, [a, b, c, d], light) => {
            points.forEach(([x, y, z], k) => {
              if (x === 3 * 0.1)
                rows.push([
                  z,
                  y,
                  light[k],
                  k === 0 || k === 3 ? a : c,
                  k < 2 ? b : d,
                ]);
            });
          },
        },
        soil,
      );
      return rows;
    };
    const east = patch(3, 6),
      west = patch(-2, 3);
    expect(edge(east)).toHaveLength(6);
    expect(edge(west)).toEqual(edge(east));
    for (const z of [-0.1, -0.052, 0, 0.012, 0.2]) {
      expect(west.surface(3 * 0.1, z).y).toBe(east.surface(3 * 0.1, z).y);
    }
    expect(east.surface(0, 0)).toBeNull();
    expect(edge(patch(3, 6))).toEqual(edge(patch(-2, 3)));
  });
  it("roots plants on the two drawn triangles and rejects submerged ground", () => {
    const bounds = { left: 0, right: 1, back: 0, front: 1, step: 1 };
    const field = heightField(bounds, (x, z) => x * z);
    expect(field.surface(0.6, 0.2).y).toBeCloseTo(0.2);
    expect(field.surface(0.3, 0.8).y).toBeCloseTo(0.3);
    const plants = [];
    for (const patch of [field, heightField(bounds, () => -1)])
      scatter(
        patch,
        () => 0.5,
        { ...bounds, spacing: 1 },
        (p) => plants.push(p),
      );
    expect(plants).toEqual([{ x: 0.5, y: 0.5, z: 0.5, slope: 1 }]);
    expect(() => heightField(bounds, () => NaN)).toThrow(/height/);
    expect(() => heightField({ ...bounds, step: 0 }, () => 0)).toThrow(
      /bounds/,
    );
  });
  it("reserves the rails, deck, stairs and the clear water around the mirror and boat", () => {
    for (const seed of seeds) {
      const { field } = pondBasin(seed);
      for (const x of [-7.2, -6.11, -4.71, -3.51])
        for (let z = -18.81; z < 0; z += 0.31)
          expect(field.surface(x, z).y).toBeLessThan(0.32);
      expect(field.surface(4.04, 0.18).y).toBeLessThan(0);
      const berth = pondBasin(seed, false, true).field;
      for (const z of [-19, -11, -5]) {
        expect(berth.surface(18, z).y).toBeLessThan(0);
        expect(berth.surface(0, z).y).toBe(field.surface(0, z).y);
      }
      const cape = promontory(seed).field;
      for (let x = 5; x <= 6.25; x += 0.25)
        for (let z = -4.5; z < 2; z += 0.5)
          expect(cape.surface(x, z).y).toBeLessThan(0);
    }
    expect(forestHeight(-8, -0.2)).toBe(yard.floor);
    expect(forestHeight(-6, -0.2)).toBe(station.step);
    expect(forestHeight(-8, -1)).toBe(station.floor);
  });
  it.each(["pond", "greek-harbor"])(
    "keeps the %s mesh stable across turns and varies it by seed",
    async (id) => {
      const region = scenes.get(id).region;
      const build = await region.load();
      const render = (seed, turn = 0) => {
        const world = Object.freeze({ run: Object.freeze({ seed }), turn });
        return digest(
          buildTerrain(
            build,
            region.describe({ id, world, night: false }, known),
          ),
        );
      };
      const hashes = seeds.map((seed) => render(seed));
      expect(new Set(hashes).size).toBe(seeds.length);
      expect(render(0, 18)).toBe(hashes[0]);
      expect(render(undefined)).toBe(render(143));
    },
  );
});

function groundAt(batches) {
  const cells = new Map();
  const key = (x, z) => Math.floor(x) + 1024 * Math.floor(z);
  for (const { vertices: v } of batches)
    for (let i = 0; i < v.length; i += 27) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2];
      const dx = v[i + 9] - x,
        dy = v[i + 10] - y,
        dz = v[i + 11] - z;
      const ex = v[i + 18] - x,
        ey = v[i + 19] - y,
        ez = v[i + 20] - z;
      const det = dx * ez - ex * dz;
      if (
        Math.abs(det) < 1e-7 ||
        Math.hypot(dy * ez - ey * dz, dx * ey - ex * dy) > Math.abs(det) * 0.6
      )
        continue;
      const face = { x, y, z, dx, dy, dz, ex, ey, ez, det };
      for (
        let a = Math.floor(Math.min(x, x + dx, x + ex) - 1e-6);
        a <= Math.max(x, x + dx, x + ex) + 1e-6;
        a++
      )
        for (
          let b = Math.floor(Math.min(z, z + dz, z + ez) - 1e-6);
          b <= Math.max(z, z + dz, z + ez) + 1e-6;
          b++
        ) {
          const k = key(a, b);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(face);
        }
    }
  return ({ x, y, z }) => {
    let highest = -Infinity;
    for (const f of cells.get(key(x, z)) ?? []) {
      const u = ((x - f.x) * f.ez - (z - f.z) * f.ex) / f.det;
      if (u < -1e-6 || u > 1.000001) continue;
      const v = ((z - f.z) * f.dx - (x - f.x) * f.dz) / f.det;
      if (v < -1e-6 || u + v > 1.000001) continue;
      const height = f.y + f.dy * u + f.ey * v;
      if (height <= y + 0.3) highest = Math.max(highest, height);
    }
    return highest;
  };
}

it.each(["pond", "greek-harbor", "wilderness-mossy-crossroads"])(
  "supports both directions and all three lanes on the rendered %s triangles",
  async (id) => {
    const region = scenes.get(id).region;
    const style = region.describe(
      { id, world: { run: { seed: 23 } }, night: false },
      known,
    );
    const height = groundAt(buildTerrain(await region.load(), style));
    for (const leg of region.paths.keys())
      for (const actor of ["vale", "keeper", "moth"])
        for (const close of [0, 1])
          for (let i = 0; i <= 64; i++) {
            const p = region.mark(actor, leg, i / 64, close);
            const stair =
              id === "pond" &&
              p.x >= station.stepLeft &&
              p.x <= station.stepRight &&
              [station.front, station.toe].some(
                (edge) => Math.abs(p.z - edge) < 0.081,
              );
            // Thebes' upper town climbs in steps: a foot on the walk's slope is within half a step of a tread.
            const steps = id === "greek-harbor" && onStairs(p.x);
            expect(
              Math.abs(height(p) - p.y),
              [actor, leg, i, close].join("/"),
            ).toBeLessThan(stair ? 0.074 : steps ? stairRise / 2 + 0.035 : 0.007);
          }
  },
);

describe("harbor paving", () => {
  const eye = [2, 10.5], rise = .62, focal = 720;

  it("keeps every paving joint at least a pixel wide from the quay camera", () => {
    for (let z = 5; z < 9; z += .3) {
      const near = eye[1] - z;
      const course = jointAt(0, z, eye, true);
      expect(course.width * rise * focal / near ** 2).toBeGreaterThanOrEqual(1);
      for (let x = -3; x <= 7; x++) {
        const side = jointAt(x, z, eye);
        expect(side.width * rise * focal / (near * Math.hypot(rise, x - eye[0]))).toBeGreaterThanOrEqual(1);
        expect(side.strength).toBeLessThanOrEqual(1);
      }
    }
    expect(jointAt(0, 5, eye, true).strength).toBeLessThan(jointAt(0, 9, eye, true).strength);
  });

  it("lays whole slabs and leaves the lamp pool to the lamp", () => {
    const quads = [];
    const kit = new Proxy({}, { get: (_, name) => name === "quad"
      ? (material, points, uv, light, effect, pigments) => quads.push({ material, points, pigments }) : () => {} });
    coastline(kit, { seed: 23, night: true });
    const paving = quads.filter(q => q.material === theban.paving && q.points.every(([, , z]) => z >= 4.2));
    expect(Math.max(...paving.flatMap(q => q.pigments.flat()))).toBeLessThan(1.05);
    const area = paving.filter(q => q.points[0][1] === .34)
      .reduce((sum, { points: [a, b, , d] }) => sum + (b[0] - a[0]) * (d[2] - a[2]), 0);
    expect(area).toBeCloseTo(32 * 10.25, 5);
  });
});

it("keeps dry ground out of the band the night sea stains red", () => {
  for (let h = -1; h < 1; h += .01) {
    const dry = dryGround(h, 2);
    expect(Math.abs(dry - .18)).toBeGreaterThan(.14);
    expect(dry - h).toBeGreaterThanOrEqual(0);
    expect(dry - h).toBeLessThan(.42);
    expect(dryGround(h, 1)).toBe(h);
  }
});

it("splits a crowded scene into batches the renderer accepts without losing a triangle", () => {
  const quads = 40000;
  const parts = buildTerrain(({ quad }) => {
    for (let i = 0; i < quads; i++) quad("#ffffff", [[i, 1, 0], [i + 1, 1, 0], [i + 1, 0, 0], [i, 0, 0]]);
  });
  expect(parts.length).toBeGreaterThan(1);
  for (const { vertices } of parts) {
    expect(vertices.length / 9).toBeLessThanOrEqual(200000);
    expect(vertices.length / 9 % 6).toBe(0);
  }
  expect(parts.reduce((sum, { vertices }) => sum + vertices.length, 0)).toBe(quads * 54);
});
