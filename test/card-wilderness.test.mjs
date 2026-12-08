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
import { consume } from "../v2/card-game/pack-items.mjs";
import {
  DOORWAYS,
  MYRTO_ID,
  PROVISIONS_ID,
  WILDERNESS_MONSTER_IDS,
  ensureRoadSite,
  isRoadPlace,
  recordListenerOffering,
  roadHasWilderness,
  settleWildernessCombat,
  validWilderness,
} from "../v2/card-game/world/wilderness.mjs";
import { arrowDeath } from "../v2/card-game/world/bow.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import stageLight from "../v2/card-game/stage-light.json" with { type: "json" };
import worldStaging from "../v2/card-game/assets/staging/worlds.json" with { type: "json" };

const CARD_GAME_DIR = path.resolve("v2/card-game");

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

function clearCurrentLayer(world) {
  let s = world;
  const layer = currentExpeditionLayer(s, "vale");
  const door = DOORWAYS.find((d) => d.id === layer.doorway);
  const keyItem = door.keys[0];
  // Clear Vale's hands and hand only the 1 matching doorway key (respects carry limit = 3).
  for (const [id, it] of Object.entries(s.items))
    if (it.holder === "vale" && id !== PROVISIONS_ID) it.holder = "pond";
  giveItem(s, keyItem, "vale");
  if (keyItem === "lamp") {
    s.items.lamp.lit = true;
    s.items.lamp.fuel = 12;
    s.items.lamp.fuelRooms = 3;
    s.items.lamp.fuelPlace = layer.room;
  }

  // Beat 1: Open doorway with key item
  s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "open-door");
  expect(currentExpeditionLayer(s, "vale").doorOpen).toBe(true);

  // Beat 2: Engage & defeat monster in real Standoff combat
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

