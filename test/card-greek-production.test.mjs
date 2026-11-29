import { beforeAll, describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import { burial, greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const OIL = "greek-oil-flask";
const WINE = "greek-wine-skin";
const CLOTH = "greek-cloth";
const BREAD = "greek-bread";
const FIGS = "greek-figs";
const WATER = "greek-water-jar";
const OLIVES = "greek-olives";
const GRAPES = "greek-grapes";
const WOOL = "greek-wool";
const PRESS = "greek-press";
const LOOM = "greek-loom";
const FARM = "greek-attic-farm";
const PHTHIA = "greek-thetis";
const PRESSER = "greek-story-aristophanes-wealth-first";
const WEAVER = "greek-story-euripides-andromache-first";
const HOST = "greek-quay-host";
const HOLLOW = "greek-polynices-hollow";

const pack = packDefinition(PACK);
const used = (t, id) => t.s.usedUp.includes(id);
const at = (t, id) => t.s.items[id].holder;
const flags = (t) => t.s.packs[PACK].flags;
const receipts = (t) => t.s.packs[PACK].receipts;
const offers = (t, item, target) =>
  legalActions(t.s).some(
    (a) => a.kind === "give" && a.item === item && a.target === target,
  );
// A spent good rests where a loaded save lays it: the save round-trips.
const saves = (t) => expect(decodeSave(encodeSave(t.s))).toEqual(t.s);
// A thing that regrows comes back at its home with the next dawn.
const until = (t, ready, limit = 60) => {
  for (let i = 0; i < limit && !ready(); i++) t.act("wait");
  expect(ready()).toBe(true);
  return t;
};
const regrown = (t, id) => until(t, () => !used(t, id));

// The traveler keeps a tally of each batch a maker sets down.
function maker(t) {
  const made = { [OIL]: 0, [WINE]: 0, [CLOTH]: 0 };
  // Give `item` to `who`; count `good` when the gift brings it into play.
  const hand = (item, who, good) => {
    const before = used(t, good);
    t.give(item, who);
    if (before && !used(t, good)) made[good] += 1;
    return before && !used(t, good);
  };
  return { made, hand };
}

describe("the five consumables move through their chains", () => {
  let t, made, hand;
  const log = [];
  const note = (what) => log.push([what, t.s.turn]);

  beforeAll(() => {
    t = traveler(greekStart());
    ({ made, hand } = maker(t));

    // Thebes: the first loaf buys the decree, the decree the writ, and the
    // gate opens. The starting Wine is drunk; the starting Oil waits at the gate.
    t.move("well").take(WATER).move("courtyard").give(WATER, "baker");
    t.take(BREAD).take(OIL);
    t.move("gate").trade(BREAD, "guard", "decree").drop(OIL);
    t.take(WINE).act("eat", { item: WINE });
    expect(used(t, WINE)).toBe(true);
    t.move("palace").trade("decree", "creon", "creon-writ");
    t.move("sanctuary").take(FIGS).move("palace", "well").take(WATER);
    t.move("courtyard", "gate").waitFor("guard").give("creon-writ", "guard");

    // Piraeus: Thaleia bakes the one loaf again for Water.
    t.move("battlefield", "cithaeron", "eleusis", "athens", "piraeus");
    t.give(WATER, HOST).take(BREAD);

    // Thessaly: Wool from Pherae, the Loom at Thetis's altar.
    t.move("athens", "pherae").take(WOOL).move("thetis");
    expect(used(t, CLOTH)).toBe(true);
    expect(at(t, LOOM)).toBe(PHTHIA);
    expect(hand(WOOL, WEAVER, CLOTH)).toBe(true);
    note("cloth 1");
    expect(at(t, CLOTH)).toBe(PHTHIA);
    expect(used(t, LOOM)).toBe(true);
    expect(used(t, WOOL)).toBe(true);
    t.take(CLOTH);
    // The Loom has made its batch. Figs given to the weaver ready it again.
    expect(receipts(t)["greek-loom-figs-upkeep"]).toBeUndefined();
    t.give(FIGS, WEAVER);
    expect(receipts(t)["greek-loom-figs-upkeep"]).toBe(t.s.turn);
    expect(used(t, FIGS)).toBe(true);
    expect(at(t, LOOM)).toBe(PHTHIA);

    // Attica: Grapes from Acharnae go through the Press while it is fresh.
    t.move("pherae", "athens", "eleusis", "attic-farm", "acharnae");
    t.take(GRAPES).move("attic-farm");
    expect(at(t, PRESS)).toBe(FARM);
    expect(hand(GRAPES, PRESSER, WINE)).toBe(true);
    note("wine 1");
    expect(at(t, WINE)).toBe(FARM);
    expect(used(t, PRESS)).toBe(true);
    // Bread given to the presser readies the Press for another batch.
    t.give(BREAD, PRESSER);
    expect(receipts(t)["greek-press-bread-upkeep"]).toBe(t.s.turn);
    expect(used(t, BREAD)).toBe(true);
    expect(at(t, PRESS)).toBe(FARM);
    t.take(WINE).act("eat", { item: WINE });
  }, 120_000);

  it("weaves the first Cloth and presses the first Wine without upkeep", () => {
    expect(made).toEqual({ [OIL]: 0, [WINE]: 1, [CLOTH]: 1 });
    expect(t.hands()).toEqual([CLOTH]);
    expect(used(t, WINE)).toBe(true);
    saves(t);
  });

  it("completes the Polynices rite with the starting Oil and Greek-made Cloth", () => {
    t.move("eleusis", "cithaeron", "battlefield", "gate").take(OIL).take("shovel");
    // Antigone walks to the Hollow by the world's own life.
    worldLife.on = true;
    try {
      burial(t, [OIL, CLOTH, "greek-shovel"]);
    } finally {
      worldLife.on = false;
    }
    expect(flags(t)["greek-burial-performed"]).toBe(true);
    expect(receipts(t)["greek-shroud-polynices-woven"]).toBeDefined();
    expect(receipts(t)["greek-shroud-polynices"]).toBeUndefined();
    // Both rite goods are spent and wait for their makers.
    expect(used(t, OIL)).toBe(true);
    expect(used(t, CLOTH)).toBe(true);
    expect(t.s.gone ?? []).not.toContain(OIL);
    expect(t.s.gone ?? []).not.toContain(CLOTH);
    // The hub's Black cloth was never needed.
    expect(t.s.items.cloth.holder).toBe("moth");
    expect(at(t, "greek-shovel")).toBe(HOLLOW);
    saves(t);
  }, 120_000);

  it("presses one thing at a time, and a further batch costs Bread or Figs", () => {
    t.move("battlefield", "gate", "courtyard", "well").take(WATER);
    t.move("palace", "sanctuary");
    regrown(t, FIGS).take(FIGS);
    t.move("palace", "well", "courtyard", "gate", "battlefield");
    t.move("cithaeron", "eleusis", "attic-farm").drop(WATER);
    t.move("colonus").take(OLIVES).move("attic-farm", "acharnae");
    regrown(t, GRAPES).take(GRAPES).move("attic-farm");
    expect(t.hands()).toEqual([FIGS, GRAPES, OLIVES]);
    expect([OIL, WINE].every((id) => used(t, id))).toBe(true);
    expect(at(t, PRESS)).toBe(FARM);

    // One Press, fed once: it makes the Oil and has nothing left for the Wine.
    expect(offers(t, OLIVES, PRESSER) && offers(t, GRAPES, PRESSER)).toBe(true);
    expect(hand(OLIVES, PRESSER, OIL)).toBe(true);
    note("oil 1");
    expect(used(t, PRESS)).toBe(true);
    expect(hand(GRAPES, PRESSER, WINE)).toBe(false);
    expect(at(t, GRAPES)).toBe("vale");
    expect(used(t, WINE)).toBe(true);
    expect(t.s.log.at(-1).accepted).toBe(false);

    // Figs feed the presser; only then does the second Wine come.
    t.give(FIGS, PRESSER);
    expect(receipts(t)["greek-press-figs-upkeep"]).toBe(t.s.turn);
    expect(hand(GRAPES, PRESSER, WINE)).toBe(true);
    note("wine 2");
    expect(used(t, PRESS)).toBe(true);
    expect(made).toEqual({ [OIL]: 1, [WINE]: 2, [CLOTH]: 1 });
    saves(t);
  }, 120_000);

  it("spends the first Oil on the Argive urn and pays Bread for the second", () => {
    // Aethra's urn takes the Oil and Theseus's truce: the second of the dead.
    t.take(OIL).take(WATER).move("eleusis").give(OIL, "aethra");
    t.take("burial-petition").move("athens").waitFor("theseus");
    t.trade("burial-petition", "theseus", "olive-branch");
    t.move("piraeus").give(WATER, HOST).take(BREAD);
    t.move("athens", "eleusis").give("olive-branch", "aethra");
    expect(used(t, "greek-ash-urn")).toBe(false);
    expect(used(t, OIL)).toBe(true);

    t.move("attic-farm", "colonus");
    regrown(t, OLIVES).take(OLIVES).move("attic-farm");
    // Without upkeep the spent Press turns the Olives away.
    expect(hand(OLIVES, PRESSER, OIL)).toBe(false);
    expect(at(t, OLIVES)).toBe("vale");
    t.give(BREAD, PRESSER);
    expect(hand(OLIVES, PRESSER, OIL)).toBe(true);
    note("oil 2");
    expect(at(t, OIL)).toBe(FARM);
    saves(t);
  }, 120_000);

  it("weaves the second Cloth on the Loom the Figs paid for", () => {
    t.move("eleusis", "athens", "pherae");
    regrown(t, WOOL).take(WOOL).move("thetis");
    expect(at(t, LOOM)).toBe(PHTHIA);
    expect(hand(WOOL, WEAVER, CLOTH)).toBe(true);
    note("cloth 2");
    expect(used(t, LOOM)).toBe(true);
    // With the Loom spent and nothing to eat, more Wool is turned away.
    t.move("pherae");
    regrown(t, WOOL).take(WOOL).move("thetis");
    expect(offers(t, WOOL, WEAVER)).toBe(true);
    t.give(WOOL, WEAVER);
    expect(t.s.log.at(-1).accepted).toBe(false);

    expect(made).toEqual({ [OIL]: 2, [WINE]: 2, [CLOTH]: 2 });
    expect([OIL, WINE, CLOTH].every((id) => !used(t, id))).toBe(true);
    expect(log.map(([what]) => what)).toEqual([
      "cloth 1",
      "wine 1",
      "oil 1",
      "wine 2",
      "oil 2",
      "cloth 2",
    ]);
    saves(t);
  }, 120_000);
});

describe("the chains are plain pack data", () => {
  const item = (id) => pack.items[id];
  it("keeps one card per good, homed with its maker", () => {
    expect(item(OIL).locked).toEqual({ by: PRESSER, consumes: [OLIVES, PRESS] });
    expect(item(WINE).locked).toEqual({ by: PRESSER, consumes: [GRAPES, PRESS] });
    expect(item(CLOTH).locked).toEqual({ by: WEAVER, consumes: [WOOL, LOOM] });
    for (const id of [PRESS, LOOM])
      expect(item(id).locked.consumes).toEqual([BREAD]);
    for (const id of [OIL, WINE, PRESS]) expect(item(id).home).toBe(FARM);
    for (const id of [CLOTH, LOOM]) expect(item(id).home).toBe(PHTHIA);
    for (const id of [OLIVES, GRAPES, WOOL]) expect(item(id).regrow).toBe("dawn");
    expect(Object.values(pack.items).filter((i) => i.name === "Cloth")).toHaveLength(1);
  });

  it("names each chain play from its cards, with no authored words", () => {
    const chain = pack.choices.filter((c) =>
      /^greek-(press|loom)-|^greek-shroud-polynices-woven$/u.test(c.id),
    );
    expect(chain).toHaveLength(8);
    for (const c of chain)
      for (const field of ["label", "text", "textTemplate", "summary"])
        expect(c[field], `${c.id} ${field}`).toBeUndefined();
  });

  it("lets the living value the rite goods", () => {
    const valued = (good) =>
      Object.keys(pack.avatars).filter((id) => pack.avatars[id].values?.[good] >= 2);
    expect(valued(OIL)).toEqual(expect.arrayContaining([PRESSER, "greek-market-neighbor", "greek-aethra"]));
    expect(valued(WINE)).toEqual(expect.arrayContaining([PRESSER, "greek-guard", "greek-shipmaster"]));
    const t = traveler(greekStart());
    t.move("gate").take(WINE);
    expect(cardPlay(t.s, [WINE, "greek-guard"]).action).toMatchObject({ kind: "give" });
    t.give(WINE, "greek-guard");
    expect(at(t, WINE)).toBe("greek-guard");
    expect(entityActive(t.s, WINE)).toBe(true);
  });
});
