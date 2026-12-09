// Procedural Wilderness Expedition engine (QuickJS deterministic).
// - Depth 0 (Roads): Grain, Grapes, Figs regrow on roads so Myrto's Travel Provisions never deadlock.
// - The way in is a door: a sealed crossing into a wilderness room. The orb laid beside it
//   opens it; entering makes one journey of 3 stops, plus 1 per extra orb laid, from the laid
//   orbs' biomes, and scatters the orbs to roads. A stop has 1 Doorway (key item or companion), 1 Monster (Standoff;
//   defeat knocks back to the door & drops 1 item), and 1 Clearing holding scattered goods,
//   Listener offerings (Depth 3), and lost gear. The cleared last stop can blaze a Wilderness Gate.

import { bringBack, gone, usedUp, useUp } from "../item-use.mjs";
import { levelTier } from "../level-tiers.mjs";
import { controlledByHuman, humanPresent } from "../human-cast.mjs";
import { isElysiumModelToken } from "../elysium-models.mjs";
import { ownsGuardShield } from "../guard-shields.mjs";
import {
  avoidsStandoffs,
  conditionsMet,
  crossings,
  entityActive,
  packIdOf,
  packOn,
  packPeople,
  packPlaces,
  packThings,
} from "../pack-registry.mjs";
import { markCrossed, packDiscovered, runHash } from "../pack-rules.mjs";
import { levelOf } from "../want.mjs";
import { nameOf, places, theName } from "./catalog.mjs";
import { heldInClearingLoot } from "./gems.mjs";
import { carried as carriedItems, rootHolder, shining } from "./items.mjs";
import { isDoomCard } from "./prophecy.mjs";
import { dayOf, hear } from "./rumours.mjs";
import { rollDepthLoot, scatterPackLootTables } from "./loot.mjs";

export const EXPEDITION_VERB = "expedition";
export const MAX_WILDERNESS_DEPTH = 3;
export const PROVISIONS_ID = "greek-provisions";
export const MYRTO_ID = "greek-shipmaster";

export const DEPTH_ITEMS = Object.freeze({
  0: ["greek-wheat", "greek-grapes", "greek-figs"],
  1: ["greek-agora-olives", "greek-wool-fillets", "greek-antigone-grave-honey"],
  2: ["greek-olive-sprig", "greek-jurors-pay", "greek-ion-weaving"],
  3: ["greek-ion-gorgon", "greek-ion-serpents"],
});

export const DEPTH_MONSTERS = Object.freeze({
  1: ["wilderness-briar-boar", "wilderness-brook-serpent"],
  2: ["wilderness-scree-harpy", "wilderness-brook-serpent", "wilderness-frost-stalker"],
  3: ["wilderness-moss-guardian", "wilderness-frost-stalker"],
});

export const WILDERNESS_MONSTER_IDS = new Set([
  "wilderness-briar-boar",
  "wilderness-brook-serpent",
  "wilderness-scree-harpy",
  "wilderness-frost-stalker",
  "wilderness-moss-guardian",
]);

export const DOORWAYS = Object.freeze([
  {
    id: "mist-lantern",
    name: "Mist-Veiled Lantern Post",
    keys: ["lamp", "greek-oil-flask"],
    needsLitLamp: true,
    hint: "a lit Lamp, Olive Oil, or a companion",
  },
  {
    id: "swollen-brook",
    name: "Swollen Brook Crossing",
    keys: ["willows-paddle", "greek-shelter-blanket", "cloth"],
    hint: "a Paddle, Linen, Cloth, or a companion",
  },
  {
    id: "briar-wall",
    name: "Briar-Choked Hollow",
    keys: ["greek-shovel", "cloth", "greek-shelter-blanket"],
    hint: "a Burial Shovel, Cloth, or a companion",
  },
  {
    id: "scree-gale",
    name: "Wind-Swept Scree Gate",
    keys: ["cloth", "greek-shelter-blanket", "bell"],
    hint: "Cloth, Linen, the Bell, or a companion",
  },
  {
    id: "reedy-fog",
    name: "Fog-Bound Reed Passage",
    keys: ["bell", "lamp"],
    hint: "the Bell, a lit Lamp, or a companion",
  },
]);

const PROTECTED_DROP_ITEMS = new Set([PROVISIONS_ID, "lamp", "oil", "bell", "cloth"]);

export const isWildernessRoom = (id) => Boolean(id && packPlaces[id]?.packId === "wilderness");
export const isWildernessMonster = (id) => WILDERNESS_MONSTER_IDS.has(id);
export const isRoadPlace = (id) => Boolean(id && Array.isArray(packPlaces[id]?.road));

