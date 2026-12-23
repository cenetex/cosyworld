import { execFile } from "node:child_process";
import { promisify } from "node:util";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS, isNight } from "../v2/card-game/daylight.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { entityActive, packDefinition } from "../v2/card-game/pack-registry.mjs";
import { knowsLane } from "../v2/card-game/pack-transport.mjs";
import { knownRoute } from "../v2/card-game/roaming-routes.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { gainTrust } from "../v2/card-game/world/company.mjs";
import { act, witnessed } from "./fixtures/card-branch-ways.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";

const greek = "greek-drama";
const rhapsode = "greek-rhapsode";
const retiredReturn = ["greek-lemnos", "greek-piraeus"];
const survivingRoad = ["greek-harbor", "greek-road-thebes"];

async function releasedRules(
  revision = "a5f722f147e2d6cd8ff7381c96c138a77f15eb73",
  version = 229,
) {
  const git = promisify(execFile);
  const prior = (name) =>
    git(
      "git",
      ["show", `${revision}:v2/orchestrator-rust/src/card_shared/${name}`],
      { encoding: "utf8", maxBuffer: 64 << 20 },
    ).then(({ stdout }) => stdout);
  const [content, source] = await Promise.all([
    prior("content.json"),
    prior(`engine-v${version}.js`),
  ]);
  const runtime = vm.createContext({
    cardContent: JSON.parse(content),
  });
  vm.runInContext(
    source.replace(
      "globalThis.cardShared = (json) => {",
      "globalThis.local = { createWorld, validateWorld }; globalThis.cardShared = (json) => {",
    ),
    runtime,
  );
  return {
    ...runtime.local,
    shared: (request) =>
      JSON.parse(runtime.cardShared(JSON.stringify(request))),
  };
}

function expectCurrentRoutes(world) {
  expect(world.packs[greek].revision).toBe(packDefinition(greek).revision);
  expect(world.routeKnowledge[rhapsode]).not.toContainEqual(retiredReturn);
  expect(world.routeKnowledge[rhapsode]).toContainEqual(survivingRoad);
  expect(world.routeKnowledge[rhapsode]).not.toContainEqual([
    "greek-lemnos",
    "greek-scylla",
  ]);
}

it("relieves the Danaid at a retired road post and keeps her relationships", async () => {
  const prior = await releasedRules("2d62dd05f04e92a66e1aade4c7e2304817400cad", 253);
  const saved = prior.createWorld({ seed: 7, packScopes: { [greek]: "full" } });
  const danaid = "greek-story-aeschylus-suppliant-women-second";
  expect(saved.actors[danaid].guarding).toBe("greek-corinth");
  saved.actors[danaid].trust.vale = 2;
  saved.actors.vale.place = "greek-road-oeta-pass";
  saved.items["greek-shovel"].holder = "greek-road-troezen-coast";
  const liveEdge = ["greek-road-oeta-pass", "greek-trachis"];
  const formerSpur = ["greek-road-athens-piraeus", "greek-road-troezen-coast"];
  expect(saved.routeKnowledge[rhapsode]).toContainEqual(liveEdge);
  expect(saved.routeKnowledge[rhapsode]).toContainEqual(formerSpur);
  prior.validateWorld(saved);
  const loaded = decodeSave(JSON.stringify(saved));
  expect(loaded.actors.vale.place).toBe("greek-road-oeta-pass");
  expect(loaded.items["greek-shovel"].holder).toBe("greek-road-troezen-coast");
  expect(loaded.routeKnowledge[rhapsode]).toContainEqual(liveEdge);
  expect(loaded.routeKnowledge[rhapsode]).not.toContainEqual(formerSpur);
  expect(loaded.actors[danaid].trust.vale).toBe(2);
  expect(loaded.actors[danaid].guarding).toBeUndefined();
  expect(loaded.actors["greek-argive-guard"].place).toBe("greek-argos-sanctuary");
  expect(loaded.actors["greek-argive-guard"].guarding).toBeUndefined();
  for (const { guard } of Object.values(packDefinition(greek).factions))
    expect(loaded.actors[guard]).toBeDefined();
  expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
});