describe("procedural wilderness pack and expedition rules", () => {
  const pack = packDefinition("wilderness");
  const roomIds = Object.keys(pack.places);
  const monsterIds = Object.keys(pack.avatars);

  it("mounts 12 procedural rooms and 5 inked monster portraits with valid assets, light, and staging", () => {
    expect(pack).toBeTruthy();
    expect(pack.id).toBe("wilderness");
    expect(pack.entry).toBe("wilderness-mossy-crossroads");
    expect(roomIds).toHaveLength(12);
    expect(monsterIds).toHaveLength(5);
    expect(DOORWAYS).toHaveLength(5);

    for (const id of roomIds) {
      const place = packPlaces[id];
      expect(place.backdrop).toMatch(/^assets\/wilderness\/[a-z0-9-]+\.webp$/u);
      expect(existsSync(path.join(CARD_GAME_DIR, place.backdrop))).toBe(true);
      expect(stageLight.places[id]?.sky).toBe(1);
      expect(worldStaging.places[id]?.spots?.length).toBeGreaterThanOrEqual(6);
      expect(place.exits.length).toBeGreaterThanOrEqual(2);
      expect(place.exits.length).toBeLessThanOrEqual(3);
      for (const next of place.exits) expect(packPlaces[next].exits).toContain(id);
    }

    for (const id of monsterIds) {
      expect(WILDERNESS_MONSTER_IDS.has(id)).toBe(true);
      const portrait = pack.avatars[id].portrait;
      expect(portrait).toMatch(/^assets\/wilderness\/monster-[a-z0-9-]+\.webp$/u);
      expect(existsSync(path.join(CARD_GAME_DIR, portrait))).toBe(true);
    }
  });

  it("reaches every wilderness room from Moonlit Trail and returns cleanly", () => {
    const start = createWorld();
    start.actors.vale.place = "forest-trail";
    const entered = stepAction(
      start,
      (a) => a.kind === "move" && a.target === "wilderness-mossy-crossroads",
    );
    expect(entered.actors.vale.place).toBe("wilderness-mossy-crossroads");
    expect(backdrop("wilderness-mossy-crossroads", entered)).toBe(
      "./assets/wilderness/mossy-crossroads.webp",
    );

    const seen = new Set(["wilderness-mossy-crossroads"]);
    const queue = ["wilderness-mossy-crossroads"];
    while (queue.length) {
      const here = queue.shift();
      for (const next of packPlaces[here].exits) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(12);

    const returned = stepAction(
      entered,
      (a) => a.kind === "move" && a.target === "forest-trail",
    );
    expect(returned.actors.vale.place).toBe("forest-trail");
  });

  it("scatters Grain/Grapes/Figs onto Roads (Depth 0) and Olives/Wool into Depth 1 wildernesses", () => {
    const s = createWorld();
    s.crossings["forest-trail-wilderness-crossroads"].discovered = true;
    // Depth 0 staple: Grapes regrow on a reachable Road so Travel Provisions never deadlocks.
    consume(s, "greek-grapes");
    expect(s.usedUp.includes("greek-grapes")).toBe(false);
    expect(isRoadPlace(s.items["greek-grapes"].holder)).toBe(true);

    // Depth 1 commodity: Olives scatter into Depth 1 of a reachable Road wilderness.
    consume(s, "greek-agora-olives");
    expect(s.usedUp.includes("greek-agora-olives")).toBe(true);
    const oliveRoad = Object.keys(s.wilderness.roads).find((r) =>
      s.wilderness.roads[r].layers[1].loot.includes("greek-agora-olives"),
    );
    expect(oliveRoad).toBeTruthy();
    expect(roadHasWilderness(s, oliveRoad)).toBe(true);
    // Myrto learns the rumour!
    expect((s.actors[MYRTO_ID].rumours || []).some((r) => r.subject === "greek-agora-olives")).toBe(
      true,
    );
  });

  it("runs a full 3-depth expedition: consumes Myrto's provisions per layer, recovers Olives + Listener offering, blazes a Gate, and shares it via gossip", () => {
    let s = createWorld();
    // Scatter Olives into Depth 1 via real consume() or clean useUp, and Listener offering into Depth 3.
    const road = "greek-road-thebes";
    const site = ensureRoadSite(s, road);
    site.layers[1].loot.push("greek-agora-olives");
    s.items["greek-agora-olives"].holder = "greek-athens";
    s.items["greek-agora-olives"].history = [];
    s.usedUp = [...new Set([...s.usedUp, "greek-agora-olives"])].sort();

    // Give an item to the Listener so it resurfaces on Depth 3.
    const relic = "greek-household-token";
    s.items[relic].holder = "greek-courtyard";
    s.items[relic].history = [];
    s.usedUp = [...new Set([...s.usedUp, relic])].sort();
    s.gone = [...new Set([...(s.gone || []), relic])].sort();
    recordListenerOffering(s, relic);
    if (!site.layers[3].loot.includes(relic)) site.layers[3].loot.push(relic);

    // Stand on the Road with Myrto's Travel Provisions.
    s.actors.vale.place = road;
    giveItem(s, PROVISIONS_ID, "vale");

    // Enter Depth 1 (consumes Travel Provisions)
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "enter");
    expect(s.usedUp.includes(PROVISIONS_ID)).toBe(true);
    expect(activeExpedition(s, "vale")).toEqual({ roadId: road, depth: 1 });

    // Clear Depth 1 (Doorway -> Monster -> Clearing drops Olives!)
    s = clearCurrentLayer(s);
    expect(s.usedUp.includes("greek-agora-olives")).toBe(false);
    expect(s.items["greek-agora-olives"].holder).toBe(site.layers[1].room);

    // Descend to Depth 2 (costs another Travel Provisions)
    giveItem(s, PROVISIONS_ID, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "descend");
    expect(activeExpedition(s, "vale").depth).toBe(2);
    s = clearCurrentLayer(s);

    // Descend to Depth 3 (costs a 3rd Travel Provisions)
    giveItem(s, PROVISIONS_ID, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "descend");
    expect(activeExpedition(s, "vale").depth).toBe(3);
    s = clearCurrentLayer(s);

    // Listener offering revives cleanly onto the Depth 3 clearing floor!
    expect((s.gone || []).includes(relic)).toBe(false);
    expect(s.usedUp.includes(relic)).toBe(false);
    expect(s.items[relic].holder).toBe(site.layers[3].room);

    // Spend a 4th Travel Provisions at cleared Depth 3 to blaze a persistent Wilderness Gate!
    giveItem(s, PROVISIONS_ID, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "blaze-gate");
    expect(s.wilderness.gates).toHaveLength(1);
    const gate = s.wilderness.gates[0];
    expect(gate.fromRoad).toBe(road);
    expect(s.actors.vale.place).toBe(gate.toPlace);
    expect(wildernessGateExits(s, gate.toPlace, "vale")).toContain(road);
    expect(exits(s, gate.toPlace, "vale")).toContain(road);

    // Gossip: another traveler doesn't know the gate until talking with Vale!
    const friend = "moth";
    expect(wildernessGateExits(s, gate.toPlace, friend)).toEqual([]);
    s.actors[friend].place = gate.toPlace;
    s = stepAction(s, (a) => a.kind === "talk" && a.target === friend);
    expect(wildernessGateExits(s, gate.toPlace, friend)).toContain(road);

    // Full save/reload roundtrip passes validation.
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("knocks traveler back to the Road and loses 1 carried item when defeated by a wilderness monster", () => {
    let s = createWorld();
    const road = "greek-road-thebes";
    s.actors.vale.place = road;
    giveItem(s, PROVISIONS_ID, "vale");
    giveItem(s, "greek-agora-cheese", "vale");

    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "enter");
    const layer = currentExpeditionLayer(s, "vale");
    // Open doorway with a companion (avatar key!)
    s.actors.moth.place = layer.room;
    delete s.actors.moth.stay;
    delete s.actors.moth.sleeping;
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "open-door" && a.target === "moth");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "engage-monster");

    const monster = layer.monster;
    const conflict = s.standoffs.find((c) => c.location === layer.room);
    // Remove Moth from the fight so the monster targets Vale directly on its AI turn.
    delete conflict.resolve.moth;
    delete conflict.guarding.moth;
    delete conflict.struck.moth;
    delete conflict.steppedBack.moth;
    s.actors.moth.place = "pond";
    conflict.covering = {};
    conflict.guarding.vale = false;
    conflict.resolve.vale = 1;
    // Vale waits a beat; the monster's real AI turn strikes and knocks Vale back to the Road!
    s = stepAction(s, (a) => a.kind === "wait");

    // Vale is knocked straight back to the Road, expedition closed, and Cheese lost to that clearing!
    expect(s.actors.vale.place).toBe(road);
    expect(activeExpedition(s, "vale")).toBeNull();
    expect(s.wilderness.roads[road].layers[1].loot).toContain("greek-agora-cheese");
    expect(s.usedUp.includes("greek-agora-cheese")).toBe(true);
  });

  it("locks normal exits during an expedition, survives peaceUntil on engage, unlocks on companion kill, and cleans up on pack toggle", () => {
    let s = createWorld({ seed: 77 });
    const road = "greek-road-thebes";
    s.actors.vale.place = road;
    giveItem(s, PROVISIONS_ID, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "enter");

    const layer = currentExpeditionLayer(s, "vale");
    // Cannot bypass the doorway/monster via normal wilderness graph exits.
    expect(exits(s, layer.room, "vale")).toEqual([]);
    expect(legalActions(s, "vale").some((a) => a.kind === "move")).toBe(false);

    // Engaging a monster while peaceUntil is still active clears cooldown and validates cleanly.
    s.wilderness.roads[road].layers[1].doorOpen = true;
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
    expect(s.wilderness.roads[road].layers[1].monsterCleared).toBe(true);

    // Disabling cottage/wilderness mid-expedition clears active expedition state.
    s.standoffs = [];
    const off = play(s, { kind: "pack", pack: "cottage", enable: false }, s.revision, "vale");
    expect(off.ok).toBe(true);
    expect(activeExpedition(off.state, "vale")).toBeNull();

    // validWilderness rejects null/array structural corruption.
    expect(
      validWilderness({
        wilderness: { roads: null, active: null, gates: [], knownGates: null, listenerItems: [] },
      }),
    ).toBe(false);
  });
});