export function itemWildernessDepth(itemId) {
  if (Number.isInteger(packThings[itemId]?.lootDepth)) return packThings[itemId].lootDepth;
  for (const depth of [0, 1, 2, 3])
    if (DEPTH_ITEMS[depth].includes(itemId)) return depth;
  return null;
}

const CUSTODY = ["item_at", "item_near", "item_present"];
const DEPTHS = [1, 2, 3];

const doors = () =>
  crossings.filter((c) => c.sealed && !c.transport && !c.retired && isWildernessRoom(c.to));
export const wildernessDoor = (from, to) =>
  doors().find((c) => c.from === from && c.to === to) ?? null;
const doorStands = (s, door) => entityActive(s, door.from) && entityActive(s, door.to);
const standingDoor = (s) => doors().find((door) => doorStands(s, door)) ?? null;
const isDoorKey = (id) =>
  doors().some((door) => door.requires.some((c) => CUSTODY.includes(c.kind) && c.item === id));
const doorOpen = (s, door, actor) =>
  doorStands(s, door) && conditionsMet(s, door.packId, door.requires, actor);

export function ensureWilderness(s) {
  return (s.wilderness ??= {
    finds: { 1: [], 2: [], 3: [] },
    active: {},
    gates: [],
    knownGates: {},
    listenerItems: [],
  });
}

function activeRoads(s) {
  return Object.keys(packPlaces)
    .filter(
      (id) =>
        isRoadPlace(id) &&
        entityActive(s, id) &&
        packPlaces[id].road.every((end) => entityActive(s, end)),
    )
    .sort();
}

function pickRoad(s, salt) {
  const roads = activeRoads(s);
  if (!roads.length) return null;
  return roads[runHash(s, `wilderness:road:${salt}:${s.turn}`) % roads.length];
}

export const tierOf = (depth) => Math.min(depth, MAX_WILDERNESS_DEPTH);

export function journeyRooms(rooms, orbs, roll) {
  const mix = new Set(orbs.flatMap((orb) => orb.biomes));
  const pool = rooms.filter((room) => !orbs.length || mix.has(room.biome));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = roll(`shuffle:${i}`) % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const size = DEPTHS.length + Math.max(orbs.length - 1, 0);
  const picked = new Set();
  for (const orb of orbs) {
    const room = pool.find((r) => orb.biomes.includes(r.biome) && !picked.has(r));
    if (room) picked.add(room);
  }
  for (const room of pool) if (picked.size < size) picked.add(room);
  const ids = pool.filter((room) => picked.has(room)).map((room) => room.id);
  return ids.length ? Array.from({ length: size }, (_, i) => ids[i % ids.length]) : [];
}

export function orbsLaid(s, door) {
  if (!door) return [];
  return Object.keys(packThings)
    .filter((id) => Array.isArray(packThings[id].biomes) && s.items?.[id])
    .filter((id) => conditionsMet(s, door.packId, [{ kind: "item_at", item: id, place: door.from }]))
    .sort()
    .map((id) => ({ id, biomes: packThings[id].biomes }));
}

function makeJourney(s, actor, from, orbs) {
  const taken = new Set(
    Object.entries(s.wilderness?.active || {})
      .filter(([id]) => id !== actor)
      .flatMap(([, journey]) => journey.stops.map((stop) => stop.room)),
  );
  const all = Object.keys(packPlaces)
    .filter(isWildernessRoom)
    .sort()
    .map((id) => ({ id, biome: packPlaces[id].biome }));
  const roll = (key) => runHash(s, `wilderness:journey:${actor}:${s.turn}:${key}`);
  const free = journeyRooms(all.filter((room) => !taken.has(room.id)), orbs, roll);
  const rooms =
    free.length && new Set(free).size === free.length ? free : journeyRooms(all, orbs, roll);
  const stops = rooms.map((room, i) => {
    const depth = i + 1;
    const monsters = DEPTH_MONSTERS[tierOf(depth)];
    const h = roll(depth);
    return {
      depth,
      room,
      doorway: DOORWAYS[(h >>> 4) % DOORWAYS.length].id,
      monster: monsters[(h >>> 8) % monsters.length],
      doorOpen: false,
      monsterCleared: false,
    };
  });
  return { from, depth: 1, stops };
}

function keepInWilderness(s, itemId, depth) {
  const finds = ensureWilderness(s).finds[depth];
  if (!finds.includes(itemId)) finds.push(itemId);
}

