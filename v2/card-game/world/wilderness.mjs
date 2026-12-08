// Procedural 3-depth Wilderness Expedition engine (QuickJS deterministic).
// - Depth 0 (Roads): Grain, Grapes, Figs regrow on roads so Myrto's Travel Provisions never deadlock.
// - Depth 1..3: Each layer costs 1 Travel Provisions (greek-provisions, consumed) and has
//   1 Doorway (key item or companion), 1 Monster (Standoff; defeat knocks back to Road & drops 1 item),
//   and 1 Clearing holding scattered goods, Listener offerings (Depth 3), and lost gear.
// - Bringing 1 Travel Provisions to a cleared Depth 3 blazes a persistent Wilderness Gate to another
//   distant location, creating a web of trails shared via CosyWorld's gossip/rumour system.

import { bringBack, gone, usedUp, useUp } from "../item-use.mjs";
import { levelTier } from "../level-tiers.mjs";
import { controlledByHuman, humanPresent } from "../human-cast.mjs";
import { isElysiumModelToken } from "../elysium-models.mjs";
import { ownsGuardShield } from "../guard-shields.mjs";
import {
  avoidsStandoffs,
  conditionsMet,
  entityActive,
  packIdOf,
  packOn,
  packPeople,
  packPlaces,
  packThings,
} from "../pack-registry.mjs";
import { packDiscovered, runHash } from "../pack-rules.mjs";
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

