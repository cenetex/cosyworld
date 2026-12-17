import { expect, it } from "vitest";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { MAX_FRONTIER_ROOM } from "../v2/card-game/world/elysium-frontier.mjs";
import { soulPoint } from "../v2/card-game/black-pond/ink/constellations.mjs";
import { soulCapacity, starField } from "../v2/card-game/star-field.mjs";

it("reserves the comet for doom, then brightens a fixed light with burial and each gift", () => {
  const vale = {}, world = { run: { seed: 5 }, actors: { vale, mara: {} } };
  const field = () => [...starField(world, "vale").slice(0, 4)];
  expect(field()).toEqual([6, 0, 0, 0]);
  vale.doom = { remaining: 1 };
  expect(field()[1]).toBeCloseTo(2 / 3);
  expect(field()[3]).toBe(1);
  vale.fate = { state: "shade" };
  expect(field()).toEqual([6, 1, 0, 2]);
  expect([...starField(world, "mara").slice(29, 32)]).toEqual([1, 0, 3]);
  vale.fate.state = "grave";
  expect(field()).toEqual([6, 1, 1, 3]);
  vale.fate.offerings = [{ item: "greek-water-jar" }];
  expect(field()).toEqual([6, 1, 2, 3]);
  expect([...starField(world, "mara").slice(29, 32)]).toEqual([1, 2, 4]);
  expect(starField(world, "unknown")[0]).toBe(-1);
});

it("places the dead in death order on the trusted house and brightens just one point", () => {
  const fate = turn => ({ fate: { state: "shade", soulBearer: "vale", turn } });
  const world = { run: { seed: 5 }, actors: { vale: {}, mara: {}, later: fate(4), first: fate(1) } };
  const read = viewer => starField(world, viewer);
  const field = read("vale");
  expect(field[4 + 4 * field[0]]).toBe(2);
  expect(field.slice(36)).toEqual(read("mara").slice(36));
  expect(field[36] & 262143).toBe(soulPoint(field[0], 0));
  expect(field[37] & 262143).toBe(soulPoint(field[0], 1));
  expect(field[36] >> 18).toBe(1);
  world.actors.first.fate.state = "grave";
  expect(read("vale")[36] >> 18).toBe(4);
  world.actors.first.fate.offerings = [{ item: "greek-water-jar" }];
  expect(read("vale")[36] >> 18).toBe(8);
  expect(read("vale")[37]).toBe(field[37]);
});

it("fits every published resident and frontier room in any one constellation", () => {
  expect(Object.keys(packPeople).length + MAX_FRONTIER_ROOM).toBeLessThanOrEqual(soulCapacity);
  for (let house = 0; house < 8; house++) {
    const points = Array.from({ length: soulCapacity }, (_, i) => soulPoint(house, i));
    expect(new Set(points).size).toBe(soulCapacity);
  }
});