function spreadWildernessRumour(s, { subject, kind, at, holder = null }) {
  const day = dayOf(s);
  const rumour = { subject, kind, at: at ?? null, holder, teller: null, hops: 0, day };
  const listeners = new Set([MYRTO_ID]);
  const roadEnds = packPlaces[at]?.road || [];
  for (const [id, actor] of Object.entries(s.actors || {})) {
    if (isWildernessMonster(id)) continue;
    if (actor.place === at || roadEnds.includes(actor.place)) listeners.add(id);
  }
  for (const id of listeners) if (s.actors?.[id]) hear(s, id, { ...rumour });
}

// Called from pack-items.mjs:consume when raw harvest stock is pressed or woven.
// Returns true if the wilderness engine claimed the consumed item's return placement.
export function scatterConsumedToWilderness(s, itemId) {
  if (!packOn(s, "wilderness") || !packDiscovered(s, "wilderness")) return false;
  const depth = itemWildernessDepth(itemId);
  if (depth === null || !s.items?.[itemId]) return false;

  if (depth === 0) {
    // Depth 0 staples (Grain, Grapes, Figs) regrow directly on a reachable road.
    const roadId = pickRoad(s, `scatter:${itemId}`);
    if (!roadId) return false;
    bringBack(s, itemId, roadId);
    spreadWildernessRumour(s, { subject: itemId, kind: "item", at: roadId });
    return true;
  }

  const door = standingDoor(s);
  if (!door) return false;
  // Keep item out of play until a clearing at its depth is reached.
  keepInWilderness(s, itemId, depth);
  useUp(s, itemId, packThings[itemId]?.holder ?? door.from);
  spreadWildernessRumour(s, { subject: itemId, kind: "item", at: door.from });
  return true;
}

// Scatter pack loot scatter-sets: 1 item on a reachable Road, the rest into Wilderness clearings.
export function scatterWildernessLoot(s) {
  if (!packOn(s, "wilderness")) return [];
  return scatterPackLootTables(s, {
    ensureState: ensureWilderness,
    placeOnRoad(state, itemId) {
      const roadId = pickRoad(state, `loot-road:${itemId}`);
      if (!roadId) return false;
      bringBack(state, itemId, roadId);
      spreadWildernessRumour(state, { subject: itemId, kind: "item", at: roadId });
      return true;
    },
    placeInWilderness(state, itemId, depth) {
      const door = standingDoor(state);
      if (!door) return false;
      keepInWilderness(state, itemId, DEPTHS.includes(depth) ? depth : 1);
      useUp(state, itemId, packThings[itemId]?.holder ?? door.from);
      spreadWildernessRumour(state, { subject: itemId, kind: "item", at: door.from });
      return true;
    },
  });
}

function reviveGone(s, itemId) {
  if (!gone(s, itemId)) return;
  s.gone = s.gone.filter((id) => id !== itemId);
  if (!s.gone.length) delete s.gone;
}

// Items given to the Listener resurface at Depth 3; what opens a door, on a road.
export function recordListenerOffering(s, itemId) {
  if (!packOn(s, "wilderness") || !s.items?.[itemId]) return false;
  if (isDoorKey(itemId)) {
    const roadId = pickRoad(s, `listener:${itemId}`);
    if (!roadId) return false;
    reviveGone(s, itemId);
    bringBack(s, itemId, roadId);
    spreadWildernessRumour(s, { subject: itemId, kind: "item", at: roadId });
    return true;
  }
  const door = standingDoor(s);
  if (!door) return false;
  const w = ensureWilderness(s);
  if (!w.listenerItems.includes(itemId)) w.listenerItems.push(itemId);
  keepInWilderness(s, itemId, MAX_WILDERNESS_DEPTH);
  spreadWildernessRumour(s, { subject: itemId, kind: "item", at: door.from });
  return true;
}

export function activeExpedition(s, actor) {
  return s.wilderness?.active?.[actor] ?? null;
}

export function currentExpeditionLayer(s, actor) {
  const exp = activeExpedition(s, actor);
  return exp?.stops?.[exp.depth - 1] ?? null;
}

function scatterDoorKeys(s, door, orbs) {
  const keys = (door?.requires ?? [])
    .filter((c) => CUSTODY.includes(c.kind))
    .map((c) => c.item);
  for (const item of new Set([...keys, ...orbs.map((orb) => orb.id)])) {
    if (!s.items?.[item]) continue;
    const roads = activeRoads(s).filter((id) => id !== door.from);
    if (!roads.length) continue;
    const roadId = roads[runHash(s, `wilderness:road:used:${item}:${s.turn}`) % roads.length];
    s.items[item].holder = roadId;
    spreadWildernessRumour(s, { subject: item, kind: "item", at: roadId });
  }
}

export const heldInWilderness = heldInClearingLoot;

export function expeditionLocksExits(s, place, actor) {
  if (!actor) return false;
  const layer = currentExpeditionLayer(s, actor);
  return Boolean(layer && layer.room === place);
}

