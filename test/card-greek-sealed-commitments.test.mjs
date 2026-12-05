import { describe, expect, it } from "vitest";
import { ATHENS_SPARTA, endWar } from "./helpers/greek-wars.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { isLockedBox } from "../v2/card-game/locked-box.mjs";
import { sealedWays } from "../v2/card-game/world/geography.mjs";
import { decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { greekStart, seaRoad, traveler } from "./helpers/open-door.mjs";

const STALL = "greek-acharnae-stall";
const WINE = "wine-skin";
const DICAEOPOLIS = "greek-story-aristophanes-acharnians-first";
const MEGARIAN = "greek-story-aristophanes-acharnians-second";
const CROSSROADS = "greek-argolid-road";
const ALTAR = "greek-argos-sanctuary";
const JURY = "greek-argive-jury";
const ATREID_ROUTES = [
  ["greek-argos-tomb", "ismene", "sanctuary", CROSSROADS],
  ["greek-mycenae-palace", "creon", "palace", JURY],
  ["greek-argive-farm", "baker", "courtyard", JURY],
];

function expectOffer(world, id, mode) {
  expect(availableCards(world).includes(id), id).toBe(mode !== "gone");
  expect(isLockedBox(world, id), id).toBe(mode === "shut");
  expect(sealedWays(world).some((route) => route.to === id), id).toBe(mode === "shut");
  expect(legalActions(world).some((action) => action.kind === "move" && action.target === id), id)
    .toBe(mode === "passable");
}

describe("sealed Greek ways after a commitment", () => {
  it("opens the market stall's lock with the peace, whichever sale follows", () => {
    const walked = traveler(greekStart())
      .move("well").take("water-jar")
      .move("courtyard").waitFor("baker").give("water-jar", "baker")
      .act("ask", { item: "greek-household-token" })
      .move("sanctuary").give("household-token", "ismene")
      .creonWrit()
      .move("gate").waitFor("guard").give("creon-writ", "guard").waitForDeparture("guard", "gate")
      .move("battlefield", "cithaeron", "eleusis", "attic-farm");
    walked.s.items[`greek-${WINE}`].holder = "vale";
    walked.s.usedUp = walked.s.usedUp.filter((id) => id !== `greek-${WINE}`);
    const market = walked.move("acharnae");
    expectOffer(market.s, STALL, "shut");

    market.talk(DICAEOPOLIS);
    market.s = endWar(market.s, ATHENS_SPARTA);
    expectOffer(market.s, STALL, "passable");
    const publicSale = traveler(structuredClone(market.s)).give(WINE, MEGARIAN);
    expectOffer(publicSale.s, STALL, "passable");
    publicSale.act("move", { target: STALL }).act("move", { target: "greek-acharnae" });

    market.give(WINE, DICAEOPOLIS);
    expectOffer(market.s, STALL, "passable");
    expectOffer(decodeSave(encodeSave(market.s)), STALL, "passable");
  });

  it("keeps the shoreline walk to Corinth and Troezen open before any settlement", () => {
    const t = seaRoad(traveler(greekStart())).move("road-saronic", CROSSROADS);
    for (const target of [
      ALTAR,
      "greek-corinth",
      "greek-troezen",
      "greek-corinth",
      ALTAR,
      CROSSROADS,
    ])
      t.act("move", { target });
    expect(
      t.s.packs["greek-drama"].choices["greek-atreid-account"],
    ).toBeUndefined();
  });

  it.each(ATREID_ROUTES)(
    "retains only the chosen road to %s",
    (destination, keeper, home, origin) => {
      const road = seaRoad(traveler(greekStart())).move("road-saronic", CROSSROADS);
      const shutYard = road.fork().move(ALTAR, JURY).s;
      for (const [id, , , from] of ATREID_ROUTES)
        expectOffer(from === CROSSROADS ? road.s : shutYard, id, "shut");

      const account = { ismene: "aeschylus", creon: "sophocles", baker: "euripides" }[keeper];
      road
        .move("road-saronic", "piraeus", "harbor", home)
        .waitFor(keeper)
        .act("talk", { target: `greek-${keeper}` })
        .move("harbor", "piraeus", "road-saronic", CROSSROADS);
      const settledYard = road.fork().move(ALTAR, JURY).s;
      for (const [id, , , from] of ATREID_ROUTES)
        expectOffer(
          from === CROSSROADS ? road.s : settledYard,
          id,
          id === destination ? "passable" : "gone",
        );
      road
        .move(origin)
        .act("move", { target: destination })
        .act("move", { target: origin });
    },
  );
});
