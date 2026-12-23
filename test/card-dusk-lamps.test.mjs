import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";

it.each(["greek-corinth", "greek-troezen"])("lights the hanging lamps of %s at dusk and leaves them out at noon", async id => {
  const world = createWorld({ seed: 31 }), never = () => false;
  world.actors.vale.place = id;
  const input = { id, world, painting: backdrop(id, world, never), traveler: "vale" };
  const site = realmSite(input), local = site.region.describe(input, never, never);
  const day = await prepareRealm(site, { ...local, night: false }), night = await prepareRealm(site, { ...local, night: true });
  const at = [0, 2, 4];
  expect(day.sampleLights(at, 1, 12)).toEqual([]);
  expect(day.sampleLights(at, 1, 19).length).toBeGreaterThan(3);
  expect(night.sampleLights(at, 1, 23).length).toBeGreaterThan(3);
  expect(day.rooms[0].part.lights).toHaveLength(0);
});