export function clearPackExpeditions(s, packId) {
  const active = s?.wilderness?.active;
  if (!active || typeof active !== "object") return;
  for (const [actorId, exp] of Object.entries(active)) {
    const room = exp?.stops?.[exp.depth - 1]?.room;
    if (packIdOf(room) === packId || packIdOf(exp?.from) === packId) {
      delete active[actorId];
    }
  }
}

const inStandoff = (s, id) =>
  Boolean((s.standoffs || []).some((c) => Object.hasOwn(c.resolve || {}, id)));

function isProtectedDrop(s, actor, id) {
  const thing = packThings[id];
  if (!thing || PROTECTED_DROP_ITEMS.has(id) || thing.locked || thing.sealed) return true;
  if (isDoorKey(id)) return true;
  if (ownsGuardShield(actor, id) || isDoomCard(id) || isElysiumModelToken(id)) return true;
  return Boolean(
    thing.reservedUntil?.length && !conditionsMet(s, thing.packId, thing.reservedUntil),
  );
}

function actorCarries(s, actor, itemId) {
  return Boolean(s.items?.[itemId] && rootHolder(s, itemId) === actor);
}

function doorwayKeyMatch(s, actor, doorwayId) {
  const def = DOORWAYS.find((d) => d.id === doorwayId);
  if (!def) return null;
  for (const key of def.keys) {
    if (!actorCarries(s, actor, key)) continue;
    if (key === "lamp" && def.needsLitLamp && !shining(s)) continue;
    return key;
  }
  return null;
}

function doorwayCompanion(s, actor, here) {
  return Object.keys(s.actors || {}).find(
    (id) =>
      id !== actor &&
      !isWildernessMonster(id) &&
      s.actors[id].place === here &&
      entityActive(s, id),
  ) ?? null;
}

function dropCarriedItemToWilderness(s, actor, layer) {
  const pool = carriedItems(s, actor).filter((id) => !isProtectedDrop(s, actor, id));
  if (!pool.length) return null;
  const chosen = pool[runHash(s, `wilderness:drop:${actor}:${s.turn}:${layer.depth}`) % pool.length];
  keepInWilderness(s, chosen, tierOf(layer.depth));
  useUp(s, chosen, packThings[chosen].holder);
  spreadWildernessRumour(s, { subject: chosen, kind: "item", at: activeExpedition(s, actor)?.from });
  return chosen;
}

function revealClearingLoot(s, layer, winner = null) {
  const revealed = [];
  const finds = ensureWilderness(s).finds;
  for (const itemId of finds[tierOf(layer.depth)]) {
    if (!s.items?.[itemId]) continue;
    // Never yank an item that is already active elsewhere in the world.
    if (!usedUp(s, itemId) && !gone(s, itemId)) continue;
    // Revive Listener offerings out of s.gone as well as s.usedUp!
    reviveGone(s, itemId);
    bringBack(s, itemId, layer.room);
    revealed.push(itemId);
  }
  finds[tierOf(layer.depth)] = [];
  if (s.wilderness?.listenerItems?.length) {
    s.wilderness.listenerItems = s.wilderness.listenerItems.filter(
      (id) => !revealed.includes(id),
    );
  }
  const rolled = rollDepthLoot(
    s,
    tierOf(layer.depth),
    winner,
    `${layer.room}:${s.turn}:${s.revision ?? 0}`,
  );
  for (const itemId of rolled) {
    if (revealed.includes(itemId) || !s.items?.[itemId]) continue;
    bringBack(s, itemId, layer.room);
    revealed.push(itemId);
  }
  return revealed;
}

function moveActor(s, actorId, dest) {
  const a = s.actors?.[actorId];
  if (!a) return;
  a.place = dest;
  delete a.stay;
  delete a.sleeping;
  if (Array.isArray(a.visited) && !a.visited.includes(dest)) a.visited.push(dest);
}

function summonLayerMonster(s, layer) {
  const m = s.actors?.[layer.monster];
  if (!m) return null;
  // Never yank a monster out of an active standoff in another clearing.
  if (inStandoff(s, layer.monster) && m.place !== layer.room) return null;
  // Ensure strictly 1 wilderness monster occupies this clearing at a time.
  const spare = Object.keys(packPlaces).sort().find((r) => isWildernessRoom(r) && r !== layer.room);
  for (const otherId of WILDERNESS_MONSTER_IDS) {
    if (
      otherId !== layer.monster &&
      s.actors?.[otherId]?.place === layer.room &&
      !inStandoff(s, otherId)
    ) {
      const home = packPeople[otherId]?.home;
      moveActor(s, otherId, home && home !== layer.room ? home : spare);
    }
  }
  moveActor(s, layer.monster, layer.room);
  return layer.monster;
}

