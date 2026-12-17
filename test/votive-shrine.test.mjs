import { expect, it } from "vitest";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { landscapeCache } from "../v2/card-game/shore-terrain.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

it("updates cached home candles after a death, burial and offering", async () => {
  const world = createWorld({ seed: 31 });
  const cache = landscapeCache();
  async function room(id) {
    const site = routeSite(id);
    const style = site.region.describe({ world, id, night: true });
    const { rooms } = await prepareRealm(site, style, null, cache);
    return rooms.find(cell => cell.current).part;
  }
  const empty = await room("attic");
  const other = await room("train");
  const fate = { turn: 1, state: "shade", soulBearer: "vale" };
  world.actors.keeper.fate = fate;
  const shade = await room("attic");
  expect(shade.vertices.length).toBeGreaterThan(empty.vertices.length);
  expect((await room("train")).vertices.length).toBe(other.vertices.length);
  fate.state = "grave";
  const grave = await room("attic");
  expect(grave.lights.at(-1)).toBeGreaterThan(shade.lights.at(-1));
  fate.offerings = [{ item: "greek-water-jar", by: "vale", turn: 3 }];
  const offering = await room("attic");
  expect(offering.lights.at(-1)).toBeGreaterThan(grave.lights.at(-1));
  expect(offering.vertices.every(Number.isFinite)).toBe(true);
});
