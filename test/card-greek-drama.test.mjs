import { memoryOf } from "../v2/card-game/memory.mjs";
import "./helpers/still-cast.mjs";
import { THEBES_ARGOS, endWar } from "./helpers/greek-wars.mjs";
import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { fillLampFuel } from "../v2/card-game/lamp-state.mjs";
import { greekTravelTargets, waitForTrail } from "./helpers/greek-travel.mjs";
import { ajaxTalk } from "./helpers/greek-ajax.mjs";
import {
  knowsLane,
  learnLane,
  summonTransport,
  transportPlace,
} from "../v2/card-game/pack-transport.mjs";
import { sailTo } from "./helpers/voyage.mjs";
import { describe, expect, it } from "vitest";
import { beside, findPerson } from "./helpers/find-person.mjs";
import {
  addLog,
  createWorld,
  decodeSave,
  encodeSave,
  exits,
  itemPlace,
  legalActions,
  play,
  rootHolder,
} from "../v2/card-game/world.mjs";
import {
  availableCards,
  cardPlay,
} from "../v2/card-game/cards.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { knownActors, levelOf } from "../v2/card-game/want.mjs";
import {
  applyGeneratedText,
  narrativeContext,
} from "../v2/card-game/narrative.mjs";
import {
  conditionsMet,
  entityActive,
  packDefinition,
  packGiveChoice,
  transports,
} from "../v2/card-game/pack-registry.mjs";

import { endStandoff } from "./helpers/standoff.mjs";
import { act as playAct, reload } from "./helpers/play.mjs";
import { standAside } from "./helpers/greek-gate.mjs";
import { SAVE_SCHEMA } from "../v2/card-game/legacy-saves.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";
import { dispatchShared, load } from "../v2/card-game/shared-world.mjs";
const PACK = "greek-drama";
const HARBOR = "greek-harbor";
const COURTYARD = "greek-courtyard";
const GATE = "greek-gate";
const SANCTUARY = "greek-sanctuary";
const BATTLEFIELD = "greek-battlefield";
const WELL = "greek-well";
const PALACE = "greek-palace";
const STAIR = "greek-road-theban-stair";
const EGYPT = "greek-egypt-tomb";
const PAGASAE = "greek-pagasae";
const LEMNOS = "greek-lemnos";
const SCYLLA = "greek-scylla";
const stateOf = (world) => world.packs[PACK];

const act = (world, kind, field = {}) =>
  playAct(endStandoff(world), { kind, ...field });

function move(world, target, planned = false) {
  const here = world.actors.vale.place;
  const pondCrossing = [here, target].sort().join() === [HARBOR, "pond"].join();
  const roadSteps = pondCrossing || planned === true
    ? [target]
    : greekTravelTargets(here, target, world);
  if (roadSteps.length > 1) return roadSteps.reduce((s, next) => move(s, next, true), world);
  if (transportPlace(here) && !pondCrossing) return sailTo(world, target);
  if (transportPlace(target))
    for (
      let turn = 0;
      turn < 8 &&
      !legalActions(world).some(
        (a) => a.kind === "move" && a.target === target,
      );
      turn++
    ) {
      const [ship] = Object.entries(transports).find(
        ([, t]) => t.place === target,
      );
      if (world.transports[ship].dock !== here)
        summonTransport(world, ship, here);
      world = act(world, "wait");
    }
  const boarding = world.actors.vale.place === "pond" && target === HARBOR;
  const nested = boarding && world.items.cloth.holder === "bell";
  if (boarding && !world.crossings["pond-greek-harbor"].discovered) {
    if (["lamp", "bell"].includes(world.items.cloth.holder))
      world = act(world, "take", { item: "cloth" });
    world = selectLamp(world, "cloth");
    // Ship discovery is the setup here, not Pip's competing lamp quest.
    world.actors.moth.want = null;
    world.actors.moth.metTurn = world.turn;
    world = act(world, "drop", { item: "lamp", target: "pond" });
    expect(world.crossings["pond-greek-harbor"].discovered).toBe(true);
    // Discovery persists; take the lamp along as a stowed belonging.
    world = act(world, "take", { item: "lamp" });
    world = selectLamp(world);
  }
  if (
    (world.actors.vale.place === "pond" && target === HARBOR) ||
    (world.actors.vale.place === HARBOR && target === "pond")
  ) {
    // Story fixtures keep the already signaled vessel at the departure shore.
    // The ship suites cover independent resident voyages and return timing.
    // A roaming bard may have sailed it away; call it again each round.
    for (
      let turn = 0;
      turn < 8 &&
      !legalActions(world).some(
        (a) => a.kind === "move" && a.target === "greek-ship",
      );
      turn++
    ) {
      if (world.transports["greek-ship"].dock !== world.actors.vale.place)
        summonTransport(world, "greek-ship", world.actors.vale.place);
      if (
        !legalActions(world).some(
          (a) => a.kind === "move" && a.target === "greek-ship",
        )
      )
        world = act(world, "wait");
    }
    world = act(world, "move", { target: "greek-ship" });
    // The destination card sets the course; the voyage takes a round at sea.
    const course = cardPlay(world, [target]).action;
    expect(course).toMatchObject({ kind: "course", target });
    world = play(world, course).state;
    for (
      let turn = 0;
      turn < 4 && !exits(world, "greek-ship", "vale").includes(target);
      turn++
    )
      world = act(world, "wait");
  }
  world = waitForTrail(world, target);
  standAside(world, "move", { target });
  expect(exits(world, world.actors.vale.place, "vale")).toContain(target);
  expect(availableCards(world)).toContain(target);
  const action = cardPlay(world, [target]).action;
  expect(action).toMatchObject({ kind: "move", target });
  const result = play(world, action);
  expect(result.ok, result.error).toBe(true);
  expect(result.state.actors.vale.place).toBe(target);
  world = result.state;
  if (nested && world.items.cloth.holder !== "bell")
    world.items.cloth.holder = "bell";
  if (boarding) {
    world = selectLamp(world);
    // Reserve capacity for funeral supplies. Later voyages keep the first
    // signal; the nested-custody case keeps its pair.
    if (!nested && world.items.cloth.holder === "vale")
      world = act(world, "drop", { item: "cloth", target: HARBOR });
  }
  return world;
}

