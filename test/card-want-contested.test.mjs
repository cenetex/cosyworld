import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { newWant, wantCandidates } from "../v2/card-game/want.mjs";

const world = () => {
  const s = createWorld();
  s.actors.moth.place = "station";
  s.actors.keeper.place = "attic";
  s.items.cloth.holder = "keeper";
  s.actors.keeper.want = newWant("place", "attic", 0);
  return s;
};
const api = (s) => ({
  carried: () => [],
  rootHolder: (id) => s.items[id].holder,
  valueOf: () => 5,
  reachable: () => ["attic"],
  obtainable: (_, id) => id === "cloth",
  player: (id) => id === "vale",
});
const items = (s) => wantCandidates(s, "moth", api(s)).filter((c) => c.startsWith("item:"));
const rival = (s) => Object.keys(s.actors).find((id) => !["moth", "keeper", "vale"].includes(id));

describe("a drawn want avoids an item another resident wants", () => {
  it("offers an item nobody else wants", () => {
    expect(items(world())).toEqual(["item:cloth"]);
  });

  it("leaves out an item another resident already wants", () => {
    const s = world();
    s.actors[rival(s)].want = newWant("item", "cloth", 0);
    expect(items(s)).toEqual([]);
  });

  it("still offers an item only the player seeks", () => {
    const s = world();
    s.actors.vale.want = newWant("item", "cloth", 0);
    expect(items(s)).toEqual(["item:cloth"]);
  });
});
