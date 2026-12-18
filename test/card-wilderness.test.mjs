import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import {
  activeExpedition,
  currentExpeditionLayer,
  exits,
  packDefinition,
  packPlaces,
  wildernessGateExits,
} from "../v2/card-game/rules.mjs";
import { availableCards, cardActions, lockWords, shutBoxes } from "../v2/card-game/cards.mjs";
import { boxOpen, boxWant } from "../v2/card-game/world/boxes.mjs";
import { itemLevelOf } from "../v2/card-game/world/ecosystem.mjs";
import { LOCKED_BOX } from "../v2/card-game/locked-box.mjs";
import { wayCarving } from "../v2/card-game/scene.mjs";
import { consume } from "../v2/card-game/pack-items.mjs";
import { runHash } from "../v2/card-game/pack-rules.mjs";
import { validatePackDefinition } from "../v2/card-game/pack-registry.mjs";
import {
  DEPTH_MONSTERS,
  MYRTO_ID,
  PROVISIONS_ID,
  WILDERNESS_MONSTER_IDS,
  applyWildernessAction,
  heldInWilderness,
  isRoadPlace,
  journeyDoors,
  journeyKinds,
  journeyRooms,
  recordListenerOffering,
  settleTolls,
  settleWildernessCombat,
  validWilderness,
} from "../v2/card-game/world/wilderness.mjs";
import { dispatchShared, load } from "../v2/card-game/shared-world.mjs";
import { arrowDeath } from "../v2/card-game/world/bow.mjs";
import stageLight from "../v2/card-game/stage-light.json" with { type: "json" };
import worldStaging from "../v2/card-game/assets/staging/worlds.json" with { type: "json" };

const CARD_GAME_DIR = path.resolve("v2/card-game");

// Journey rules on a made-up state: two travelers standing where a door is.
const DOOR_PLACE = "test-door-place";
function synthetic() {
  const actors = {
    "test-ann": { place: DOOR_PLACE },
    "test-bo": { place: DOOR_PLACE },
  };
  for (const id of WILDERNESS_MONSTER_IDS) actors[id] = { place: "test-den" };
  return {
    turn: 5,
    run: { seed: 31 },
    actors,
    items: { "test-find": { holder: "test-shelf", history: [] } },
    usedUp: ["test-find"],
    standoffs: [],
    peaceUntil: {},
  };
}
function enter(s, actor, eaten = []) {
  applyWildernessAction(
    s,
    { actor, phase: "enter", target: "test-beyond", text: "" },
    { consumeItem: (_, id) => eaten.push(id) },
  );
  return eaten;
}
const act = (s, actor, phase, eaten = []) =>
  applyWildernessAction(s, { actor, phase, text: "" }, { consumeItem: (_, id) => eaten.push(id) });

describe("rooms a journey draws from the orbs laid", () => {
  const rooms = [
    { id: "test-a1", biome: "test-ash" },
    { id: "test-a2", biome: "test-ash" },
    { id: "test-a3", biome: "test-ash" },
    { id: "test-a4", biome: "test-ash" },
    { id: "test-b1", biome: "test-brine" },
    { id: "test-b2", biome: "test-brine" },
    { id: "test-c1", biome: "test-cloud" },
  ];
  const ash = { id: "test-ash-orb", biomes: ["test-ash"] };
  const brine = { id: "test-brine-orb", biomes: ["test-brine"] };
  const cloud = { id: "test-cloud-orb", biomes: ["test-cloud"] };
  const biomeOf = (id) => rooms.find((room) => room.id === id).biome;
  const rollFor = (seed) => (key) => runHash({ run: { seed } }, key);

  it("draws only rooms of the orb's biome from one orb", () => {
    const picked = journeyRooms(rooms, [ash], rollFor(7));
    expect([...picked].sort()).toEqual(["test-a1", "test-a2", "test-a3", "test-a4"]);
  });

  it("mixes in the biomes of each extra orb, one room of each first", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const two = journeyRooms(rooms, [ash, brine], rollFor(seed));
      expect(two).toHaveLength(6);
      expect(new Set(two.slice(0, 2).map(biomeOf))).toEqual(new Set(["test-ash", "test-brine"]));
      const three = journeyRooms(rooms, [ash, brine, cloud], rollFor(seed));
      expect(new Set(three.slice(0, 3).map(biomeOf))).toEqual(
        new Set(["test-ash", "test-brine", "test-cloud"]),
      );
    }
  });

  it("makes the same wilderness from the same seed, and shuffles with another", () => {
    const orbs = [ash, brine];
    expect(journeyRooms(rooms, orbs, rollFor(11))).toEqual(journeyRooms(rooms, orbs, rollFor(11)));
    const seen = new Set(
      [11, 12, 13, 14, 15, 16].map((seed) => journeyRooms(rooms, orbs, rollFor(seed)).join()),
    );
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe("what each room of a journey holds", () => {
  const rollFor = (seed) => (key) => runHash({ run: { seed } }, key);
  const plan = { exitFrom: 3, chances: { monster: 2, item: 1, exit: 1 } };

  it("starts with a monster and ends at the exit by the last room", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const kinds = journeyKinds(5, plan, rollFor(seed));
      expect(kinds[0]).toBe("monster");
      expect(kinds.at(-1)).toBe("exit");
      expect(kinds.indexOf("exit")).toBe(kinds.length - 1);
      expect(kinds.length).toBeGreaterThanOrEqual(3);
      expect(kinds.length).toBeLessThanOrEqual(5);
    }
  });

  it("draws monsters, items and an early exit by the pack's chances", () => {
    const seen = new Set();
    for (let seed = 1; seed <= 60; seed++) seen.add(journeyKinds(6, plan, rollFor(seed)).join());
    const all = [...seen].join();
    expect(all).toContain("item");
    expect([...seen].some((kinds) => kinds.split(",").length < 6)).toBe(true);
    const onlyMonsters = journeyKinds(4, { chances: { monster: 1 } }, rollFor(3));
    expect(onlyMonsters).toEqual(["monster", "monster", "monster", "exit"]);
  });

  it("draws the same rooms from the same seed", () => {
    expect(journeyKinds(6, plan, rollFor(9))).toEqual(journeyKinds(6, plan, rollFor(9)));
  });
});

