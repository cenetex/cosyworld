import { afterEach, describe, expect, it } from "vitest";
import { factionData } from "../v2/card-game/faction.mjs";
import { kiteArt, kiteFaction } from "../v2/card-game/kite-art.mjs";
import { itemStateArt } from "../v2/card-game/item-art.mjs";

afterEach(() => { factionData.override = null; });
function fixture() {
  factionData.override = [
    { id: "greek-thebans", guard: "theban", members: ["theban"], posts: [] },
    { id: "greek-athenians", guard: "attic", members: ["attic"], posts: [] },
  ];
  return {
    actors: { vale: {}, tavi: {}, theban: { trust: { vale: 2, tavi: 1 } }, attic: { trust: { vale: 1, tavi: 3 } } },
    items: { kite: { holder: "vale" } },
  };
}
describe("the Signal Kite's faction colors", () => {
  it("follows the faction that trusts its current holder most", () => {
    const world = fixture();
    expect(kiteFaction(world).id).toBe("greek-thebans");
    expect(kiteArt(world, "kite")).toBe("./assets/shared/items/kite-theban.webp");
    world.items.kite.holder = "tavi";
    expect(kiteArt(world, "kite")).toBe("./assets/shared/items/kite-attic.webp");
    world.actors.theban.trust.tavi = 4;
    expect(kiteArt(world, "kite")).toBe("./assets/shared/items/kite-theban.webp");
  });
  it("keeps a stable choice on ties and the ordinary kite without a trusted holder", () => {
    const world = fixture();
    world.actors.attic.trust.vale = 2;
    expect(kiteFaction(world).id).toBe("greek-athenians");
    world.actors.theban.trust.vale = world.actors.attic.trust.vale = 0;
    expect(kiteArt(world, "kite")).toBeNull();
    world.items.kite.holder = "hill";
    expect(kiteArt(world, "kite")).toBeNull();
    expect(kiteArt(world, "lamp")).toBeNull();
  });
  it("follows nested custody and respects a grievance until it is repaired", () => {
    const world = fixture();
    world.turn = 4;
    world.items.cloth = { holder: "vale" };
    world.items.kite.holder = "cloth";
    expect(itemStateArt(world, "kite")).toContain("kite-theban.webp");
    world.items.cloth.holder = "tavi";
    expect(itemStateArt(world, "kite")).toContain("kite-attic.webp");
    const grievance = { other: "tavi", kind: "threat", weight: 1, turn: 4 };
    world.motives = { grievances: { attic: [grievance] } };
    expect(itemStateArt(world, "kite")).toContain("kite-theban.webp");
    grievance.repaired = true;
    expect(itemStateArt(world, "kite")).toContain("kite-attic.webp");
    world.items.cloth.holder = "hill";
    expect(itemStateArt(world, "kite")).toBeNull();
  });
});