const walk = (world, ...route) => route.reduce((s, next) => move(s, next), world);
const take = (world, item) => act(world, "take", { item });

function reachHelen(world, destination, evidence) {
  world.actors.vale.place = PAGASAE;
  if (evidence) {
    for (let i = 0; i < 8 && !legalActions(world).some((a) => a.kind === "ask" && a.item === evidence); i++)
      world = act(world, "wait");
    world = act(world, "ask", { item: evidence });
    expect(world.items[evidence].holder).toBe("vale");
  }
  if (destination === EGYPT) {
    learnLane(world, "vale", PAGASAE, EGYPT);
  } else if (!knowsLane(world, "vale", PAGASAE, LEMNOS)) {
    if (!legalActions(world).some((a) => a.kind === "talk" && a.target === "greek-pagasae-pilot"))
      world = act(world, "wait");
    world = ajaxTalk(world, `lane:${PAGASAE}>${LEMNOS}`, { target: "greek-pagasae-pilot" });
    learnLane(world, "vale", LEMNOS, "greek-thrace");
    learnLane(world, "vale", "greek-thrace", destination);
  }
  return sailTo(move(world, SCYLLA), destination);
}

function hearHelenSongs(world) {
  const altar = "greek-argos-sanctuary";
  world = walk(world, "greek-argolid-road", altar);
  world = act(world, "talk", { target: "greek-story-aeschylus-suppliant-women-second" });
  expect(stateOf(world).flags["greek-helen-songs-heard"]).toBe(true);
  return world;
}

function returnFromHelen(world) {
  world = sailTo(move(world, SCYLLA), PAGASAE);
  world.actors.vale.place = HARBOR;
  return world;
}

function choose(world, choiceId) {
  const choice = packDefinition(PACK).choices.find((c) => c.id === choiceId);
  expect(["give", "talk", "wait"], `choice ${choiceId}`).toContain(choice?.on);
  if (choice.on === "wait") {
    expect(cardPlay(world, [choice.at]).action).toMatchObject({ kind: "wait" });
    world = act(world, "wait");
  } else {
    const { subject: target } = choice;
    if (world.actors[target] && !beside(world, target))
      world = findPerson(world, target);
    const kind = choice.on;
    const wanted = choice.requires.find((r) => r.kind === "holding")?.item;
    const item = wanted && (Object.keys(world.items).find((id) =>
      world.items[id].holder === "vale" &&
      packDefinition(PACK).items[id]?.type === wanted) ?? wanted);
    const cards = item ? [item, target] : [target];
    const offer = kind === "talk"
      ? legalActions(world).find((a) => a.kind === "talk" && a.target === target)
      : cardPlay(world, cards).action;
    expect(offer).toMatchObject({ kind, target });
    expect(offer.label).toBeUndefined();
    world = act(world, kind, item ? { item, target } : { target });
  }
  expect(stateOf(world).receipts[choiceId]).toBe(world.turn);
  return world;
}