function dismissLayerMonster(s, monsterId) {
  const m = s.actors?.[monsterId];
  const home = packPeople[monsterId]?.home;
  if (m && home) {
    m.place = home;
    delete m.stay;
  }
}

function pickGateDestination(s, fromRoad) {
  const existing = new Set((s.wilderness?.gates || []).flatMap((g) => [g.fromRoad, g.toPlace]));
  const excluded = new Set([fromRoad, ...(packPlaces[fromRoad]?.road || [])]);
  const candidates = Object.keys(places)
    .filter(
      (id) =>
        !isWildernessRoom(id) &&
        !excluded.has(id) &&
        entityActive(s, id) &&
        !existing.has(id),
    )
    .sort();
  if (!candidates.length) return null;
  return candidates[runHash(s, `wilderness:gate:${fromRoad}:${s.turn}`) % candidates.length];
}

export function learnWildernessGate(s, actor, gateId) {
  const w = ensureWilderness(s);
  const list = (w.knownGates[actor] ??= []);
  if (!list.includes(gateId)) {
    list.push(gateId);
    return true;
  }
  return false;
}

export function shareWildernessGossip(s, speaker, listener) {
  const w = s.wilderness;
  if (!w?.gates?.length) return [];
  const speakerGates = w.knownGates?.[speaker] || [];
  const learned = [];
  for (const gateId of speakerGates) {
    if (learnWildernessGate(s, listener, gateId)) {
      const gate = w.gates.find((g) => g.id === gateId);
      if (gate) {
        learned.push(gate);
        hear(s, listener, {
          subject: gate.toPlace,
          kind: "place",
          at: gate.fromRoad,
          holder: null,
          teller: speaker,
          hops: 1,
          day: dayOf(s),
        });
      }
    }
  }
  return learned;
}

// Exits exposed by blazed Wilderness Gates the actor knows about.
export function wildernessGateExits(s, place, actor) {
  const w = s.wilderness;
  if (!w?.gates?.length || !actor) return [];
  const known = new Set(w.knownGates?.[actor] || []);
  const out = [];
  for (const gate of w.gates) {
    if (!known.has(gate.id)) continue;
    if (gate.fromRoad === place && entityActive(s, gate.toPlace)) out.push(gate.toPlace);
    else if (gate.toPlace === place && entityActive(s, gate.fromRoad)) out.push(gate.fromRoad);
  }
  return out;
}

export function wildernessScenery(s, place, actor) {
  const lines = [];
  const exp = activeExpedition(s, actor);
  if (exp) {
    const layer = currentExpeditionLayer(s, actor);
    if (layer && layer.room === place) {
      const door = DOORWAYS.find((d) => d.id === layer.doorway);
      if (!layer.doorOpen) {
        lines.push(`Depth ${layer.depth} doorway — ${door.name} blocks the way (bring ${door.hint}, or force through).`);
      } else if (!layer.monsterCleared) {
        lines.push(`Depth ${layer.depth} — ${nameOf(layer.monster)} guards the clearing.`);
      } else {
        lines.push(`Depth ${layer.depth} clearing — the way is clear.`);
      }
    }
  }
  for (const to of wildernessGateExits(s, place, actor)) {
    lines.push(`A blazed wilderness gate opens toward ${nameOf(to)}.`);
  }
  return lines;
}