describe("Greek routes retired after revision 34", () => {
  it("loads genuine old solo saves and imports one to a shared world", async () => {
    const prior = await releasedRules();
    for (const opening of [false, true]) {
      const world = prior.createWorld({ opening });
      prior.validateWorld(world);
      expect(world.packs[greek].revision).toBe(34);
      expect(world.routeKnowledge[rhapsode]).toContainEqual(retiredReturn);
      const save = JSON.stringify(world);
      expectCurrentRoutes(decodeSave(save));
      expectCurrentRoutes(
        dispatchShared({ op: "create", seed: 4141, save }).world,
      );
    }
  });

  it("upgrades a genuine shared world", async () => {
    const prior = await releasedRules();
    const { ok, world } = prior.shared({ op: "create", seed: 4141 });
    expect(ok).toBe(true);
    expect(prior.shared({ op: "validate", world }).ok).toBe(true);
    expect(world.packs[greek].revision).toBe(34);
    expect(world.routeKnowledge[rhapsode]).toContainEqual(retiredReturn);
    const upgraded = dispatchShared({
      op: "upgrade",
      world,
      from: "full-card-world/229",
    });
    expect(upgraded.ok).toBe(true);
    expectCurrentRoutes(upgraded.world);
  });

  it("rejects a removed edge in a current save", () => {
    const world = createWorld();
    (world.routeKnowledge[rhapsode] ||= []).push(retiredReturn);
    expect(() => decodeSave(JSON.stringify(world))).toThrow(
      expect.objectContaining({ check: "routes" }),
    );
  });
});

it("remembers opened locks whose way now starts with a road", () => {
  const old = createWorld({ packScopes: { [greek]: "full" } });
  old.opened = { "greek-underworld": ["vale"], "greek-corinth": ["vale"], "greek-academy-workshop": ["mara"] };
  expect(decodeSave(JSON.stringify(old)).opened).toEqual({
    "greek-road-descent": ["vale"], "greek-road-argos-corinth": ["vale"], "greek-road-academy-passage": ["mara"],
  });
});

it("gives travelers saved at Aulis a way home on the Scylla", () => {
  const aulis = "greek-aulis", gate = "greek-gate", pagasae = "greek-pagasae";
  const old = createWorld();
  old.packs[greek].revision = 45;
  old.actors.vale.place = aulis;
  (old.routeKnowledge[rhapsode] ||= []).push([aulis, gate], [gate, aulis]);
  const save = JSON.stringify(old);
  let world = decodeSave(save);
  const shared = dispatchShared({ op: "create", save });
  expect(shared.ok, shared.error).toBe(true);
  for (const loaded of [world, shared.world]) {
    expect(loaded.actors.vale.place).toBe(aulis);
    expect(loaded.routeKnowledge[rhapsode]).not.toContainEqual([aulis, gate]);
    expect(loaded.routeKnowledge[rhapsode]).not.toContainEqual([gate, aulis]);
    expect(knowsLane(loaded, "vale", aulis, "greek-tauris")).toBe(true);
    expect(knowsLane(loaded, "vale", aulis, pagasae)).toBe(false);
  }
  const boards = (s) => legalActions(s).some((action) =>
    action.kind === "move" && action.target === "greek-scylla",
  );
  for (let legs = 0; legs < 4 && !boards(world); legs++) {
    const wait = legalActions(world).find((action) => action.kind === "wait" && !action.sleep);
    expect(wait).toBeDefined();
    const arrival = play(world, wait, world.revision);
    expect(arrival.ok, arrival.error).toBe(true);
    world = arrival.state;
  }
  expect(boards(world)).toBe(true);
});