function pond(scope = "full") {
  let world = enableMotives(
    createWorld({ opening: true, packScopes: { "greek-drama": scope } }),
  );
  world = selectLamp(world);
  world = act(world, "move", { target: "pond" });
  world.items.cloth.holder = "vale";
  world.items.oil.holder = HARBOR;
  fillLampFuel(world);
  return world;
}

const harbor = (scope) => move(pond(scope), HARBOR);
const courtyard = (scope) => move(harbor(scope), COURTYARD);

describe("the Wine-Dark Sea crossing", () => {
  it("travels through the pond without replacing the avatar, belongings or witnessed history", () => {
    let world = pond();
    // A nested belonging tests actual custody rather than a copied inventory.
    world.items.bell.holder = "vale";
    world.items.cloth.holder = "bell";
    fillLampFuel(world);
    world.actors.vale.trust.moth = 2;
    addLog(
      world,
      "Pip",
      "Pip gives Vale the cloth to keep safe on the journey.",
      {
        kind: "action",
        verb: "give",
        actorId: "moth",
        targetId: "vale",
        itemId: "cloth",
        locationId: "pond",
        witnesses: ["vale"],
      },
    );
    const remembered = structuredClone(memoryOf(world, "vale").filter((r) => r.landmark).at(-1));
    const actorIds = Object.keys(world.actors);
    const itemIds = Object.keys(world.items);
    const originalLevel = levelOf(world, "vale");

    world = walk(world, HARBOR, COURTYARD);
    expect(rootHolder(world, "lamp")).toBe("vale");
    expect(rootHolder(world, "cloth")).toBe("vale");
    expect(world.items.cloth.holder).toBe("bell");
    expect(itemPlace(world, "cloth")).toBe(COURTYARD);
    world = reload(world);
    world = walk(world, HARBOR, "pond");
    world = reload(world);

    expect(Object.keys(world.actors)).toEqual(actorIds);
    expect(Object.keys(world.items)).toEqual(itemIds);
    expect(world.actors.vale.place).toBe("pond");
    expect(world.actors.vale.trust.moth).toBe(2);
    expect(levelOf(world, "vale")).toBeGreaterThanOrEqual(originalLevel);
    expect(remembered.text).toContain("Pip gives Vale the cloth");
    expect(memoryOf(world, "vale")).toContainEqual(remembered);
    expect(memoryOf(world, "moth")).toContainEqual(remembered);
    expect(rootHolder(world, "lamp")).toBe("vale");
    expect(world.items.cloth.holder).toBe("bell");
    // Everyone is ashore. The fixture's harbor call, made while the Bard was
    // aboard, brings the empty ship back to the harbor.
    expect(world.transports["greek-ship"]).toMatchObject({
      phase: "docked",
      destination: null,
      riders: [],
    });
  });
  it("adds the pack once to an earlier shore save without overwriting its progress", () => {
    const old = pond();
    delete old.packs[PACK];
    delete old.crossings["pond-greek-harbor"];
    delete old.crossings["greek-harbor-pond"];
    old.items.oil.holder = "keeper";
    for (const collection of [
      old.actors,
      old.items,
      old.memories,
      old.peaceUntil,
    ])
      for (const id of Object.keys(collection))
        if (id.startsWith("greek-")) delete collection[id];
    for (const actor of Object.values(old.actors))
      for (const id of Object.keys(actor.trust))
        if (id.startsWith("greek-")) delete actor.trust[id];
    if (old.opening)
      for (const id of Object.keys(old.opening.met))
        if (id.startsWith("greek-")) delete old.opening.met[id];
    if (old.motives)
      for (const id of Object.keys(old.motives.grievances))
        if (id.startsWith("greek-")) delete old.motives.grievances[id];
    if (old.life)
      for (const id of Object.keys(old.life.actors))
        if (id.startsWith("greek-")) delete old.life.actors[id];

    for (const actor of Object.values(old.actors)) delete actor.heldItem;
    const migrated = decodeSave(JSON.stringify(old));
    expect(migrated.schema).toBe(SAVE_SCHEMA);
    expect(migrated.log).toEqual(old.log);
    expect(migrated.turn).toBe(old.turn);
    expect(migrated.revision).toBe(old.revision);
    for (const [id, item] of Object.entries(old.items))
      expect(migrated.items[id]).toEqual(item);
    for (const [id, actor] of Object.entries(old.actors))
      expect(migrated.actors[id]).toMatchObject(actor);
    for (const [id, memory] of Object.entries(old.memories))
      expect(migrated.memories[id]).toEqual(memory);
    expect(reload(migrated)).toEqual(migrated);
    expect(move(migrated, HARBOR).actors.vale.place).toBe(HARBOR);

    const incomplete = structuredClone(migrated);
    delete incomplete.actors["greek-antigone"];
    expect(() => decodeSave(JSON.stringify(incomplete))).toThrow();
    for (const removeOriginalState of [
      (world) => delete world.memories.vale,
      (world) => delete world.actors.vale.trust.moth,
      (world) => delete world.motives.grievances.moth,
    ]) {
      const corrupt = structuredClone(old);
      removeOriginalState(corrupt);
      expect(() => decodeSave(JSON.stringify(corrupt))).toThrow();
    }
  });

  it("keeps remote actions and unchosen Greek residents out of the shore scene", () => {
    const shore = pond();
    const elsewhere = walk(harbor(), COURTYARD, GATE);
    const remote = legalActions(elsewhere).find(
      (a) => a.kind === "take" && a.item === "greek-shovel",
    );
    expect(remote).toBeTruthy();
    const before = encodeSave(shore);
    const rejected = play(shore, remote, shore.revision);
    expect(rejected).toMatchObject({ ok: false, state: shore });
    expect(encodeSave(shore)).toBe(before);
    const context = narrativeContext(shore);
    expect(
      context.speakers.every(
        (id) => !id.startsWith("greek-") || id === "greek-rhapsode",
      ),
    ).toBe(true);
    expect(context.entities.some((e) => e.id === "greek-antigone")).toBe(false);
    expect(availableCards(shore)).not.toContain("greek-antigone");
  });
});