describe("a wilderness journey", () => {
  it("spends no Provisions and saves its stops on the traveler who enters", () => {
    const s = synthetic();
    expect(enter(s, "test-ann")).toEqual([]);
    const journey = activeExpedition(s, "test-ann");
    expect(journey.from).toBe(DOOR_PLACE);
    expect(journey.depth).toBe(1);
    expect(journey.stops.map((stop) => [stop.depth, stop.kind])).toEqual([
      [1, "monster"],
      [2, "monster"],
      [3, "exit"],
    ]);
    for (const stop of journey.stops) expect(packPlaces[stop.room]?.packId).toBe("wilderness");
    const [first] = journey.stops;
    expect(DEPTH_MONSTERS[1]).toContain(first.monster);
    expect(s.actors["test-ann"].place).toBe(first.room);
    expect(s.actors[first.monster].place).toBe(first.room);
    expect(activeExpedition(s, "test-bo")).toBeNull();
    expect(s.actors["test-bo"].place).toBe(DOOR_PLACE);
  });

  it("gives travelers who enter apart their own journeys in rooms of their own", () => {
    const s = synthetic();
    enter(s, "test-ann");
    enter(s, "test-bo");
    const ann = activeExpedition(s, "test-ann");
    const bo = activeExpedition(s, "test-bo");
    expect(bo).not.toBe(ann);
    const annRooms = ann.stops.map((stop) => stop.room);
    for (const stop of bo.stops) expect(annRooms).not.toContain(stop.room);
    ann.stops[0].monsterCleared = true;
    expect(bo.stops[0].monsterCleared).toBe(false);
  });

  it("goes deeper without more Provisions, and leaving ends it", () => {
    const s = synthetic();
    const eaten = enter(s, "test-ann");
    const before = structuredClone(activeExpedition(s, "test-ann").stops);
    currentExpeditionLayer(s, "test-ann").monsterCleared = true;
    act(s, "test-ann", "descend", eaten);
    expect(eaten).toEqual([]);
    expect(activeExpedition(s, "test-ann").depth).toBe(2);
    expect(s.actors["test-ann"].place).toBe(before[1].room);
    expect(currentExpeditionLayer(s, "test-ann")).toEqual(before[1]);

    act(s, "test-ann", "retreat", eaten);
    expect(activeExpedition(s, "test-ann")).toBeNull();
    expect(s.actors["test-ann"].place).toBe(DOOR_PLACE);
    expect(eaten).toEqual([]);
  });

  const saved = (s) => ({
    ...s,
    wilderness: {
      ...s.wilderness,
      active: { "test-ann": { ...activeExpedition(s, "test-ann"), from: "forest-trail" } },
    },
  });
  const beat = (s, stop) =>
    settleWildernessCombat(s, "test-ann", stop.monster, {
      location: stop.room,
      resolve: { "test-ann": 4, [stop.monster]: 0 },
    });

  it("keeps each room's door shut while its monster stands and opens it when the monster is beaten", () => {
    const s = synthetic();
    enter(s, "test-ann");
    const [first, second] = activeExpedition(s, "test-ann").stops;
    const door = { kind: "guarded", at: first.room, id: second.room };
    expect(journeyDoors(s)).toEqual([{ ...door, guard: first.monster, open: false, for: "test-ann" }]);
    expect(boxOpen(s, door, "test-ann")).toBe(false);
    expect(boxWant(s, door, "test-ann")).toEqual({
      kind: "person",
      target: first.monster,
      step: { verb: "attack" },
    });
    beat(s, first);
    expect(boxOpen(s, door, "test-ann")).toBe(true);
  });

  it("needs a win in each monster room, finds an item room open, and ends at the exit", () => {
    const s = synthetic();
    enter(s, "test-ann");
    const journey = activeExpedition(s, "test-ann");
    const rooms = journey.stops.map((stop) => stop.room);
    const spare = Object.keys(packPlaces).find(
      (id) => packPlaces[id].packId === "wilderness" && !rooms.includes(id),
    );
    const exit = journey.stops.pop();
    journey.stops.push(
      { ...structuredClone(journey.stops[1]), depth: 3, room: exit.room },
      { depth: 4, room: spare, kind: "item", monsterCleared: false },
      { ...exit, depth: 5, room: rooms[0] },
    );
    expect(validWilderness(saved(s))).toBe(true);
    let wins = 0;
    while (currentExpeditionLayer(s, "test-ann").kind === "monster") {
      const stop = currentExpeditionLayer(s, "test-ann");
      expect(journeyDoors(s)).toMatchObject([{ open: false }]);
      beat(s, stop);
      wins += 1;
      if (stop.depth === 3) s.wilderness.finds[3].push("test-find");
      act(s, "test-ann", "descend");
    }
    expect(wins).toBe(3);
    const item = currentExpeditionLayer(s, "test-ann");
    expect(item.kind).toBe("item");
    expect(s.items["test-find"].holder).toBe(spare);
    expect(journeyDoors(s)).toMatchObject([{ id: rooms[0], open: true }]);
    act(s, "test-ann", "descend");
    expect(currentExpeditionLayer(s, "test-ann")).toMatchObject({ kind: "exit", monsterCleared: true });
    expect(journeyDoors(s)).toEqual([]);
    expect(validWilderness(saved(s))).toBe(true);
  });

  it("raises what a journey finds by each extra orb laid", () => {
    const s = synthetic();
    enter(s, "test-ann");
    const journey = activeExpedition(s, "test-ann");
    journey.boost = 2;
    const stop = currentExpeditionLayer(s, "test-ann");
    s.wilderness.finds[1].push("test-find");
    const before = itemLevelOf(s, "test-find");
    beat(s, stop);
    expect(s.items["test-find"].holder).toBe(stop.room);
    expect(itemLevelOf(s, "test-find")).toBe(before + 2);
    expect(validWilderness(saved(s))).toBe(true);
  });

  it("lays out the same rooms behind a door every time in one world, for no Provisions", () => {
    const s = synthetic();
    const eaten = enter(s, "test-ann");
    const rooms = activeExpedition(s, "test-ann").stops.map((stop) => [stop.room, stop.kind, stop.monster]);
    currentExpeditionLayer(s, "test-ann").monsterCleared = true;
    act(s, "test-ann", "retreat", eaten);
    s.turn += 4;
    enter(s, "test-ann", eaten);
    expect(eaten).toEqual([]);
    expect(activeExpedition(s, "test-ann").depth).toBe(1);
    expect(currentExpeditionLayer(s, "test-ann")).toMatchObject({ monsterCleared: false });
    expect(activeExpedition(s, "test-ann").stops.map((stop) => [stop.room, stop.kind, stop.monster])).toEqual(rooms);
    const other = synthetic();
    other.run.seed = 32;
    enter(other, "test-ann");
    expect(activeExpedition(other, "test-ann").stops.map((stop) => stop.room)).not.toEqual(rooms.map(([room]) => room));
  });

  it("opens the clearing to whoever beats its monster and lays out what the depth holds", () => {
    const s = synthetic();
    enter(s, "test-ann");
    const stop = currentExpeditionLayer(s, "test-ann");
    s.wilderness.finds[1].push("test-find");
    expect(heldInWilderness(s, "test-find")).toBe(true);
    const settled = settleWildernessCombat(s, "test-ann", stop.monster, {
      location: stop.room,
      resolve: { "test-ann": 4, [stop.monster]: 0 },
    });
    expect(settled.kind).toBe("monster-defeated");
    expect(settled.revealed).toContain("test-find");
    expect(stop.monsterCleared).toBe(true);
    expect(s.items["test-find"].holder).toBe(stop.room);
    expect(s.usedUp).not.toContain("test-find");
    expect(s.wilderness.finds[1]).toEqual([]);
    expect(heldInWilderness(s, "test-find")).toBe(false);
  });

  it("sends a beaten traveler back to the door and resumes the same journey on entry", () => {
    const s = synthetic();
    enter(s, "test-ann");
    currentExpeditionLayer(s, "test-ann").monsterCleared = true;
    act(s, "test-ann", "descend");
    const journey = structuredClone(activeExpedition(s, "test-ann"));
    const stop = currentExpeditionLayer(s, "test-ann");
    const settled = settleWildernessCombat(s, stop.monster, "test-ann");
    expect(settled).toMatchObject({ kind: "traveler-knockback", from: DOOR_PLACE });
    expect(s.actors["test-ann"].place).toBe(DOOR_PLACE);
    expect(activeExpedition(s, "test-ann")).toEqual(journey);
    expect(s.actors[stop.monster].place).toBe(stop.room);
    s.turn += 7;
    enter(s, "test-ann");
    expect(activeExpedition(s, "test-ann")).toEqual(journey);
    expect(activeExpedition(s, "test-ann").stops[0].monsterCleared).toBe(true);
    expect(s.actors["test-ann"].place).toBe(stop.room);
    expect(s.actors[stop.monster].place).toBe(stop.room);
  });

  const tolled = () => {
    const s = synthetic();
    s.items["test-gift"] = { holder: "test-ann", history: [] };
    for (const id of WILDERNESS_MONSTER_IDS) s.actors[id].want = { kind: "item", target: "test-gift" };
    enter(s, "test-ann");
    const [first, second] = activeExpedition(s, "test-ann").stops;
    return { s, first, door: { kind: "guarded", at: first.room, id: second.room } };
  };

  it("keeps the door shut until its guard is beaten or holds the item it wants", () => {
    const { s, first, door } = tolled();
    expect(first.toll).toBe("test-gift");
    expect(journeyDoors(s)).toEqual([
      { ...door, guard: first.monster, open: false, for: "test-ann", wants: "test-gift" },
    ]);
    expect(boxOpen(s, door, "test-ann")).toBe(false);
    expect(boxWant(s, door, "test-ann")).toEqual({
      kind: "item",
      target: "test-gift",
      step: { verb: "give", to: first.monster },
    });
    s.items["test-gift"].holder = first.room;
    expect(boxOpen(s, door, "test-ann")).toBe(false);
    s.items["test-gift"].holder = first.monster;
    expect(boxOpen(s, door, "test-ann")).toBe(true);
  });

  it("lets the paid guard step aside, lays out no loot and keeps the gift at that depth", () => {
    const { s, first, door } = tolled();
    s.wilderness.finds[1].push("test-find");
    s.items["test-gift"].holder = first.monster;
    settleTolls(s);
    expect(first.monsterCleared).toBe(true);
    expect(boxOpen(s, door, "test-ann")).toBe(true);
    expect(s.wilderness.finds[1]).toEqual(["test-find", "test-gift"]);
    expect(s.usedUp).toContain("test-gift");
    expect(s.usedUp).toContain("test-find");
    expect(s.actors[first.monster].place).toBe(first.room);
    expect(validWilderness(saved(s))).toBe(true);
    settleTolls(s);
    expect(s.wilderness.finds[1]).toEqual(["test-find", "test-gift"]);
  });

  it("keeps the toll on a Strike win, which lays out loot as before", () => {
    const { s, first, door } = tolled();
    s.wilderness.finds[1].push("test-find");
    beat(s, first);
    expect(boxOpen(s, door, "test-ann")).toBe(true);
    expect(s.items["test-find"].holder).toBe(first.room);
    expect(s.items["test-gift"].holder).toBe("test-ann");
    expect(s.wilderness.finds[1]).toEqual([]);
  });

  it("asks for nothing when the guard wants nothing, and tolls the same from the same seed", () => {
    expect(tolled().first).toEqual(tolled().first);
    const s = synthetic();
    enter(s, "test-ann");
    expect(currentExpeditionLayer(s, "test-ann").toll).toBeUndefined();
    expect(journeyDoors(s)[0].wants).toBeUndefined();
  });

  it("rejects a saved wilderness of the wrong shape", () => {
    const s = synthetic();
    const fresh = { finds: { 1: [], 2: [], 3: [] }, active: {}, gates: [], knownGates: {}, listenerItems: [] };
    expect(validWilderness({ ...s, wilderness: fresh })).toBe(true);
    expect(validWilderness({ ...s, wilderness: { ...fresh, finds: { 1: [], 2: [] } } })).toBe(false);
    expect(validWilderness({ ...s, wilderness: { ...fresh, finds: { 1: ["test-none"], 2: [], 3: [] } } })).toBe(false);
    expect(validWilderness({ ...s, wilderness: { ...fresh, finds: undefined, roads: {} } })).toBe(false);
    enter(s, "test-ann");
    const journey = activeExpedition(s, "test-ann");
    expect(
      validWilderness({
        ...s,
        wilderness: { ...fresh, active: { "test-ann": { ...journey, stops: [] } } },
      }),
    ).toBe(false);
    expect(
      validWilderness({
        wilderness: { finds: null, active: null, gates: [], knownGates: null, listenerItems: [] },
      }),
    ).toBe(false);
  });
});

