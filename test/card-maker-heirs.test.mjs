import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const [home, away] = structuredClone(companyPacks);
  const thing = (name, extra) => ({ ...structuredClone(home.items["co-key"]), name, ...extra });
  home.items["co-fleece"] = thing("Fleece", { holder: "co-b", home: "co-b" });
  home.items["co-cloth"] = thing("Cloth", {
    holder: "co-a", home: "co-a", locked: { by: "co-ann", consumes: ["co-fleece"] },
  });
  return { default: { ...real.default, packs: [...real.default.packs, home, away] } };
});

const { createWorld } = await import("../v2/card-game/world.mjs");
const { neverBack } = await import("../v2/card-game/pack-registry.mjs");
const { useUp, usedUp } = await import("../v2/card-game/item-use.mjs");
const { craftPlace, makerOf, settleCrafting } = await import("../v2/card-game/pack-items.mjs");
const { boxDefs } = await import("../v2/card-game/world/boxes.mjs");
const { heirOf } = await import("../v2/card-game/world/office.mjs");

const MAKER = "co-ann", CLOTH = "co-cloth", FLEECE = "co-fleece", LOOM = "co-a";
const cast = ["co-bo", "co-cy", "co-dee"];
const names = { "co-bo": "Bo", "co-cy": "Cy", "co-dee": "Dee", [MAKER]: "Ann", [CLOTH]: "Cloth", [FLEECE]: "Fleece" };
const shade = { state: "shade", place: LOOM, turn: 1 };
const buried = { state: "grave", place: LOOM, turn: 1 };
function world(seed) {
  const s = createWorld({ seed });
  useUp(s, CLOTH, "co-a");
  return s;
}
const seedFor = (test) => {
  const base = world(1);
  for (let seed = 1; seed < 400; seed++)
    if (test({ ...base, run: { ...base.run, seed }, actors: structuredClone(base.actors) })) return seed;
  throw new Error("no seed gives this heir");
};
function weave(s, maker) {
  const lines = [];
  s.items[FLEECE].holder = maker;
  s.actors.vale.place = s.actors[maker].place;
  settleCrafting(s, { kind: "give", actor: "vale", target: maker, item: FLEECE },
    (id) => names[id] ?? id, (text, place, event) => lines.push({ text, place, ...event }));
  return lines;
}
const made = (name, actorId) => [{ text: `${name} uses the Fleece. The Cloth is ready.`, place: LOOM, actorId, holderId: LOOM }];

describe("a maker's heir", () => {
  it("leaves the work with the maker while she is alive or a shade", () => {
    for (const fate of [undefined, shade]) {
      const s = world(3);
      if (fate) s.actors[MAKER].fate = fate;
      expect(makerOf(s, CLOTH)).toBe(MAKER);
      expect(weave(s, MAKER)).toMatchObject(made("Ann", MAKER));
      expect(usedUp(s, CLOTH)).toBe(false);
    }
  });

  it("makes the thing at the making place once the maker is buried", () => {
    const seed = seedFor((s) => cast.includes(heirOf(s, MAKER)));
    const s = world(seed), heir = heirOf(s, MAKER);
    s.actors[MAKER].fate = buried;
    expect(s.actors[heir].place).not.toBe(LOOM);
    expect(makerOf(s, CLOTH)).toBe(heir);
    expect(craftPlace(s, CLOTH)).toBe(LOOM);
    expect(boxDefs(s).find((d) => d.id === CLOTH)).toMatchObject({ by: heir, at: LOOM });
    expect(neverBack(s, CLOTH)).toBe(false);
    expect(weave(s, heir)).toEqual([]);
    expect(usedUp(s, CLOTH)).toBe(true);
    s.actors[heir].place = LOOM;
    expect(weave(s, heir)).toMatchObject(made(names[heir], heir));
    expect(s.items[CLOTH].holder).toBe(LOOM);
    const again = world(seed);
    again.actors[MAKER].fate = buried;
    expect(makerOf(again, CLOTH)).toBe(heir);
  });

  it("passes to the next heir when the heir is dead too", () => {
    const s = world(seedFor((w) => {
      const first = heirOf(w, MAKER);
      if (!first) return false;
      w.actors[first].fate = shade;
      return cast.includes(heirOf(w, MAKER));
    }));
    const first = heirOf(s, MAKER);
    s.actors[MAKER].fate = buried;
    s.actors[first].fate = shade;
    const next = makerOf(s, CLOTH);
    expect([MAKER, first]).not.toContain(next);
    s.actors[next].place = LOOM;
    expect(weave(s, next)).toMatchObject(made(names[next], next));
    expect(neverBack(s, CLOTH)).toBe(false);
  });
});
