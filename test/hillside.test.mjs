import { it, expect } from "vitest";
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
  let min = Infinity, max = -Infinity, near = -Infinity, far = Infinity;
  let delta = 0, lit = false;
  for (let i = 0; i < day.length; i += 9) {
    min = Math.min(min, day[i + 1]);
    max = Math.max(max, day[i + 1]);
    if (day[i + 2] > -3) {
      const stop = ends.findIndex(p => p[0] >= day[i]);
      const p = stop < 0 ? ends.at(-1) : ends[stop];
      const floor = stop > 0 ? Math.min(p[1], ends[stop - 1][1]) : p[1];
      near = Math.max(near, day[i + 1] - floor);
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
  expect(near).toBeLessThanOrEqual(-.45);
  expect(far).toBeLessThan(-20);
  expect(min).toBeLessThan(-7);
  expect(max).toBeGreaterThan(4);
  expect(lit).toBe(true);
  expect(day.every(Number.isFinite)).toBe(true);
});