it("gives travelers saved at Homecoming Beach a way back to Pagasae and retires greek-helen-account", () => {
  const beach = "greek-troy-beach", harbor = "greek-harbor", lemnos = "greek-lemnos", thrace = "greek-thrace";
  const scylla = "greek-scylla", pagasae = "greek-pagasae";
  const oldEdges = [[harbor, beach], [beach, harbor]];
  const old = createWorld({ packScopes: { [greek]: "full" } });
  old.crossings["pond-greek-harbor"].discovered = true;
  old.packs[greek].revision = 46;
  old.packs[greek].choices["greek-helen-account"] = "troy";
  old.actors.vale.place = beach;
  old.items.bell.holder = "vale";
  old.routeKnowledge.vale = [...(old.routeKnowledge.vale || []), ...oldEdges];
  const save = JSON.stringify(old);
  const shared = dispatchShared({ op: "create", save });
  expect(shared.ok, shared.error).toBe(true);

  for (const loaded of [decodeSave(save), shared.world]) {
    expect(loaded.actors.vale.place).toBe(beach);
    expect(loaded.items.bell.holder).toBe("vale");
    expect(loaded.packs[greek].choices["greek-helen-account"]).toBeUndefined();
    for (const edge of oldEdges) expect(loaded.routeKnowledge.vale).not.toContainEqual(edge);
    expect(legalActions(loaded).some((a) => a.kind === "move" && a.target === harbor)).toBe(false);
    expect(knowsLane(loaded, "vale", beach, thrace)).toBe(true);
  }
  let world = decodeSave(save);
  for (let legs = 0; legs < 4 && !legalActions(world).some((a) => a.kind === "move" && a.target === scylla); legs++)
    world = act(world, "wait", (a) => !a.sleep);
  world = act(world, "move", (a) => a.target === scylla);
  world = act(world, "course", (a) => a.target === thrace);
  world = act(world, "wait");
  world = act(world, "move", (a) => a.target === thrace);
  expect(knowsLane(world, "vale", thrace, lemnos)).toBe(false);
  world = act(world, "talk", (a) => a.target === "greek-story-euripides-hecuba-first");
  expect(knowsLane(world, "vale", thrace, lemnos)).toBe(true);
  world = act(world, "move", (a) => a.target === scylla);
  world = act(world, "course", (a) => a.target === lemnos);
  world = act(world, "wait");
  world = act(world, "move", (a) => a.target === lemnos);
  expect(world.actors.vale.place).toBe(lemnos);
  expect(knowsLane(world, "vale", lemnos, pagasae)).toBe(false);
  world = act(world, "talk", (a) => a.target === "greek-story-sophocles-philoctetes-first");
  expect(knowsLane(world, "vale", lemnos, pagasae)).toBe(true);
  world = act(world, "move", (a) => a.target === scylla);
  world = act(world, "course", (a) => a.target === pagasae);
  world = act(world, "wait");
  world = act(world, "move", (a) => a.target === pagasae);
  expect(world.actors.vale.place).toBe(pagasae);
  expect(world.items.bell.holder).toBe("vale");
});

function releasedGreekVisit(prior, place) {
  const initial = prior.createWorld();
  initial.actors.vale.place = place;
  initial.actors.vale.visited.push(place);
  initial.crossings["pond-greek-harbor"].discovered = true;
  const shared = prior.shared({ op: "create", save: JSON.stringify(initial) });
  expect(shared.ok, shared.error).toBe(true);
  let world = shared.world;
  return {
    get world() { return world; },
    act(kind, fields) {
      const state = { world, actor: "vale", claimed: ["vale"], present: ["vale"] };
      const offered = prior.shared({ ...state, op: "view" });
      expect(offered.ok, offered.error).toBe(true);
      const action = offered.actions.find((action) =>
        action.kind === kind && Object.entries(fields).every(([key, value]) => action[key] === value),
      );
      expect(action, `${kind} ${JSON.stringify(fields)}`).toBeDefined();
      const result = prior.shared({ ...state, op: "play", action });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
    },
  };
}

it("keeps old Rhesus choices and direct action history as report receipts, and forgets the readings", async () => {
  const prior = await releasedRules("0c5f4f1d683f33061a500ec64aebf4e8ce14df51", 232);
  const stem = "greek-story-euripides-rhesus";
  const camp = "greek-trojan-camp";
  for (const [answer, record, flag] of [
    ["first", "greek-rhesus-bedside-deposition", "greek-rhesus-bedside-posted"],
    ["second", "greek-rhesus-stable-count", "greek-rhesus-stable-count-posted"],
  ]) {
    const trip = releasedGreekVisit(prior, camp);
    expect(trip.world.packs[greek].revision).toBe(47);
    const choiceId = `${stem}-${answer}-answer`;
    const fact = `claim:${greek}:${record}:${choiceId}`;
    trip.act("talk", { target: `${stem}-first` });
    trip.act("choose", { choiceId });
    trip.act("read", { item: record });
    const world = trip.world;
    expect(prior.shared({ op: "validate", world }).ok).toBe(true);
    const deed = world.log.find((entry) => entry.choiceId === choiceId);
    expect(deed?.verb).toBe("choose");
    expect(world.knowledge.known.vale[fact]).toMatchObject({ kind: "read", book: record });

    const loaded = decodeSave(JSON.stringify(world));
    expect(loaded.packs[greek].choices[`${stem}-outcome`]).toBeUndefined();
    expect(loaded.packs[greek].flags[flag]).toBe(true);
    expect(loaded.packs[greek].receipts[choiceId]).toBe(deed.turn);
    expect(loaded.log.find((entry) => entry.seq === deed.seq)).toEqual({
      ...deed,
      items: deed.items.filter(({ id }) => id !== `${stem}-record` && id !== record),
    });
    expect(loaded.knowledge.facts[fact]).toBeUndefined();
    expect(loaded.knowledge.known.vale[fact]).toBeUndefined();
    expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
  }
});