export const DEPTH_ROOMS = Object.freeze({
  1: [
    "wilderness-mossy-crossroads",
    "wilderness-ferns-hollow",
    "wilderness-willowbrook-bridge",
    "wilderness-blossom-meadow",
  ],
  2: [
    "wilderness-whispering-glade",
    "wilderness-mirror-tarn",
    "wilderness-heather-rise",
    "wilderness-cairn-pass",
  ],
  3: [
    "wilderness-sunken-archway",
    "wilderness-highland-monolith",
    "wilderness-frostpine-ridge",
    "wilderness-snow-brook",
  ],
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

export function ensureWilderness(s) {
  return (s.wilderness ??= {
    roads: {},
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

function makeLayer(s, roadId, depth) {
  const rooms = DEPTH_ROOMS[depth];
  const monsters = DEPTH_MONSTERS[depth];
  const h = runHash(s, `wilderness:layer:${roadId}:${depth}`);
  return {
    depth,
    room: rooms[h % rooms.length],
    doorway: DOORWAYS[(h >>> 4) % DOORWAYS.length].id,
    monster: monsters[(h >>> 8) % monsters.length],
    doorOpen: false,
    monsterCleared: false,
    loot: [],
  };
}

export function ensureRoadSite(s, roadId) {
  const w = ensureWilderness(s);
  if (!w.roads[roadId]) {
    w.roads[roadId] = {
      roadId,
      layers: {
        1: makeLayer(s, roadId, 1),
        2: makeLayer(s, roadId, 2),
        3: makeLayer(s, roadId, 3),
      },
    };
  }
  return w.roads[roadId];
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
  const roadId = pickRoad(s, `scatter:${itemId}`);
  if (!roadId) return false;

  if (depth === 0) {
    // Depth 0 staples (Grain, Grapes, Figs) regrow directly on a reachable road.
    bringBack(s, itemId, roadId);
    spreadWildernessRumour(s, { subject: itemId, kind: "item", at: roadId });
    return true;
  }

  const site = ensureRoadSite(s, roadId);
  const layer = site.layers[depth];
  if (!layer.loot.includes(itemId)) layer.loot.push(itemId);
  // Keep item out of play until the clearing is reached (stored in layer.loot).
  useUp(s, itemId, packThings[itemId]?.holder ?? roadId);
  spreadWildernessRumour(s, { subject: itemId, kind: "item", at: roadId });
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
      const roadId = pickRoad(state, `loot-depth:${depth}:${itemId}`);
      if (!roadId) return false;
      const site = ensureRoadSite(state, roadId);
      const layer = site.layers[depth] ?? site.layers[1];
      if (!layer.loot.includes(itemId)) layer.loot.push(itemId);
      useUp(state, itemId, packThings[itemId]?.holder ?? roadId);
      spreadWildernessRumour(state, { subject: itemId, kind: "item", at: roadId });
      return true;
    },
  });
}

// Items given to the Listener resurface on Depth 3 of a wilderness.
export function recordListenerOffering(s, itemId) {
  if (!packOn(s, "wilderness") || !s.items?.[itemId]) return false;
  const w = ensureWilderness(s);
  if (!w.listenerItems.includes(itemId)) w.listenerItems.push(itemId);
  const roadId = pickRoad(s, `listener:${itemId}`);
  if (!roadId) return false;
  const site = ensureRoadSite(s, roadId);
  const layer = site.layers[MAX_WILDERNESS_DEPTH];
  if (!layer.loot.includes(itemId)) layer.loot.push(itemId);
  spreadWildernessRumour(s, { subject: itemId, kind: "item", at: roadId });
  return true;
}

export function activeExpedition(s, actor) {
  return s.wilderness?.active?.[actor] ?? null;
}

export function currentExpeditionLayer(s, actor) {
  const exp = activeExpedition(s, actor);
  if (!exp) return null;
  const site = s.wilderness?.roads?.[exp.roadId];
  return site?.layers?.[exp.depth] ?? null;
}

export function roadHasWilderness(s, roadId) {
  const site = s.wilderness?.roads?.[roadId];
  if (!site) return false;
  return [1, 2, 3].some((d) => site.layers[d]?.loot?.length > 0);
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
    const room = s.wilderness?.roads?.[exp?.roadId]?.layers?.[exp?.depth]?.room;
    if (packIdOf(room) === packId || packIdOf(exp?.roadId) === packId) {
      delete active[actorId];
    }
  }
}

const inStandoff = (s, id) =>
  Boolean((s.standoffs || []).some((c) => Object.hasOwn(c.resolve || {}, id)));

function otherActiveOnLayer(s, actor, roadId, depth) {
  return Object.entries(s.wilderness?.active || {}).some(
    ([id, exp]) => id !== actor && exp?.roadId === roadId && exp?.depth === depth,
  );
}

function isProtectedDrop(s, actor, id) {
  const thing = packThings[id];
  if (!thing || PROTECTED_DROP_ITEMS.has(id) || thing.locked || thing.sealed) return true;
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
  if (!layer.loot.includes(chosen)) layer.loot.push(chosen);
  useUp(s, chosen, packThings[chosen].holder);
  spreadWildernessRumour(s, { subject: chosen, kind: "item", at: activeExpedition(s, actor)?.roadId });
  return chosen;
}

function revealClearingLoot(s, layer, winner = null) {
  const revealed = [];
  for (const itemId of layer.loot) {
    if (!s.items?.[itemId]) continue;
    // Never yank an item that is already active elsewhere in the world.
    if (!usedUp(s, itemId) && !gone(s, itemId)) continue;
    // Revive Listener offerings out of s.gone as well as s.usedUp!
    if (gone(s, itemId)) {
      s.gone = s.gone.filter((id) => id !== itemId);
      if (!s.gone.length) delete s.gone;
    }
    bringBack(s, itemId, layer.room);
    revealed.push(itemId);
  }
  layer.loot = [];
  if (s.wilderness?.listenerItems?.length) {
    s.wilderness.listenerItems = s.wilderness.listenerItems.filter(
      (id) => !revealed.includes(id),
    );
  }
  const rolled = rollDepthLoot(
    s,
    layer.depth,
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
  const spare = DEPTH_ROOMS[1].find((r) => r !== layer.room) || "wilderness-blossom-meadow";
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
  if (isRoadPlace(place) && roadHasWilderness(s, place)) {
    lines.push("A wild trail branches off the road into deep country; bring Travel Provisions to enter.");
  }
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

// Actions offered on roads and inside active wilderness expeditions.
export function wildernessActions(s, actor, offer) {
  if (!packOn(s, "wilderness")) return [];
  const here = s.actors?.[actor]?.place;
  if (!here || s.standoffs?.some((c) => c.location === here)) return [];
  const out = [];
  const hasProvisions = actorCarries(s, actor, PROVISIONS_ID);
  const exp = activeExpedition(s, actor);
  const currentLayer = currentExpeditionLayer(s, actor);
  const inExpeditionRoom = Boolean(exp && currentLayer && currentLayer.room === here);

  // 1. On any Road: spend Myrto's Travel Provisions to enter Depth 1.
  if (!inExpeditionRoom && isRoadPlace(here) && hasProvisions) {
    const a = offer(
      "expedition",
      actor,
      PROVISIONS_ID,
      here,
      `${nameOf(actor)} packs Travel Provisions and strikes off ${nameOf(here)} into the wilderness.`,
      [PROVISIONS_ID, here],
    );
    a.phase = "enter";
    a.label = roadHasWilderness(s, here)
      ? "Enter wilderness (spend Provisions)"
      : "Explore wilderness (spend Provisions)";
    a.key = `expedition:enter:${actor}:${here}`;
    out.push(a);
  }

  if (!inExpeditionRoom) return out;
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
    if (layer.depth < MAX_WILDERNESS_DEPTH && hasProvisions) {
      const nextDepth = layer.depth + 1;
      const push = offer(
        "expedition",
        actor,
        PROVISIONS_ID,
        here,
        `${nameOf(actor)} spends Travel Provisions and pushes deeper into Depth ${nextDepth}.`,
        [PROVISIONS_ID, here],
      );
      push.phase = "descend";
      push.label = `Push to Depth ${nextDepth} (spend Provisions)`;
      push.key = `expedition:descend:${actor}:${nextDepth}`;
      out.push(push);
    }
    if (layer.depth === MAX_WILDERNESS_DEPTH && hasProvisions) {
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

  // Safe return to the starting road (available whenever not locked in a fight).
  const back = offer(
    "expedition",
    actor,
    null,
    exp.roadId,
    `${nameOf(actor)} returns along the trail to ${nameOf(exp.roadId)}.`,
    [exp.roadId],
  );
  back.phase = "retreat";
  back.label = `Return to ${nameOf(exp.roadId)}`;
  back.key = `expedition:retreat:${actor}:${exp.roadId}`;
  out.push(back);

  return out;
}

// Execute a wilderness action inside play(). Returns narrative text update.
export function applyWildernessAction(s, a, { consumeItem, startStandoff }) {
  const w = ensureWilderness(s);
  const actor = a.actor;
  const who = nameOf(actor);

  if (a.phase === "enter") {
    const roadId = s.actors[actor].place;
    consumeItem(s, PROVISIONS_ID);
    const site = ensureRoadSite(s, roadId);
    const layer = site.layers[1];
    // Reset doorway/monster for a fresh expedition if previously cleared and unoccupied.
    if (layer.monsterCleared && !otherActiveOnLayer(s, actor, roadId, 1)) {
      layer.doorOpen = false;
      layer.monsterCleared = false;
    }
    moveActor(s, actor, layer.room);
    w.active[actor] = { roadId, depth: 1 };
    return `${who} spends Travel Provisions and enters ${nameOf(layer.room)} (Depth 1).`;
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
    const needed = 4 + layer.depth * 2 - rank;
    if (roll >= needed) {
      layer.doorOpen = true;
      summonLayerMonster(s, layer);
      return `${who} forces the passage open! Beyond it, ${nameOf(layer.monster)} blocks the clearing!`;
    }
    const dropped = dropCarriedItemToWilderness(s, actor, layer);
    moveActor(s, actor, exp.roadId);
    delete w.active[actor];
    return dropped
      ? `${who} slips forcing the passage and falls back to ${nameOf(exp.roadId)}, losing ${theName(dropped)} to the wilderness.`
      : `${who} slips forcing the passage and falls back to ${nameOf(exp.roadId)}.`;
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
    consumeItem(s, PROVISIONS_ID);
    const nextDepth = layer.depth + 1;
    const site = ensureRoadSite(s, exp.roadId);
    const nextLayer = site.layers[nextDepth];
    if (nextLayer.monsterCleared && !otherActiveOnLayer(s, actor, exp.roadId, nextDepth)) {
      nextLayer.doorOpen = false;
      nextLayer.monsterCleared = false;
    }
    exp.depth = nextDepth;
    moveActor(s, actor, nextLayer.room);
    return `${who} spends Travel Provisions and pushes into ${nameOf(nextLayer.room)} (Depth ${nextDepth}).`;
  }

  if (a.phase === "blaze-gate") {
    const dest = pickGateDestination(s, exp.roadId);
    if (!dest) {
      moveActor(s, actor, exp.roadId);
      delete w.active[actor];
      return `${who} charts the ridge, though every far trail is already open, and returns to ${nameOf(exp.roadId)}.`;
    }
    consumeItem(s, PROVISIONS_ID);
    const gateId = `gate:${exp.roadId}:${dest}:${w.gates.length + 1}`;
    const gate = {
      id: gateId,
      fromRoad: exp.roadId,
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
    spreadWildernessRumour(s, { subject: dest, kind: "place", at: exp.roadId, holder: actor });
    moveActor(s, actor, dest);
    delete w.active[actor];
    return `${who} blazes a wilderness gate from ${nameOf(exp.roadId)} straight through to ${nameOf(dest)}!`;
  }

  if (a.phase === "retreat") {
    moveActor(s, actor, exp.roadId);
    delete w.active[actor];
    return `${who} returns safely to ${nameOf(exp.roadId)}.`;
  }

  return a.text;
}

// Standoff hooks: winning unlocks the clearing & drops loot; losing knocks back to Road & loses 1 item!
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
    moveActor(s, loser, exp.roadId);
    delete w.active[loser];
    dismissLayerMonster(s, winner);
    return {
      kind: "traveler-knockback",
      roadId: exp.roadId,
      dropped,
      text: dropped
        ? ` ${nameOf(winner)} knocks ${nameOf(loser)} back to ${nameOf(exp.roadId)}; ${theName(dropped)} is lost to the wilderness.`
        : ` ${nameOf(winner)} knocks ${nameOf(loser)} back to ${nameOf(exp.roadId)}.`,
    };
  }

  return null;
}

const plainObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function validWilderness(s) {
  if (s.wilderness === undefined) return true;
  const w = s.wilderness;
  if (
    !plainObject(w) ||
    !plainObject(w.roads) ||
    !plainObject(w.active) ||
    !Array.isArray(w.gates) ||
    !plainObject(w.knownGates) ||
    !Array.isArray(w.listenerItems)
  )
    return false;
  if (
    w.scatteredTables !== undefined &&
    (!Array.isArray(w.scatteredTables) || w.scatteredTables.some((id) => typeof id !== "string"))
  )
    return false;
  if (w.listenerItems.some((id) => typeof id !== "string" || !Object.hasOwn(s.items || {}, id)))
    return false;
  for (const [roadId, site] of Object.entries(w.roads)) {
    if (!Object.hasOwn(places, roadId) || !plainObject(site) || !plainObject(site.layers))
      return false;
    for (const d of [1, 2, 3]) {
      const layer = site.layers[d];
      if (
        !plainObject(layer) ||
        layer.depth !== d ||
        !Object.hasOwn(places, layer.room) ||
        !WILDERNESS_MONSTER_IDS.has(layer.monster) ||
        typeof layer.doorOpen !== "boolean" ||
        typeof layer.monsterCleared !== "boolean" ||
        !Array.isArray(layer.loot) ||
        layer.loot.some((id) => typeof id !== "string" || !Object.hasOwn(s.items || {}, id))
      )
        return false;
    }
  }
  for (const [actorId, exp] of Object.entries(w.active)) {
    if (
      !Object.hasOwn(s.actors || {}, actorId) ||
      !plainObject(exp) ||
      !Object.hasOwn(places, exp.roadId) ||
      !Number.isInteger(exp.depth) ||
      exp.depth < 1 ||
      exp.depth > MAX_WILDERNESS_DEPTH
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
