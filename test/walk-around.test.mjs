import { expect, it } from "vitest";
import { stepAround, walkAround } from "../v2/card-game/walk-around.mjs";
import { tripCourse } from "../v2/card-game/walk-trip.mjs";

const road = { mark: (id, leg, u) => ({ x: 10 * u, y: 0, z: id === "vale" ? 0 : .7, length: 10, heading: Math.PI / 2 }) };
const track = (path, id = "vale", n = 400) => Array.from({ length: n + 1 }, (_, i) => path.mark(id, 0, i / n));
const gap = (points, { x, z }) => Math.min(...points.map(p => Math.hypot(p.x - x, p.z - z)));
const row = [1.13, 2.26, 3.39].map(x => ({ x, y: 0, z: 0 }));

it("leaves an empty road alone", () => {
  expect(walkAround(road, { leg: 0, figures: [{ x: 5, y: 0, z: 4 }, { x: 5, y: 3, z: 0 }] })).toBeNull();
});

it("goes around everyone standing in a row, on the camera's side, and still arrives", () => {
  const points = track(walkAround(road, { leg: 0, figures: row }));
  for (const figure of row) expect(gap(points, figure)).toBeGreaterThan(.5);
  expect(points.find(p => p.x > 2.26).z).toBeGreaterThan(0);
  expect(points[0]).toMatchObject({ x: 0, z: 0 });
  expect(points.at(-1)).toMatchObject({ x: 10, z: 0 });
});

it("walks a smooth line and faces the way it goes", () => {
  const points = track(walkAround(road, { leg: 0, figures: row }));
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    expect(b.gone).toBeGreaterThanOrEqual(a.gone);
    expect(Math.abs(b.heading - a.heading)).toBeLessThan(.12);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(.045);
  }
  expect(points.at(-1).gone).toBeLessThan(11);
});

it("keeps a companion clear of the people and of the traveller", () => {
  const path = walkAround(road, { leg: 0, figures: row, companion: true });
  const lead = track(path), mate = track(path, "keeper");
  for (const figure of row) expect(gap(mate, figure)).toBeGreaterThan(.45);
  expect(Math.min(...lead.map((p, i) => Math.hypot(p.x - mate[i].x, p.z - mate[i].z)))).toBeGreaterThan(.45);
});

it("takes the other side when a wall or a drop is in the way", () => {
  const sight = { floor: (x, z) => z > .1 ? undefined : 0, blocks: () => false };
  const points = track(walkAround(road, { leg: 0, figures: row, sight }));
  for (const figure of row) expect(gap(points, figure)).toBeGreaterThan(.5);
  expect(Math.max(...points.map(p => p.z))).toBeLessThan(.11);
});

it("lets two people swap places without walking through each other", () => {
  const a = { x: 0, y: 0, z: 0 }, b = { x: 3, y: 0, z: 0 }, line = (p, q) => u => ({ x: p.x + (q.x - p.x) * u, y: 0, z: 0 });
  const one = track(stepAround(a, b, [], line(b, a))), two = track(stepAround(b, a, [], line(a, b)));
  expect(Math.min(...one.map((p, i) => Math.hypot(p.x - two[i].x, p.z - two[i].z)))).toBeGreaterThan(.6);
});

it("plans the same walk every time", () => {
  const plan = () => track(walkAround(road, { leg: 0, figures: row }));
  expect(plan()).toEqual(plan());
});

it.each([false, true])("brings a companion from their own spot to their own spot (reverse: %s)", reverse => {
  const from = { x: reverse ? 11 : -1, y: 0, z: .4 }, to = { x: reverse ? 0 : 10, y: 0, z: -1.2 }, seated = { x: reverse ? 0 : 10, y: 0, z: .7 };
  const path = tripCourse({ route: road, leg: 0, reverse, companion: "mate" }, road, { w: 1440, h: 900, floor: .8 }, null, [seated], { from, to });
  const points = track(path, "keeper");
  if (reverse) points.reverse();
  for (const [point, end] of [[points[0], from], [points.at(-1), to]]) for (const axis of ["x", "z"]) expect(point[axis]).toBeCloseTo(end[axis]);
  expect(gap(points, seated)).toBeGreaterThan(.45);
});
