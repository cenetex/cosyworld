import { beforeAll, describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { matchesWantedItem } from "../v2/card-game/want.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const OIL = "greek-acharnae-oil";
const WINE = "greek-wine-skin";
const LINEN = "greek-trachis-linen";
const BREAD = "greek-bread";
const FIGS = "greek-figs";
const WATER = "greek-water-jar";
const OLIVES = "greek-acharnae-olives";
const GRAPES = "greek-grapes";
const WOOL = "greek-wool-bale";
const PRESS = "greek-press";
const LOOM = "greek-loom";
const SHOVEL = "greek-shovel";
const MARKET = "greek-acharnae";
const FARM = "greek-attic-farm";
const ALTAR = "greek-thetis";
const HOUSE = "greek-trachis";
const SANCTUARY = "greek-sanctuary";
const HOLLOW = "greek-polynices-hollow";
const PRESSER = "greek-story-aristophanes-acharnians-first";
const WEAVER = "greek-story-sophocles-women-of-trachis-first";
const HOST = "greek-quay-host";

const pack = packDefinition(PACK);
const used = (t, id) => t.s.usedUp.includes(id);
const at = (t, id) => t.s.items[id].holder;
const flags = (t) => t.s.packs[PACK].flags;
const receipts = (t) => t.s.packs[PACK].receipts;
const offers = (t, item, target) =>
  legalActions(t.s).some(
    (a) => a.kind === "give" && a.item === item && a.target === target,
  );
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

function tally(t) {
  const made = { [OIL]: 0, [WINE]: 0, [LINEN]: 0 };
  const hand = (item, who, good) => {
    const before = used(t, good);
    t.give(item, who);
    const came = before && !used(t, good);
    if (came) made[good] += 1;
    return came;
  };
  return { made, hand };
}

describe("two of each rite good are made from a fresh world", () => {
  let t, made, hand;
  const order = [];

  beforeAll(() => {
    t = traveler(greekStart());
    ({ made, hand } = tally(t));

    t.move("well").take(WATER).move("courtyard").give(WATER, "baker");
    t.take(BREAD).act("ask", { item: "greek-household-token" });
    t.move("gate").talk("antigone");
    t.move("sanctuary").take(FIGS).give("household-token", "ismene");
    t.walkWith("ismene", "palace").talk("creon");
    t.move(t.s.actors["greek-guard"].place);
    // Escort her across while the guard is actually away. The production
    // journey must not strand her behind a guard who returns during making.
    t.s.actors["greek-antigone"].trust.vale = 2;
    worldLife.on = true;
    try {
      t.give("creon-writ", "guard").waitForDeparture("guard", "gate");
      if (t.s.actors["greek-antigone"].place === "greek-gate")
        t.act("accompany", {
          target: "greek-antigone",
          destination: "greek-battlefield",
        });
      else t.move("battlefield");
      expect(t.s.actors["greek-antigone"].place).toBe("greek-battlefield");
    } finally {
      worldLife.on = false;
    }
    expect(t.hands()).toEqual([BREAD, FIGS]);

    t.move("battlefield", "eleusis", "thetis").take(WOOL).move("trachis");
    expect(used(t, LINEN)).toBe(true);
    expect(at(t, LOOM)).toBe(HOUSE);
    expect(hand(WOOL, WEAVER, LINEN)).toBe(true);
    order.push("linen 1");
    back(t, WOOL, ALTAR);
    expect(at(t, LINEN)).toBe(HOUSE);
    expect(used(t, LOOM)).toBe(true);
    saves(t);
    t.give(FIGS, WEAVER);
    expect(receipts(t)["greek-loom-figs-upkeep"]).toBe(t.s.turn);
    back(t, FIGS, SANCTUARY);
    back(t, LOOM, HOUSE);
    t.take(LINEN);

    spend(t, WINE);
    t.move("attic-farm").take(GRAPES).move("acharnae");
    expect(at(t, PRESS)).toBe(MARKET);
    expect(hand(GRAPES, PRESSER, WINE)).toBe(true);
    order.push("wine 1");
    back(t, GRAPES, FARM);
    expect(at(t, WINE)).toBe(MARKET);
    expect(used(t, PRESS)).toBe(false);
    saves(t);

    t.give(BREAD, PRESSER);
    expect(receipts(t)["greek-press-bread-upkeep"]).toBeUndefined();
    expect(at(t, BREAD)).toBe("vale");
    t.take(OLIVES);
    expect(hand(OLIVES, PRESSER, OIL)).toBe(true);
    order.push("oil 1");
    back(t, OLIVES, MARKET);
    expect(used(t, PRESS)).toBe(true);
    t.give(BREAD, PRESSER);
    expect(receipts(t)["greek-press-bread-upkeep"]).toBe(t.s.turn);
    expect(used(t, BREAD)).toBe(true);
    back(t, PRESS, MARKET);
    saves(t);

    t.take(OIL).take(WINE).act("eat", { item: WINE });
    expect(used(t, WINE)).toBe(true);
    expect(at(t, WINE)).toBe(pack.items[WINE].holder);
  }, 240_000);

  it("weaves the first Linen, makes the first Wine, and presses the first Oil", () => {
    expect(made).toEqual({ [OIL]: 1, [WINE]: 1, [LINEN]: 1 });
    expect(t.hands()).toEqual([OIL, LINEN].sort());
    saves(t);
  });

  it("completes the Polynices rite with the pressed Oil and the woven Linen", () => {
    t.move("gate").take("shovel").move("battlefield");
    worldLife.on = true;
    try {
      for (let i = 0; i < 48 && !legalActions(t.s).some(
        (a) => a.kind === "talk" && a.target === "greek-polynices-shade",
      ); i++) t.act("wait");
      t.talk("polynices-shade").move("polynices-hollow");
      for (const item of [OIL, LINEN, SHOVEL]) {
        for (let i = 0; i < 48 && !offers(t, item, "greek-antigone"); i++)
          t.act("wait");
        t.give(item, "antigone");
      }
    } finally {
      worldLife.on = false;
    }
    expect(flags(t)["greek-burial-performed"]).toBe(true);
    expect(receipts(t)["greek-anoint-polynices"]).toBeDefined();
    expect(receipts(t)["greek-shroud-polynices-woven"]).toBeDefined();
    expect(receipts(t)["greek-shroud-polynices"]).toBeUndefined();
    for (const [id, maker] of [[OIL, MARKET], [LINEN, HOUSE]]) {
      expect(used(t, id)).toBe(true);
      expect(at(t, id)).toBe(maker);
      expect(t.s.gone ?? []).not.toContain(id);
    }
    expect(t.s.gone ?? []).not.toContain("cloth");
    expect(at(t, SHOVEL)).toBe(HOLLOW);
    saves(t);
  }, 240_000);

  it("makes the second Wine from Grapes alone, and Figs wait for a spent Press", () => {
    t.move("battlefield", "gate", "well").take(WATER).move("sanctuary").take(FIGS);
    t.move("gate", "battlefield", "eleusis", at(t, GRAPES)).take(GRAPES);
    t.move("acharnae");
    expect([OIL, WINE].every((id) => used(t, id))).toBe(true);
    expect(used(t, PRESS)).toBe(false);

    expect(hand(GRAPES, PRESSER, WINE)).toBe(true);
    order.push("wine 2");
    back(t, GRAPES, FARM);
    expect(used(t, PRESS)).toBe(false);
    t.give(FIGS, PRESSER);
    expect(receipts(t)["greek-press-figs-upkeep"]).toBeUndefined();
    expect(at(t, FIGS)).toBe("vale");
    saves(t);
  }, 240_000);

  it("presses the second Oil, then pays the Press with Figs", () => {
    t.move("piraeus").give(WATER, HOST).take(BREAD);
    t.move("acharnae").take(OLIVES);
    expect(hand(OLIVES, PRESSER, OIL)).toBe(true);
    order.push("oil 2");
    back(t, OLIVES, MARKET);
    back(t, OIL, MARKET);
    expect(used(t, PRESS)).toBe(true);
    t.take(OLIVES);
    expect(hand(OLIVES, PRESSER, OIL)).toBe(false);
    expect(declined(t)).toBe(true);
    t.drop(OLIVES);
    t.give(FIGS, PRESSER);
    expect(receipts(t)["greek-press-figs-upkeep"]).toBe(t.s.turn);
    back(t, FIGS, SANCTUARY);
    back(t, PRESS, MARKET);
    saves(t);
  }, 240_000);

  it("weaves the second Linen on the Loom the Figs paid for, then waits for food", () => {
    t.move("thetis").take(WOOL).move("trachis");
    expect(hand(WOOL, WEAVER, LINEN)).toBe(true);
    order.push("linen 2");
    back(t, WOOL, ALTAR);
    back(t, LINEN, HOUSE);
    expect(used(t, LOOM)).toBe(true);

    spend(t, LINEN);
    t.move("thetis").take(WOOL).move("trachis");
    expect(hand(WOOL, WEAVER, LINEN)).toBe(false);
    expect(declined(t)).toBe(true);
    t.drop(WOOL);
    expect(used(t, LINEN)).toBe(true);
    expect(at(t, WOOL)).toBe(HOUSE);

    expect(made).toEqual({ [OIL]: 2, [WINE]: 2, [LINEN]: 2 });
    expect(order).toEqual([
      "linen 1",
      "wine 1",
      "oil 1",
      "wine 2",
      "oil 2",
      "linen 2",
    ]);
    saves(t);
  }, 240_000);
});

describe("a raw good goes back to its source the moment it is used", () => {
  it("returns from the press and the loom, given or laid", () => {
    for (const [raw, source, good, tool, place, maker] of [
      [OLIVES, MARKET, OIL, PRESS, MARKET, PRESSER],
      [GRAPES, FARM, WINE, null, MARKET, PRESSER],
      [WOOL, ALTAR, LINEN, LOOM, HOUSE, WEAVER],
    ])
      for (const verb of ["give", "drop"]) {
        const t = spend(standAt(place, raw), good);
        if (verb === "give") t.give(raw, maker);
        else t.drop(raw);
        back(t, good, place);
        back(t, raw, source);
        if (tool) expect(used(t, tool)).toBe(true);
        else expect(used(t, PRESS)).toBe(false);
        if (verb === "drop")
          expect(t.s.log.findLast((e) => e.verb === "craft")).toMatchObject({
            actorId: maker,
            itemId: good,
            consumedIds: expect.arrayContaining([raw, ...(tool ? [tool] : [])]),
          });
        saves(t);
      }
  });

  it("feeds either maker with Bread or Figs, and only when the tool is spent", () => {
    for (const [tool, place, maker, stem] of [
      [PRESS, MARKET, PRESSER, "greek-press"],
      [LOOM, HOUSE, WEAVER, "greek-loom"],
    ])
      for (const [food, kind] of [
        [BREAD, "bread"],
        [FIGS, "figs"],
      ]) {
        const ready = standAt(place, food).give(food, maker);
        expect(receipts(ready)[`${stem}-${kind}-upkeep`]).toBeUndefined();
        expect(at(ready, food)).toBe("vale");
        const t = spend(ready, tool).give(food, maker);
        expect(receipts(t)[`${stem}-${kind}-upkeep`]).toBe(t.s.turn);
        expect(at(t, food)).not.toBe("vale");
        back(t, tool, place);
        saves(t);
      }
  });

  it("leaves a spent Press alone until its maker is fed", () => {
    const t = spend(standAt(MARKET, OLIVES), PRESS, OIL).give(OLIVES, PRESSER);
    for (let i = 0; i < 40; i++) t.act("wait");
    expect(used(t, PRESS)).toBe(true);
    expect(used(t, OIL)).toBe(true);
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
    expect(want).toMatchObject({ kind: "item", target: "greek-wine-skin" });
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
    expect(item(OIL).locked).toEqual({ by: PRESSER, consumes: ["greek-agora-olives", PRESS] });
    expect(item(WINE).locked).toEqual({ by: PRESSER, consumes: [GRAPES] });
    expect(item(LINEN).locked).toEqual({ by: WEAVER, consumes: [WOOL, LOOM] });
    expect(item(OIL).type).toBe("greek-oil-flask");
    expect(Object.values(pack.items).filter((i) => i.type === WINE)).toEqual([]);
    expect(item(LINEN).type).toBe("greek-shelter-blanket");
    for (const id of [PRESS, LOOM])
      expect(item(id).locked.consumes).toEqual([BREAD]);
    for (const id of [OIL, WINE, PRESS]) expect(item(id).home).toBe(MARKET);
    for (const id of [LINEN, LOOM]) expect(item(id).home).toBe(HOUSE);
    for (const name of ["Grapes", "Press", "Loom", "Wine"])
      expect(Object.values(pack.items).filter((i) => i.name === name)).toHaveLength(1);
    expect(item("greek-oil-flask").refuels).toBe("lamp");
  });

  it("names each new play from its cards, with no authored words", () => {
    const chain = pack.choices.filter((c) =>
      /^greek-(press|loom)-|^greek-acharnae-press-wine$|^greek-shroud-polynices-woven$/u.test(c.id),
    );
    expect(chain.map((c) => c.id)).toEqual([
      "greek-press-bread-upkeep",
      "greek-press-figs-upkeep",
      "greek-loom-bread-upkeep",
      "greek-loom-figs-upkeep",
      "greek-shroud-polynices-woven",
    ]);
    for (const c of chain)
      for (const field of ["label", "text", "textTemplate", "summary"])
        expect(c[field], `${c.id} ${field}`).toBeUndefined();
    for (const id of [GRAPES, PRESS, LOOM, WINE])
      expect(pack.items[id].seed, id).toBeUndefined();
  });

  it("stays inside the pack's budgets", () => {
    const active = pack.choices.filter((c) => !c.archived).length;
    expect(active).toBeLessThanOrEqual(272);
    expect(Object.keys(pack.items).length).toBeLessThanOrEqual(256);
  });
});