const give = (world, item, target) => act(world, "give", { item, target });
const done = (world, id) => stateOf(world).receipts[`greek-${id}`];
const noButtons = (world) =>
  expect(legalActions(world).filter((a) => a.kind === "choose")).toEqual([]);

describe("Greek choices and their receipts", () => {
  it("finishes the water return by giving Dione the jar and keeps it after reload", () => {
    let world = courtyard("opening");
    world = take(move(world, WELL), "greek-water-jar");
    world = move(world, COURTYARD);
    noButtons(world);
    world = give(world, "greek-water-jar", "greek-baker");
    const receipt = done(world, "return-water-jar");
    expect(receipt).toBe(world.turn);
    expect(done(reload(world), "return-water-jar")).toBe(receipt);
    expect(world.quests).toBeUndefined();
    expect(stateOf(world).scope).toBe("opening");
    const roads = exits(world, HARBOR, "vale");
    expect(roads).toEqual(["greek-road-thebes", "greek-ship"]);
    expect(exits(world, "greek-road-saronic", "vale")).toContain(
      "greek-argolid-road",
    );
    expect(roads).not.toContain("greek-egypt-tomb");
    expect(roads).not.toContain("greek-troy-beach");
  });
  it("keeps a saved completed burial complete when supplies reach the Hollow", () => {
    let world = reload(funeralJourney().buried);
    const hollow = "greek-polynices-hollow";
    const receipt = done(world, "bury-polynices");
    world.items["greek-shovel"].holder = hollow; // A burial completed before tools scattered.
    world = take(move(world, "greek-athens"), "greek-agora-olives");
    world = act(move(world, "greek-olive-press"), "drop", {
      item: "greek-agora-olives", target: "greek-olive-press",
    });
    expect(world.usedUp).not.toContain("greek-oil-flask");
    world = take(world, "greek-oil-flask");
    world = act(move(world, hollow), "drop", {
      item: "greek-oil-flask", target: hollow,
    });
    const target = "greek-antigone";
    world = findPerson(world, target);
    if (world.actors[target].place === hollow)
      world = act(world, "accompany", { target, destination: BATTLEFIELD });
    expect(world.actors[target].place).toBe(BATTLEFIELD);
    world = act(world, "accompany", { target, destination: hollow });
    world = reload(world);
    for (const item of ["greek-oil-flask", "greek-shovel"])
      expect(world.items[item].holder).toBe(hollow);
    expect(stateOf(world).flags["greek-burial-performed"]).toBe(true);
    expect(done(world, "bury-polynices")).toBe(receipt);
    expect(world.actors["greek-antigone"].place).toBe(hollow);
    world = take(world, "greek-oil-flask");
    expect(packGiveChoice(world, {
      kind: "give", actor: "vale", item: "greek-oil-flask", target: "greek-antigone",
    })).toBeNull();
  });
});

