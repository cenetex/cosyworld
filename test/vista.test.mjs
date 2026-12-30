import { expect, it } from "vitest";
import { outdoors } from "../v2/card-game/night-camera.mjs";
import { effects } from "../v2/card-game/shore-materials.mjs";
import { shoreFloor } from "../v2/card-game/shore-route.mjs";
import { findVistas, surveyScene, tasteOf } from "../v2/card-game/vista.mjs";
import { directWalk, viewfinder } from "../v2/card-game/walk-shots.mjs";
import { exposureOf } from "../v2/card-game/weather.mjs";

const face = (a, b, c, d) => [a, b, c, a, c, d];
const wall = (x, z, wide, high) => face([x - wide, 0, z], [x + wide, 0, z], [x + wide, high, z], [x - wide, high, z]);
const ground = face([-60, 0, 60], [60, 0, 60], [60, 0, -60], [-60, 0, -60]);
const room = (corners, phase = 0) => ({ phase, part: { vertices: Float32Array.from(corners.flatMap(p => [...p, 0, 0, 0, 0])) } });
const point = { x: 0, y: 0, z: 0 }, before = { x: -1, y: 0, z: 0 }, rest = [-.6, 1.6, 6, 0, 1, 0];
const sizes = [[1440, 900], [390, 844]];
const film = async (scene, id, [w, h]) => {
  const view = viewfinder(w, h, shoreFloor(h));
  return { view, shots: await findVistas(await surveyScene(scene, point), { id, point, before, rest, view }) };
};
const ruin = { rooms: [room([...ground, ...wall(-3, -8, 5, 7), ...wall(9, -20, 3, 14)])] };

it.each(sizes)("keeps the traveller whole, small and in frame at %i by %i", async (...size) => {
  for (const id of ["a", "b", "c", "d"]) {
    const { view, shots } = await film(ruin, id, size);
    expect(shots.length).toBeGreaterThan(2);
    for (const { camera } of shots) {
      expect(view.seen(camera, point)).toBe(true);
      expect(1.78 * view.project(point, camera).pixels / size[1]).toBeLessThan(.3);
    }
  }
});

it.each(sizes)("never films from behind a wall at %i by %i", async (...size) => {
  const { shots } = await film({ rooms: [room([...ground, ...wall(0, 3, 30, 9)])] }, "a", size);
  for (const { camera: [x, , z] } of shots) expect(z < 3 || Math.abs(x) > 30).toBe(true);
});

it.each(sizes)("keeps near walls out of most of the frame at %i by %i", async (w, h) => {
  const slabs = [[-10.2, 3, 9], [10.2, 3, 9]];
  const { view, shots } = await film({ rooms: [room([...ground, ...wall(-3, -8, 5, 7), ...slabs.flatMap(([x, z, wide]) => wall(x, z, wide, 9))])] }, "a", [w, h]);
  for (const { camera } of shots) {
    const cells = new Set();
    for (const [x, z, wide] of slabs) for (let a = -wide; a <= wide; a += .1) for (let y = .4; y <= 9; y += .1) {
      const { left, top, depth } = view.project({ x: x + a, y, z }, camera);
      if (depth > .35 && depth < .5 * view.project(point, camera).depth && left >= 0 && left < w && top >= 0 && top < h) cells.add(`${Math.floor(20 * left / w)},${Math.floor(20 * top / h)}`);
    }
    expect(cells.size / 400).toBeLessThan(.2);
  }
});

it("gives places in one landscape different shots, the same way every time", async () => {
  const best = async id => (await film(ruin, id, sizes[0])).shots[0];
  const looks = await Promise.all(["a", "b", "c", "d", "e", "f"].map(best));
  expect(new Set(looks.map(({ name, size, yaw }) => [name, size, yaw].join())).size).toBeGreaterThan(2);
  expect(await best("a")).toEqual(looks[0]);
  expect(new Set(["up", "through", "across", "over"].map(tasteOf("a"))).size).toBe(4);
});

it("leaves scenery that the arrival has not reached out of the survey", async () => {
  const count = async phase => (await surveyScene({ rooms: [room(ground, phase)] }, point)).length;
  expect(await count(1)).toBe(0);
  expect(await count(3)).toBe(0);
  expect(await count(2)).toBe(await count(0));
});