const DOOR = "wilderness-mossy-crossroads";
const DOOR_AT = "forest-trail";
const ORB = "wilderness-earth-orb";

function giveItem(world, itemId, holder) {
  world.usedUp = (world.usedUp || []).filter((id) => id !== itemId);
  if (world.gone) {
    world.gone = world.gone.filter((id) => id !== itemId);
    if (!world.gone.length) delete world.gone;
  }
  world.items[itemId].holder = holder;
}

function stepAction(world, predicate) {
  const act = legalActions(world, "vale").find(predicate);
  expect(act, "expected legal action").toBeTruthy();
  const res = play(world, act, world.revision);
  expect(res.ok, res.error).toBe(true);
  validateWorld(res.state);
  return res.state;
}

function atOpenDoor(options) {
  const s = createWorld(options);
  s.actors.vale.place = DOOR_AT;
  giveItem(s, ORB, DOOR_AT);
  return s;
}
const enterDoor = (s) => stepAction(s, (a) => a.kind === "expedition" && a.phase === "enter");

function clearCurrentLayer(world) {
  let s = world;
  const layer = currentExpeditionLayer(s, "vale");
  if (layer.kind !== "monster") return s;
  s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "engage-monster");
  const monster = layer.monster;
  const conflict = s.standoffs.find((c) => c.location === layer.room);
  expect(conflict).toBeTruthy();
  conflict.resolve[monster] = 1;
  conflict.resolve.vale = 4;
  s = stepAction(s, (a) => a.kind === "attack" && a.target === monster);
  expect(currentExpeditionLayer(s, "vale").monsterCleared).toBe(true);
  return s;
}

