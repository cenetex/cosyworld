import { expect, it } from "vitest";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { landscapeCache } from "../v2/card-game/shore-terrain.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { transports } from "../v2/card-game/rules.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

const visible = () => false;
const hidden = () => true;
function atSea(id, destination, night = false, covered = visible, closed = covered) {
  const world = { transports: { [id]: { phase: "sea", destination } }, run: { seed: 31 } };
  return routeSite(id).region.describe({ id, world, night }, covered, closed);
}

async function coast(style, cache) {
  const site = routeSite(style.id);
  const { rooms } = await prepareRealm(site, style, null, cache);
  const { vertices, moving: [start] } = rooms.find(r => r.current).part;
  let end = 0;
  while (end < start && vertices[end + 6] !== 16) end += 21;
  expect(end).toBeLessThan(start);
  return vertices.subarray(0, end);
}

it.each(["greek-ship", "greek-scylla"])("puts every known port on the horizon of %s", async id => {
  const cache = landscapeCache(), site = routeSite(id);
  const views = new Set();
  for (const port of transports[id].docks) {
    const vertices = await coast(atSea(id, port), cache);
    expect(vertices.length / 21).toBeLessThan(500);
    expect(vertices.every(Number.isFinite)).toBe(true);
    const points = [];
    for (let i = 0; i < vertices.length; i += 7) {
      const x = vertices[i], y = vertices[i+1], z = vertices[i+2];
      if (z > -18 && y > 1.4) points.push({ x, y, z });
    }
    expect(points.every(p => p.z < -10)).toBe(true);
    for (const [w, h] of [[1100, 640], [390, 844]]) {
      const floor = shoreFloor(h), camera = site.region.camera(site, w, h, floor);
      expect(points.some(point => {
        const { left, top } = projectFoot(point, camera, w, h, floor);
        return left > .6*w && left < .98*w && top > 0 && top < floor*h;
      }), port).toBe(true);
    }
    views.add(JSON.stringify(points));
  }
  expect(views.size).toBe(transports[id].docks.length);
});

it("changes the cached light at dusk, withholding landmarks for unknown ports", async () => {
  const cache = landscapeCache(), id = "greek-scylla";
  const day = await coast(atSea(id, "greek-lemnos"), cache);
  const night = await coast(atSea(id, "greek-lemnos", true), cache);
  expect(day.length).toBe(night.length);
  expect(day.some((value, index) => value !== night[index])).toBe(true);
  const covered = atSea(id, "greek-lemnos", false, hidden);
  expect(covered.atSea).toBe(true);
  expect(covered.landfall).toBeUndefined();
  expect(covered).toEqual(atSea(id, "greek-sicily", false, visible, hidden));
});

it("follows a course from the harbor to Black Pond only while sailing", () => {
  let world = createWorld();
  const id = "greek-ship";
  const style = () => routeSite(id).region.describe({ id, world }, visible);
  const step = pick => { world = play(world, legalActions(world).find(pick)).state; };
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = "greek-harbor";
  step(a => a.kind === "move" && a.target === id);
  expect(style().landfall).toBeUndefined();
  step(a => a.target === "pond" && a.kind !== "wait");
  expect(style().landfall).toBe("pond");
  step(a => a.kind === "wait");
  expect(style().landfall).toBeUndefined();
});
