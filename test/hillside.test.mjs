import { it, expect } from "vitest";
import { collisionProbe } from "./helpers/realm-collision.mjs";
import { rainCourt } from "../v2/card-game/landscape/rain-court.mjs";
import { stairway } from "../v2/card-game/landscape/stairway.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { flights, terrace } from "../v2/card-game/landscape/terraces.mjs";
import { hillside } from "../v2/card-game/landscape/hillside.mjs";

const view = (index, night = false, x = 0, y = 0, z = 0) => {
  const batches = buildTerrain(hillside, { index, night, x, y, z });
  expect(batches).toHaveLength(1);
  const [{ material, vertices }] = batches;
  expect(material).toBe("");
  expect(vertices.length / 9).toBeLessThan(70000);
  return vertices;
};

it.each([0, 1, 2])("keeps the skyline off the walkway on radio flight %i", (index) => {
  const names = [["staff-kitchen", "dispatch-window"], ["listening-room", "dispatch-window"], ["listening-room", "broadcast-booth"]];
  const link = terrace(...names[index].map(id => "ratiradio-" + id));
  const { ends } = flights(link, 0, 0, Math.abs(link.depth) / 2);
  const day = view(index);
  const night = view(index, true, 13, 4, -7);
  expect(day.length).toBe(night.length);
  let min = Infinity, max = -Infinity, highestUnderpass = -Infinity, far = Infinity;
  let delta = 0, lit = false;
  for (let i = 0; i < day.length; i += 9) {
    min = Math.min(min, day[i + 1]);
    max = Math.max(max, day[i + 1]);
    if (day[i + 2] > -3) {
      const stop = ends.findIndex(p => p[0] >= day[i]);
      const p = stop < 0 ? ends.at(-1) : ends[stop];
      const floor = stop > 0 ? Math.min(p[1], ends[stop - 1][1]) : p[1];
      highestUnderpass = Math.max(highestUnderpass, day[i + 1] - floor);
    }
    far = Math.min(far, day[i + 2]);
    lit ||= day[i + 5] < night[i + 5];
    delta = Math.max(
      delta,
      Math.abs(night[i] - day[i] - 13),
      Math.abs(night[i + 1] - day[i + 1] - 4),
      Math.abs(night[i + 2] - day[i + 2] + 7),
    );
  }
  expect(delta).toBeLessThan(0.00001);
  expect(highestUnderpass).toBeLessThanOrEqual(-.45);
  expect(highestUnderpass).toBeGreaterThan(-2.5);
  expect(far).toBeLessThan(-20);
  expect(min).toBeLessThan(-7);
  expect(max).toBeGreaterThan(4);
  expect(lit).toBe(true);
  expect(day.every(Number.isFinite)).toBe(true);
});

function covers(vertices, x, y, z) {
  for (let i = 0; i < vertices.length; i += 27) {
    const ax = vertices[i], ay = vertices[i + 1], az = vertices[i + 2];
    const bx = vertices[i + 9] - ax, by = vertices[i + 10] - ay;
    const cx = vertices[i + 18] - ax, cy = vertices[i + 19] - ay;
    const area = bx * cy - by * cx;
    if (Math.abs(area) < 1e-7) continue;
    const b = ((x - ax) * cy - (y - ay) * cx) / area;
    const c = ((y - ay) * bx - (x - ax) * by) / area;
    if (b < 0 || c < 0 || b + c > 1) continue;
    if (az * (1 - b - c) + vertices[i + 11] * b + vertices[i + 20] * c > z) return true;
  }
  return false;
}

it.each([0, 1, 2])("has continuous rock below radio flight %i down past the building bases", index => {
  const vertices = view(index);
  const extent = index === 1 ? 32 : 24;
  for (let i = -extent; i <= extent; i++) {
    for (const y of [-4.65, -7.9, -13.3]) {
      expect(covers(vertices, i * .25, y, -1)).toBe(true);
    }
  }
});

it("keeps the rain court open beside every deck of the folded radio wing", () => {
  const link = terrace("ratiradio-listening-room", "ratiradio-dispatch-window");
  const [x, y, z] = link.midpoint;
  Object.assign(link, flights(link, x, y + .65, z));
  const batches = buildTerrain(kit => {
    rainCourt(kit, [0, 0, 0], false);
    stairway(kit, link, false);
  });
  const hit = collisionProbe({ batches, rooms: [] });
  expect(link.decks.length).toBeGreaterThan(20);
  for (const { a, b } of link.decks) {
    const [u, h, d] = a.map((v, i) => (v + b[i]) / 2);
    expect(hit([u, h + .1, d], [u, h - .1, d])).toBeDefined();
    expect(hit([u, h + .1, d], [u, h + 1.86, d])).toBeUndefined();
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const dx = (b[2] - a[2]) * 1.6 / length, dz = (a[0] - b[0]) * 1.6 / length;
    for (const level of [h - .46, h - 2.5]) {
      expect(hit([u, level, d], [u + dx, level, d + dz])).toBeDefined();
    }
  }
  expect(hit([x, y, z], [x, y - .5, z])).toBeDefined();
});
