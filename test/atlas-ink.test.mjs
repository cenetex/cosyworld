import { expect, it } from "vitest";
import { packOf, places, things } from "../v2/card-game/rules.mjs";
import { inkRegion } from "../v2/card-game/greek-stage-policy.mjs";
import { geometry, landscape, objectMesh } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { sceneBuilder, skyFor } from "../v2/card-game/black-pond/ink/pond-stage.mjs";
import { project } from "../v2/card-game/black-pond/ink/pond-camera.mjs";
import { realmCamera } from "../v2/card-game/black-pond/ink/realm-camera.mjs";

function build(id, painting = places[id].backdrop || "") {
  const draw = sceneBuilder(id);
  if (!draw) return landscape(31);
  const g = geometry();
  draw(g, { id, seed: 31, painting });
  return g.pack();
}

function checkMesh(id, { vertices, strokes, count, lights }) {
  expect(lights.length % 4, id).toBe(0);
  expect(lights.length, id).toBeLessThanOrEqual(16);
  expect(lights.every(Number.isFinite), id).toBe(true);
  expect(vertices.length, id).toBeGreaterThan(0);
  expect(vertices.length % 21, id).toBe(0);
  expect(vertices.every(Number.isFinite), id).toBe(true);
  expect(strokes.length % 11, id).toBe(0);
  expect(strokes.every(Number.isFinite), id).toBe(true);
  expect(count, id).toBeGreaterThan(0);
}

it("routes every playable place to a fixed stage and preserves the cast mark at both ends of travel", () => {
  for (const id of Object.keys(places)) {
    expect(inkRegion(id, packOf(id)?.id), id).toBeTruthy();
    expect(sceneBuilder(id) === null, id).toBe(id === "pond");
    checkMesh(id, build(id));
    if (id === "pond") continue;
    for (const aspect of [0.46, 1.6]) {
      const shot = realmCamera(id, aspect);
      const arrival = realmCamera(id, aspect, true);
      expect(shot).not.toEqual(arrival);
      for (const camera of [shot, arrival]) {
        const [x, y] = project([0, 0.65, 0], camera, aspect);
        expect(x, id).toBeCloseTo(0.5);
        expect(y, id).toBeCloseTo(0.761);
      }
    }
  }
}, 45000);

it("mounts every hub and pack item as a solid with a finite grip and tapered strokes", () => {
  for (const id of Object.keys(things)) {
    const model = objectMesh(id, true);
    checkMesh(id, model);
    expect(model.grip.length, id).toBe(3);
    expect(model.grip.every(Number.isFinite), id).toBe(true);
  }
});

it("keeps hearth, lantern and window light with the fixtures in their own rooms", () => {
  for (const [id, count] of [["forest-cottage", 2], ["forest-garden", 3], ["station", 2]]) {
    const { vertices, lights } = build(id);
    expect(lights, id).toHaveLength(4 * count);
    expect(build(id).lights).toEqual(lights);
    for (let i = 0; i < lights.length; i += 4) {
      const [x, y, z, power] = lights.subarray(i, i + 4);
      expect(power).toBeGreaterThan(0);
      let nearest = Infinity;
      for (let j = 0; j < vertices.length; j += 7) {
        if (vertices[j + 6] !== 4) continue;
        nearest = Math.min(nearest, Math.hypot(vertices[j] - x, vertices[j + 1] - y, vertices[j + 2] - z));
      }
      expect(nearest, id).toBeLessThan(0.92);
    }
  }
  expect(build("pond").lights).toHaveLength(0);
  expect(objectMesh("lamp", true).lights).toHaveLength(0);
});

it("paints the forest crossing and staff entrance only in their open states", () => {
  for (const [id, painting] of [
    ["attic", "attic-lit-cottage.webp"],
    ["behind-station", "behind-station-staff-open.webp"],
  ]) {
    const original = build(id),
      opened = build(id, painting);
    expect(
      original.vertices.some((v, i) => v !== opened.vertices[i]) ||
        original.vertices.length !== opened.vertices.length,
    ).toBe(true);
    expect(skyFor(sceneBuilder(id), false)).toBe(4);
    expect(skyFor(sceneBuilder(id), true)).toBe(5);
  }
});

it("shows the river encounters and holds the same layout between visits", () => {
  const landing = "willows-landing";
  const empty = build(landing);
  for (const variant of ["boatman", "otter"]) {
    const visit = build(landing, "landing-" + variant + ".webp");
    expect(visit.count).toBeGreaterThan(empty.count);
    expect(visit.vertices.length).toBeGreaterThan(empty.vertices.length);
  }
  expect(build(landing).vertices.every((x, i) => x === empty.vertices[i])).toBe(true);
});

it("keeps the last tip finite when the sampled angle rounds past pi", () => {
  const g = geometry();
  g.stroke(
    Array.from({ length: 27 }, (_, i) => [i, 0, 0]),
    "#824d31",
    2,
  );
  expect(g.pack().strokes.every(Number.isFinite)).toBe(true);
});