// Actions offered at an open door and inside active wilderness expeditions.
export function wildernessActions(s, actor, offer) {
  if (!packOn(s, "wilderness")) return [];
  const here = s.actors?.[actor]?.place;
  if (!here || s.standoffs?.some((c) => c.location === here)) return [];
  const out = [];
  const hasProvisions = actorCarries(s, actor, PROVISIONS_ID);
  const exp = activeExpedition(s, actor);
  const currentLayer = currentExpeditionLayer(s, actor);
  const inExpeditionRoom = Boolean(exp && currentLayer && currentLayer.room === here);

  // 1. At an open door: begin a journey.
  if (!inExpeditionRoom) {
    for (const door of doors()) {
      if (door.from !== here || !doorOpen(s, door, actor)) continue;
      const a = offer(
        "expedition",
        actor,
        null,
        door.to,
        `${nameOf(actor)} strikes off ${nameOf(here)} into the wilderness.`,
        [door.to],
      );
      a.phase = "enter";
      a.label = "Enter wilderness";
      a.key = `expedition:enter:${actor}:${door.to}`;
      out.push(a);
    }
    return out;
  }
  const layer = currentLayer;

  // 2. Beat 1 — Doorway puzzle (Key item / Companion / Force / Retreat)
  if (!layer.doorOpen) {
    const keyItem = doorwayKeyMatch(s, actor, layer.doorway);
    const companion = doorwayCompanion(s, actor, here);
    if (keyItem) {
      const a = offer(
        "expedition",
        actor,
        keyItem,
        here,
        `${nameOf(actor)} uses ${theName(keyItem)} to open the ${DOORWAYS.find((d) => d.id === layer.doorway).name}.`,
        [keyItem, here],
      );
      a.phase = "open-door";
      a.label = `Open passage with ${nameOf(keyItem)}`;
      a.key = `expedition:open-door:item:${actor}:${here}`;
      out.push(a);
    }
    if (companion) {
      const a = offer(
        "expedition",
        actor,
        null,
        companion,
        `${nameOf(actor)} and ${nameOf(companion)} work together to open the passage.`,
        [companion, here],
      );
      a.phase = "open-door";
      a.label = `Open passage with ${nameOf(companion)}`;
      a.key = `expedition:open-door:ally:${actor}:${companion}`;
      out.push(a);
    }
    const force = offer(
      "expedition",
      actor,
      null,
      here,
      `${nameOf(actor)} tries to force a way through the passage.`,
      [here],
    );
    force.phase = "force-door";
    force.label = "Force the passage (risk losing an item)";
    force.key = `expedition:force-door:${actor}:${here}`;
    out.push(force);
  } else if (!layer.monsterCleared) {
    // 3. Beat 2 — Monster encounter (launch Standoff!)
    const busyElsewhere =
      inStandoff(s, layer.monster) && s.actors?.[layer.monster]?.place !== here;
    if (!busyElsewhere) {
      const fight = offer(
        "expedition",
        actor,
        null,
        layer.monster,
        `${nameOf(actor)} confronts ${nameOf(layer.monster)} guarding the clearing.`,
        [layer.monster],
      );
      fight.phase = "engage-monster";
      fight.label = `Fight ${nameOf(layer.monster)}`;
      fight.key = `expedition:engage:${actor}:${layer.monster}`;
      out.push(fight);
    }
  } else {
    // 4. Beat 3 — Clearing cleared: push deeper or blaze a Depth-3 Gate!
    if (layer.depth < exp.stops.length) {
      const nextDepth = layer.depth + 1;
      const push = offer(
        "expedition",
        actor,
        null,
        here,
        `${nameOf(actor)} pushes deeper into Depth ${nextDepth}.`,
        [here],
      );
      push.phase = "descend";
      push.label = `Push to Depth ${nextDepth}`;
      push.key = `expedition:descend:${actor}:${nextDepth}`;
      out.push(push);
    }
    if (layer.depth === exp.stops.length && hasProvisions) {
      const blaze = offer(
        "expedition",
        actor,
        PROVISIONS_ID,
        here,
        `${nameOf(actor)} spends Travel Provisions to blaze a wilderness gate beyond the clearing.`,
        [PROVISIONS_ID, here],
      );
      blaze.phase = "blaze-gate";
      blaze.label = "Blaze wilderness gate (spend Provisions)";
      blaze.key = `expedition:blaze:${actor}:${here}`;
      out.push(blaze);
    }
  }

  // Safe return to the door (available whenever not locked in a fight).
  const back = offer(
    "expedition",
    actor,
    null,
    exp.from,
    `${nameOf(actor)} returns along the trail to ${nameOf(exp.from)}.`,
    [exp.from],
  );
  back.phase = "retreat";
  back.label = `Return to ${nameOf(exp.from)}`;
  back.key = `expedition:retreat:${actor}:${exp.from}`;
  out.push(back);

  return out;
}