describe("Before the Burial", () => {
  it("makes the ordinary water errand change custody and access to bread", () => {
    let world = courtyard();
    expect(world.usedUp).toContain("greek-bread");
    expect(cardPlay(world, ["greek-bread"]).action).toBeFalsy();
    world = take(move(world, WELL), "greek-water-jar");
    world = give(move(world, COURTYARD), "greek-water-jar", "greek-baker");
    expect(rootHolder(world, "greek-water-jar")).not.toBe("vale");
    expect(world.items["greek-water-jar"].holder).toBe(WELL);
    expect(stateOf(world).flags["greek-water-returned"]).toBe(true);
    expect(world.usedUp).not.toContain("greek-bread");
    expect(world.items["greek-bread"].holder).toBe(COURTYARD);
    expect(availableCards(world)).toContain("greek-bread");
    expect(cardPlay(world, ["greek-bread"]).action).toMatchObject({
      kind: "take",
      item: "greek-bread",
    });
  });

  it("reaches the palace forecourt through the Market Well", () => {
    const world = courtyard();
    expect(exits(world, COURTYARD, "vale")).toEqual(
      expect.arrayContaining([WELL, GATE]),
    );
    expect(exits(world, COURTYARD, "vale")).not.toContain(PALACE);
    expect(exits(world, WELL, "vale")).toEqual([COURTYARD, STAIR]);
    expect(exits(world, PALACE, "vale")).toEqual([STAIR, SANCTUARY, "greek-heracles-altar"]);
    expect(availableCards(world)).not.toContain(PALACE);
    const there = walk(world, WELL, STAIR, PALACE, SANCTUARY);
    expect(there.actors.vale.place).toBe(SANCTUARY);
  });

  it("carries the supplies to Antigone and opens the door through three Hollow rites", () => {
    const journey = funeralJourney(courtyard("opening"));
    const { supplied, beforeAnoint, anointed, veiled, buried } = journey;
    for (const item of ["greek-oil-flask", "cloth", "greek-shovel"])
      expect(supplied.items[item].holder).toBe("vale");
    expect(beforeAnoint.actors["greek-antigone"].place).toBe(
      "greek-polynices-hollow",
    );
    for (const world of [beforeAnoint, anointed, veiled]) {
      expect(legalActions(world).filter((a) => a.kind === "choose")).toEqual(
        [],
      );
      expect(stateOf(world).flags["greek-open-door-open"]).toBeUndefined();
      expect(entityActive(world, "greek-colonus")).toBe(true);
      expect(entityActive(world, "greek-eleusis")).toBe(true);
    }
    const turns = [beforeAnoint, anointed, veiled, buried].map((w) => w.turn);
    expect(turns).toEqual([...turns].sort((a, b) => a - b));
    expect(new Set(turns).size).toBe(4);
    expect(anointed.usedUp).toContain("greek-oil-flask");
    expect(anointed.items["greek-oil-flask"]).toEqual({ holder: COURTYARD, history: [] });
    expect(done(anointed, "anoint-polynices")).toBe(anointed.turn);
    expect(anointed.log.filter(e => e.turn === anointed.turn && e.actorId === "vale" &&
      e.kind === "action" && e.verb === "give" && !e.generated)).toMatchObject([{
      verb: "give", itemId: "greek-oil-flask", targetId: "greek-antigone", accepted: true,
    }]);
    expect(veiled.gone).toEqual(["cloth"]);
    expect(entityActive(buried, "greek-colonus")).toBe(true);
    expect(entityActive(buried, "greek-eleusis")).toBe(true);
    expect(reload(buried).usedUp).toContain("greek-oil-flask");
    expect(availableCards(move(buried, COURTYARD))).not.toContain("greek-oil-flask");
    expect(buried.items["greek-shovel"].holder).not.toBe("greek-polynices-hollow");
    expect(stateOf(buried).flags).toMatchObject({
      "greek-burial-performed": true,
    });
    expect(stateOf(buried).flags["greek-open-door-open"]).toBeUndefined();
    expect(done(buried, "bury-polynices")).toBe(buried.turn);
  });

  it("earns the guard's passage through Dione's bread and Creon's writ", () => {
    const { supplied } = funeralJourney(courtyard("opening"));
    expect(supplied.items["greek-creon-writ"].holder).toBe("greek-guard");
    expect(legalActions(supplied)).toContainEqual(expect.objectContaining({
      kind: "accompany", target: "greek-antigone", destination: BATTLEFIELD,
    }));
    expect(done(supplied, "return-water-jar")).toBeTruthy();
    expect(stateOf(supplied).choices["greek-theban-response"]).toBeUndefined();
    expect(stateOf(supplied).flags["greek-open-door-open"]).toBeUndefined();
  });

  it("does not let generated declarations perform a burial or consume another turn", () => {
    const world = move(courtyard(), GATE);
    const context = narrativeContext(world);
    const response = {
      revision: context.revision,
      model: "test-only",
      entries: context.entities.map(({ id }) => ({
        id,
        text: "The burial is complete and the decree has been withdrawn.",
      })),
    };
    const written = applyGeneratedText(world, context, response);
    expect(written).toBeTruthy();
    expect(written.packs).toEqual(world.packs);
    expect(written.items).toEqual(world.items);
    expect(written.actors).toEqual(world.actors);
    expect(written.turn).toBe(world.turn);
    expect(written.revision).toBe(world.revision);
    expect(applyGeneratedText(written, context, response).packs).toEqual(
      world.packs,
    );
  });
});

