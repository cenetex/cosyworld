import { describe, expect, it } from "vitest";
import merged from "../v2/card-game/merged-items.json" with { type: "json" };
import { createWorld, decodeSave } from "../v2/card-game/world.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { mergeItems } from "../v2/card-game/migrations/merged-items.mjs";

const OLD = "greek-pitch-jar",
  NEW = "greek-healing-earth",
  OTHER = "greek-gold-cup";
const world = () => createWorld({ seed: 3 });
const carried = (s, actor) =>
  Object.keys(s.items).filter((id) => s.items[id].holder === actor);

describe("folding one item into another in a save", () => {
  it("names only removed items and surviving ones", () => {
    for (const [old, to] of Object.entries(merged)) {
      expect(packThings[old], old).toBeUndefined();
      expect(packThings[to], to).toBeDefined();
    }
  });

  it("hands the survivor the old item's custody, history and selection", () => {
    const s = world();
    Object.assign(s.items[OLD], { holder: "vale", history: ["Turn 1: taken."] });
    s.items[OTHER].holder = OLD;
    s.actors.vale.heldItem = OLD;
    expect(mergeItems(s, { [OLD]: NEW })).toEqual([NEW]);
    expect(s.items[NEW]).toMatchObject({ holder: "vale", history: ["Turn 1: taken."] });
    expect(s.items[OTHER].holder).toBe(NEW);
    expect(s.actors.vale.heldItem).toBe(NEW);
  });

  it("leaves a survivor that has its own story where it is", () => {
    const s = world();
    Object.assign(s.items[OLD], { holder: "vale", history: ["Turn 1: taken."] });
    s.items[NEW].history = ["Turn 1: moved."];
    s.actors.vale.heldItem = OLD;
    expect(mergeItems(s, { [OLD]: NEW })).toEqual([]);
    expect(s.items[NEW].holder).toBe(packThings[NEW].holder);
    expect(s.actors.vale.heldItem).toBeUndefined();
  });

  it("leaves an untouched old item's survivor at its own place", () => {
    const s = world();
    expect(mergeItems(s, { [OLD]: NEW })).toEqual([]);
    expect(s.items[NEW].holder).toBe(packThings[NEW].holder);
  });

  it("gives the survivor to a human before a resident", () => {
    const s = world();
    const resident = Object.keys(s.actors).find((id) => id.startsWith("greek-"));
    Object.assign(s.items[OTHER], { holder: resident, history: ["Turn 1: given."] });
    Object.assign(s.items[OLD], { holder: "vale", history: ["Turn 2: taken."] });
    mergeItems(s, { [OTHER]: NEW, [OLD]: NEW });
    expect(s.items[NEW].holder).toBe("vale");
  });

  it("points wants and keepsakes at the survivor", () => {
    const s = world();
    const [a, b] = Object.keys(s.actors).filter((id) => id.startsWith("greek-"));
    s.actors[a].want = { kind: "item", target: OLD, since: 0 };
    s.actors[b].want = {
      kind: "place",
      target: "greek-trachis",
      since: 0,
      step: { verb: "lay", items: [OLD, NEW] },
    };
    s.life ??= { actors: {} };
    s.life.actors[a] = { ...(s.life.actors[a] || {}), attachments: { [OLD]: 2 } };
    mergeItems(s, { [OLD]: NEW });
    expect(s.actors[a].want.target).toBe(NEW);
    expect(s.actors[b].want.step.items).toEqual([NEW]);
    expect(s.life.actors[a].attachments).toEqual({ [NEW]: 2 });
  });

  it("keeps three in hand and sets the rest down", () => {
    const s = world();
    for (const id of carried(s, "vale")) s.items[id].holder = s.actors.vale.place;
    const spare = Object.keys(packThings).filter(
      (id) => ![OLD, NEW, OTHER].includes(id) && s.items[id] && !s.usedUp.includes(id),
    ).slice(0, 2);
    for (const id of spare) s.items[id].holder = "vale";
    Object.assign(s.items[OLD], { holder: "vale", history: ["Turn 1: taken."] });
    s.items[OTHER].holder = NEW;
    mergeItems(s, { [OLD]: NEW });
    expect(s.items[NEW].holder).toBe(s.actors.vale.place);
    expect(carried(s, "vale")).toEqual(expect.arrayContaining(spare));
  });

  it("hands a carried thing to a survivor that waits to be made", () => {
    const s = world();
    const made = "greek-provisions";
    s.usedUp = [...new Set([...(s.usedUp || []), made])].sort();
    s.items[made].holder = packThings[made].holder;
    s.items[made].history = [];
    Object.assign(s.items[OLD], { holder: "vale", history: ["Turn 1: taken."] });
    expect(mergeItems(s, { [OLD]: made })).toEqual([made]);
    expect(s.items[made].holder).toBe("vale");
    expect(s.usedUp).not.toContain(made);
  });

  it("does not count a folded thing against the hands it leaves", () => {
    const s = world();
    for (const id of [OLD, OTHER]) Object.assign(s.items[id], { holder: "vale", history: ["Turn 1: taken."] });
    const third = Object.keys(s.items).find(
      (id) => ![OLD, OTHER, NEW].includes(id) && s.items[id].holder !== "vale" && !packThings[id]?.locked,
    );
    Object.assign(s.items[third], { holder: "vale", history: ["Turn 1: taken."] });
    const before = carried(s, "vale").length;
    mergeItems(s, { [OLD]: NEW });
    delete s.items[OLD];
    expect(s.items[NEW].holder).toBe("vale");
    expect(carried(s, "vale").length).toBe(before);
  });

  it("loads a save that held a folded item", () => {
    const [old, to] = Object.entries(merged)[0];
    const s = world();
    s.items[old] = { holder: "vale", history: ["Turn 1: taken."] };
    const loaded = decodeSave(JSON.stringify(s));
    expect(loaded.items[old]).toBeUndefined();
    expect(loaded.items[to].holder).toBe("vale");
  });
});