// Execute a wilderness action inside play(). Returns narrative text update.
export function applyWildernessAction(s, a, { consumeItem, startStandoff }) {
  const w = ensureWilderness(s);
  const actor = a.actor;
  const who = nameOf(actor);

  if (a.phase === "enter") {
    const from = s.actors[actor].place;
    const door = wildernessDoor(from, a.target);
    const orbs = orbsLaid(s, door);
    const journey = makeJourney(s, actor, from, orbs);
    scatterDoorKeys(s, door, orbs);
    w.active[actor] = journey;
    markCrossed(s, from, a.target);
    const layer = journey.stops[0];
    moveActor(s, actor, layer.room);
    return `${who} enters ${nameOf(layer.room)} (Depth 1).`;
  }

  const exp = activeExpedition(s, actor);
  const layer = currentExpeditionLayer(s, actor);
  if (!exp || !layer) return a.text;

  if (a.phase === "open-door") {
    layer.doorOpen = true;
    summonLayerMonster(s, layer);
    return `${a.text} Beyond it, ${nameOf(layer.monster)} blocks the clearing!`;
  }

  if (a.phase === "force-door") {
    const rank = levelTier(levelOf(s, actor)).rank;
    const roll = runHash(s, `wilderness:force:${actor}:${s.turn}:${layer.depth}`) % 10;
    const needed = 4 + tierOf(layer.depth) * 2 - rank;
    if (roll >= needed) {
      layer.doorOpen = true;
      summonLayerMonster(s, layer);
      return `${who} forces the passage open! Beyond it, ${nameOf(layer.monster)} blocks the clearing!`;
    }
    const dropped = dropCarriedItemToWilderness(s, actor, layer);
    moveActor(s, actor, exp.from);
    delete w.active[actor];
    return dropped
      ? `${who} slips forcing the passage and falls back to ${nameOf(exp.from)}, losing ${theName(dropped)} to the wilderness.`
      : `${who} slips forcing the passage and falls back to ${nameOf(exp.from)}.`;
  }

  if (a.phase === "engage-monster") {
    const monster = summonLayerMonster(s, layer);
    if (!monster) {
      return `${nameOf(layer.monster)} is already fighting in another clearing.`;
    }
    if (!s.standoffs.some((c) => c.location === layer.room)) {
      const fighters = [actor, monster];
      for (const [id, other] of Object.entries(s.actors || {})) {
        if (
          !fighters.includes(id) &&
          !isWildernessMonster(id) &&
          other.place === layer.room &&
          entityActive(s, id) &&
          !inStandoff(s, id) &&
          !avoidsStandoffs(id) &&
          (!controlledByHuman(s, id) || humanPresent(s, id))
        ) {
          delete other.sleeping;
          fighters.push(id);
        }
      }
      // Clear any residual peace cooldown so wilderness ambushes satisfy validateWorld.
      for (const id of fighters) {
        s.peaceUntil[id] = Math.min(s.peaceUntil[id] ?? 0, s.turn);
      }
      const mapOf = (val) => Object.fromEntries(fighters.map((id) => [id, val]));
      s.standoffs.push({
        challenger: actor,
        defender: monster,
        location: layer.room,
        item: null,
        opened: s.turn,
        answered: false,
        resolve: mapOf(4),
        guarding: mapOf(false),
        struck: mapOf(false),
        steppedBack: mapOf(false),
        covering: {},
        hitBy: {},
      });
    }
    return `${who} steps forward to fight ${nameOf(layer.monster)}!`;
  }

  if (a.phase === "descend") {
    const nextDepth = layer.depth + 1;
    const nextLayer = exp.stops[nextDepth - 1];
    exp.depth = nextDepth;
    moveActor(s, actor, nextLayer.room);
    return `${who} pushes into ${nameOf(nextLayer.room)} (Depth ${nextDepth}).`;
  }

  if (a.phase === "blaze-gate") {
    const dest = pickGateDestination(s, exp.from);
    if (!dest) {
      moveActor(s, actor, exp.from);
      delete w.active[actor];
      return `${who} charts the ridge, though every far trail is already open, and returns to ${nameOf(exp.from)}.`;
    }
    consumeItem(s, PROVISIONS_ID);
    const gateId = `gate:${exp.from}:${dest}:${w.gates.length + 1}`;
    const gate = {
      id: gateId,
      fromRoad: exp.from,
      toPlace: dest,
      pioneeredBy: actor,
      turn: s.turn,
    };
    w.gates.push(gate);
    learnWildernessGate(s, actor, gateId);
    // Companions present learn it too, and gossip seeds to Myrto & nearby locals.
    for (const [id, other] of Object.entries(s.actors || {})) {
      if (id !== actor && !isWildernessMonster(id) && other.place === layer.room)
        learnWildernessGate(s, id, gateId);
    }
    spreadWildernessRumour(s, { subject: dest, kind: "place", at: exp.from, holder: actor });
    moveActor(s, actor, dest);
    delete w.active[actor];
    return `${who} blazes a wilderness gate from ${nameOf(exp.from)} straight through to ${nameOf(dest)}!`;
  }

  if (a.phase === "retreat") {
    moveActor(s, actor, exp.from);
    delete w.active[actor];
    return `${who} returns safely to ${nameOf(exp.from)}.`;
  }

  return a.text;
}