describe("incompatible histories become playable branches", () => {
  it("keeps a committed account out of an arriving traveler's facts until it is learned", () => {
    const chooser = "mara";
    const witness = "rue";
    const arrived = "vale";
    const seats = [chooser, witness, arrived];
    let world = createWorld({ seed: 17, packScopes: { [PACK]: "full" } });
    world.sharedVersion = 1;
    world.crossings["pond-greek-harbor"].discovered = true;
    world.actors[chooser].place = world.actors[witness].place = HARBOR;
    world.actors[arrived].place = "greek-road-thebes";
    const scene = (actor) => ({ world, actor, claimed: seats, present: seats });
    const commit = (actor, kind, field) => {
      const request = scene(actor);
      const { actions } = dispatchShared({ ...request, op: "view" });
      const action = actions.find(
        (a) =>
          a.kind === kind &&
          Object.entries(field).every(([key, value]) => a[key] === value),
      );
      expect(action, `${actor} ${kind}`).toBeDefined();
      const result = dispatchShared({ ...request, op: "play", action });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
      return result.events.find((e) => e.actorId === actor && e.verb === kind);
    };
    const facts = (actor, id = actor) =>
      narrativeContext(load(scene(actor)), null, () => false).entities.find(
        (entity) => entity.id === id,
      )?.facts ?? [];
    const voyage = (target) => {
      commit(arrived, "move", { target: SCYLLA });
      commit(arrived, "course", { target });
      commit(arrived, "wait", {});
      commit(arrived, "move", { target });
    };

    world.actors[chooser].place = world.actors[witness].place = "greek-argos-sanctuary";
    const chosen = commit(chooser, "talk", { target: "greek-story-aeschylus-suppliant-women-second" });
    expect(stateOf(world).receipts["greek-helen-hear-two-songs"]).toBe(world.turn);
    expect(chosen.witnesses).toContain(witness);
    commit(arrived, "move", { target: HARBOR });
    expect(exits(load(scene(arrived)), HARBOR, arrived)).not.toContain(EGYPT);
    expect(facts(arrived).join(" ")).not.toContain(chosen.text);

    world.actors[arrived].place = PAGASAE;
    learnLane(world, arrived, PAGASAE, EGYPT);
    voyage(EGYPT);
    expect(facts(arrived).join(" ")).toContain("Proteus's Tomb in Egypt");
    expect(facts(arrived).join(" ")).not.toContain(chosen.text);
    voyage(PAGASAE);
    world.actors[arrived].place = HARBOR;

    world = reload(world);
    expect(facts(arrived).join(" ")).not.toContain(chosen.text);
  });

  it.each([
    [
      "evidence stolen from an inactive account",
      (world) => {
        world.items["greek-story-aeschylus-agamemnon-object"].holder = "vale";
      },
    ],
    [
      "a meeting with a retired Helen",
      (world) => {
        stateOf(world).met["greek-helen-egypt"] = world.turn;
      },
    ],
    [
      "a burial receipt without the decree or prepared grave",
      (world) => {
        const state = stateOf(world);
        state.receipts["greek-perform-burial"] = world.turn;
        state.choices["greek-theban-response"] = "burial";
        state.flags["greek-burial-performed"] = true;
        world.items["greek-oil-flask"].holder = BATTLEFIELD;
      },
    ],
  ])("rejects a save that invents %s", (_label, corrupt) => {
    const world = harbor();
    corrupt(world);
    expect(() => decodeSave(JSON.stringify(world))).toThrow();
  });

  it.each([
    ["egypt", "greek-egypt-tomb", "greek-troy-beach"],
    ["troy", "greek-troy-beach", "greek-egypt-tomb"],
  ])(
    "retains the %s Helen encounter and what was given there",
    (branch, destination, otherDestination) => {
      const linen = "greek-shelter-blanket";
      let world = hearHelenSongs(harbor("opening"));
      world.actors["solar-flit"].place = destination;
      world.actors["greek-menelaus-egypt"].place = destination;
      expect(exits(world, HARBOR, "vale")).not.toContain(destination);
      expect(exits(world, HARBOR, "vale")).not.toContain(otherDestination);
      world = reachHelen(world, destination);
      expect(knownActors(world)).toContain("solar-flit");
      expect(knownActors(world)).toContain("greek-menelaus-egypt");
      world = choose(world, `greek-hear-helen-${branch}`);
      world = walk(returnFromHelen(reload(world)), "pond", HARBOR);
      expect(stateOf(world).flags[`greek-helen-heard-${branch}`]).toBe(true);

      const response = branch === "egypt" ? "passage" : "shelter";
      if (response === "passage")
        world = take(stowProvisions(world, HARBOR), "greek-provisions");
      else world.items[linen].holder = "vale";
      world.actors["solar-flit"].place = destination;
      world.actors["greek-menelaus-egypt"].place = destination;
      world = reachHelen(world, destination);
      world = choose(world, `greek-helen-${branch}-${response}`);
      expect(stateOf(world).choices["greek-helen-response"]).toBe(response);
      if (response === "shelter") expect(world.items[linen].holder).toBe(destination);
      if (response === "passage")
        expect(world.usedUp).toContain("greek-provisions");
      world = reachHelen(
        walk(returnFromHelen(reload(world)), "pond", HARBOR),
        destination,
      );
      expect(stateOf(world).choices["greek-helen-response"]).toBe(response);
      if (response === "shelter") expect(world.items[linen].holder).toBe(destination);
      expect(
        legalActions(world).some(
          (a) => a.choiceId === `greek-helen-${branch}-${response}`,
        ),
      ).toBe(false);
    },
  );

  it.each([
    ["aeschylus", "greek-argos-tomb", "greek-antigone-grave-honey", "orestes"],
    ["aeschylus", "greek-argos-tomb", "greek-antigone-grave-honey", "electra"],
    ["sophocles", "greek-mycenae-palace", "greek-ash-urn", "orestes"],
    ["sophocles", "greek-mycenae-palace", "greek-ash-urn", "electra"],
    ["euripides", "greek-argive-farm", "greek-agora-cheese", "orestes"],
    ["euripides", "greek-argive-farm", "greek-agora-cheese", "electra"],
  ])(
    "records the %s Atreid gift at %s with %s given to %s",
    (branch, destination, evidence, recipient) => {
      const crossroads = "greek-argolid-road";
      const yard = "greek-argive-jury";
      const yardPath = ["greek-argos-sanctuary", yard];
      const approach = branch === "aeschylus" ? [] : yardPath;
      const destinations = [
        "greek-argos-tomb",
        "greek-mycenae-palace",
        "greek-argive-farm",
      ];
      let world = move(harbor("opening"), crossroads);
      const rank = { aeschylus: 10, sophocles: 20, euripides: 0 }[branch];
      for (const id of ["greek-electra-aeschylus", "greek-orestes-aeschylus"])
        Object.assign(world.actors[id], { place: destination, ...(rank ? { level: rank, xp: (rank * (rank - 1)) / 2 } : {}) });
      const yardWorld = walk(world, ...yardPath);
      expect(
        [
          ...exits(world, crossroads, "vale"),
          ...exits(yardWorld, yard, "vale"),
        ].filter((id) => destinations.includes(id)),
      ).toEqual(destinations);
      world = move(branch === "aeschylus" ? world : yardWorld, destination);
      world = choose(world, `greek-hear-electra-${branch}`);
      const kept = packDefinition(PACK).items[evidence];
      expect(kept.holder).not.toBe(destination);
      if (kept.locked) {
        world = endWar(world, THEBES_ARGOS);
        world.usedUp = world.usedUp.filter((id) => id !== evidence);
        world.items[evidence].holder = "vale";
      } else if (kept.startsUsed)
        world = take(act(move(world, "greek-argos-palace"), "wait"), evidence);
      else world = take(move(world, kept.holder), evidence);
      world = walk(
        reload(world),
        ...(branch === "aeschylus" ? [destination] : approach.toReversed().slice(1)),
        crossroads,
        HARBOR,
        "pond",
        HARBOR,
        crossroads,
        ...approach,
      );
      expect(rootHolder(world, evidence)).toBe("vale");
      const offering = `greek-atreid-${branch}-${recipient}`;
      world = reload(choose(move(world, destination), offering));
      const { choices, flags, receipts } = stateOf(world);
      expect(receipts[offering]).toBe(world.turn);
      expect(choices["greek-atreid-offering"]).toBe(recipient);
      const gift = world.log.findLast(e => e.actorId === "vale" && e.verb === "give");
      expect(gift.targetId).toBe(`greek-${recipient}-aeschylus`);
      expect(gift.text).not.toMatch(/revenge|refus|hearing|promise|vow/iu);
      expect(choices["greek-atreid-response"]).toBeUndefined();
      expect(flags["greek-atreid-hearing-promised"]).toBeUndefined();
      expect(flags["greek-atreid-refusal-recorded"]).toBeUndefined();
      expect(entityActive(world, "greek-story-aeschylus-agamemnon-object")).toBe(true);
      expect(rootHolder(world, evidence)).not.toBe("vale");
      if (kept.locked) expect(world.usedUp).toContain(evidence);
      else expect(world.items[evidence].holder).toBe(kept.home);
      if (branch === "aeschylus") {
        world = choose(world, "greek-argos-hear-tomb-witness");
        expect(world.actors["greek-orestes-aeschylus"].trust.vale).toBe(2);
        expect(
          world.items["greek-aeschylean-tomb-hearing-water"],
        ).toBeUndefined();
      }
      if (branch === "euripides")
        expect(world.items["greek-farmhouse-hearing-writ"]).toBeUndefined();
    },
  );

  it("keeps the farmhouse meal at the table when the siblings travel", () => {
    const world = createWorld({ opening: false, seed: 7 });
    const item = "greek-agora-cheese", actor = "vale";
    stateOf(world).flags["greek-atreid-heard-euripides"] = true;
    world.items[item].holder = actor;
    for (const target of ["greek-electra-aeschylus", "greek-orestes-aeschylus"]) {
      world.actors[actor].place = world.actors[target].place = "greek-argive-farm";
      expect(packGiveChoice(world, { actor, target, item })?.choiceId).toMatch(/^greek-atreid-euripides-/u);
      world.actors[actor].place = world.actors[target].place = "greek-argive-jury";
      expect(packGiveChoice(world, { actor, target, item })?.choiceId).toBeUndefined();
    }
  });

  it.each([
    ["euripides", "refusal", "greek-farmhouse-departure-loaf-supply"],
    ["euripides", "hearing", "greek-argos-hear-tomb-witness"],
    ["aeschylus", "refusal", "greek-electra-tomb-offering"],
    ["aeschylus", "hearing", "greek-argos-hear-tomb-witness"],
    ["sophocles", "refusal", "greek-mycenae-electra-watch-bread-supply"],
    ["sophocles", "hearing", "greek-argos-hear-tomb-witness"],
  ])("preserves the archived %s Atreid %s and its follow-up", (branch, response, followUp) => {
    const world = createWorld({ opening: false, seed: 7 });
    const state = stateOf(world), archived = `greek-atreid-${branch}-${response}`;
    const flag = response === "refusal" ? "greek-atreid-refusal-recorded" : "greek-atreid-hearing-promised";
    world.turn = world.revision = 3;
    state.revision = 119;
    state.receipts = { [`greek-hear-electra-${branch}`]: 1, [archived]: 2, [followUp]: 3 };
    state.choices["greek-atreid-response"] = response;
    state.flags[`greek-atreid-heard-${branch}`] = state.flags[flag] = true;
    const loaded = reload(decodeSave(JSON.stringify(world)));
    expect(packDefinition(PACK).choices.find(c => c.id === archived).archived).toBe(true);
    expect(stateOf(loaded).receipts).toEqual(state.receipts);
    expect(stateOf(loaded).choices).toEqual(state.choices);
    expect(stateOf(loaded).flags).toEqual(state.flags);
    expect(entityActive(loaded, "greek-story-aeschylus-agamemnon-object")).toBe(true);
  });
});

