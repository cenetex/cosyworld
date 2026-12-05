import { describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { matchesWantedItem } from "../v2/card-game/want.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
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
const WINE_PRESS = "greek-wine-press";
const OLIVE_PRESS = "greek-olive-press";
const LOOM = "greek-loom";
const MARKET = "greek-acharnae";
const FARM = "greek-attic-farm";
const HOUSE = "greek-trachis";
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

it("uses the starter Oil and Linen in the rite, then makes replacements from raw goods", () => {
  const t = traveler(greekStart());
  t.take(WINE).act("eat", { item: WINE });
  t.move("well").take("water-jar").move("courtyard").give("water-jar", "baker");
  t.take(BREAD).act("ask", { item: "greek-household-token" });
  t.move("gate").talk("antigone");
  t.move("sanctuary").give("household-token", "ismene").take(FIGS);
  t.walkWith("ismene", "palace").talk("creon");
  t.move(t.s.actors["greek-guard"].place);
  t.s.actors["greek-antigone"].trust.vale = 2;
  worldLife.on = true;
  try {
    t.give("creon-writ", "guard").waitForDeparture("guard", "gate");
    if (t.s.actors["greek-antigone"].place === "greek-gate")
      t.act("accompany", { target: "greek-antigone", destination: "greek-battlefield" });
    else t.move("battlefield");
    expect(t.s.actors["greek-antigone"].place).toBe("greek-battlefield");
  } finally {
    worldLife.on = false;
  }
  t.act("eat", { item: BREAD }).act("eat", { item: FIGS });
  t.move("piraeus").take(LINEN).move("courtyard").take(OIL);
  t.move("gate").take("shovel").move("battlefield");
  worldLife.on = true;
  try {
    for (let n = 0; n < 48 && !legalActions(t.s).some(
      (a) => a.kind === "talk" && a.target === "greek-polynices-shade",
    ); n++) t.act("wait");
    t.talk("polynices-shade").move("polynices-hollow");
    for (const item of [OIL, LINEN, "greek-shovel"]) {
      for (let n = 0; n < 48 && !legalActions(t.s).some(
        (a) => a.kind === "give" && a.item === item && a.target === "greek-antigone",
      ); n++) t.act("wait");
      t.give(item, "antigone");
    }
  } finally {
    worldLife.on = false;
  }
  expect(t.s.packs[PACK].flags["greek-burial-performed"]).toBe(true);
  for (const id of [OIL, LINEN]) expect(used(t, id)).toBe(true);
  expect(at(t, OIL)).toBe(pack.items[OIL].holder);
  expect(at(t, LINEN)).toBe(pack.items[LINEN].holder);
  saves(t);

  t.move("athens").take(OLIVES).move(OLIVE_PRESS);
  expect(cardPlay(t.s, [OLIVES, OLIVE_PRESS]).action.label).toBe("Press");
  t.drop(OLIVES);
  back(t, OIL, OLIVE_PRESS);
  back(t, OLIVES, "greek-athens");
  t.move("attic-farm").take(GRAPES).move(WINE_PRESS).drop(GRAPES);
  back(t, WINE, WINE_PRESS);
  back(t, GRAPES, FARM);
  t.move(WOOL_HOME).take(WOOL).move(HOUSE).give(WOOL, WEAVER);
  back(t, LINEN, HOUSE);
  back(t, WOOL, WOOL_HOME);
  expect(used(t, LOOM)).toBe(true);
  for (const [output, input] of [[OIL, OLIVES], [WINE, GRAPES]]) {
    const receipt = t.s.log.findLast((entry) => entry.verb === "craft" && entry.itemId === output);
    expect(receipt.consumedIds).toContain(input);
  }
  expect(receipts(t)["greek-trachis-weave-linen"]).toBe(t.s.turn);
  saves(t);
}, 240_000);

describe("a raw good goes back to its source the moment it is used", () => {
  it("returns from the press's place and the loom, given or laid", () => {
    for (const [raw, source, good, tool, place, maker] of [
      [GRAPES, FARM, WINE, null, WINE_PRESS, "vale"],
      [OLIVES, "greek-athens", OIL, null, OLIVE_PRESS, "vale"],
      [WOOL, WOOL_HOME, LINEN, LOOM, HOUSE, WEAVER],
    ])
      for (const verb of tool ? ["give", "drop"] : ["drop"]) {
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
    expect(item("greek-press")).toBeUndefined();
    expect(item(OIL).locked).toEqual({ by: OLIVE_PRESS, consumes: [OLIVES] });
    expect(item(OIL).home).toBe(OLIVE_PRESS);
    expect(item(WINE).locked).toEqual({ by: WINE_PRESS, consumes: [GRAPES] });
    expect(item(LINEN).locked).toEqual({ by: WEAVER, consumes: [WOOL, LOOM] });
    expect(Object.values(pack.items).filter((i) => i.type === WINE)).toEqual([]);
    expect(item(LOOM).locked.consumes).toEqual([BREAD]);
    expect(item(WINE).home).toBe(WINE_PRESS);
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