// Standoff hooks: winning unlocks the clearing & drops loot; losing knocks back to the door & loses 1 item!
export function settleWildernessCombat(s, winner, loser, conflict = null) {
  const w = s.wilderness;
  if (!w) return null;

  // Case 1: Traveler (or their companion) defeated a wilderness monster!
  if (isWildernessMonster(loser)) {
    const candidates = [
      winner,
      ...Object.keys(conflict?.resolve || {}).filter((id) => id !== winner && !isWildernessMonster(id)),
      ...Object.keys(w.active || {}).sort(),
    ];
    let leader = null;
    let layer = null;
    const monsterPlace = conflict?.location ?? s.actors?.[loser]?.place;
    for (const id of candidates) {
      const candidateLayer = currentExpeditionLayer(s, id);
      if (
        candidateLayer &&
        candidateLayer.monster === loser &&
        (!monsterPlace || candidateLayer.room === monsterPlace)
      ) {
        leader = id;
        layer = candidateLayer;
        break;
      }
    }
    if (!leader || !layer) return null;
    layer.monsterCleared = true;
    dismissLayerMonster(s, loser);
    const revealed = revealClearingLoot(s, layer, leader);
    return {
      kind: "monster-defeated",
      revealed,
      text: revealed.length
        ? ` ${nameOf(loser)} flees into the brush. In the clearing lies ${revealed.map((id) => theName(id)).join(", ")}.`
        : ` ${nameOf(loser)} flees into the brush, leaving the clearing open.`,
    };
  }

  // Case 2: Wilderness monster defeated a traveler!
  if (isWildernessMonster(winner)) {
    const exp = activeExpedition(s, loser);
    const layer = currentExpeditionLayer(s, loser);
    if (!exp || !layer) return null;
    const dropped = dropCarriedItemToWilderness(s, loser, layer);
    moveActor(s, loser, exp.from);
    delete w.active[loser];
    dismissLayerMonster(s, winner);
    return {
      kind: "traveler-knockback",
      from: exp.from,
      dropped,
      text: dropped
        ? ` ${nameOf(winner)} knocks ${nameOf(loser)} back to ${nameOf(exp.from)}; ${theName(dropped)} is lost to the wilderness.`
        : ` ${nameOf(winner)} knocks ${nameOf(loser)} back to ${nameOf(exp.from)}.`,
    };
  }

  return null;
}

const plainObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

const itemList = (s, list) =>
  Array.isArray(list) &&
  list.every((id) => typeof id === "string" && Object.hasOwn(s.items || {}, id));

function validStop(stop, i) {
  return (
    plainObject(stop) &&
    stop.depth === i + 1 &&
    Object.hasOwn(places, stop.room) &&
    DOORWAYS.some((d) => d.id === stop.doorway) &&
    WILDERNESS_MONSTER_IDS.has(stop.monster) &&
    typeof stop.doorOpen === "boolean" &&
    typeof stop.monsterCleared === "boolean"
  );
}

export function validWilderness(s) {
  if (s.wilderness === undefined) return true;
  const w = s.wilderness;
  if (
    !plainObject(w) ||
    !plainObject(w.finds) ||
    !plainObject(w.active) ||
    !Array.isArray(w.gates) ||
    !plainObject(w.knownGates) ||
    !itemList(s, w.listenerItems)
  )
    return false;
  if (
    w.scatteredTables !== undefined &&
    (!Array.isArray(w.scatteredTables) || w.scatteredTables.some((id) => typeof id !== "string"))
  )
    return false;
  if (
    Object.keys(w.finds).length !== DEPTHS.length ||
    DEPTHS.some((depth) => !itemList(s, w.finds[depth]))
  )
    return false;
  for (const [actorId, exp] of Object.entries(w.active)) {
    if (
      !Object.hasOwn(s.actors || {}, actorId) ||
      !plainObject(exp) ||
      !Object.hasOwn(places, exp.from) ||
      !Number.isInteger(exp.depth) ||
      !Array.isArray(exp.stops) ||
      exp.stops.length < DEPTHS.length ||
      exp.depth < 1 ||
      exp.depth > exp.stops.length ||
      !exp.stops.every(validStop)
    )
      return false;
  }
  for (const gate of w.gates) {
    if (
      !plainObject(gate) ||
      typeof gate.id !== "string" ||
      !Object.hasOwn(places, gate.fromRoad) ||
      !Object.hasOwn(places, gate.toPlace) ||
      !Object.hasOwn(s.actors || {}, gate.pioneeredBy) ||
      !Number.isSafeInteger(gate.turn) ||
      gate.turn < 0 ||
      gate.turn > s.turn
    )
      return false;
  }
  for (const [actorId, known] of Object.entries(w.knownGates)) {
    if (
      !Object.hasOwn(s.actors || {}, actorId) ||
      !Array.isArray(known) ||
      known.some((id) => typeof id !== "string")
    )
      return false;
  }
  return true;
}
