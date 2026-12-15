import { beforeAll, describe, expect, it } from "vitest";
import { ATHENS_SPARTA, endWar } from "./helpers/greek-wars.mjs";
import { cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { DAYLIGHT_TURNS, isNight } from "../v2/card-game/daylight.mjs";
import { homecoming } from "../v2/card-game/homecoming.mjs";
import { packGiveChoice } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared, load } from "../v2/card-game/shared-world.mjs";
import { encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import {
  greekStart,
  provisionsFromMyrto,
  traveler,
} from "./helpers/open-door.mjs";
import { greekTravelTargets } from "./helpers/greek-travel.mjs";
import { findPerson } from "./helpers/find-person.mjs";
import { clearGreekGates, standAside } from "./helpers/greek-gate.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const BREAD = "greek-bread";
const WATER = "greek-water-jar";
const WHEAT = "greek-wheat";
const FIGS = "greek-figs";
const WINE = "greek-wine-skin";
const PROVISIONS = "greek-provisions";
const SHIPMASTER = "greek-shipmaster";
const QUAY = "greek-piraeus";
const HOST = "greek-quay-host";
const BAKE = "greek-piraeus-bake-bread";
const ACROPOLIS = "greek-acropolis";
const LYSISTRATA = "greek-story-aristophanes-lysistrata";
const LAMPITO = `${LYSISTRATA}-second`;
const KEY = `${LYSISTRATA}-object`;
const MEAL = "greek-acropolis-lampito-shares-bread";
const ACHARNAE = "greek-story-aristophanes-acharnians";
const OIL = "greek-oil-flask";
const ORDER = "greek-acharnae-quay-order";
const PRIVATE = "greek-acharnae-accept-private-order";

const receipts = (world) => world.packs[PACK].receipts;
const bakedWater = (actions, world) =>
  actions.find(
    (a) =>
      a.kind === "give" &&
      a.item === WATER &&
      a.target === HOST &&
      packGiveChoice(world, a)?.choiceId === BAKE,
  );

function expectNoPoliticalDecision(world) {
  const { choices, receipts } = world.packs[PACK];
  for (const id of [ORDER, `${ACHARNAE}-outcome`, `${LYSISTRATA}-outcome`])
    expect(choices[id], id).toBeUndefined();
  for (const id of [`${ACHARNAE}-hear`, `${LYSISTRATA}-hear`])
    expect(receipts[id], id).toBeUndefined();
}

function reachAcropolis() {
  return traveler(greekStart())
    .move("well")
    .take(WATER)
    .move("courtyard")
    .give(WATER, "baker")
    .take(BREAD)
    .act("eat", { item: BREAD, target: null })
    .act("ask", { item: "greek-household-token" })
    .move("sanctuary")
    .give("household-token", "ismene")
    .walkWith("ismene", "palace")
    .talk("creon")
    .move("courtyard")
    .act("talk", { target: "greek-baker" })
    .move("well")
    .take(WATER)
    .move("courtyard", "gate")
    .give("creon-writ", "guard").waitForDeparture("guard", "gate")
    .move("battlefield", "cithaeron", "eleusis", "athens", ACROPOLIS);
}

describe("ordinary hospitality across Attica", () => {
  let acropolis;
  beforeAll(() => {
    acropolis = reachAcropolis();
    expect(acropolis.s.usedUp).toContain(BREAD);
    expect(acropolis.s.items[WHEAT].holder).toBe("greek-courtyard");
  }, 30_000);

  it("offers the same bread service when arrival and idle waiting happen in either order", () => {
    const waitFirst = acropolis.fork().act("wait").move(QUAY);
    const arriveFirst = acropolis.fork().move(QUAY).act("wait");
    expect(waitFirst.s.turn).toBe(arriveFirst.s.turn);
    const offer = (t) => {
      t.s = findPerson(t.s, HOST);
      const { kind, item, target } = bakedWater(legalActions(t.s), t.s) ?? {};
      return { kind, item, target };
    };
    expect(offer(waitFirst)).toEqual({ kind: "give", item: WATER, target: HOST });
    expect(offer(arriveFirst)).toEqual(offer(waitFirst));
    for (const t of [waitFirst, arriveFirst]) {
      expect(t.s.items[WATER].holder).toBe("vale");
      expect(t.s.usedUp).toContain(BREAD);
      expectNoPoliticalDecision(t.s);
      expect(receipts(t.s)[BAKE]).toBeUndefined();
      expect(receipts(t.s)[MEAL]).toBeUndefined();
      const { action } = cardPlay(t.s, [WATER, HOST]);
      expect(playLabel(action)).toBe("Give to Thaleia the Quay Host");
      expect(packGiveChoice(t.s, action)?.choiceId).toBe(BAKE);
      const kitchen = t.s.actors.vale.place;
      t.give(WATER, HOST);
      expect(receipts(t.s)[BAKE]).toBe(t.s.turn);
      expect(t.s.items[WATER].holder).toBe("greek-well");
      expect(t.s.items[BREAD].holder).toBe(kitchen);
      expectNoPoliticalDecision(t.s);
    }
  }, 30_000);

  it("lets another traveler take, serve and recover the one real loaf", () => {
    const vale = acropolis.fork().move(QUAY).give(WATER, HOST);
    const created = dispatchShared({ op: "create", save: encodeSave(vale.s) });
    expect(created.ok, created.error).toBe(true);
    // This shared-loaf fixture tests hospitality and competing claims, with
    // the physical gate guards away from the ordinary travel roads.
    let world = clearGreekGates(homecoming(created.world, "mara"));
    const seats = ["vale", "mara"];
    const request = (actor, input = { op: "view" }) =>
      dispatchShared({
        world,
        actor,
        claimed: seats,
        present: seats,
        ...input,
      });
    const actions = (actor) => request(actor).actions;
    const bakedFor = (actor) => {
      const seen = request(actor);
      return bakedWater(seen.actions, seen.world);
    };
    const act = (actor, kind, fields = {}) => {
      const action = actions(actor).find(
        (entry) =>
          entry.kind === kind &&
          Object.entries(fields).every(
            ([field, value]) => entry[field] === value,
          ),
      );
      expect(
        action,
        `${actor} at ${world.actors[actor].place}: ${kind} ${JSON.stringify(fields)}`,
      ).toBeDefined();
      const result = request(actor, { op: "play", action });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
    };
    const walk = (actor, to) => {
      for (const target of greekTravelTargets(world.actors[actor].place, to)) {
        standAside(world, "move", { target }, actor);
        for (let i = 0; i < 48 && !actions(actor).some((a) => a.kind === "move" && a.target === target); i++)
          act(actor, "wait", { sleep: undefined, guards: undefined });
        act(actor, "move", { target });
      }
    };
    const seek = (actor, id) => {
      for (let i = 0; i < 96; i++) {
        const here = world.actors[actor].place, there = world.actors[id].place;
        if (here === there && !world.actors[id].sleeping) return;
        const step = greekTravelTargets(here, there, world)[0];
        const move = actions(actor).find((a) => a.kind === "move" && a.target === step && !a.item);
        if (move) act(actor, "move", { target: step, item: null });
        else act(actor, "wait", { sleep: undefined, guards: undefined });
      }
    };
    const joined = request("mara", { op: "join" });
    expect(joined.ok, joined.error).toBe(true);
    world = joined.world;
    expect(world.actors.mara.place).toBe("pond");

    act("mara", "wait", { label: "Wait" });
    act("mara", "move", { target: "greek-ship" });
    act("mara", "course", { target: "greek-harbor" });
    act("mara", "wait", { sleep: undefined });
    act("mara", "move", { target: "greek-harbor" });
    walk("mara", "greek-well");
    act("mara", "take", { item: WATER });
    walk("mara", "greek-athens");
    walk("mara", world.items[BREAD].holder);
    expect(bakedFor("mara")).toBeUndefined();
    const valeTake = actions("vale").find(
      (a) => a.kind === "take" && a.item === BREAD,
    );
    expect(valeTake).toBeDefined();
    act("mara", "take", { item: BREAD });
    expect(world.items[BREAD].holder).toBe("mara");
    expect(request("vale", { op: "play", action: valeTake }).ok).toBe(false);
    expect(bakedFor("mara")).toBeUndefined();

    const withLoaf = world;
    act("mara", "eat", { item: BREAD, target: null });
    expect(world.items[WATER].holder).toBe("mara");
    seek("mara", HOST);
    expect(bakedFor("mara")).toBeDefined();
    world = withLoaf;

    const key = structuredClone(world.items[KEY]);
    walk("mara", ACROPOLIS);
    for (let turn = 0; turn < DAYLIGHT_TURNS && !isNight(world); turn++)
      act("mara", "wait", { sleep: undefined });
    expect(isNight(world)).toBe(true);
    expectNoPoliticalDecision(world);
    const canTalkToLysistrata = () =>
      actions("mara").some(
        (a) => a.kind === "talk" && a.target === `${LYSISTRATA}-first`,
      );
    expect(canTalkToLysistrata()).toBe(false);
    act("mara", "give", { item: BREAD, target: LAMPITO });
    expect(receipts(world)[MEAL]).toBe(world.turn);
    expect(canTalkToLysistrata()).toBe(true);
    expect(world.items[KEY]).toEqual(key);
    expect(world.usedUp).toContain(BREAD);
    expect(world.gone ?? []).not.toContain(BREAD);
    expectNoPoliticalDecision(world);

    seek("mara", HOST);
    world.actors["greek-market-neighbor"].place = "greek-colonus";
    expect(bakedFor("mara")).toBeDefined();
    act("mara", "give", { item: WATER, target: HOST });
    expect(receipts(world)[BAKE]).toBe(world.turn);
    expect(world.items[BREAD].holder).toBe(world.actors.mara.place);
    walk("vale", world.items[BREAD].holder);
    act("vale", "take", { item: BREAD });
    expect(world.items[BREAD].holder).toBe("vale");
    expect(world.usedUp).not.toContain(BREAD);
    expectNoPoliticalDecision(world);
  }, 60_000);

  function takeQuayLoaf() {
    const atQuay = acropolis.fork().move(QUAY).give(WATER, HOST).take(BREAD);
    atQuay.s.actors["greek-market-neighbor"].place = "greek-colonus";
    return atQuay;
  }
  const getSupplies = (t) =>
    t.move("courtyard")
      .take(WINE)
      .move("palace", "sanctuary")
      .take(FIGS)
      .move("harbor");

  it("uses the quay loaf for provisions when the shipmaster receives it", () => {
    const voyage = provisionsFromMyrto(
      getSupplies(takeQuayLoaf())
        .give(BREAD, SHIPMASTER)
        .give(WINE, SHIPMASTER)
        .give(FIGS, SHIPMASTER),
    );
    expect(voyage.s.items[PROVISIONS].holder).toBe("vale");
    expect(
      voyage.s.log.findLast((event) => event.verb === "craft"),
    ).toMatchObject({
      itemId: PROVISIONS,
      consumedIds: [BREAD, FIGS, WINE],
    });
    expect(receipts(voyage.s)[MEAL]).toBeUndefined();
    expectNoPoliticalDecision(voyage.s);
  }, 30_000);

  it("keeps the same loaf out of provisions when Lampito receives it", () => {
    const audience = getSupplies(
      takeQuayLoaf().move(ACROPOLIS).give(BREAD, LAMPITO),
    )
      .give(WINE, SHIPMASTER)
      .give(FIGS, SHIPMASTER);
    expect(receipts(audience.s)[MEAL]).toBeDefined();
    expect(audience.s.usedUp).toContain(PROVISIONS);
    expect(legalActions(audience.s)).not.toContainEqual(
      expect.objectContaining({
        kind: "take",
        item: PROVISIONS,
      }),
    );
    expectNoPoliticalDecision(audience.s);
  }, 30_000);

  it("keeps ordinary baking separate from Dicaeopolis’s private credit", () => {
    const signer = `${ACHARNAE}-first`;
    const t = acropolis.fork().move("acharnae").talk(signer);
    t.s = handOver(endWar(t.s, ATHENS_SPARTA), WINE);
    t.give(WINE, signer).meetAt(signer, "acharnae").talk(signer);
    if (!t.s.usedUp.includes(BREAD) && t.s.items[BREAD].holder === "greek-acharnae")
      t.take(BREAD).act("eat", { item: BREAD, target: null });
    t.s.usedUp = t.s.usedUp.filter((id) => id !== OIL);
    t.s.items[OIL].holder = "vale";
    t.move(QUAY);
    expect(t.s.packs[PACK].choices[`${ACHARNAE}-outcome`]).toBe("first");
    t.s = findPerson(t.s, HOST);
    const kitchen = t.s.actors.vale.place;
    expect(bakedWater(legalActions(t.s), t.s)).toBeDefined();
    t.give(WATER, HOST);
    expect(t.s.items[BREAD].holder).toBe(kitchen);
    expect(t.s.items[OIL].holder).toBe("vale");
    expect(t.s.packs[PACK].choices[ORDER]).toBeUndefined();
    expect(receipts(t.s)[PRIVATE]).toBeUndefined();

    t.s = findPerson(t.s, HOST);
    const oil = cardPlay(t.s, [OIL, HOST]).action;
    expect(packGiveChoice(t.s, oil)?.choiceId).toBe(PRIVATE);
    t.give(OIL, HOST);
    expect(t.s.packs[PACK].choices[ORDER]).toBe("private");
    expect(receipts(t.s)[PRIVATE]).toBe(t.s.turn);
    expect(t.s.items[BREAD].holder).toBe(kitchen);
  }, 120_000);
});
