import { expect, it } from "vitest";
import { archiveWorld } from "../v2/card-game/black-pond/ink/archive-world.mjs";
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";

const locations = packDefinitions.flatMap(({ places }) => Object.keys(places))
  .filter(id => /^(hoppycat-|solar-|clearing$)/.test(id));
function scene(id, painting = "", night = false) {
  const g = geometry();
  archiveWorld(g, { id, seed: 81, painting, night });
  return g.pack();
}

it("builds drawable depth and ink at each of the 16 locations", () => {
  expect(locations).toHaveLength(16);
  for (const id of locations) {
    const { vertices, strokes, count } = scene(id);
    expect(vertices.every(Number.isFinite), id).toBe(true);
    expect(strokes.every(Number.isFinite), id).toBe(true);
    expect(vertices.length, id).toBeGreaterThan(5000);
    expect(vertices.length, id).toBeLessThan(450000);
    expect(count, id).toBeGreaterThan(10);
  }
});

it("shows the return light only in the restored Bell Court and the ship only when docked", () => {
  const court = "solar-bell-court", jetty = "hoppycat-signal-jetty";
  expect(scene(court, "bell-court-returned-home.webp").count).toBeGreaterThan(scene(court).count);
  expect(scene(jetty, "hoppycat-signal-jetty-ship-at-berth.webp").count).toBeGreaterThan(scene(jetty).count);
  expect(scene(jetty, "", true).vertices.length).toBe(scene(jetty).vertices.length);
});
