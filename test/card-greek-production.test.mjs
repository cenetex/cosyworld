import { describe, expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { useUp } from "../v2/card-game/item-use.mjs";
import { entityActive, packDefinition, returnPlace } from "../v2/card-game/pack-registry.mjs";
import { boxesAt } from "../v2/card-game/world/boxes.mjs";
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
const DEIANEIRA = "greek-story-sophocles-women-of-trachis-first";
const JOCASTA = "greek-story-euripides-phoenician-women-first";
const PENELOPE = "greek-penelope";
const STRING = "greek-bowstring";
const ROPE = "willows-rope";
const PAGASAE = "greek-pagasae";
const MARKET = "greek-acharnae";
const FARM = "greek-attic-farm";
const HOUSE = "greek-trachis";
const AWAY = "greek-corinth";

const pack = packDefinition(PACK);
const used = (t, id) => t.s.usedUp.includes(id);
const at = (t, id) => t.s.items[id].holder;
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

  it("weaves spent Linen with Deianeira and the portable Loom, using offered Wool", () => {
    const t = standAt(AWAY, WOOL, LOOM).act("wait");
    expect(at(t, LINEN)).toBe("greek-piraeus");
    expect(at(t, WOOL)).toBe("vale");
    spend(t, LINEN).act("wait");
    expect(used(t, LINEN)).toBe(true);
    t.s.actors[DEIANEIRA].place = AWAY;
    t.act("wait");
    expect(at(t, WOOL)).toBe("vale");
    t.give(WOOL, DEIANEIRA);
    expect(used(t, LINEN)).toBe(false);
    expect(t.s.log.findLast((e) => e.verb === "craft")).toMatchObject({ itemId: LINEN, locationId: AWAY, holderId: AWAY });
    back(t, WOOL, WOOL_HOME);
    expect(pack.items[WOOL].returnsTo).not.toContain(AWAY);
    expect(at(t, LOOM)).toBe("vale");
    expect(used(t, LOOM)).toBe(false);
    saves(t);
  });

  it("makes the first Bowstring with Penelope at Pagasae from fresh stock", () => {
    const t = traveler(greekStart());
    expect(used(t, STRING)).toBe(true);
    t.move(HOUSE).take(LOOM).move(WOOL_HOME).take(WOOL);
    t.move(PAGASAE).give(WOOL, PENELOPE);
    expect(used(t, STRING)).toBe(false);
    expect(t.s.log.findLast((e) => e.verb === "craft")).toMatchObject({
      actorId: PENELOPE, itemId: STRING, holderId: PAGASAE, consumedIds: [WOOL],
    });
    expect(at(t, LOOM)).toBe("vale");
    saves(t);
  });

  it("moves the closed card with Penelope and shows which handover opens it", () => {
    const t = spend(standAt(HOUSE, WOOL), STRING);
    t.s.actors[PENELOPE].place = AWAY;
    const box = () => boxesAt(t.s, AWAY).find((b) => b.id === STRING);
    expect(box().want).toMatchObject({ target: LOOM, step: { verb: "bring", at: AWAY } });
    t.s.items[LOOM].holder = AWAY;
    expect(box().want).toMatchObject({ target: WOOL, step: { verb: "give", to: PENELOPE } });
    expect(boxesAt(t.s, HOUSE).find((b) => b.id === STRING)).toBeUndefined();
  });

  it("leaves a fresh supply of Wool alone when it returns beside two weavers", () => {
    const start = greekStart(), field = returnPlace({ ...start, turn: start.turn + 1 }, WOOL);
    const t = standAt(field, WOOL, LOOM);
    for (const maker of [PENELOPE, DEIANEIRA]) t.s.actors[maker].place = field;
    spend(t, LINEN).give(WOOL, PENELOPE);
    expect(at(t, WOOL)).toBe(field);
    expect(used(t, STRING)).toBe(false);
    expect(used(t, LINEN)).toBe(true);
    t.act("wait");
    expect(at(t, WOOL)).toBe(field);
    expect(used(t, LINEN)).toBe(true);
    t.take(WOOL).drop(WOOL);
    expect(used(t, LINEN)).toBe(false);
    saves(t);
  });

  it("lets the player choose the weaver when all three can work at the same Loom", () => {
    const t = standAt(HOUSE, WOOL);
    for (const maker of [PENELOPE, JOCASTA]) t.s.actors[maker].place = HOUSE;
    useUp(t.s, ROPE, "willows-camp");
    spend(t, LINEN, STRING).drop(WOOL);
    expect(used(t, LINEN)).toBe(true);
    expect(used(t, STRING)).toBe(true);
    expect(used(t, ROPE)).toBe(true);
    t.take(WOOL).give(WOOL, PENELOPE);
    back(t, STRING, HOUSE);
    expect(used(t, LINEN)).toBe(true);
    expect(used(t, ROPE)).toBe(true);
    expect(at(t, LOOM)).toBe(HOUSE);
    expect(t.s.log.findLast((e) => e.verb === "craft")).toMatchObject({
      actorId: PENELOPE, itemId: STRING, consumedIds: [WOOL],
    });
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
  // Penelope gathered the first Wool while the rite was underway.
  expect(at(t, WOOL)).toBe(PENELOPE);
  t.move(HOUSE).take(LOOM).move(t.s.actors[PENELOPE].place);
  expect(used(t, STRING)).toBe(false);
  t.move(at(t, WOOL)).take(WOOL).move(HOUSE).give(WOOL, DEIANEIRA);
  back(t, LINEN, HOUSE);
  back(t, WOOL, WOOL_HOME);
  expect(used(t, LOOM)).toBe(false);
  for (const [output, input] of [[OIL, OLIVES], [WINE, GRAPES]]) {
    const receipt = t.s.log.findLast((entry) => entry.verb === "craft" && entry.itemId === output);
    expect(receipt.consumedIds).toContain(input);
  }
  saves(t);
}, 240_000);

describe("a raw good goes back to its source the moment it is used", () => {
  it("returns from the press's place, laid", () => {
    for (const [raw, source, good, place] of [
      [GRAPES, FARM, WINE, WINE_PRESS],
      [OLIVES, "greek-athens", OIL, OLIVE_PRESS],
    ]) {
      const t = spend(standAt(place, raw), good).drop(raw);
      back(t, good, place);
      back(t, raw, source);
      expect(t.s.log.findLast((e) => e.verb === "craft")).toMatchObject({
        actorId: "vale",
        itemId: good,
        consumedIds: [raw],
      });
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
    expect(item(LINEN).locked).toEqual({ by: DEIANEIRA, tool: LOOM, consumes: [WOOL] });
    expect(item(STRING).locked).toEqual({
      by: PENELOPE, tool: LOOM, consumes: [WOOL],
      requires: [{ kind: "item_used_up", item: "greek-strung-bow" }],
    });
    expect(Object.values(pack.items).filter((i) => i.type === WINE)).toEqual([]);
    expect(item(LOOM).locked).toBeUndefined();
    expect(item(WINE).home).toBe(WINE_PRESS);
    expect(item(LINEN).home).toBeUndefined();
    expect(item(LOOM).home).toBe(HOUSE);
    for (const name of ["Grapes", "Loom", "Wine", "Olive Oil", "Linen", "Olives", "Wool"])
      expect(Object.values(pack.items).filter((i) => i.name === name)).toHaveLength(1);
    expect(Object.values(pack.items).filter((i) => i.name === "Press")).toEqual([]);
    expect(item("greek-oil-flask").refuels).toBe("lamp");
  });

  it("names each new play from its cards, with no authored words", () => {
    const chain = pack.choices.filter((c) =>
      /^greek-(press|loom)-|^greek-acharnae-press-wine$|^greek-shroud-polynices-woven$/u.test(c.id),
    );
    expect(chain.map((c) => c.id)).toEqual(["greek-shroud-polynices-woven"]);
    for (const c of chain)
      for (const field of ["label", "text", "textTemplate", "summary"])
        expect(c[field], `${c.id} ${field}`).toBeUndefined();
    for (const id of [GRAPES, WINE])
      expect(pack.items[id].seed, id).toBeUndefined();
    for (const maker of [JOCASTA, PENELOPE, DEIANEIRA])
      expect(pack.items[LOOM].seed).toContain(pack.avatars[maker].name);
  });

  it("uses up the one Linen at every burial but Polynices's Black cloth shroud", () => {
    const uses = (id) => pack.choices.find((c) => c.id === id).effects
      .filter((e) => e.kind === "retire_item").map((e) => [e.item, Boolean(e.forGood)]);
    for (const id of ["greek-ajax-bury-public", "greek-ajax-bury-household", "greek-ajax-bury-appeal",
      "greek-shroud-jocasta", "greek-shroud-polynices-woven",
      "greek-story-euripides-trojan-women-first-answer", "greek-story-euripides-trojan-women-second-answer",
      "greek-story-euripides-alcestis-first-answer"])
      expect(uses(id), id).toEqual([[LINEN, false]]);
    expect(uses("greek-shroud-polynices")).toEqual([["cloth", false]]);
    expect(item("greek-story-euripides-alcestis-object")).toBeUndefined();
  });

  it("stays inside the pack's budgets", () => {
    const active = pack.choices.filter((c) => !c.archived).length;
    expect(active).toBeLessThanOrEqual(272);
    expect(Object.keys(pack.items).length).toBeLessThanOrEqual(256);
  });
});
