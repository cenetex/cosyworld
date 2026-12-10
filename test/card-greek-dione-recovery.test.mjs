import { describe, expect, it } from "vitest";
import { packPeople, packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { courseOptions, learnLane } from "../v2/card-game/pack-transport.mjs";
import { decodeSave, encodeSave, exits } from "../v2/card-game/world.mjs";
import { ajaxTalk } from "./helpers/greek-ajax.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import { handOver } from "./helpers/greek-objects.mjs";

const PACK = "greek-drama";
const COURTYARD = "greek-courtyard";
const DIONE = "greek-baker";
const WHEAT = "greek-wheat";
const WATER = "greek-water-jar";
const BREAD = "greek-bread";
const PROVISIONS = "greek-provisions";
const SHIP = "greek-ship";
const PIRAEUS = "greek-piraeus";
const PAGASAE = "greek-pagasae";
const SCYLLA = "greek-scylla";
const LEMNOS = "greek-lemnos";
const BEACH = "greek-troy-beach";
const RECOVER = "greek-dione-recover-wheat";
const inland = ["road-athens-piraeus", "city-road-fork", "civic-avenue", "road-sacred-way", "delphi", "oeta", "trachis", "pherae", PAGASAE];

const recovery = (s) =>
  packTalkChoice(s, { actor: "vale", target: DIONE })?.choiceId === RECOVER;
const bake = (t) =>
  t.move("well").take(WATER).move(COURTYARD)
    .waitFor(DIONE).give(WATER, DIONE)
    .take(BREAD);

const WINE = "greek-wine-skin";
function takeWine(t) {
  t.move(COURTYARD);
  for (let n = 0; n < 192 && packPeople[t.s.items[WINE].holder]?.watchItem; n++) t.act("wait");
  if (t.s.usedUp.includes(WINE)) {
    t.s = handOver(t.s, WINE);
    return t;
  }
  const holder = t.s.items[WINE].holder;
  if (holder === "vale") return t;
  return t.s.actors[holder]
    ? t.act("ask", { item: WINE, target: holder })
    : t.take(WINE);
}
function packCargo(t) {
  takeWine(t).move("harbor");
  t.waitFor("shipmaster").give(BREAD, "shipmaster");
  t.waitFor("shipmaster").give("wine-skin", "shipmaster");
  t.move("well", "palace", "sanctuary").take("figs").move("harbor");
  t.waitFor("shipmaster").give("figs", "shipmaster");
  t.s.items[PROVISIONS].holder = "greek-harbor";
  return t.take(PROVISIONS);
}

describe("Dione's wheat recovery", () => {
  it("brings back loose wheat after the first loaf is eaten and bakes with returned water", () => {
    const t = traveler(greekStart());
    expect(recovery(t.s)).toBe(false);
    bake(t);
    expect(recovery(t.s)).toBe(false);
    t.act("eat", { item: BREAD, target: null });
    expect(t.s.items[WHEAT].holder).toBe(PIRAEUS);
    expect(t.s.usedUp).toContain(BREAD);

    const held = structuredClone(t.s);
    held.items[WHEAT].holder = "greek-elder";
    expect(recovery(held)).toBe(false);

    t.waitFor(DIONE);
    expect(recovery(t.s)).toBe(true);
    t.act("talk", { target: DIONE });
    t.s = decodeSave(encodeSave(t.s));
    const firstRecovery = t.s.packs[PACK].receipts[RECOVER];
    expect(t.s.items[WHEAT].holder).toBe(COURTYARD);
    expect(t.s.usedUp).toContain(BREAD);
    expect(recovery(t.s)).toBe(false);

    bake(t);
    expect(t.s.log.findLast(({ verb }) => verb === "craft")).toMatchObject({
      itemId: BREAD,
      consumedIds: [WATER, WHEAT],
    });
    expect(t.s.items[WHEAT].holder).toBe(PIRAEUS);
    t.act("eat", { item: BREAD, target: null });
    t.waitFor(DIONE);
    expect(recovery(t.s)).toBe(true);
    t.act("talk", { target: DIONE });
    t.s = decodeSave(encodeSave(t.s));
    expect(t.s.packs[PACK].receipts[RECOVER]).toBeGreaterThan(firstRecovery);
    expect(t.s.items[WHEAT].holder).toBe(COURTYARD);
    bake(t);
    t.act("eat", { item: BREAD, target: null });
    openGreekGate(t.s);
    expect(exits(t.s, "greek-gate", "vale")).toContain("greek-battlefield");
    t.move(COURTYARD);
    expect(recovery(t.s)).toBe(false);
  });

  it("can sail after using the first provision load for Helen's beach passage", () => {
    const t = traveler(greekStart());
    t.s.actors.vale.place = "greek-argos-sanctuary";
    t.talk("story-aeschylus-suppliant-women-second");
    t.s.actors.vale.place = COURTYARD;
    t.move("harbor").act("wait").move("well").waitFor("elder").act("talk", { target: "greek-elder" });
    packCargo(bake(t)).move(COURTYARD);
    takeWine(t);
    expect(recovery(t.s)).toBe(false);
    t.move("harbor", SHIP).drop(PROVISIONS).act("course", { target: PIRAEUS }).act("wait");
    t.take(PROVISIONS).act("move", { target: PIRAEUS }).move(...inland);
    t.s = ajaxTalk(t.s, `lane:${PAGASAE}>${LEMNOS}`, { target: "greek-pagasae-pilot" });
    learnLane(t.s, "vale", LEMNOS, "greek-thrace");
    learnLane(t.s, "vale", "greek-thrace", BEACH);
    t.s.actors["solar-flit"].place = BEACH;
    t.s.actors["greek-menelaus-egypt"].place = BEACH;
    t.move(SCYLLA, BEACH).act("talk", { target: "solar-flit" });
    t.give(PROVISIONS, "menelaus-egypt");
    t.s = decodeSave(encodeSave(t.s));

    expect(t.s.packs[PACK].choices["greek-helen-response"]).toBe("passage");
    expect(t.s.usedUp).toContain(PROVISIONS);
    expect(t.s.items[WHEAT].holder).toBe(PIRAEUS);
    expect(exits(t.s, "greek-gate", "vale")).not.toContain("greek-battlefield");
    t.move(SCYLLA, PAGASAE, ...inland.slice(0, -1).reverse());
    if (!exits(t.s, t.s.actors.vale.place, "vale").includes(PIRAEUS))
      t.give(WINE, "attic-guard").waitForDeparture("attic-guard", "road-athens-piraeus");
    t.move(PIRAEUS, SHIP, "harbor", COURTYARD).waitFor(DIONE);
    expect(t.s.usedUp).toContain(PROVISIONS);
    expect(recovery(t.s)).toBe(true);
    t.act("talk", { target: DIONE });
    packCargo(bake(t));
    expect(t.s.log.findLast(({ verb }) => verb === "craft")).toMatchObject({
      itemId: PROVISIONS,
      consumedIds: [BREAD, "greek-figs", "greek-wine-skin"],
    });

    t.move(SHIP);
    expect(courseOptions(t.s, SHIP, "vale")).not.toContain(PIRAEUS);
    t.drop(PROVISIONS).act("course", { target: PIRAEUS }).act("wait");
    t.act("move", { target: PIRAEUS });
    expect(t.s.actors.vale.place).toBe(PIRAEUS);
    expect(t.s.packs[PACK].choices["greek-helen-response"]).toBe("passage");
  });
});