it("marks painted sky so that a shot can keep its edge out", async () => {
  const vertices = Float32Array.from(wall(0, -40, 9, 20).flatMap(p => [...p, 0, 0, 1, 1, 1, effects.sky]));
  const splats = await surveyScene({ batches: [{ vertices }] }, point);
  expect(splats.length).toBeGreaterThan(0);
  for (let i = 3; i < splats.length; i += 4) expect(splats[i]).toBeLessThan(0);
});

it.each(sizes)("never shows where a painted sky stops at %i by %i", async (...[w, h]) => {
  const panel = wall(-30, -40, 9, 20), vertices = Float32Array.from(panel.flatMap(p => [...p, 0, 0, 1, 1, 1, effects.sky]));
  const { view, shots } = await film({ rooms: [room(ground)], batches: [{ vertices }] }, "a", [w, h]);
  expect(shots.length).toBeGreaterThan(0);
  for (const { camera } of shots) for (const y of [4, 8, 12]) {
    const { left, top, depth } = view.project({ x: -30, y, z: -40 }, camera);
    expect(depth > 0 && left > .1 * w && left < .9 * w && top > .1 * h && top < .6 * h).toBe(false);
  }
});

it.each(sizes)("keeps the far end of a wide backdrop out of the open at %i by %i", async (...[w, h]) => {
  const vertices = Float32Array.from(wall(0, -186, 702, 495).flatMap(p => [...p, 0, 0, 1, 1, 1, effects.sky]));
  for (const id of ["a", "b", "c", "d"]) {
    const { view, shots } = await film({ rooms: [room([...ground, ...wall(-8, -12, 14, 60)])], batches: [{ vertices }] }, id, [w, h]);
    expect(shots.length).toBeGreaterThan(0);
    for (const { camera } of shots) {
      const { left, depth } = view.project({ x: 702, y: 60, z: -186 }, camera);
      expect(depth > 0 && left > .03 * w && left < .97 * w).toBe(false);
    }
  }
});

it.each(sizes)("never shows the foreground dropping off the edge of a set at %i by %i", async (...[w, h]) => {
  const flat = (y, x, back, front) => face([-x, y, front], [x, y, front], [x, y, back], [-x, y, back]);
  const { view, shots } = await film({ rooms: [room([...flat(0, 40, -40, 2.5), ...flat(-.4, 60, -60, 60), ...wall(-3, -8, 5, 7)])] }, "a", [w, h]);
  expect(shots.length).toBeGreaterThan(0);
  for (const { camera, range } of shots) {
    const [x, y, z, yaw] = camera, seen = view.project(point, camera), focal = seen.pixels * seen.depth;
    const skyline = view.project({ x: 0, y, z: 0 }, camera).top;
    let ground = 0, off = 0;
    for (let top = .56 * h; top < h; top += h / 40) for (let left = 0; left < w; left += w / 40) {
      const depth = y * focal / (top - skyline), side = (left - w / 2) * depth / focal;
      if (depth <= 0 || depth > 2 * range) continue;
      ground++;
      if (z - depth * Math.cos(yaw) + side * Math.sin(yaw) > 2.5) off++;
    }
    expect(off / ground, `${x} ${z} ${yaw}`).toBeLessThan(.2);
  }
});

it("opens an arrival on the found shot and picks another on the next visit", async () => {
  const { view, shots } = await film(ruin, "a", sizes[0]);
  const place = s => ({ x: 40 * (s - 1), y: 0, z: 0 });
  const last = visit => directWalk({ length: 40, visit, place, rests: [[-40.6, 1.6, 6, 0, 1, 0], rest], view, vistas: shots }).shots.at(-1);
  expect(last(0).vista).toBe(true);
  expect(shots.map(s => s.camera)).toContainEqual(last(0).camera(1, point, 1));
  expect(last(1).camera(1, point, 1)).not.toEqual(last(0).camera(1, point, 1));
});

it("films only places under open air this way", () => {
  expect(["greek-delphi", "greek-mycenae-palace", "solar-sun-gate"].every(id => outdoors(id, exposureOf(id)))).toBe(true);
  expect(["greek-jocasta-rooms", "forest-cottage", "ruby-high-library"].some(id => outdoors(id, exposureOf(id)))).toBe(false);
});