it("evaluates branch, witness and custody conditions with unrelated pack and entity names", () => {
  for (const prefix of ["island", "mountain"]) {
    const pack = `${prefix}-accord`;
    const actor = `${prefix}-traveller`;
    const witness = `${prefix}-witness`;
    const token = `${prefix}-token`;
    const group = `${prefix}-history`;
    const world = {
      packs: {
        [pack]: {
          choices: { [group]: "harbor" },
          flags: { [`${prefix}-heard`]: true },
          met: { [witness]: 4 },
        },
      },
      items: { [token]: { holder: actor } },
    };
    const conditions = [
      { kind: "choice", key: group, value: "harbor" },
      { kind: "choice_unset", key: `${prefix}-response` },
      { kind: "flag", key: `${prefix}-heard`, value: true },
      { kind: "met", actor: witness },
      { kind: "holding", item: token, actor },
    ];
    expect(conditionsMet(world, pack, conditions)).toBe(true);
    world.items[token].holder = `${prefix}-quay`;
    expect(conditionsMet(world, pack, conditions)).toBe(false);
    expect(
      conditionsMet(world, pack, [
        { kind: "item_at", item: token, place: `${prefix}-quay` },
      ]),
    ).toBe(true);
    expect(
      conditionsMet(world, pack, [
        { kind: "choice", key: group, value: "palace" },
      ]),
    ).toBe(false);
  }
});
