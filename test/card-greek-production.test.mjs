import { describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { matchesWantedItem } from "../v2/card-game/want.mjs";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const OIL = "greek-oil-flask";
const WINE = "greek-wine-skin";
const LINEN = "greek-shelter-blanket";
const BREAD = "greek-bread";
const FIGS = "greek-figs";
const OLIVES = "greek-agora-olives";
const GRAPES = "greek-grapes";
const WOOL = "greek-wool-fillets";
const WOOL_HOME = "greek-cithaeron-shrine";
const PRESS = "greek-press";
const LOOM = "greek-loom";
const MARKET = "greek-acharnae";
const FARM = "greek-attic-farm";
const HOUSE = "greek-trachis";
const PRESSER = "greek-story-aristophanes-acharnians-first";
const WEAVER = "greek-story-sophocles-women-of-trachis-first";

const pack = packDefinition(PACK);
const used = (t, id) => t.s.usedUp.includes(id);
const at = (t, id) => t.s.items[id].holder;
const receipts = (t) => t.s.packs[PACK].receipts;
const declined = (t) =>
  t.s.log.findLast((e) => e.verb === "give").accepted === false;
const saves = (t) => expect(decodeSave(encodeSave(t.s))).toEqual(t.s);
const back = (t, id, source) => {
  expect(used(t, id), id).toBe(false);
  if (pack.items[id].returnsTo)
    expect(pack.items[id].returnsTo, id).toContain(at(t, id));
  else expect(at(t, id), id).toBe(source);
  expect(entityActive(t.s, id), id).toBe(true);
};
const standAt = (place, ...carried) => {
  const s = greekStart();
  s.actors.vale.place = place;
  s.actors.vale.visited.push(place);
  for (const id of carried) {
    s.usedUp = s.usedUp.filter((other) => other !== id);
    s.items[id].holder = "vale";
  }
  return traveler(reload(s));
};
const spend = (t, ...ids) => {
  for (const id of ids) {
    t.s.items[id].holder = pack.items[id].holder;
    t.s.items[id].history = [];
    t.s.usedUp = [...new Set([...t.s.usedUp, id])].sort();
  }
  t.s = reload(t.s);
  return t;
};

describe("one Oil and one Linen", () => {
  it("start live in Act 1", () => {
    const t = traveler(greekStart());
    for (const [id, start] of [[OIL, "greek-courtyard"], [LINEN, "greek-piraeus"]]) {
      expect(used(t, id), id).toBe(false);
      expect(at(t, id), id).toBe(start);
      expect(entityActive(t.s, id), id).toBe(true);
    }
  });

  it("weaves the Linen again at Trachis only once it is used", () => {
    const t = standAt(HOUSE, WOOL);
    t.give(WOOL, WEAVER);
    expect(declined(t)).toBe(true);
    expect(at(t, LINEN)).toBe("greek-piraeus");
    spend(t, LINEN).give(WOOL, WEAVER);
    back(t, LINEN, HOUSE);
    back(t, WOOL, WOOL_HOME);
    expect(used(t, LOOM)).toBe(true);
    saves(t);
  });
});

describe("a raw good goes back to its source the moment it is used", () => {
  it("returns from the press's place and the loom, given or laid", () => {
    for (const [raw, source, good, tool, place, maker] of [
      [GRAPES, FARM, WINE, null, MARKET, PRESSER],
      [WOOL, WOOL_HOME, LINEN, LOOM, HOUSE, WEAVER],
    ])
      for (const verb of ["give", "drop"]) {
        const t = spend(standAt(place, raw), good);
        if (verb === "give") t.give(raw, maker);
        else t.drop(raw);
        back(t, good, place);
        back(t, raw, source);
        if (tool) expect(used(t, tool)).toBe(true);
        if (verb === "drop")
          expect(t.s.log.findLast((e) => e.verb === "craft")).toMatchObject({
            actorId: maker,
            itemId: good,
            consumedIds: expect.arrayContaining([raw, ...(tool ? [tool] : [])]),
          });
        saves(t);
      }
  });

  it("feeds the weaver with Bread or Figs, and only when the Loom is spent", () => {
    for (const [food, kind] of [
      [BREAD, "bread"],
      [FIGS, "figs"],
    ]) {
      const ready = standAt(HOUSE, food).give(food, WEAVER);
      expect(receipts(ready)[`greek-loom-${kind}-upkeep`]).toBeUndefined();
      expect(at(ready, food)).toBe("vale");
      const t = spend(ready, LOOM).give(food, WEAVER);
      expect(receipts(t)[`greek-loom-${kind}-upkeep`]).toBe(t.s.turn);
      expect(at(t, food)).not.toBe("vale");
      back(t, LOOM, HOUSE);
      saves(t);
    }
  });

  it("never waits for a clock", () => {
    for (const id of [OLIVES, GRAPES, WOOL]) {
      expect(pack.items[id].regrow, id).toBeUndefined();
      expect(pack.items[id].locked, id).toBeUndefined();
      expect(pack.items[id].home, id).toBe(pack.items[id].holder);
    }
  });
});

describe("the guard's Wine", () => {
  it("is the one Wine, made at the press", () => {
    const want = greekStart().actors["greek-guard"].want;
    expect(want).toMatchObject({ kind: "item", target: WINE });
    expect(matchesWantedItem(want, WINE)).toBe(true);
    const t = standAt("greek-gate", WINE);
    expect(cardPlay(t.s, [WINE, "greek-guard"]).action).toMatchObject({ kind: "give" });
    t.give(WINE, "guard");
    expect(at(t, WINE)).toBe("greek-guard");
  });
});

describe("the chains are plain pack data", () => {
  const item = (id) => pack.items[id];
  it("keeps one card per made good, waiting with its maker", () => {
    expect(item(PRESS)).toBeUndefined();
    expect(item(OIL).locked).toBeUndefined();
    expect(item(OIL).home).toBe("greek-colonus");
    expect(item(WINE).locked).toEqual({ by: PRESSER, consumes: [GRAPES] });
    expect(item(LINEN).locked).toEqual({ by: WEAVER, consumes: [WOOL, LOOM] });
    expect(Object.values(pack.items).filter((i) => i.type === WINE)).toEqual([]);
    expect(item(LOOM).locked.consumes).toEqual([BREAD]);
    expect(item(WINE).home).toBe(MARKET);
    for (const id of [LINEN, LOOM]) expect(item(id).home).toBe(HOUSE);
    for (const name of ["Grapes", "Loom", "Wine", "Olive Oil", "Linen", "Olives", "Wool"])
      expect(Object.values(pack.items).filter((i) => i.name === name)).toHaveLength(1);
    expect(Object.values(pack.items).filter((i) => i.name === "Press")).toEqual([]);
    expect(item("greek-oil-flask").refuels).toBe("lamp");
  });

  it("names each new play from its cards, with no authored words", () => {
    const chain = pack.choices.filter((c) =>
      /^greek-(press|loom)-|^greek-acharnae-press-wine$|^greek-shroud-polynices-woven$/u.test(c.id),
    );
    expect(chain.map((c) => c.id)).toEqual([
      "greek-loom-bread-upkeep",
      "greek-loom-figs-upkeep",
      "greek-shroud-polynices-woven",
    ]);
    for (const c of chain)
      for (const field of ["label", "text", "textTemplate", "summary"])
        expect(c[field], `${c.id} ${field}`).toBeUndefined();
    for (const id of [GRAPES, LOOM, WINE])
      expect(pack.items[id].seed, id).toBeUndefined();
  });

  it("stays inside the pack's budgets", () => {
    const active = pack.choices.filter((c) => !c.archived).length;
    expect(active).toBeLessThanOrEqual(272);
    expect(Object.keys(pack.items).length).toBeLessThanOrEqual(256);
  });
});
