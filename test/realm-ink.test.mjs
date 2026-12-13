import { expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { geometry, objectMesh } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { greekWorld } from "../v2/card-game/black-pond/ink/greek-world.mjs";
import { project } from "../v2/card-game/black-pond/ink/pond-camera.mjs";
import { realmCamera, realmDolly } from "../v2/card-game/black-pond/ink/realm-camera.mjs";

const { places } = packDefinition("greek-drama");
function build(id, painting = places[id].backdrop) {
  const model = geometry();
  greekWorld(model, { id, seed: 31, painting });
  return model.pack();
}

it("builds a stage and depth-tested strokes for the full Greek map", () => {
  for (const id of Object.keys(places)) {
    const { vertices, strokes, count } = build(id);
    expect(vertices.length, id).toBeGreaterThan(25000);
    expect(vertices.length % 21, id).toBe(0);
    expect(vertices.every(Number.isFinite), id).toBe(true);
    expect(strokes.length % 11, id).toBe(0);
    expect(strokes.every(Number.isFinite), id).toBe(true);
    expect(count, id).toBeGreaterThan(100);
  }
}, 15000);

it("shows the actual berth, deck and closed gates instead of revealing a route early", () => {
  const size = (...args) => build(...args).vertices.length;
  expect(size("greek-athens-harbor", "./assets/greek-drama/athens-harbor.webp")).toBeGreaterThan(
    size("greek-athens-harbor"),
  );
  expect(size("greek-ship", "ship-deck-at-sea-night.webp")).toBeLessThan(size("greek-ship"));
  expect(size("greek-gate", "city-gate-closed-day.webp")).toBeGreaterThan(
    size("greek-gate", "city-gate-day.webp"),
  );
});

it.each([0.46, 1, 1.78, 2.2])("holds the mark through camera transitions at aspect %s", (aspect) => {
  for (const place of [
    "greek-academy-porch",
    "greek-ship",
    "greek-road-royal",
    "greek-academy-gallery",
    "elysium-void-099",
  ]) {
    const fixed = realmCamera(place, aspect);
    const approach = realmCamera(place, aspect, true);
    const move = realmDolly();
    move("enter", approach, 0);
    const halfway = move(place, fixed, 0.27);
    expect(halfway).not.toEqual(approach);
    expect(halfway).not.toEqual(fixed);
    for (const camera of [fixed, approach, halfway]) {
      const [x, y] = project([0, 0.65, 0], camera, aspect);
      expect(x).toBeCloseTo(0.5, 2);
      expect(y).toBeCloseTo(0.761, 2);
    }
    expect(move(place, fixed, 0.28)).toEqual(fixed);
    expect(move("return", approach, 0, false)).toEqual(approach);
  }
});

it.each(["greek-household-token", "greek-loom", "elysium-wayfinder", "elysium-ring-outer"])(
  "projects %s onto either a hand or the platform",
  (id) => {
    const mesh = objectMesh(id, true);
    expect(mesh.count).toBeGreaterThan(0);
    const [x, y] = project(mesh.grip, [0, 0.48, 2.45, 0, 2.14, 0.5, 0.5], 1);
    expect(Math.min(x, y)).toBeGreaterThan(0);
    expect(Math.max(x, y)).toBeLessThan(1);
  },
);