it("preserves an old Polyphemus bargain made with the ship’s wineskin, now the one Wine", async () => {
  const prior = await releasedRules("0c5f4f1d683f33061a500ec64aebf4e8ce14df51", 232);
  const stem = "greek-story-euripides-cyclops";
  const vesselWine = `${stem}-object`;
  const answer = `${stem}-second-answer`;
  const fact = `claim:${greek}:${stem}-record:${answer}`;
  const trip = releasedGreekVisit(prior, "greek-sicily");
  trip.act("talk", { target: `${stem}-first` });
  trip.act("take", { item: vesselWine });
  trip.act("give", { item: vesselWine, target: `${stem}-second` });
  trip.act("read", { item: `${stem}-record` });
  const world = trip.world;
  expect(prior.shared({ op: "validate", world }).ok).toBe(true);
  expect(world.knowledge.known.vale[fact]).toMatchObject({ kind: "read", book: `${stem}-record` });

  const upgraded = decodeSave(JSON.stringify(world));
  expect(upgraded.packs[greek].receipts[answer]).toBe(world.packs[greek].receipts[answer]);
  expect(upgraded.packs[greek].choices[`${stem}-outcome`]).toBe("second");
  expect(upgraded.items[vesselWine]).toBeUndefined();
  expect(upgraded.gone ?? []).not.toContain(vesselWine);
  expect(upgraded.gone ?? []).not.toContain("greek-wine-skin");
  expect(upgraded.items["greek-wine-skin"].holder).toBe("greek-courtyard");
  expect(upgraded.knowledge.facts[fact]).toBeUndefined();
  expect(upgraded.knowledge.known.vale[fact]).toBeUndefined();
  expect(upgraded.items[`${stem}-record`]).toBeUndefined();
});

it("restores Lysistrata’s recorded Treasury Key custody so she keeps watch at night", async () => {
  const prior = await releasedRules("663334e9586ac900da6a3fccaa49da59ade5dd31", 233);
  const stem = "greek-story-aristophanes-lysistrata";
  const keeper = `${stem}-first`;
  const key = `${stem}-object`;
  const answer = `${stem}-first-answer`;
  const trip = releasedGreekVisit(prior, "greek-acropolis");
  trip.act("talk", { target: keeper });
  trip.act("take", { item: key });
  trip.act("give", { item: key, target: keeper });
  for (let turn = 0; turn < DAYLIGHT_TURNS && !isNight(trip.world); turn++)
    trip.act("wait", { sleep: undefined });
  const old = trip.world;
  const receipt = old.packs[greek].receipts[answer];
  expect(old.packs[greek].revision).toBe(48);
  expect(receipt).toBeTypeOf("number");
  expect(old.gone).toContain(key);
  expect(old.usedUp).toContain(key);
  expect(isNight(old)).toBe(true);
  expect(prior.shared({ op: "validate", world: old }).ok).toBe(true);

  const shared = dispatchShared({
    op: "upgrade", world: old, from: "full-card-world/233",
  });
  expect(shared.ok, shared.error).toBe(true);
  for (const world of [decodeSave(JSON.stringify(old)), shared.world]) {
    expect(world.packs[greek].receipts[answer]).toBe(receipt);
    expect(world.packs[greek].choices[`${stem}-outcome`]).toBe("first");
    expect(world.packs[greek].receipts["greek-acropolis-lampito-shares-bread"]).toBeUndefined();
    expect(world.items[key]).toEqual({ ...old.items[key], holder: keeper });
    expect(world.gone ?? []).not.toContain(key);
    expect(world.usedUp).not.toContain(key);
    expect(isNight(world)).toBe(true);
    expect(entityActive(world, keeper)).toBe(true);
    expect(decodeSave(encodeSave(world))).toEqual(world);
  }
}, 30_000);

it("stores resident trust when it is earned and compacts old zero entries", () => {
  const creon = "greek-creon";
  const guard = "greek-guard";
  const world = createWorld();
  expect(world.actors[creon].trust[guard]).toBeUndefined();
  expect(world.actors[guard].trust.vale).toBe(0);
  gainTrust(world, guard, creon);
  expect(world.actors[guard].trust[creon]).toBe(1);

  world.packs[greek].revision = 43;
  world.actors[creon].trust[guard] = 0;
  const loaded = decodeSave(JSON.stringify(world));
  expect(loaded.actors[creon].trust[guard]).toBeUndefined();
  expect(loaded.actors[guard].trust[creon]).toBe(1);
  expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
});

