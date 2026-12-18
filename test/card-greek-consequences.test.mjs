import { beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { ATHENS_SPARTA, endWar } from "./helpers/greek-wars.mjs";
import { cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import {
  entityActive,
  packGiveChoice,
  packTalkChoice,
  packWaitChoice,
} from "../v2/card-game/pack-registry.mjs";
import { dispatchShared, load } from "../v2/card-game/shared-world.mjs";
import {
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import { worldLife } from "../v2/card-game/resident-home.mjs";
import { reload } from "./helpers/play.mjs";
import { greekStart, landRoad, traveler } from "./helpers/open-door.mjs";
import { findPerson } from "./helpers/find-person.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";
import "./helpers/still-cast.mjs";

const atPeace = (t) => {
  t.s = endWar(t.s, ATHENS_SPARTA);
  return t;
};

const PACK = "greek-drama";
const COURTYARD = "greek-courtyard";
const GATE = "greek-gate";
const GUARD = "greek-guard";
const WHEAT = "greek-wheat";
const MARKET = "greek-acharnae";
const STALL = "greek-acharnae-stall";
const PIREAUS = "greek-piraeus";
const DICAEOPOLIS = "greek-story-aristophanes-acharnians-first";
const MEGARIAN = "greek-story-aristophanes-acharnians-second";
const TRUCE_WINE = "greek-wine-skin";
const carryWine = (t) => {
  t.s.items[TRUCE_WINE].holder = "vale";
  t.s.usedUp = t.s.usedUp.filter((id) => id !== TRUCE_WINE);
  return t;
};
const HOST = "greek-quay-host";
const ORDER = "greek-acharnae-quay-order";
const PUBLIC = "greek-acharnae-accept-public-order";
const PRIVATE = "greek-acharnae-accept-private-order";
const CREDIT = "greek-acharnae-quay-travel-credit";
const CREDIT_WAITING = "greek-acharnae-quay-travel-credit-waiting";
const BOND = "greek-acharnae-household-bond";
const OIL = "greek-oil-flask";
const BREAD = "greek-bread";
const PUBLIC_STALL = "greek-acharnae-trader-loaf-supply";
const PRIVATE_PANTRY = "greek-acharnae-private-loaf-supply";
const QUAY_SUPPLY = "greek-acharnae-quay-bread-supply";
const QUAY_BAKE = "greek-piraeus-bake-bread";
const WATER = "greek-water-jar";
const WINE = "greek-wine-skin";
const OLD_QUAY_WINE = "greek-acharnae-quay-wine";
const PROVISIONS = "greek-provisions";
const PROOF_REPLY = "greek-acharnae-quay-needs-proof";
const WAITING_REPLY = "greek-acharnae-quay-bread-waiting";
const READY_REPLY = "greek-acharnae-quay-bread-ready";
const BAKE_REPLY = "greek-acharnae-quay-bread-set-out";
const BAKE_WORDS = "When the Bread is gone, give me Water";

const packState = (world) => world.packs[PACK];
const cargoState = (world) => ({
  item: world.items[PROVISIONS],
  usedUp: world.usedUp.includes(PROVISIONS),
  gone: world.gone?.includes(PROVISIONS) ?? false,
});
const canReportPublic = (world, actor = "vale") =>
  packTalkChoice(world, { actor, target: HOST })?.choiceId === PUBLIC;
const quayTalk = (actions) =>
  actions.find(({ kind, target }) => kind === "talk" && target === HOST);
const supplier = (world, choiceId, actor = "vale") =>
  [packWaitChoice(world, actor), packTalkChoice(world, { actor, target: HOST })]
    .find((choice) => choice?.choiceId === choiceId);

function expectReply(world, id, words, actor = "vale") {
  const talk = world.log.findLast(
    (entry) =>
      entry.verb === "talk" &&
      entry.actorId === actor &&
      entry.targetId === HOST,
  );
  expect(talk?.text).toContain(`Thaleia says, “${words}`);
  expect(packState(world).receipts[id]).toBeUndefined();
  expect(packState(world).recitals?.[id]).toBeUndefined();
  return talk.text;
}

function reachAcharnaeAfterWheatRecovery() {
  const t = traveler(greekStart())
    .move("well")
    .take("water-jar")
    .move(COURTYARD)
    .give("water-jar", "baker")
    .take(BREAD)
    .act("eat", { item: BREAD, target: null })
    .act("talk", { target: "greek-baker" });
  expect(packState(t.s).receipts["greek-dione-recover-wheat"]).toBe(t.s.turn);
  expect(t.s.items[WHEAT].holder).toBe(COURTYARD);

  // Leave the wheat for Dione and take the gate's standoff route.
  t.move(GATE).act("threaten", { target: GUARD });
  for (let i = 0; i < 24 && t.s.actors[GUARD].place === GATE; i++) {
    const actions = legalActions(t.s);
    const step =
      actions.find((a) => a.kind === "attack" && a.target === GUARD) ??
      actions.find((a) => a.kind === "wait" && !a.guards && !a.sleep);
    const result = play(t.s, step, t.s.revision);
    expect(result.ok, result.error).toBe(true);
    t.s = result.state;
  }
  expect(t.s.actors[GUARD].place).not.toBe(GATE);
  t.move(
    "battlefield",
    "cithaeron",
    "cithaeron-shrine",
    "road-cithaeron-eleusis",
    "eleusis",
    "attic-farm",
  );
  carryWine(t).move(MARKET);
  expect(t.s.items[WHEAT].holder).toBe(COURTYARD);
  return t.s;
}

function walkToQuay(t) {
  t.move(
    "attic-farm",
    "eleusis",
    "road-athens-eleusis",
    "athens",
    "civic-avenue",
    "city-road-fork",
    "road-athens-piraeus",
    PIREAUS,
  );
  expect(t.s.actors.vale.place).toBe(PIREAUS);
  expect(entityActive(t.s, HOST)).toBe(true);
  expect(t.s.actors.vale.visited).not.toContain("greek-ship");
  return t;
}

function toQuay(t) {
  if (t.s.actors.vale.place !== PIREAUS) t.move(PIREAUS);
  return t;
}

function expectOrder(world, branch, choice, cargo) {
  const otherChoice = choice === PUBLIC ? PRIVATE : PUBLIC;
  expect(packState(world).receipts[choice]).toBeTypeOf("number");
  expect(packState(world).choices[ORDER]).toBe(branch);
  expect(packState(world).receipts[otherChoice]).toBeUndefined();
  expect(cargoState(world)).toEqual(cargo);
  expect(canReportPublic(world)).toBe(false);
  return world;
}

describe("Acharnae orders at Piraeus", () => {
  let market;
  let marketAfterRecovery;
  beforeAll(() => {
    marketAfterRecovery = reachAcharnaeAfterWheatRecovery();
    market = carryWine(
      landRoad(traveler(greekStart()))
        .move("battlefield")
        .drop("shovel")
        .drop("oil-flask")
        .move(
          "cithaeron",
          "cithaeron-shrine",
          "road-cithaeron-eleusis",
          "eleusis",
          "attic-farm",
        ),
    ).move(MARKET).s;
  });

  it("bakes the one Bread from Water before the market dispute is heard", () => {
    const t = walkToQuay(traveler(marketAfterRecovery).fork());
    const cargo = structuredClone(cargoState(t.s));
    expect(t.s.items[WHEAT].holder).toBe(COURTYARD);
    t.act("talk", { target: HOST });
    expectReply(t.s, BAKE_REPLY, BAKE_WORDS);

    t.move(
      "athens",
      "eleusis",
      "road-cithaeron-eleusis",
      "cithaeron-shrine",
      "cithaeron",
      "battlefield",
      GATE,
      COURTYARD,
      "well",
    )
      .take(WATER)
      .move(
        COURTYARD,
        GATE,
        "battlefield",
        "cithaeron",
        "cithaeron-shrine",
        "road-cithaeron-eleusis",
        "eleusis",
        "athens",
        PIREAUS,
      );
    t.s = findPerson(t.s, HOST);
    const baked = t.s.actors.vale.place;
    expect(playLabel(cardPlay(t.s, [WATER, HOST]).action)).toBe(
      "Give to Thaleia the Quay Host",
    );
    t.give(WATER, HOST);
    expect(packState(t.s).receipts[QUAY_BAKE]).toBe(t.s.turn);

    t.s = reload(t.s);
    expect(t.s.items[WATER].holder).toBe("greek-well");
    expect(t.s.items[BREAD].holder).toBe(baked);
    expect(t.s.usedUp).not.toContain(BREAD);
    expect(
      packState(t.s).receipts["greek-story-aristophanes-acharnians-hear"],
    ).toBeUndefined();
    expect(
      packState(t.s).choices["greek-story-aristophanes-acharnians-outcome"],
    ).toBeUndefined();
    expect(packState(t.s).choices[ORDER]).toBeUndefined();
    expect(packState(t.s).receipts[QUAY_SUPPLY]).toBeUndefined();
    expect(cargoState(t.s)).toEqual(cargo);
    t.take(BREAD);
    expect(t.s.items[BREAD].holder).toBe("vale");
  });

  it("honors the public agreement after hearing Dicaeopolis with the wheat still at Dione’s", () => {
    const t = atPeace(traveler(marketAfterRecovery).talk(DICAEOPOLIS));
    expect(playLabel(cardPlay(t.s, [TRUCE_WINE, MEGARIAN]).action)).toBe(
      "Give to Megarian Trader",
    );
    t.give(TRUCE_WINE, MEGARIAN);
    expect(
      t.s.log.findLast((e) => e.verb === "give" && e.itemId === TRUCE_WINE).text,
    ).toContain("what the market agreed");
    expect(t.s.items[TRUCE_WINE].holder).toBe("greek-courtyard");
    expect(
      packState(t.s).receipts["greek-acharnae-hear-quay-invitation"],
    ).toBeUndefined();
    t.act("talk", { target: MEGARIAN });
    expect(packState(t.s).receipts["greek-acharnae-hear-quay-invitation"]).toBe(
      t.s.turn,
    );
    const witness = walkToQuay(t.fork());
    witness.s.conversations = witness.s.conversations.filter(
      ({ actors }) => !actors.includes(DICAEOPOLIS),
    );
    expect(canReportPublic(witness.s)).toBe(false);
    witness.act("talk", { target: HOST });
    expectReply(
      witness.s,
      PROOF_REPLY,
      "Ask Dicaeopolis at Acharnae what the market agreed",
    );
    expect(packState(witness.s).choices[ORDER]).toBeUndefined();
    expect(supplier(witness.s, QUAY_SUPPLY)).toBeUndefined();
    witness.act("talk", { target: HOST });
    expectReply(
      witness.s,
      PROOF_REPLY,
      "Ask Dicaeopolis at Acharnae what the market agreed",
    );
    expect(canReportPublic(witness.s)).toBe(false);

    t.move(STALL).act("wait");
    expect(packState(t.s).receipts[PUBLIC_STALL]).toBe(t.s.turn);
    t.take(BREAD).move(MARKET);
    walkToQuay(t);
    const cargo = structuredClone(cargoState(t.s));
    expect(canReportPublic(t.s)).toBe(true);
    t.act("talk", { target: HOST });
    const reportedAt = t.s.turn;
    expect(packState(t.s).receipts[PUBLIC]).toBe(reportedAt);
    expect(t.s.items[BREAD].holder).toBe("vale");
    expect(supplier(t.s, QUAY_SUPPLY)).toBeUndefined();
    t.act("talk", { target: HOST });
    const waitingWords =
      "The Acharnae trade is agreed. I have no Bread to set out";
    expectReply(t.s, WAITING_REPLY, waitingWords);
    t.s = reload(t.s);
    t.act("talk", { target: HOST });
    expectReply(t.s, WAITING_REPLY, waitingWords);
    expect(packState(t.s).receipts[PUBLIC]).toBe(reportedAt);
    expect(packState(t.s).receipts[QUAY_SUPPLY]).toBeUndefined();
    expect(t.s.items[BREAD].holder).toBe("vale");
    t.act("eat", { item: BREAD, target: null });
    t.act("talk", { target: HOST });
    expectReply(t.s, READY_REPLY, "The Acharnae trade is agreed.”");
    toQuay(t);
    expect(supplier(t.s, QUAY_SUPPLY)).toBeDefined();
    t.act("wait");
    expect(packState(t.s).receipts[QUAY_SUPPLY]).toBe(t.s.turn);
    expect(t.s.items[BREAD].holder).toBe(PIREAUS);
    t.take(BREAD);
    const withRation = expectOrder(t.s, "public", PUBLIC, cargo);
    expect(withRation.items[BREAD].holder).toBe("vale");
    expect(withRation.items[WHEAT].holder).toBe(COURTYARD);
    const eat = legalActions(withRation).find(
      ({ kind, item, target }) => kind === "eat" && item === BREAD && !target,
    );
    expect(eat).toBeDefined();
    expect(playLabel(eat)).toBe("Eat");
    const refill = t.fork();
    refill.s.items[WATER].holder = "vale";
    const waterPlay = () => cardPlay(refill.s, [WATER, HOST]).action;
    const bakes = () => {
      const give = waterPlay();
      return Boolean(give) && packGiveChoice(refill.s, give)?.choiceId === QUAY_BAKE;
    };
    expect(bakes()).toBe(false);
    for (let i = 0; i < 2; i++) {
      refill.act("eat", { item: BREAD, target: null });
      refill.s.actors[HOST].place = refill.s.actors.vale.place = PIREAUS;
      expect(playLabel(waterPlay())).toBe("Give to Thaleia the Quay Host");
      expect(bakes()).toBe(true);
      refill.give(WATER, HOST);
      expect(refill.s.items[WATER].holder).toBe("greek-well");
      expect(refill.s.items[BREAD].holder).toBe(PIREAUS);
      expect(packState(refill.s).receipts[QUAY_BAKE]).toBe(refill.s.turn);
      refill.s = reload(refill.s);
      refill.take(BREAD);
      refill.s.items[WATER].holder = "vale";
    }
    t.act("talk", { target: HOST });
    expectReply(t.s, BAKE_REPLY, BAKE_WORDS);
    expect(packState(t.s).receipts[PUBLIC]).toBe(reportedAt);
    expect(t.s.items[BREAD].holder).toBe("vale");
    t.act("eat", { item: BREAD, target: null }).act("talk", { target: HOST });
    expectReply(t.s, BAKE_REPLY, BAKE_WORDS);
    expect(supplier(t.s, QUAY_SUPPLY)).toBeUndefined();
    expect(supplier(t.s, CREDIT)).toBeUndefined();
  });

  it("takes Dicaeopolis’s oil and provides one basket on personal credit", () => {
    const t = atPeace(traveler(marketAfterRecovery).talk(DICAEOPOLIS));
    expect(playLabel(cardPlay(t.s, [TRUCE_WINE, DICAEOPOLIS]).action)).toBe(
      "Give to Dicaeopolis",
    );
    t.give(TRUCE_WINE, DICAEOPOLIS);
    expect(
      t.s.log.findLast((e) => e.verb === "give" && e.itemId === TRUCE_WINE).text,
    ).toContain("oil from my press for Thaleia at Piraeus");
    expect(supplier(t.s, PRIVATE_PANTRY)).toBeDefined();
    const withoutBond = walkToQuay(t.fork()).act("talk", { target: HOST });
    expect(packState(withoutBond.s).choices[ORDER]).toBeUndefined();
    t.meetAt(DICAEOPOLIS, MARKET).talk(DICAEOPOLIS);
    t.s.usedUp = t.s.usedUp.filter((id) => id !== OIL);
    t.s.items[OIL].holder = "vale";
    t.s = reload(t.s);
    expect(packState(t.s).receipts["greek-acharnae-sign-household-bond"]).toBe(t.s.turn);
    walkToQuay(t);
    expect(canReportPublic(t.s)).toBe(false);
    const cargo = structuredClone(cargoState(t.s));
    const gateWine = structuredClone(t.s.items[WINE]);
    const oldTrust = t.s.actors[HOST].trust.vale ?? 0;
    expect(oldTrust).toBeLessThan(2);
    t.give(OIL, HOST);
    const ordered = expectOrder(t.s, "private", PRIVATE, cargo);
    expect(ordered.items[WHEAT].holder).toBe(COURTYARD);
    expect(ordered.actors[HOST].trust.vale).toBe(2);
    expect(ordered.items[WINE]).toEqual(gateWine);
    expect(ordered.items[OLD_QUAY_WINE]).toBeUndefined();
    expect(
      ordered.log.findLast((e) => e.verb === "give" && e.itemId === OIL).text,
    ).toContain("her own wine");
    expect(supplier(t.s, QUAY_SUPPLY)).toBeUndefined();
    expect(ordered.gone ?? []).not.toContain(OIL);
    expect(ordered.items[OIL].holder).toBe(COURTYARD);
    expect(ordered.usedUp).toContain(OIL);

    const old = structuredClone(t.s);
    old.packs[PACK].revision = 42;
    old.actors[HOST].trust.vale = oldTrust;
    old.items[OLD_QUAY_WINE] = { holder: "vale", history: [] };
    old.items[BOND] = { holder: MARKET, history: [] };
    for (const entry of old.log) if (entry.verb === "give" && entry.itemId === OIL) entry.itemId = BOND;
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated.actors[HOST].trust.vale).toBe(2);
    expect(migrated.items[OLD_QUAY_WINE]).toBeUndefined();
    expect(migrated.items[WINE]).toEqual(gateWine);

    old.log = old.log.filter(
      (entry) => entry.verb !== "give" || entry.itemId !== BOND,
    );
    const withoutHandoff = decodeSave(JSON.stringify(old));
    expect(withoutHandoff.actors[HOST].trust.vale).toBe(oldTrust);

    t.s = findPerson(t.s, HOST);
    const quay = t.s.actors.vale.place;
    const noTrust = t.fork();
    noTrust.s.actors[HOST].trust.vale = 1;
    expect(supplier(noTrust.s, CREDIT)).toBeUndefined();

    const shared = dispatchShared({ op: "create", save: encodeSave(t.s) });
    expect(shared.ok, shared.error).toBe(true);
    shared.world.actors.mara.place = quay;
    const people = ["vale", "mara"];
    const guest = { actor: "mara", claimed: people, present: people };
    const arrival = dispatchShared({
      ...guest,
      op: "view",
      world: shared.world,
    });
    expect(arrival.ok, arrival.error).toBe(true);
    expect(
      supplier(load({ ...guest, world: shared.world }), CREDIT, "mara"),
    ).toBeUndefined();
    expect(supplier(arrival.world, CREDIT, "mara")).toBeUndefined();
    expect(supplier(arrival.world, CREDIT, "vale")).toBeDefined();

    const suppliedShip = t.fork();
    stowProvisions(suppliedShip.s, "greek-ship");
    expect(supplier(suppliedShip.s, CREDIT)).toBeUndefined();
    suppliedShip.act("talk", { target: HOST });
    expectReply(suppliedShip.s, CREDIT_WAITING, "Dicaeopolis’s credit is good");
    expect(suppliedShip.s.items[PROVISIONS].holder).toBe("greek-ship");

    expect(cardPlay(t.s, [HOST]).action).toBeUndefined();
    const action = legalActions(t.s).find((a) => a.kind === "talk" && a.target === HOST);
    expect(action).toMatchObject({ kind: "talk", target: HOST });
    expect(action.label).toBeUndefined();
    expect(packTalkChoice(t.s, action)?.choiceId).toBe(CREDIT);
    t.act("talk", { target: HOST });
    expect(packState(t.s).receipts[CREDIT]).toBe(t.s.turn);
    const issuedAt = t.s.turn;
    expect(t.s.items[PROVISIONS].holder).toBe(quay);
    expect(t.s.usedUp).not.toContain(PROVISIONS);
    expect(t.s.items[BREAD]).toEqual(ordered.items[BREAD]);
    t.take(PROVISIONS).act("eat", { item: PROVISIONS, target: null });
    t.s = reload(t.s);
    expect(t.s.usedUp).toContain(PROVISIONS);
    expect(packState(t.s).receipts[CREDIT]).toBe(issuedAt);
    expect(supplier(t.s, CREDIT)).toBeUndefined();
  });

  it("does not offer an order to a late shared arrival who has not heard the agreement", () => {
    const t = atPeace(traveler(market).talk(DICAEOPOLIS)).give(TRUCE_WINE, MEGARIAN);
    t.move(STALL).act("wait");
    expect(packState(t.s).receipts[PUBLIC_STALL]).toBe(t.s.turn);
    t.take(BREAD).move(MARKET);
    expect(t.s.items["greek-oil-flask"].holder).toBe("greek-battlefield");
    t.move(
      "attic-farm",
      "colonus",
      "road-isthmian-grove",
      "corinth",
      "argos-sanctuary",
      "argolid-road",
      "road-saronic",
      PIREAUS,
    );
    expect(t.s.actors.vale.place).toBe(PIREAUS);
    expect(entityActive(t.s, HOST)).toBe(true);
    expect(t.s.actors.vale.visited).not.toContain("greek-ship");
    t.s.actors[HOST].place = PIREAUS;
    worldLife.on = true;
    onTestFinished(() => {
      worldLife.on = false;
    });
    const shared = dispatchShared({ op: "create", save: encodeSave(t.s) });
    expect(shared.ok, shared.error).toBe(true);
    let world = shared.world;
    world.actors.mara.place = PIREAUS;
    const people = ["vale", "mara"];
    const request = (actor, op = "view", action) => {
      const result = dispatchShared({
        actor,
        op,
        action,
        world,
        claimed: people,
        present: people,
      });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
      return result;
    };
    const afterArrival = request("mara");
    expect(canReportPublic(world, "mara")).toBe(false);
    const seated = (actor) =>
      load({ world, actor, claimed: people, present: people });
    expect(supplier(seated("mara"), QUAY_SUPPLY, "mara")).toBeUndefined();
    const talk = quayTalk(afterArrival.actions);
    expect(talk).toBeDefined();
    request("mara", "play", talk);
    expectReply(
      world,
      PROOF_REPLY,
      "Ask Dicaeopolis at Acharnae what the market agreed",
      "mara",
    );
    expect(packState(world).choices[ORDER]).toBeUndefined();
    const report = quayTalk(request("vale").actions);
    expect(report).toBeDefined();
    expect(canReportPublic(world)).toBe(true);
    request("vale", "play", report);
    expect(packState(world).choices[ORDER]).toBe("public");
    const reportedAt = packState(world).receipts[PUBLIC];
    request("mara", "play", quayTalk(request("mara").actions));
    const reply = expectReply(
      world,
      WAITING_REPLY,
      "The Acharnae trade is agreed. I have no Bread to set out",
      "mara",
    );
    expect(reply).not.toMatch(/Vale|Megarian|stall/u);
    expect(world.items[BREAD].holder).toBe("vale");
    request("mara");
    expect(supplier(seated("mara"), QUAY_SUPPLY, "mara")).toBeUndefined();
    expect(packState(world).receipts[PUBLIC]).toBe(reportedAt);
    const eat = request("vale").actions.find(
      ({ kind, item, target }) => kind === "eat" && item === BREAD && !target,
    );
    expect(eat).toBeDefined();
    request("vale", "play", eat);
    expect(supplier(seated("vale"), QUAY_SUPPLY)).toBeDefined();
    request("vale", "play", request("vale").actions.find(
      (a) => a.kind === "wait" && !a.sleep && !a.guards,
    ));
    expect(packState(world).receipts[QUAY_SUPPLY]).toBe(world.turn);
    const pickUp = request("vale").actions.find(
      ({ kind, item }) => kind === "take" && item === BREAD,
    );
    expect(pickUp).toBeDefined();
    request("vale", "play", pickUp);
    expect(world.items[BREAD].holder).toBe("vale");
    expect(
      request("mara").actions.some(
        ({ kind, item }) => kind === "take" && item === BREAD,
      ),
    ).toBe(false);
  });
});