describe("the Deep Wilderness pack and its earth door", () => {
  const pack = packDefinition("wilderness");
  const roomIds = Object.keys(pack.places);
  const monsterIds = Object.keys(pack.avatars);

  it("mounts 12 rooms, 5 monsters, the orb and the door carvings with their art", () => {
    expect(pack.id).toBe("wilderness");
    expect(roomIds).toHaveLength(12);
    expect(monsterIds).toHaveLength(5);
    expect([...new Set(Object.values(DEPTH_MONSTERS).flat())].sort()).toEqual([...monsterIds].sort());

    for (const id of roomIds) {
      const place = packPlaces[id];
      expect(place.backdrop).toMatch(/^assets\/wilderness\/[a-z0-9-]+\.webp$/u);
      expect(existsSync(path.join(CARD_GAME_DIR, place.backdrop))).toBe(true);
      expect(stageLight.places[id]?.sky).toBe(1);
      expect(worldStaging.places[id]?.spots?.length).toBeGreaterThanOrEqual(6);
    }
    for (const id of monsterIds) {
      expect(WILDERNESS_MONSTER_IDS.has(id)).toBe(true);
      expect(existsSync(path.join(CARD_GAME_DIR, pack.avatars[id].portrait))).toBe(true);
    }
    const door = pack.crossings.find((c) => c.from === DOOR_AT && c.to === DOOR);
    expect(door.sealed).toEqual({});
    expect(door.requires).toEqual([{ kind: "item_at", item: ORB, place: DOOR_AT }]);
    for (const file of [pack.items[ORB].art, door.scenery.carving.shut, door.scenery.carving.open])
      expect(existsSync(path.join(CARD_GAME_DIR, file))).toBe(true);
  });

  it("allows a carving only on a sealed crossing, with both images in the pack's folder", () => {
    const unsealed = structuredClone(pack);
    delete unsealed.crossings[0].sealed;
    expect(() => validatePackDefinition(unsealed)).toThrow(/scenery/u);
    const stray = structuredClone(pack);
    stray.crossings[0].scenery.carving.shut = "assets/card-back-locked.webp";
    expect(() => validatePackDefinition(stray)).toThrow(/scenery/u);
    const half = structuredClone(pack);
    delete half.crossings[0].scenery.carving.open;
    expect(() => validatePackDefinition(half)).toThrow(/scenery/u);
  });

  it("starts the orb on a road, away from the door", () => {
    for (const seed of [1, 7, 42, 1234]) {
      const s = createWorld({ seed });
      expect(s.usedUp).not.toContain(ORB);
      expect(isRoadPlace(s.items[ORB].holder)).toBe(true);
      expect(s.items[ORB].holder).not.toBe(DOOR_AT);
    }
  });

  it("opens the door on the orb alone and scatters the orb when the traveler goes in", () => {
    let s = createWorld({ seed: 42 });
    s.actors.vale.place = DOOR_AT;
    const known = () => true;

    // Shut: an ordinary locked box, with its own carving and its lock read from the want.
    expect(shutBoxes(s).map((box) => [box.id, box.kind])).toContainEqual([DOOR, "crossing"]);
    expect(shutBoxes(s).find((box) => box.id === DOOR).want).toEqual({
      kind: "place",
      target: DOOR_AT,
      step: { verb: "lay", items: [ORB] },
    });
    expect(lockWords(s, DOOR, known)).not.toBe(LOCKED_BOX);
    expect(wayCarving(s, DOOR)).toBe(`./${pack.crossings[0].scenery.carving.shut}`);
    expect(legalActions(s, "vale").filter((a) => a.target === DOOR)).toEqual([]);
    expect(legalActions(s, "vale").some((a) => a.kind === "accept" && a.box === DOOR)).toBe(false);

    // Carrying the orb is not enough: it has to lie at the door.
    giveItem(s, ORB, "vale");
    expect(shutBoxes(s).some((box) => box.id === DOOR)).toBe(true);
    s = stepAction(s, (a) => a.kind === "drop" && a.item === ORB);
    expect(shutBoxes(s).some((box) => box.id === DOOR)).toBe(false);
    expect(wayCarving(s, DOOR)).toBe(`./${pack.crossings[0].scenery.carving.open}`);
    expect(availableCards(s)).toContain(DOOR);
    expect(legalActions(s, "vale").some((a) => a.kind === "take" && a.item === ORB)).toBe(true);

    // Open: one play, and never a plain walk through.
    const offered = legalActions(s, "vale").filter((a) => a.target === DOOR);
    expect(offered.map((a) => [a.kind, a.phase])).toEqual([["expedition", "enter"]]);
    expect(cardActions(s, [DOOR]).actions).toHaveLength(1);

    // Entering scatters the orb to another road; that changes nothing begun.
    const provisions = structuredClone(s.items[PROVISIONS_ID]);
    s = enterDoor(s);
    expect(s.items[PROVISIONS_ID]).toEqual(provisions);
    expect(isRoadPlace(s.items[ORB].holder)).toBe(true);
    expect(s.items[ORB].holder).not.toBe(DOOR_AT);
    expect(s.usedUp).not.toContain(ORB);
    const journey = structuredClone(activeExpedition(s, "vale"));
    expect(journey.from).toBe(DOOR_AT);
    expect(s.actors.vale.place).toBe(journey.stops[0].room);
    expect(journey.stops[0].kind).toBe("monster");
    expect(journey.stops.at(-1).kind).toBe("exit");
    expect(journey.boost).toBeUndefined();
    for (const stop of journey.stops)
      expect(pack.items[ORB].biomes).toContain(pack.places[stop.room].biome);
    expect(activeExpedition(s, "vale")).toEqual(journey);
    expect(decodeSave(encodeSave(s))).toEqual(s);

    const next = journey.stops[1].room;
    expect(shutBoxes(s)).toContainEqual(expect.objectContaining({ id: next, kind: "guarded" }));
    expect(availableCards(s)).toContain(next);
    expect(lockWords(s, next, known)).toBe(
      `Give ${pack.items[pack.avatars[journey.stops[0].monster].want.target].name} to ${pack.avatars[journey.stops[0].monster].name}`,
    );
    expect(cardActions(s, [next]).actions).toEqual([]);

    // No way back from here: only the exit or a lost fight leads out.
    expect(availableCards(s)).not.toContain(DOOR_AT);
    expect(legalActions(s, "vale").some((a) => a.phase === "retreat")).toBe(false);
    const orbAt = s.items[ORB].holder;
    settleWildernessCombat(s, journey.stops[0].monster, "vale");
    expect(s.actors.vale.place).toBe(DOOR_AT);
    expect(activeExpedition(s, "vale")).toEqual(journey);

    expect(shutBoxes(s).some((box) => box.id === DOOR)).toBe(false);
    expect(cardActions(s, [DOOR]).actions.map((a) => a.phase)).toEqual(["enter"]);
    expect(legalActions(s, "moth").some((a) => a.phase === "enter")).toBe(false);
    s = enterDoor(s);
    expect(activeExpedition(s, "vale")).toEqual(journey);
    expect(s.actors.vale.place).toBe(journey.stops[0].room);
    expect(s.items[ORB].holder).toBe(orbAt);
  });

  it("gives each monster a starting want for an item that can come back, and keeps it at home", () => {
    let s = createWorld({ seed: 42 });
    for (const id of monsterIds) {
      expect(pack.avatars[id].anchored).toBe(true);
      expect(s.actors[id].want).toMatchObject({ kind: "item", target: pack.avatars[id].want.target });
    }
    for (let i = 0; i < 6; i++) s = stepAction(s, (a) => a.kind === "wait" && !a.sleep);
    for (const id of monsterIds) expect(s.actors[id].place).toBe(pack.avatars[id].home);
  });

  it("opens the door onward when the traveler gives the monster what it wants", () => {
    const run = () => enterDoor(atOpenDoor({ seed: 42 }));
    let s = run();
    expect(activeExpedition(s, "vale")).toEqual(activeExpedition(run(), "vale"));
    const layer = currentExpeditionLayer(s, "vale");
    const gift = layer.toll;
    expect(gift).toBe(pack.avatars[layer.monster].want.target);
    const next = activeExpedition(s, "vale").stops[1].room;
    giveItem(s, gift, "vale");
    const pair = cardActions(s, [gift, layer.monster]).actions;
    expect(pair.map((a) => a.kind)).toEqual(["give"]);
    expect(cardActions(s, [layer.monster]).actions.map((a) => a.kind)).toEqual([]);
    expect(legalActions(s, "vale").some((a) => a.kind === "talk" && a.target === layer.monster)).toBe(true);
    expect(cardActions(s, ["vale", layer.monster]).actions.map((a) => a.phase)).toEqual(["engage-monster"]);
    const lying = Object.keys(s.items).filter((id) => s.items[id].holder === layer.room).sort();
    s = stepAction(s, (a) => a.key === pair[0].key);
    const paid = currentExpeditionLayer(s, "vale");
    expect(paid.monsterCleared).toBe(true);
    expect(s.wilderness.finds[1]).toContain(gift);
    expect(s.usedUp).toContain(gift);
    expect(Object.keys(s.items).filter((id) => s.items[id].holder === layer.room).sort()).toEqual(lying);
    expect(shutBoxes(s).some((box) => box.id === next)).toBe(false);
    expect(s.actors[layer.monster].place).toBe(layer.room);
    expect(legalActions(s, "vale").some((a) => a.phase === "descend")).toBe(true);
  });

  it("offers Talk on a creature alone, Fight with yourself, Give with an item", () => {
    const s = enterDoor(atOpenDoor({ seed: 42 }));
    const { monster } = currentExpeditionLayer(s, "vale");
    giveItem(s, "greek-agora-cheese", "vale");
    const plays = (cards) => cardActions(s, cards).actions.map((a) => [a.kind, a.phase]);
    expect(plays([monster])).toEqual([]);
    expect(legalActions(s, "vale").some((a) => a.kind === "talk" && a.target === monster)).toBe(true);
    expect(plays(["vale", monster])).toEqual([["expedition", "engage-monster"]]);
    expect(plays(["greek-agora-cheese", monster])).toEqual([["give", undefined]]);
    const [fight] = cardActions(s, ["vale", monster]).actions;
    expect(fight.text).toBe(`Vale steps up to fight ${pack.avatars[monster].name}.`);
  });

  it("takes a willing companion in and onward through Accompany, and it joins the fight", () => {
    let s = atOpenDoor({ seed: 42 });
    s.actors.moth.place = DOOR_AT;
    s.actors.moth.trust.vale = 2;
    const [ask] = cardActions(s, ["moth", DOOR]).actions;
    expect([ask.kind, ask.phase]).toEqual(["accompany", "enter"]);
    s = stepAction(s, (a) => a.key === ask.key);
    const layer = currentExpeditionLayer(s, "vale");
    expect(s.actors.vale.place).toBe(layer.room);
    expect(s.actors.moth.place).toBe(layer.room);
    s = stepAction(s, (a) => a.phase === "engage-monster");
    expect(Object.keys(s.standoffs[0].resolve)).toContain("moth");

    s.standoffs = [];
    currentExpeditionLayer(s, "vale").monsterCleared = true;
    const next = activeExpedition(s, "vale").stops[1].room;
    const [onward] = cardActions(s, ["moth", next]).actions;
    expect([onward.kind, onward.phase]).toEqual(["accompany", "descend"]);
    s = stepAction(s, (a) => a.key === onward.key);
    expect(s.actors.vale.place).toBe(next);
    expect(s.actors.moth.place).toBe(next);
    expect(activeExpedition(s, "vale").depth).toBe(2);
  });

  it("lets a paid creature stay in its room and come along by Accompany, never into a room it guards", () => {
    let s = enterDoor(atOpenDoor({ seed: 42 }));
    const layer = currentExpeditionLayer(s, "vale");
    const creature = layer.monster;
    const journey = activeExpedition(s, "vale");
    const next = journey.stops[1];
    const other = [...WILDERNESS_MONSTER_IDS].find((id) => id !== creature);
    Object.assign(next, { kind: "monster", monster: other, monsterCleared: false });
    delete next.toll;
    expect(cardActions(s, [creature, next.room]).actions).toEqual([]);

    giveItem(s, layer.toll, "vale");
    s = stepAction(s, (a) => a.kind === "give" && a.item === layer.toll && a.target === creature);
    expect(s.actors[creature].place).toBe(layer.room);
    expect(s.actors[creature].trust.vale).toBeGreaterThan(0);
    const [ask] = cardActions(s, [creature, next.room]).actions;
    expect([ask.kind, ask.phase]).toEqual(["accompany", "descend"]);
    s = stepAction(s, (a) => a.key === ask.key);
    expect(s.actors.vale.place).toBe(next.room);
    expect(s.actors[creature].place).toBe(next.room);
    expect(s.actors[other].place).toBe(next.room);
    s = stepAction(s, (a) => a.phase === "engage-monster");
    expect(Object.keys(s.standoffs[0].resolve)).toEqual(expect.arrayContaining(["vale", other, creature]));
    const seen = s.log.length;
    s = stepAction(s, (a) => a.kind === "guard");
    const blows = s.log.slice(seen).filter((e) => e.verb === "attack" && e.actorId === creature);
    expect(blows.map((e) => e.targetId)).toEqual([other]);
    expect(s.actors[creature].place).toBe(next.room);

    activeExpedition(s, "vale").stops[2].monster = creature;
    activeExpedition(s, "vale").stops[2].kind = "monster";
    s.standoffs = [];
    currentExpeditionLayer(s, "vale").monsterCleared = true;
    expect(cardActions(s, [creature, activeExpedition(s, "vale").stops[2].room]).actions).toEqual([]);
  });

  it("scatters Grain/Grapes/Figs onto Roads (Depth 0) and Olives into the wilderness at Depth 1", () => {
    const s = createWorld();
    s.crossings["forest-trail-wilderness-crossroads"].discovered = true;
    // Depth 0 staple: Grapes regrow on a reachable Road so Travel Provisions never deadlocks.
    consume(s, "greek-grapes");
    expect(s.usedUp.includes("greek-grapes")).toBe(false);
    expect(isRoadPlace(s.items["greek-grapes"].holder)).toBe(true);

    consume(s, "greek-agora-olives");
    expect(s.usedUp.includes("greek-agora-olives")).toBe(true);
    expect(s.wilderness.finds[1]).toContain("greek-agora-olives");
    expect(heldInWilderness(s, "greek-agora-olives")).toBe(true);
    // Myrto learns the rumour!
    expect((s.actors[MYRTO_ID].rumours || []).some((r) => r.subject === "greek-agora-olives")).toBe(
      true,
    );
  });

  it("runs a full journey on one Provisions: recovers Olives and a Listener offering, blazes a Gate, and shares it via gossip", () => {
    let s = atOpenDoor({ seed: 5 });
    // Olives wait at Depth 1 and a Listener offering at Depth 3.
    s.items["greek-agora-olives"].holder = "greek-athens";
    s.items["greek-agora-olives"].history = [];
    s.usedUp = [...new Set([...s.usedUp, "greek-agora-olives"])].sort();
    s.wilderness.finds[1].push("greek-agora-olives");

    const relic = "greek-household-token";
    s.items[relic].holder = "greek-courtyard";
    s.items[relic].history = [];
    s.usedUp = [...new Set([...s.usedUp, relic])].sort();
    s.gone = [...new Set([...(s.gone || []), relic])].sort();
    expect(recordListenerOffering(s, relic)).toBe(true);
    expect(s.wilderness.finds[3]).toContain(relic);

    s = enterDoor(s);
    const stops = structuredClone(activeExpedition(s, "vale").stops);
    expect(stops[0].kind).toBe("monster");
    expect(stops.at(-1).kind).toBe("exit");

    s = clearCurrentLayer(s);
    expect(s.usedUp.includes("greek-agora-olives")).toBe(false);
    expect(s.items["greek-agora-olives"].holder).toBe(stops[0].room);

    for (let depth = 2; depth <= stops.length; depth++) {
      s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "descend");
      expect(s.actors.vale.place).toBe(stops[depth - 1].room);
      s = clearCurrentLayer(s);
    }
    expect(activeExpedition(s, "vale").depth).toBe(stops.length);

    // Listener offering revives cleanly onto the Depth 3 clearing floor!
    expect((s.gone || []).includes(relic)).toBe(false);
    expect(s.usedUp.includes(relic)).toBe(false);
    expect(s.items[relic].holder).toBe(stops[2].room);

    // The exit leads back to the door, or the room itself blazes a gate, with no Provisions.
    expect(availableCards(s)).toContain(DOOR_AT);
    expect(cardActions(s, [DOOR_AT]).actions[0]?.phase).toBe("retreat");
    const provisions = structuredClone(s.items[PROVISIONS_ID]);
    const [blaze] = cardActions(s, [s.actors.vale.place]).actions;
    expect(blaze.phase).toBe("blaze-gate");
    s = stepAction(s, (a) => a.key === blaze.key);
    expect(s.items[PROVISIONS_ID]).toEqual(provisions);
    expect(s.wilderness.gates).toHaveLength(1);
    const gate = s.wilderness.gates[0];
    expect(gate.fromRoad).toBe(DOOR_AT);
    expect(s.actors.vale.place).toBe(gate.toPlace);
    expect(wildernessGateExits(s, gate.toPlace, "vale")).toContain(DOOR_AT);
    expect(exits(s, gate.toPlace, "vale")).toContain(DOOR_AT);

    // Gossip: another traveler doesn't know the gate until talking with Vale!
    const friend = "moth";
    expect(wildernessGateExits(s, gate.toPlace, friend)).toEqual([]);
    s.actors[friend].place = gate.toPlace;
    s = stepAction(s, (a) => a.kind === "talk" && a.target === friend);
    expect(wildernessGateExits(s, gate.toPlace, friend)).toContain(DOOR_AT);

    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("knocks a beaten traveler back to the door and loses 1 carried item to that depth, never the orb", () => {
    let s = atOpenDoor();
    giveItem(s, "greek-agora-cheese", "vale");
    s = enterDoor(s);
    giveItem(s, ORB, "vale");
    const layer = currentExpeditionLayer(s, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "engage-monster");

    const monster = layer.monster;
    const conflict = s.standoffs.find((c) => c.location === layer.room);
    conflict.covering = {};
    conflict.guarding.vale = false;
    conflict.resolve.vale = 1;
    expect(monster).toBeTruthy();
    // Vale waits a beat; the monster's real AI turn strikes and knocks Vale back to the door!
    s = stepAction(s, (a) => a.kind === "wait");

    expect(s.actors.vale.place).toBe(DOOR_AT);
    expect(currentExpeditionLayer(s, "vale")).toMatchObject({ room: layer.room, monsterCleared: false });
    expect(s.items["greek-agora-cheese"].holder).toBe(layer.room);
    expect(s.usedUp.includes("greek-agora-cheese")).toBe(false);
    expect(s.items[ORB].holder).toBe("vale");
  });

  it("lets a fighter eat Provisions to win back 1 resolve, up to 4, and spends them", () => {
    let s = enterDoor(atOpenDoor());
    giveItem(s, PROVISIONS_ID, "vale");
    const layer = currentExpeditionLayer(s, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "engage-monster");
    const eats = (world) => legalActions(world, "vale").filter((a) => a.kind === "eat");
    const conflict = s.standoffs.find((c) => c.location === layer.room);
    conflict.resolve.vale = 4;
    expect(eats(s)).toEqual([]);

    conflict.covering = {};
    conflict.resolve.vale = 2;
    expect(eats(s).map((a) => [a.item, a.target])).toEqual([[PROVISIONS_ID, null]]);
    expect(cardActions(s, [PROVISIONS_ID]).actions.map((a) => a.kind)).toEqual(["eat"]);
    const waited = stepAction(structuredClone(s), (a) => a.kind === "wait");
    s = stepAction(s, (a) => a.kind === "eat");

    expect(s.usedUp).toContain(PROVISIONS_ID);
    expect(s.standoffs[0].resolve.vale).toBe(waited.standoffs[0].resolve.vale + 1);
  });

  it("locks normal exits during a journey, survives peaceUntil on engage, unlocks on companion kill, and cleans up on pack toggle", () => {
    let s = enterDoor(atOpenDoor({ seed: 77 }));

    const layer = currentExpeditionLayer(s, "vale");
    // Cannot bypass the monster via normal wilderness graph exits.
    expect(exits(s, layer.room, "vale")).toEqual([]);
    expect(legalActions(s, "vale").some((a) => a.kind === "move")).toBe(false);

    // Engaging a monster while peaceUntil is still active clears cooldown and validates cleanly.
    s.peaceUntil.vale = s.turn + 3;
    s.actors.moth.place = layer.room;
    s.peaceUntil.moth = s.turn + 2;
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "engage-monster");
    const conflict = s.standoffs.find((c) => c.location === layer.room);
    expect(conflict).toBeTruthy();

    // Strung bow arrowDeath returns null for wilderness monsters so combat settles normally.
    expect(arrowDeath(s, conflict, "greek-odysseus", layer.monster, (id) => id)).toBeNull();

    // If a companion (Pip) lands the killing blow, the clearing still unlocks cleanly!
    const settled = settleWildernessCombat(s, "moth", layer.monster, conflict);
    expect(settled?.kind).toBe("monster-defeated");
    expect(currentExpeditionLayer(s, "vale").monsterCleared).toBe(true);

    // Disabling cottage/wilderness mid-journey clears active expedition state.
    s.standoffs = [];
    const off = play(s, { kind: "pack", pack: "cottage", enable: false }, s.revision, "vale");
    expect(off.ok).toBe(true);
    expect(activeExpedition(off.state, "vale")).toBeNull();
  });
});