it("translates known directions in revision 47 saves and lets travelers leave the Long Walls", async () => {
  const prior = await releasedRules("0c5f4f1d683f33061a500ec64aebf4e8ce14df51", 232);
  const old = prior.createWorld();
  const agora = "greek-athens", walls = "greek-road-athens-piraeus";
  const avenue = "greek-civic-avenue", fork = "greek-city-road-fork";
  old.actors.vale.place = walls;
  old.crossings["pond-greek-harbor"].discovered = true;
  old.items.bell.holder = "vale";
  old.routeKnowledge.vale = [[agora, walls]];
  expect(old.packs[greek].revision).toBe(47);
  prior.validateWorld(old);

  const save = JSON.stringify(old);
  const shared = dispatchShared({ op: "create", save });
  expect(shared.ok, shared.error).toBe(true);
  for (const loaded of [decodeSave(save), shared.world]) {
    expect(loaded.packs[greek].revision).toBe(packDefinition(greek).revision);
    expect(loaded.items.bell.holder).toBe("vale");
    expect(loaded.actors.vale.place).toBe(walls);
    expect(knownRoute(loaded, "vale", agora, walls)).toEqual([agora, "greek-road-potters-lane", avenue, fork, walls]);
    expect(knownRoute(loaded, "vale", walls, agora)).toBeNull();
    expect(loaded.routeKnowledge.vale).not.toContainEqual([agora, walls]);
    expect(knownRoute(loaded, rhapsode, "greek-argive-farm", "greek-argolid-road")).toEqual([
      "greek-argive-farm", "greek-argive-jury", "greek-road-argos-mycenae", "greek-argos-sanctuary", "greek-argolid-road",
    ]);
    expect(loaded.routeKnowledge[rhapsode]).not.toContainEqual(["greek-harbor", "greek-argolid-road"]);
    expect(knownRoute(loaded, rhapsode, "greek-argolid-road", "greek-piraeus")).toEqual([
      "greek-argolid-road", "greek-road-saronic", "greek-piraeus",
    ]);
    expect(act(loaded, "move", (action) => action.target === fork).actors.vale.place).toBe(fork);
  }
});

describe("retired Greek place cards", () => {
  const court = "greek-areopagus";
  const formerOffering = "greek-areopagus-first-offering";
  const currentCard = "greek-story-aristophanes-wasps-object";
  const provisions = "greek-provisions";
  const formerSave = (holder) => {
    const world = createWorld();
    world.packs[greek].revision = 42;
    world.items[formerOffering] = { holder, history: [] };
    return world;
  };

  it("removes a place's active card while another place retains its own", () => {
    const world = formerSave("greek-acropolis");
    world.placeCard = { [court]: formerOffering, "greek-harbor": provisions };
    const loaded = decodeSave(JSON.stringify(world));
    expect(loaded.items[formerOffering]).toBeUndefined();
    expect(loaded.placeCard).toEqual({ "greek-harbor": provisions });
    expect(decodeSave(encodeSave(loaded)).placeCard).toEqual(loaded.placeCard);
  });

  it("keeps a place's other completed cards, omitting an empty record", () => {
    for (const [cards, expected] of [
      [[formerOffering, currentCard], { [court]: [currentCard] }],
      [[formerOffering], undefined],
    ]) {
      const world = formerSave(court);
      world.placeMet = { [court]: cards };
      const loaded = decodeSave(JSON.stringify(world));
      expect(loaded.items[formerOffering]).toBeUndefined();
      expect(loaded.placeMet).toEqual(expected);
      expect(decodeSave(encodeSave(loaded)).placeMet).toEqual(expected);
    }
  });

  it("keeps old grave Honey and its history when retiring the grave's card", () => {
    const honey = "greek-antigone-grave-honey";
    const grave = "greek-polynices-hollow";
    const buried = funeralJourney().buried;
    for (const completed of [false, true]) {
      const world = structuredClone(buried);
      const holder = completed ? grave : "greek-battlefield";
      const savedHoney = {
        holder,
        history: ["Vale leaves Honey as an offering."],
      };
      world.packs[greek].revision = 42;
      world.usedUp = world.usedUp.filter((id) => id !== honey);
      world.items[honey] = savedHoney;
      if (completed) world.placeMet = { [grave]: [honey] };
      else world.placeCard = { [grave]: honey };
      const loaded = decodeSave(JSON.stringify(world));
      expect(loaded.items[honey]).toEqual(savedHoney);
      expect(loaded.placeCard?.[grave]).toBeUndefined();
      expect(loaded.placeMet?.[grave]).toBeUndefined();
      expect(loaded.packs[greek].receipts).toEqual(world.packs[greek].receipts);
      expect(decodeSave(encodeSave(loaded)).items[honey]).toEqual(savedHoney);
    }
  });
});
