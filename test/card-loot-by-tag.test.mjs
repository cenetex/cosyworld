import { describe, expect, it, vi } from "vitest";

const toy = vi.hoisted(() => ({ tag: "glimmer", table: "toy-tagged" }));

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const compiled = structuredClone((await importOriginal()).default);
  for (const pack of compiled.packs) {
    delete pack.lootTables;
    for (const item of Object.values(pack.items || {})) delete item.tags;
  }
  const groups = Object.entries(compiled.hub.switchable).filter(
    ([, g]) => !g.reachedBy && g.packs.some((id) => id !== "hub"),
  );
  const packOfGroup = ([, g]) =>
    compiled.packs.find((p) => g.packs.includes(p.id) && p.entry);
  const [home, away] = groups.slice(0, 2).map(packOfGroup);
  toy.home = home.id;
  toy.awayGroup = groups[1][0];
  const add = (pack, id, item) => {
    pack.items ??= {};
    pack.items[id] = { name: id, holder: pack.entry, startsUsed: true, ...item };
    if (pack.release?.items) pack.release.items.push(id);
  };
  add(home, "toy-lamp", { tags: [toy.tag] });
  add(home, "toy-coin", { tags: [toy.tag] });
  add(home, "toy-coin-2", { type: "toy-coin", tags: [toy.tag] });
  add(home, "toy-stone", {});
  add(away, "toy-far-bell", { tags: [toy.tag] });
  home.lootTables = {
    [toy.table]: { depth: 1, entries: [{ tag: toy.tag, weight: 1 }] },
    "toy-scatter": { scatter: { road: 1, wilderness: false }, entries: [{ tag: toy.tag, weight: 1 }] },
  };
  return { default: compiled };
});

import { createWorld } from "../v2/card-game/world.mjs";
import { neverBack } from "../v2/card-game/pack-registry.mjs";
import { rollDepthLoot } from "../v2/card-game/rules.mjs";
import { drawTagged, scatterPackLootTables } from "../v2/card-game/world/loot.mjs";
import { lootProblems } from "../v2/card-game/pack-loot-schema.mjs";

const TAGGED = ["toy-coin", "toy-coin-2", "toy-far-bell", "toy-lamp"];
let base;
const world = (seed = 7) => {
  base ??= createWorld();
  const s = structuredClone(base);
  s.run = { ...(s.run || {}), seed };
  return s;
};
const drawsOver = (make, times = 30) => {
  const s = make();
  return new Set(Array.from({ length: times }, (_, i) => rollDepthLoot(s, 1, "vale", `t${i}`)).flat());
};

describe("loot by tag", () => {
  it("draws only free items with the tag", () => {
    const seen = drawsOver(() => world());
    expect(seen.size).toBeGreaterThan(1);
    for (const id of seen) expect(TAGGED).toContain(id);
    expect(seen.has("toy-stone")).toBe(false);
  });

  it("gives the same draw for the same seed", () => {
    expect(rollDepthLoot(world(11), 1, "vale", "x")).toEqual(rollDepthLoot(world(11), 1, "vale", "x"));
  });

  it("skips an item that is already found", () => {
    const found = (except) => () => {
      const s = world();
      s.usedUp = s.usedUp.filter((id) => !TAGGED.includes(id) || id === except);
      return s;
    };
    expect([...drawsOver(found("toy-lamp"))]).toEqual(["toy-lamp"]);
    expect(drawsOver(found(null)).size).toBe(0);
  });

  it("takes a second copy once the first is found", () => {
    const s = world();
    s.usedUp = s.usedUp.filter((id) => !TAGGED.includes(id) || id === "toy-coin-2");
    expect(drawTagged(s, toy.tag, new Set(), "k")).toBe("toy-coin-2");
  });

  it("leaves out packs that are off", () => {
    const seen = drawsOver(() => {
      const s = world();
      s.disabledPacks = [toy.awayGroup];
      return s;
    });
    expect(seen.has("toy-far-bell")).toBe(false);
    expect(seen.size).toBeGreaterThan(0);
  });

  it("scatters one tagged item on the road", () => {
    const road = [];
    const s = world();
    scatterPackLootTables(s, {
      ensureState: (w) => (w.wilderness ??= {}),
      placeOnRoad: (_, id) => road.push(id),
      placeInWilderness: () => false,
    });
    expect(road).toHaveLength(1);
    expect(TAGGED).toContain(road[0]);
  });

  it("counts a used-up item a tag entry can draw as able to come back", () => {
    const s = world();
    expect(s.usedUp).toContain("toy-lamp");
    expect(neverBack(s, "toy-lamp")).toBe(false);
  });

  it("checks the shape of a tag entry", () => {
    const pack = (entry) => ({
      id: "toy",
      items: { coin: {} },
      lootTables: { t: { depth: 1, entries: [entry] } },
    });
    expect(lootProblems(pack({ tag: "glimmer", weight: 2, when: "unfound" }))).toEqual([]);
    expect(lootProblems(pack({ tag: "glimmer", item: "coin", weight: 2 }))).not.toEqual([]);
    expect(lootProblems(pack({ tag: "glimmer", weight: 2, when: "gem-found" }))).not.toEqual([]);
    expect(lootProblems(pack({ tag: "Not A Tag", weight: 2 }))).not.toEqual([]);
  });
});