it("lets a friend follow a tied Rope into the saved clearing, pay its toll, and bring back the lost item", () => {
  const rope = "willows-rope";
  const cheese = "greek-agora-cheese";
  const toll = "greek-agora-olives";
  const players = ["vale", "mara"];
  let world = dispatchShared({ op: "create", save: encodeSave(atOpenDoor()) }).world;
  world.actors.mara.place = DOOR_AT;
  giveItem(world, cheese, "vale");
  const ask = (actor, op = "view", fields = {}) =>
    dispatchShared({ world, actor, op, claimed: players, present: players, ...fields });
  const withCards = (actor, cards) =>
    cardActions(load({ world, actor, claimed: players, present: players }), cards).actions[0];
  const step = (actor, kind, key, cards) => {
    const action = cards ? withCards(actor, cards) :
      ask(actor).actions.find((a) => a.kind === kind && (!key || [a.phase, a.item].includes(key)));
    expect(action, `${actor}: ${kind} ${key ?? ""}`).toMatchObject({ kind });
    if (kind === "expedition") expect(action.phase).toBe(key);
    const result = ask(actor, "play", { action });
    expect(result.ok, result.error).toBe(true);
    world = JSON.parse(JSON.stringify(result.world));
  };
  step("mara", "expedition", "enter");
  const herRoom = currentExpeditionLayer(world, "mara").room;
  step("mara", "expedition", "engage-monster");
  world.standoffs[0].resolve.mara = 1;
  step("mara", "wait");
  expect(world.actors.mara.place).toBe(DOOR_AT);
  const herJourney = structuredClone(activeExpedition(world, "mara"));

  giveItem(world, ORB, DOOR_AT);
  step("vale", "expedition", "enter");
  const layer = currentExpeditionLayer(world, "vale");
  step("vale", "expedition", "engage-monster");
  world.standoffs[0].resolve.vale = 1;
  step("vale", "wait");
  expect(world.actors.vale.place).toBe(DOOR_AT);
  expect(world.items[cheese].holder).toBe(layer.room);
  expect(ask("mara").actions.filter((a) => a.phase === "follow-rescue").map((a) => a.item)).toEqual([null]);

  giveItem(world, rope, DOOR_AT);
  step("vale", "take", rope);
  step("vale", "expedition", "mark-rescue", [rope, DOOR_AT]);
  expect(world.items[rope].holder).toBe(DOOR_AT);
  giveItem(world, toll, "mara");
  currentExpeditionLayer(world, "vale").toll = toll;
  delete currentExpeditionLayer(world, "vale").tollTag;
  world.actors[layer.monster].want = { kind: "item", target: toll, since: world.turn, refusals: 0 };
  step("mara", "expedition", "follow-rescue", [rope, DOOR_AT]);
  expect(world.actors.mara.place).toBe(layer.room);
  expect(activeExpedition(world, "mara")).toEqual(herJourney);
  expect(ask("mara").actions.some((a) => a.kind === "take" && a.item === cheese)).toBe(false);
  step("vale", "take", rope);

  step("mara", "give", toll);
  expect(currentExpeditionLayer(world, "vale").monsterCleared).toBe(true);
  step("mara", "take", cheese);
  step("mara", "expedition", "return-rescue", [DOOR_AT]);
  expect(world.actors.mara.place).toBe(DOOR_AT);
  expect(world.items[cheese].holder).toBe("mara");
  expect(ask("mara").actions.some((a) => a.phase === "follow-rescue")).toBe(false);
  expect(activeExpedition(world, "mara")).toEqual(herJourney);
  step("mara", "expedition", "enter");
  expect(world.actors.mara.place).toBe(herRoom);
  step("vale", "expedition", "enter");
  expect(world.actors.vale.place).toBe(layer.room);
});

