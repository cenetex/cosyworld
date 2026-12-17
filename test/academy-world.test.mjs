import { expect, it } from "vitest";
import { ACADEMY, academyRooms } from "../v2/card-game/world/academy-layout.mjs";
import { sceneBuilder } from "../v2/card-game/realms/stage-meta.mjs";
import { geometry } from "../v2/card-game/realms/pond-world.mjs";
import { floorMesh, floorSupport } from "../v2/card-game/realms/stage-floor.mjs";
import { project } from "../v2/card-game/realms/pond-camera.mjs";
import { roomCamera } from "../v2/card-game/realm-routes.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

function liveCamera(aspect) {
  const h = 720, w = Math.round(h * aspect), floor = shoreFloor(h);
  const point = { x: 0, y: 0.65, z: 0 };
  const cam = roomCamera(point, w, h, floor);
  const foot = projectFoot(point, cam, w, h, floor);
  return [...cam, foot.projection[1], 1 - foot.projection[2], 0.5];
}

const rooms = [ACADEMY, ...academyRooms];
function build(id, seed = 31, night = false) {
  const g = geometry();
  sceneBuilder(id)(g, { id, seed, night });
  return g.pack();
}

it("gives the six Academy stops distinct silhouettes and stable layouts", () => {
  const outlines = new Set();
  for (const id of rooms) {
    const { vertices, strokes } = build(id);
    const again = build(id), nextRun = build(id, 911);
    expect(vertices.every((v, i) => v === again.vertices[i]), id).toBe(true);
    expect(strokes.every((v, i) => v === again.strokes[i]), id).toBe(true);
    expect(vertices.some((v, i) => v !== nextRun.vertices[i]), id).toBe(true);
    const heights = new Map();
    for (let i = 0; i < vertices.length; i += 7) {
      const [x, y, z] = vertices.subarray(i, i + 3);
      if (z < -7 || y < .7) continue;
      const bin = Math.round(x * 4);
      heights.set(bin, Math.max(heights.get(bin) ?? 0, Math.round(y * 10)));
    }
    outlines.add(JSON.stringify([...heights].sort(([a], [b]) => a - b)));
    expect(vertices.length / 21, id).toBeLessThan(18000);
  }
  expect(outlines.size).toBe(rooms.length);
});

it.each(rooms)("lights the lanterns and leaves room for props at %s", (id) => {
  const { vertices } = build(id, 31, true);
  expect(vertices.some((v, i) => i % 7 === 6 && v === 4)).toBe(true);
  const support = floorSupport(vertices, id);
  for (const aspect of [.46, 1.6]) {
    const target = liveCamera(aspect);
    const marks = [.17, .49, .83].map(x => ({ id: "oil", x, span: .078, lift: 2 }));
    const { centers } = floorMesh(marks, target, aspect, id, support);
    expect(centers.length).toBe(marks.length);
    for (const [, at] of centers) {
      expect(at[1]).toBeCloseTo(.65, 2);
      const [x, y] = project(at, target, aspect);
      expect(x > 0 && x < 1 && y > .6 && y < .9).toBe(true);
    }
  }
});