it("lets a friend follow a beaten traveler back into the saved clearing without a Rope", () => {
  const cheese = "greek-agora-cheese";
  const players = ["vale", "mara"];
  let world = dispatchShared({ op: "create", save: encodeSave(atOpenDoor()) }).world;
  world.actors.mara.place = DOOR_AT;
  giveItem(world, cheese, "vale");
  const ask = (actor, op = "view", fields = {}) =>
    dispatchShared({ world, actor, op, claimed: players, present: players, ...fields });
  const run = (actor, action) => {
    const result = ask(actor, "play", { action });
    expect(result.ok, result.error).toBe(true);
    world = JSON.parse(JSON.stringify(result.world));
  };
  const phase = (actor, name) => ask(actor).actions.find((a) => a.phase === name);
  run("vale", phase("vale", "enter"));
  const layer = currentExpeditionLayer(world, "vale");
  run("vale", phase("vale", "engage-monster"));
  world.standoffs[0].resolve.vale = 1;
  run("vale", ask("vale").actions.find((a) => a.kind === "wait"));
  expect(world.items[cheese].holder).toBe(layer.room);
  expect(world.items["willows-rope"].holder).not.toBe(DOOR_AT);

  const view = () => load({ world, actor: "mara", claimed: players, present: players });
  const [follow] = cardActions(view(), ["vale", DOOR_AT]).actions;
  expect([follow.kind, follow.phase, follow.item]).toEqual(["expedition", "follow-rescue", null]);
  run("mara", follow);
  expect(world.actors.mara.place).toBe(layer.room);
  expect(activeExpedition(world, "mara")).toBeNull();
  run("mara", phase("mara", "return-rescue"));
  expect(world.actors.mara.place).toBe(DOOR_AT);
});
