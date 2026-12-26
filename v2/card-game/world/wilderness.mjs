import { DEPTH_MONSTERS, WILDERNESS_MONSTER_IDS } from "./wilderness-monsters.mjs";
// Deterministic wilderness journeys, encounters, and loot.

import { changeWatchHolder } from "./watch.mjs";
import {
  dealWoodland, describeWoodland, dropWoodlandKey, isWoodlandCarrier, openWoodland,
  reservedWoodlandPrize, settleWoodland, startWoodland, validWoodland, woodlandClue, woodlandDoor, woodlandPlays,
} from "./wilderness-spread.mjs";
import { journeyRooms, wildernessCrossing, wildernessStarterDoor, wildernessStarterOrb } from "./journey-rooms.mjs";
export { journeyRooms } from "./journey-rooms.mjs";
import { ajaxCrossing } from "./ajax-grave.mjs";
import { FAR_BANK, FARE, LANDING, aetherJourney, aetherRoom, aetherShade, oblivionRoom, riverVoyages } from "./aether.mjs";
import { bringBack, gone, sendHome, usedUp, useUp } from "../item-use.mjs";
import {
  controlledByHuman,
  heldByHuman,
  humanAvatar,
  humanPresent,
  humanRoomAvailable,
  sharedEnabled,
} from "../human-cast.mjs";
import { isElysiumModelToken } from "../elysium-models.mjs";
import { taggedItems } from "../want.mjs";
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
import { nameOf, places, theName } from "./catalog.mjs";
import { heldInClearingLoot } from "./gems.mjs";
import { carried as carriedItems, hasTravelLight, heldMatch } from "./items.mjs";
import { lampNeeded, pathIsLit } from "./trail-light.mjs";
import { isDoomCard } from "./prophecy.mjs";
import { spiritRequest } from "./spirit-offerings.mjs";
import { dayOf, hear } from "./rumours.mjs";
import { isNight } from "../level-tiers.mjs";
import { rollDepthLoot, scatterPackLootTables } from "./loot.mjs";
import { raiseItemLevel } from "./ecosystem.mjs";
export { settleGraveObols } from "./grave-obols.mjs";
import { findSanctuaries, isWildSanctuary, placeSanctuaries, validFoundSanctuaries } from "./wild-sanctuaries.mjs";

const WILDERNESS = "wilderness";
export const MAX_WILDERNESS_DEPTH = 3;
export const PROVISIONS_ID = "greek-provisions";
export const MYRTO_ID = "greek-shipmaster";

export const DEPTH_ITEMS = Object.freeze({
  0: ["greek-wheat", "greek-grapes", "greek-figs"],
  1: ["greek-agora-olives", "greek-wool-fillets", "greek-antigone-grave-honey"],
  2: ["greek-olive-sprig", "greek-jurors-pay", "greek-ion-weaving"],
  3: ["greek-ion-gorgon", "greek-ion-serpents"],
});

export { DEPTH_MONSTERS, WILDERNESS_MONSTER_IDS };

export const STOP_KINDS = ["monster", "item", "exit"];
const PLAIN_JOURNEY = { exitFrom: 3, chances: { exit: 1 } };

const rescueRope = () => taggedItems("rescue-rope")[0];
const PROTECTED_DROP_ITEMS = new Set([PROVISIONS_ID, "lamp", "oil", "bell", "cloth"]);

export const isWildernessRoom = (id) => Boolean(id && packPlaces[id]?.packId === WILDERNESS);
export const isWildernessMonster = (id) => WILDERNESS_MONSTER_IDS.has(id);
const companion = (s, id, room) => Boolean(s.invitedPlaces?.[id]?.includes(room));

export function wildFoe(s, actor, others) {
  if (!isWildernessMonster(actor)) return null;
  const here = s.actors[actor]?.place;
  const guard = (id) => isWildernessMonster(id) && !companion(s, id, here);
  return companion(s, actor, here) ? others.find(guard) : others.find((id) => !guard(id));
}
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
const resumesAt = (s, door, actor) => s.wilderness?.active?.[actor]?.from === door.from;
export const wildernessDoorOpen = (s, door, actor) =>
  doorStands(s, door) &&
  (resumesAt(s, door, actor) || conditionsMet(s, door.packId, wildernessCrossing(s, door).requires, actor));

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

export function orbsLaid(s, door) {
  if (!door) return [];
  return Object.keys(packThings)
    .filter((id) => Array.isArray(packThings[id].biomes) && s.items?.[id])
    .filter((id) => conditionsMet(s, door.packId, [{ kind: "item_at", item: id, place: door.from }]))
    .sort()
    .map((id) => ({ id, biomes: packThings[id].biomes }));
}

export function journeyKinds(size, plan, roll) {
  const chances = plan.chances ?? {};
  const exitFrom = plan.exitFrom ?? 1;
  const kinds = ["monster"];
  for (let depth = 2; depth <= size && kinds.at(-1) !== "exit"; depth++) {
    const pool = STOP_KINDS.filter(
      (kind) => chances[kind] > 0 && (kind !== "exit" || depth >= exitFrom),
    );
    const total = pool.reduce((sum, kind) => sum + chances[kind], 0);
    let pick = total ? roll(`kind:${depth}`) % total : 0;
    const drawn = pool.find((kind) => (pick -= chances[kind]) < 0) ?? "monster";
    kinds.push(depth === size ? "exit" : drawn);
  }
  return kinds;
}

function makeJourney(s, actor, from, to, orbs, plan = PLAIN_JOURNEY) {
  const taken = new Set(
    Object.entries(s.wilderness?.active || {})
      .filter(([id]) => id !== actor)
      .flatMap(([, journey]) => journey.stops.map((stop) => stop.room)),
  );
  const all = Object.keys(packPlaces)
    .filter(isWildernessRoom)
    .sort()
    .map((id) => ({ id, biome: packPlaces[id].biome }));
  const roll = (key) => runHash(s, `wilderness:journey:${from}:${to}:${key}`);
  const free = journeyRooms(all.filter((room) => !taken.has(room.id)), orbs, roll);
  const rooms = placeSanctuaries(free.length >= plan.exitFrom ? free : journeyRooms(all, orbs, roll));
  const kinds = journeyKinds(rooms.length, plan, roll);
  const stops = kinds.map((kind, i) => {
    const depth = i + 1;
    const ownTier = DEPTH_MONSTERS[tierOf(depth)].filter((id) => !isWoodlandCarrier(s, id));
    const monsters = ownTier.length ? ownTier : [...WILDERNESS_MONSTER_IDS].filter((id) => !isWoodlandCarrier(s, id));
    if (isWildSanctuary(rooms[i]) && kind !== "exit") kind = "sanctuary";
    if (kind === "monster" && !monsters.length) kind = "item";
    const h = roll(depth);
    return {
      depth,
      room: rooms[i],
      kind,
      ...(kind === "monster" ? { monster: monsters[(h >>> 8) % monsters.length] } : {}),
      monsterCleared: false,
    };
  });
  const boost = Math.max(orbs.length - 1, 0) * (plan.levelPerOrb ?? 1);
  return { from, depth: 1, stops, ...(boost ? { boost } : {}) };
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

export function scatterOffering(s, id, actor) {
  const roll = runHash(s, `offering:${actor}:${id}:${s.turn}`);
  const door = packOn(s, WILDERNESS) && packDiscovered(s, WILDERNESS) && standingDoor(s);
  if (door && roll % 2) {
    const depth = DEPTHS[(roll >>> 8) % DEPTHS.length];
    keepInWilderness(s, id, depth);
    const rest = packThings[id]?.holder ?? door.from;
    changeWatchHolder(s, id, rest);
    useUp(s, id, rest);
    spreadWildernessRumour(s, { subject: id, kind: "item", at: door.from });
    return;
  }
  const place = pickRoad(s, `offering:${id}:${actor}`) ?? packThings[id]?.home ?? s.actors[actor].place;
  changeWatchHolder(s, id, place);
  sendHome(s, id, place);
  spreadWildernessRumour(s, { subject: id, kind: "item", at: place });
}

// Claim the return placement of raw harvest stock used in pressing or weaving.
export function scatterConsumedToWilderness(s, itemId) {
  if (!packOn(s, WILDERNESS) || !packDiscovered(s, WILDERNESS)) return false;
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
  if (!packOn(s, WILDERNESS)) return [];
  return scatterPackLootTables(s, {
    ensureState: ensureWilderness,
    placeOnRoad(state, itemId) {
      let place = pickRoad(state, `loot-road:${itemId}`);
      if (!place && itemId === wildernessStarterOrb()) place = wildernessStarterDoor(state)?.from;
      if (!place) return false;
      bringBack(state, itemId, place);
      spreadWildernessRumour(state, { subject: itemId, kind: "item", at: place });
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
  if (!packOn(s, WILDERNESS) || !s.items?.[itemId]) return false;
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

export function wildernessSpread(s, actor) {
  const here = s.actors?.[actor]?.place;
  const kept = activeExpedition(s, actor);
  const door = doors().find((d) => d.from === (kept?.from ?? here) && woodlandDoor(d));
  if (!door) return null;
  if (kept) {
    if (here !== kept.from && here !== currentExpeditionLayer(s, actor)?.room) return null;
    return describeWoodland(kept, door, here === kept.from);
  }
  if (!wildernessDoorOpen(s, door, actor)) return null;
  const journey = makeJourney(s, actor, here, door.to, orbsLaid(s, door), door.journey);
  journey.spread = dealWoodland(s, actor, journey, door, WILDERNESS_MONSTER_IDS);
  return describeWoodland(journey, door, true);
}

function lostLayer(s, owner) {
  const exp = activeExpedition(s, owner);
  const room = exp?.lost && s.items[exp.lost]?.holder;
  return room ? exp.stops.find((layer) => layer.room === room) : null;
}

function trailOwners(s, from) {
  return Object.keys(s.wilderness?.active || {}).sort().filter((owner) => {
    const exp = activeExpedition(s, owner);
    return exp.from === from && heldByHuman(s, owner) && lostLayer(s, owner);
  });
}

function markedTrail(s, from) {
  const rope = rescueRope();
  if (!rope || s.items[rope]?.holder !== from || !entityActive(s, rope)) return null;
  return trailOwners(s, from).find((owner) => activeExpedition(s, owner).rope) ?? null;
}

function rescueAt(s, actor) {
  const visit = s.wilderness?.rescuing?.[actor];
  return visit && visit.room === s.actors?.[actor]?.place ? visit : null;
}

function rescueLayer(s, visit) {
  return activeExpedition(s, visit.owner)?.stops.find((stop) => stop.room === visit.room);
}

export function rescueGuard(s, actor, item) {
  const rescue = rescueAt(s, actor);
  const exp = rescue && activeExpedition(s, rescue.owner);
  const layer = exp?.lost === item && lostLayer(s, rescue.owner);
  return layer && layer.room === rescue.room && !layer.monsterCleared ? layer.monster : null;
}

export function journeyDoors(s) {
  return Object.keys(s?.wilderness?.active || {})
    .sort()
    .flatMap((actor) => {
      const exp = s.wilderness.active[actor];
      const layer = exp.stops?.[exp.depth - 1];
      const next = exp.stops?.[exp.depth];
      if (!layer || !next || next.room === layer.room || layer.kind === "shade") return [];
      return [{
        kind: "guarded",
        at: layer.room,
        id: next.room,
        guard: layer.monster,
        open: layer.monsterCleared,
        for: actor,
        ...(layer.toll ? { wants: layer.toll } : {}),
        ...(layer.tollTag ? { wantsTag: layer.tollTag } : {}),
      }];
    });
}

export function expeditionLightRoutes(s, actor, exp = activeExpedition(s, actor)) {
  const here = s.actors[actor]?.place;
  if (!exp || exp.stops[exp.depth - 1]?.room !== here || !isWildernessRoom(here) ||
      !lampNeeded(s, here) || hasTravelLight(s, actor)) return [];
  for (let depth = exp.depth; depth > 0; depth--) {
    const leaving = exp.stops[depth - 1].room;
    const room = depth === 1 ? exp.from : exp.stops[depth - 2].room;
    if (!entityActive(s, room) || !humanRoomAvailable(s, actor, room) ||
        s.standoffs?.some(fight => fight.location === leaving)) break;
    if (pathIsLit(s, room)) return [{ step: previousRoom(exp), lights: [room] }];
  }
  return [];
}

function previousRoom(exp) {
  return exp.depth === 1 ? exp.from : exp.stops[exp.depth - 2].room;
}

function seesEntrance(s, actor, exp) {
  return exp.depth === 1 && exp.from !== FAR_BANK && isNight(s) &&
    pathIsLit(s, exp.from) && entityActive(s, exp.from) && humanRoomAvailable(s, actor, exp.from);
}

export function journeyWays(s, actor) {
  const here = s.actors?.[actor]?.place;
  if (here === LANDING || here === FAR_BANK) return riverVoyages(s, here, actor).map(({ target }) => target);
  const rescue = rescueAt(s, actor);
  if (rescue) return [rescue.from];
  const exp = activeExpedition(s, actor);
  const layer = currentExpeditionLayer(s, actor);
  if (!layer) return [];
  if (here !== layer.room) {
    return doors().filter((door) => door.from === here && resumesAt(s, door, actor) && doorStands(s, door))
      .map((door) => door.to);
  }
  const previous = previousRoom(exp);
  const canBacktrack = seesEntrance(s, actor, exp) || (exp.spread && exp.depth > 1 && humanRoomAvailable(s, actor, previous));
  const next = layer.monsterCleared ? exp.stops[exp.depth]?.room : null;
  return [
    ...((exp.from === FAR_BANK || atWayOut(exp, layer)) ? [exp.from] : []),
    ...(next && next !== layer.room ? [next] : []),
    ...(canBacktrack || expeditionLightRoutes(s, actor, exp).some(route => route.step === previous) ? [previous] : []),
  ].filter((id) => entityActive(s, id));
}

const atWayOut = (exp, layer) => layer.monsterCleared && layer.depth === exp.stops.length;

function scatterDoorKeys(s, door, orbs) {
  const keys = (door?.requires ?? [])
    .filter((c) => CUSTODY.includes(c.kind) && conditionsMet(s, door.packId, [c]))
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
  return Boolean(layer?.room === place || rescueAt(s, actor)?.room === place);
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
  for (const [actorId, rescue] of Object.entries(s.wilderness.rescuing || {}))
    if (packIdOf(rescue.from) === packId || packIdOf(rescue.room) === packId)
      delete s.wilderness.rescuing[actorId];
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

function dropCarriedItemToWilderness(s, actor, layer) {
  const pool = carriedItems(s, actor).filter((id) => !isProtectedDrop(s, actor, id));
  if (!pool.length) return null;
  const chosen = pool[runHash(s, `wilderness:drop:${actor}:${s.turn}:${layer.depth}`) % pool.length];
  s.items[chosen].holder = layer.room;
  spreadWildernessRumour(s, { subject: chosen, kind: "item", at: activeExpedition(s, actor)?.from });
  return chosen;
}

function revealClearingLoot(s, layer, winner = null, boost = 0) {
  const revealed = [];
  const finds = ensureWilderness(s).finds;
  for (const itemId of finds[tierOf(layer.depth)]) {
    if (!s.items?.[itemId] || reservedWoodlandPrize(s, itemId)) continue;
    // Never yank an item that is already active elsewhere in the world.
    if (!usedUp(s, itemId) && !gone(s, itemId)) continue;
    // Revive Listener offerings out of s.gone as well as s.usedUp!
    reviveGone(s, itemId);
    bringBack(s, itemId, layer.room);
    revealed.push(itemId);
  }
  finds[tierOf(layer.depth)] = finds[tierOf(layer.depth)].filter((id) => reservedWoodlandPrize(s, id));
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
  for (const itemId of revealed) raiseItemLevel(s, itemId, boost, winner);
  return revealed;
}

function moveActor(s, actorId, dest) {
  const a = s.actors?.[actorId];
  if (!a) return;
  a.place = dest;
  delete a.stay;
  delete a.sleeping;
  if (Array.isArray(a.visited) && !a.visited.includes(dest)) a.visited.push(dest);
  findSanctuaries(s);
}

function summonLayerMonster(s, layer) {
  const m = s.actors?.[layer.monster];
  if (!m) return null;
  // Never yank a monster out of an active standoff in another clearing.
  if (inStandoff(s, layer.monster) && m.place !== layer.room) return null;
  // A roaming carrier can share a clearing with its normal guardian.
  const spare = Object.keys(packPlaces).sort().find((r) => isWildernessRoom(r) && r !== layer.room);
  for (const otherId of WILDERNESS_MONSTER_IDS) {
    if (
      otherId !== layer.monster &&
      s.actors?.[otherId]?.place === layer.room &&
      !companion(s, otherId, layer.room) &&
      !isWoodlandCarrier(s, otherId) &&
      !inStandoff(s, otherId)
    ) {
      const home = packPeople[otherId]?.home;
      moveActor(s, otherId, home && home !== layer.room ? home : spare);
    }
  }
  moveActor(s, layer.monster, layer.room);
  const want = m.want;
  if (!layer.monsterCleared && !layer.toll && want?.kind === "item" && !want.step && s.items?.[want.target]) {
    layer.toll = want.target;
    if (want.tag) layer.tollTag = want.tag;
  }
  return layer.monster;
}

// Everyone awake enough in the room joins a fight a beast or a traveller opens there.
function openWildStandoff(s, actor, monster, room) {
  const fighters = [actor, monster];
  for (const [id, other] of Object.entries(s.actors || {})) {
    if (
      !fighters.includes(id) &&
      (!isWildernessMonster(id) || companion(s, id, room)) &&
      other.place === room &&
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
    location: room,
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

// Sleeping in the dark in the wilderness draws a beast on about one turn in three.
// A lit lamp in the room, a found sanctuary or daylight keeps the sleeper safe.
export const DARK_SLEEP_ODDS = 3;
const roomDepth = (s, room) => {
  for (const exp of Object.values(s.wilderness?.active || {}))
    for (const stop of exp?.stops || []) if (stop.room === room) return stop.depth;
  return 1;
};
export function darkSleepAmbush(s) {
  const lines = [];
  for (const id of Object.keys(s.actors || {}).sort()) {
    const room = s.actors[id].place;
    if (!s.actors[id].sleeping || !isWildernessRoom(room) || isWildernessMonster(id)) continue;
    if (pathIsLit(s, room) || inStandoff(s, id) || s.standoffs.some((c) => c.location === room)) continue;
    if (runHash(s, `dark-sleep:${id}:${s.turn}`) % DARK_SLEEP_ODDS) continue;
    const roll = (m) => runHash(s, `dark-beast:${id}:${s.turn}:${m}`);
    const beast = DEPTH_MONSTERS[tierOf(roomDepth(s, room))]
      .filter((m) => s.actors[m] && entityActive(s, m) && !inStandoff(s, m) &&
        !isWoodlandCarrier(s, m) && !companion(s, m, s.actors[m].place))
      .sort((x, y) => roll(x) - roll(y))[0];
    if (!beast) continue;
    moveActor(s, beast, room);
    openWildStandoff(s, id, beast, room);
    lines.push({ room, text: `${nameOf(beast)} comes out of the dark at ${nameOf(room)}.` });
  }
  return lines;
}

export function settleTolls(s) {
  findSanctuaries(s);
  const rope = rescueRope();
  for (const actor of Object.keys(s.wilderness?.rescuing || {}))
    if (!rescueAt(s, actor)) delete s.wilderness.rescuing[actor];
  for (const actor of Object.keys(s.wilderness?.active || {}).sort()) {
    const exp = activeExpedition(s, actor);
    settleWoodland(s, exp, moveActor);
    if (exp.lost && !lostLayer(s, actor)) delete exp.lost;
    if (exp.rope && (s.items[rope]?.holder !== exp.from || !exp.lost)) delete exp.rope;
    if (rescueAt(s, actor)) continue;
    for (const layer of new Set([currentExpeditionLayer(s, actor), lostLayer(s, actor)])) {
      if (!layer || layer.monsterCleared || !layer.toll) continue;
      const gift = heldMatch(s, layer.monster, layer.toll, layer.tollTag);
      if (!gift) continue;
      layer.monsterCleared = true;
      keepInWilderness(s, gift, tierOf(layer.depth));
      useUp(s, gift, packThings[gift]?.holder ?? layer.room);
    }
  }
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
        !isWildernessRoom(id) && id !== FAR_BANK && !aetherRoom(id) &&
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
  if (!w || !actor) return [];
  const known = new Set(w.knownGates?.[actor] || []);
  const out = [];
  for (const door of doors())
    if (door.from === place && resumesAt(s, door, actor) && doorStands(s, door)) out.push(door.to);
  for (const gate of w.gates) {
    if (!known.has(gate.id)) continue;
    if (gate.fromRoad === place && entityActive(s, gate.toPlace)) out.push(gate.toPlace);
    else if (gate.toPlace === place && entityActive(s, gate.fromRoad)) out.push(gate.fromRoad);
  }
  return out;
}

export function wildernessScenery(s, place, actor) {
  const lines = [];
  const rescue = rescueAt(s, actor);
  const leader = rescue?.owner ?? actor;
  const exp = activeExpedition(s, leader);
  if (exp) {
    const layer = rescue ? rescueLayer(s, rescue) : currentExpeditionLayer(s, leader);
    if (layer && layer.room === place) {
      if (layer.kind === "shade") {
        const present = shadeScenery(s, leader);
        if (present) lines.push(present);
      } else if (layer.kind === "exit") {
        lines.push(`Depth ${layer.depth} — the way out of the wilderness.`);
      } else if (layer.kind === "sanctuary") {
        lines.push(`Depth ${layer.depth} sanctuary — a safe place to rest.`);
      } else if (!layer.monsterCleared) {
        lines.push(`Depth ${layer.depth} — ${nameOf(layer.monster)} guards the way on.`);
      } else {
        lines.push(`Depth ${layer.depth} clearing — the way is clear.`);
      }
      const clue = woodlandClue(s, actor);
      if (clue) lines.push(clue);
    }
  }
  const owner = markedTrail(s, place);
  if (owner) lines.push(`${nameOf(owner)} tied a rope here. Pair it with this place to follow their trail.`);
  for (const to of wildernessGateExits(s, place, actor)) {
    lines.push(`A blazed wilderness gate opens toward ${nameOf(to)}.`);
  }
  return lines;
}

const canFollow = (s, actor, owner, layer) =>
  layer && owner !== actor && humanRoomAvailable(s, actor, layer.room) &&
  !s.standoffs.some((c) => c.location === layer.room);

function rescueOffers(s, actor, here, offer) {
  if (!sharedEnabled(s) || !humanPresent(s, actor)) return [];
  const rope = rescueRope();
  const exp = activeExpedition(s, actor);
  if (rope && entityActive(s, rope) && exp?.from === here && lostLayer(s, actor) && s.items[rope]?.holder === actor) {
    const text = `${nameOf(actor)} ties the Rope at ${nameOf(here)}, marking the way to ${theName(exp.lost)}.`;
    return [{ ...offer("expedition", actor, rope, here, text, [rope, here]), phase: "mark-rescue", label: "Tie rescue rope" }];
  }
  const out = [];
  const roped = markedTrail(s, here);
  if (roped && canFollow(s, actor, roped, lostLayer(s, roped))) {
    const text = `${nameOf(actor)} follows ${nameOf(roped)}’s rope into ${nameOf(lostLayer(s, roped).room)}.`;
    out.push({ ...offer("expedition", actor, rope, roped, text, [rope, here]), phase: "follow-rescue", label: `Follow ${nameOf(roped)}’s rope` });
  }
  for (const owner of trailOwners(s, here)) {
    const layer = lostLayer(s, owner);
    if (s.actors[owner]?.place !== here || !canFollow(s, actor, owner, layer)) continue;
    const text = `${nameOf(actor)} follows ${nameOf(owner)} back into ${nameOf(layer.room)}.`;
    out.push({ ...offer("expedition", actor, null, owner, text, [owner, here]), phase: "follow-rescue", label: `Follow ${nameOf(owner)}` });
  }
  return out;
}

function fightOffer(s, actor, here, layer, offer) {
  if (!layer || layer.monsterCleared ||
      (inStandoff(s, layer.monster) && s.actors?.[layer.monster]?.place !== here)) return null;
  return {
    ...offer("expedition", actor, null, layer.monster,
      `${nameOf(actor)} steps up to fight ${nameOf(layer.monster)}.`, [layer.monster]),
    phase: "engage-monster",
    label: `Fight ${nameOf(layer.monster)}`,
    key: `expedition:engage:${actor}:${layer.monster}`,
  };
}

// Actions offered at an open door and inside active wilderness expeditions.
function* journeyChoices(s, actor, offer) {
  const exp = activeExpedition(s, actor);
  const towardLight = expeditionLightRoutes(s, actor, exp).map(path => path.step);
  const plays = journeyPlays(s, actor, offer, towardLight);
  const dark = !hasTravelLight(s, actor);
  for (const play of plays) {
    if (exp && exp.from !== s.actors[actor].place && ["enter", "enter-aether"].includes(play.phase)) {
      const label = `End the journey from ${nameOf(exp.from)}`;
      yield {
        play: {
          ...offer("expedition", actor, null, play.target, label, play.cards),
          label, phase: "end-journey", key: `expedition:end:${actor}:${exp.from}:${play.target}`,
        },
        stop: null, needsLamp: false,
      };
      continue;
    }
    const invite = play.phase === "enter" || (play.phase === "descend" && !aetherRoom(play.target));
    const stop = invite ? arrivalStop(s, actor, play) : null;
    if (stop && !humanRoomAvailable(s, actor, stop.room)) continue;
    yield { play, stop, needsLamp: dark && expeditionNeedsLamp(s, actor, exp, play, stop, towardLight) };
  }
}

export function wildernessLampWays(s, actor, offer) {
  if (hasTravelLight(s, actor)) return [];
  const blocked = new Set(), open = new Set();
  for (const { play, needsLamp } of journeyChoices(s, actor, offer)) {
    if (!places[play.target] || play.target === s.actors[actor].place) continue;
    (needsLamp ? blocked : open).add(play.target);
  }
  return [...blocked].filter(to => !open.has(to));
}

export function wildernessActions(s, actor, offer, company = [], stays = () => false) {
  const willing = company.filter(
    (id) => !stays(id) || (isWildernessMonster(id) && (s.actors[id].trust?.[actor] ?? 0) > 0),
  );
  const options = [], party = [];
  for (const { play, stop, needsLamp } of journeyChoices(s, actor, offer)) {
    if (!needsLamp) options.push(play);
    if (!stop) continue;
    for (const id of willing) {
      if (needsLamp && !hasTravelLight(s, id)) continue;
      if (!stop.monsterCleared && stop.monster === id) continue;
      const ask = offer(
        "accompany", actor, null, id,
        `${nameOf(actor)} asks ${nameOf(id)} to come into ${nameOf(stop.room)}.`,
        [id, play.target],
      );
      ask.destination = stop.room;
      ask.phase = play.phase;
      ask.key += `:${play.target}`;
      party.push(ask);
    }
  }
  return [...options, ...party];
}

function expeditionNeedsLamp(s, actor, exp, play, stop, towardLight) {
  if (play.phase === "enter") return !pathIsLit(s, stop.room);
  if (play.phase === "follow-rescue") return !pathIsLit(s, lostLayer(s, play.target).room);
  if (!isWildernessRoom(s.actors[actor].place)) return false;
  if (play.phase === "blaze-gate") return true;
  if (play.phase === "retreat") return !pathIsLit(s, exp.from) || exp.stops.some(({ room }) => !pathIsLit(s, room));
  if (play.phase === "return-rescue") return !pathIsLit(s, play.target);
  if (play.phase === "descend") return lampNeeded(s, s.actors[actor].place) || !pathIsLit(s, play.target);
  return play.phase === "backtrack" && !pathIsLit(s, play.target) && !towardLight.includes(play.target);
}

function arrivalStop(s, actor, play) {
  const kept = activeExpedition(s, actor);
  if (play.phase !== "enter") return kept.stops[kept.depth];
  const from = s.actors[actor].place;
  if (kept?.from === from) return currentExpeditionLayer(s, actor);
  const door = wildernessDoor(from, play.target);
  return makeJourney(s, actor, from, play.target, orbsLaid(s, door), door?.journey).stops[0];
}

export function wildernessDoorNeedsLamp(s, actor, destination) {
  const here = s.actors?.[actor]?.place;
  const door = wildernessDoor(here, destination);
  if (!door || hasTravelLight(s, actor) || !wildernessDoorOpen(s, door, actor) ||
      s.standoffs?.some((fight) => fight.location === here)) return false;
  const exp = activeExpedition(s, actor);
  if (exp && exp.from !== here) return false;
  const stop = arrivalStop(s, actor, { phase: "enter", target: destination });
  return humanRoomAvailable(s, actor, stop.room) && !pathIsLit(s, stop.room);
}

function journeyPlays(s, actor, offer, towardLight) {
  const here = s.actors?.[actor]?.place;
  if (!here || s.standoffs?.some((c) => c.location === here)) return [];
  if (here === LANDING || here === FAR_BANK || aetherRoom(here)) {
    const voyage = activeExpedition(s, actor);
    const options = [];
    const add = (phase, target, label) => {
      if (!entityActive(s, target) || !humanRoomAvailable(s, actor, target)) return;
      const action = offer("expedition", actor, null, target, label, [target]);
      if (phase === "reserved-ferry") action.key += ":reserved";
      options.push({ ...action, phase, label });
    };
    for (const { phase, target, label } of riverVoyages(s, here, actor)) {
      if (phase === "enter-aether" && voyage?.from === FAR_BANK &&
          !humanRoomAvailable(s, actor, currentExpeditionLayer(s, actor).room)) continue;
      add(phase, target, label);
    }
    if (voyage?.from === FAR_BANK && currentExpeditionLayer(s, actor)?.room === here) {
      const shade = aetherShade(s, actor);
      if (shade) {
        const request = spiritRequest(s, shade, nameOf);
        options.push({
          ...offer("talk", actor, null, shade,
            `${nameOf(actor)} talks with ${nameOf(shade)}.${request ? ` “${request}”` : ""}`, [shade]),
          phase: "hear-shade", label: `Talk with ${nameOf(shade)}`,
        });
      }
      if (oblivionRoom(s, actor) === here) add("oblivion", here, "Step through the portal to oblivion");
      const next = voyage.stops[voyage.depth];
      if (next) add("descend", next.room, `Explore ${nameOf(next.room)}`);
      add("retreat", FAR_BANK, "Return to the far bank");
    }
    return options;
  }
  if (!packOn(s, WILDERNESS)) return [];
  const rescue = rescueAt(s, actor);
  if (rescue) {
    const layer = rescueLayer(s, rescue);
    const fight = layer?.room === here && fightOffer(s, actor, here, layer, offer);
    const back = offer("expedition", actor, null, rescue.from,
      `${nameOf(actor)} follows the rope back to ${nameOf(rescue.from)}.`, [rescue.from]);
    return [{ ...back, phase: "return-rescue", label: "Follow rope back" }, ...(fight ? [fight] : [])];
  }
  const out = [];
  const exp = activeExpedition(s, actor);
  const currentLayer = currentExpeditionLayer(s, actor);
  const inExpeditionRoom = Boolean(exp && currentLayer && currentLayer.room === here);

  if (!inExpeditionRoom) {
    out.push(...rescueOffers(s, actor, here, offer));
    for (const door of doors()) {
      if (door.from !== here || !wildernessDoorOpen(s, door, actor)) continue;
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
  if (exp.spread) {
    const door = doors().find((door) => door.from === exp.from);
    out.push(...woodlandPlays(s, actor, exp, door, offer));
  }
  const previous = previousRoom(exp);
  if ((seesEntrance(s, actor, exp) || towardLight.includes(previous)) && !out.some((play) => play.phase === "backtrack")) {
    const label = `Return to ${nameOf(previous)}`;
    out.push({ ...offer("expedition", actor, null, previous, label, [previous]), phase: "backtrack", label });
  }
  if (!layer.monsterCleared) {
    const fight = fightOffer(s, actor, here, layer, offer);
    if (fight) out.push(fight);
  } else {
    if (layer.depth < exp.stops.length) {
      const nextDepth = layer.depth + 1;
      const next = exp.stops[nextDepth - 1].room;
      const push = offer(
        "expedition",
        actor,
        null,
        next,
        `${nameOf(actor)} opens the way into ${nameOf(next)}.`,
        [next],
      );
      push.phase = "descend";
      push.label = `Push to Depth ${nextDepth}`;
      push.key = `expedition:descend:${actor}:${nextDepth}`;
      out.push(push);
    }
    if (layer.depth === exp.stops.length) {
      const blaze = offer(
        "expedition",
        actor,
        null,
        here,
        `${nameOf(actor)} blazes a wilderness gate beyond the clearing.`,
        [here],
      );
      blaze.phase = "blaze-gate";
      blaze.label = "Blaze wilderness gate";
      blaze.key = `expedition:blaze:${actor}:${here}`;
      out.push(blaze);
    }
  }

  if (!atWayOut(exp, layer)) return out;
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

function shadeScenery(s, traveler) {
  const shade = aetherShade(s, traveler);
  return shade ? `${nameOf(shade)} is here.` : "";
}

function arriveAtStop(s, actor, layer) {
  if (layer.kind === "shade") {
    const arrival = shadeScenery(s, actor);
    return arrival ? ` ${arrival}` : "";
  }
  if (layer.kind === "sanctuary") {
    layer.monsterCleared = true;
    return " A sanctuary light burns here.";
  }
  if (layer.kind === "item" || layer.kind === "exit") {
    layer.monsterCleared = true;
    const found = revealClearingLoot(s, layer, actor, activeExpedition(s, actor)?.boost);
    return found.length ? ` ${found.map((id) => theName(id)).join(", ")} lies here.` : "";
  }
  return summonLayerMonster(s, layer) ? ` ${nameOf(layer.monster)} stands in the way.` : "";
}

// Execute a wilderness action inside play(). Returns narrative text update.
export function applyWildernessAction(s, a, { transfer }) {
  const w = ensureWilderness(s);
  const actor = a.actor;
  const who = nameOf(actor);
  const rescue = rescueAt(s, actor);

  if (a.phase === "end-journey") {
    const origin = w.active[actor].from;
    delete w.active[actor];
    return `${who} ends the journey from ${nameOf(origin)}.`;
  }
  if (a.phase === "reserved-ferry") {
    ajaxCrossing(s).boarded = true;
    moveActor(s, actor, FAR_BANK);
    return `${who} takes the reserved ferry to ${nameOf(FAR_BANK)}.`;
  }
  if (a.phase === "pay-ferry") {
    scatterOffering(s, FARE, actor);
    moveActor(s, actor, FAR_BANK);
    if (s.actors[actor]?.fate?.state === "grave")
      return `${who} gives the Obols to Charon and crosses the river for good. The Obols scatter back into the world.`;
    return `${who} takes the boat across the river. The Obols scatter on the crossing.`;
  }
  if (a.phase === "oblivion") {
    s.actors[actor].fate.oblivion = s.turn;
    delete w.active[actor];
    return `${who} steps through the portal into oblivion.`;
  }
  if (a.phase === "return-ferry") {
    moveActor(s, actor, LANDING);
    return `${who} takes the empty boat back to the Underworld Landing.`;
  }
  if (a.phase === "enter-aether") {
    const kept = activeExpedition(s, actor);
    const journey = kept?.from === FAR_BANK ? kept : aetherJourney(s, actor);
    w.active[actor] = journey;
    const layer = currentExpeditionLayer(s, actor);
    moveActor(s, actor, layer.room);
    return `${who} steps through the Aether door.${arriveAtStop(s, actor, layer)}`;
  }
  if (a.phase === "mark-rescue") {
    activeExpedition(s, actor).rope = true;
    transfer(s, rescueRope(), a.target, a.text);
    return a.text;
  }
  if (a.phase === "follow-rescue") {
    const owner = a.target;
    const { from } = activeExpedition(s, owner);
    const layer = lostLayer(s, owner);
    (w.rescuing ??= {})[actor] = { owner, from, room: layer.room };
    moveActor(s, actor, layer.room);
    if (!layer.monsterCleared) summonLayerMonster(s, layer);
    return a.text;
  }
  if (a.phase === "return-rescue") {
    moveActor(s, actor, rescue.from);
    delete w.rescuing[actor];
    return a.text;
  }

  if (a.phase === "enter") {
    const from = s.actors[actor].place;
    const door = wildernessDoor(from, a.target);
    const kept = activeExpedition(s, actor);
    if (kept?.from === from) {
      const stop = currentExpeditionLayer(s, actor);
      markCrossed(s, from, a.target);
      moveActor(s, actor, stop.room);
      return `${who} goes back into ${nameOf(stop.room)} (Depth ${stop.depth}).${stop.monsterCleared ? "" : arriveAtStop(s, actor, stop)}`;
    }
    const orbs = orbsLaid(s, door);
    const journey = makeJourney(s, actor, from, a.target, orbs, door?.journey);
    startWoodland(s, journey, dealWoodland(s, actor, journey, door, WILDERNESS_MONSTER_IDS), moveActor);
    scatterDoorKeys(s, door, orbs);
    w.active[actor] = journey;
    markCrossed(s, from, a.target);
    const layer = journey.stops[0];
    moveActor(s, actor, layer.room);
    const arrival = `${who} enters ${nameOf(layer.room)} (Depth 1).${arriveAtStop(s, actor, layer)}`;
    return [arrival, woodlandClue(s, actor)].filter(Boolean).join(" ");
  }

  const leader = rescue?.owner ?? actor;
  const exp = activeExpedition(s, leader);
  const layer = rescue ? rescueLayer(s, rescue) : currentExpeditionLayer(s, leader);
  if (!exp || !layer) return a.text;

  if (a.phase === "engage-monster" || a.phase === "engage-carrier") {
    const monster = a.phase === "engage-carrier" ? a.target : summonLayerMonster(s, layer);
    if (!monster) {
      return `${nameOf(layer.monster)} is already fighting in another clearing.`;
    }
    if (!s.standoffs.some((c) => c.location === layer.room)) openWildStandoff(s, actor, monster, layer.room);
    return `${who} steps forward to fight ${nameOf(monster)}!`;
  }

  if (a.phase === "backtrack") {
    const previous = previousRoom(exp);
    if (exp.depth > 1) exp.depth -= 1;
    moveActor(s, actor, previous);
    return `${who} returns to ${nameOf(previous)}.`;
  }
  if (a.phase === "unlock-carving") {
    openWoodland(s, exp);
    return `${who} opens the carving with ${theName(exp.spread.key)}. ${theName(exp.spread.prize)} lies in the clearing.`;
  }
  if (a.phase === "descend") {
    const nextDepth = layer.depth + 1;
    const nextLayer = exp.stops[nextDepth - 1];
    const returning = exp.spread ? exp.spread.deepest >= nextDepth :
      nextLayer.kind !== "shade" && nextLayer.monsterCleared;
    exp.depth = nextDepth;
    if (exp.spread) exp.spread.deepest = Math.max(exp.spread.deepest, nextDepth);
    moveActor(s, actor, nextLayer.room);
    if (returning) return `${who} follows the trail back to ${nameOf(nextLayer.room)}.`;
    return `${who} pushes into ${nameOf(nextLayer.room)} (Depth ${nextDepth}).${arriveAtStop(s, actor, nextLayer)}`;
  }

  if (a.phase === "blaze-gate") {
    const dest = pickGateDestination(s, exp.from);
    if (!dest) {
      moveActor(s, actor, exp.from);
      delete w.active[actor];
      return `${who} charts the ridge, though every far trail is already open, and returns to ${nameOf(exp.from)}.`;
    }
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
export function settleWildernessCombat(s, winner, loser, conflict = null, transfer = null) {
  const w = s.wilderness;
  if (!w) return null;

  // Case 1: Traveler (or their companion) defeated a wilderness monster!
  if (isWildernessMonster(loser)) {
    const monsterPlace = conflict?.location ?? s.actors?.[loser]?.place;
    const key = dropWoodlandKey(s, loser, monsterPlace, transfer);
    if (key) {
      dismissLayerMonster(s, loser);
      return { kind: "monster-defeated", dropped: key, revealed: [key],
        text: ` ${nameOf(loser)} drops ${theName(key)} in ${nameOf(monsterPlace)} and flees.` };
    }
    const candidates = [
      rescueAt(s, winner)?.owner ?? winner,
      winner,
      ...Object.keys(conflict?.resolve || {}).filter((id) => id !== winner && !isWildernessMonster(id)),
      ...Object.keys(w.active || {}).sort(),
    ];
    let leader = null;
    let layer = null;
    for (const id of candidates) {
      const lost = lostLayer(s, id);
      const candidateLayer = lost && lost.room === monsterPlace ? lost : currentExpeditionLayer(s, id);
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
    const revealed = revealClearingLoot(s, layer, leader, activeExpedition(s, leader)?.boost);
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
    const rescue = rescueAt(s, loser);
    if (rescue) {
      moveActor(s, loser, rescue.from);
      delete w.rescuing[loser];
      return { kind: "traveler-knockback", from: rescue.from,
        text: ` ${nameOf(winner)} knocks ${nameOf(loser)} back to the rope at ${nameOf(rescue.from)}.` };
    }
    const exp = activeExpedition(s, loser);
    const layer = currentExpeditionLayer(s, loser);
    if (!exp || !layer) return null;
    const dropped = dropCarriedItemToWilderness(s, loser, layer);
    if (dropped && sharedEnabled(s) && heldByHuman(s, loser)) exp.lost = dropped;
    moveActor(s, loser, exp.from);
    return {
      kind: "traveler-knockback",
      from: exp.from,
      dropped,
      text: dropped
        ? ` ${nameOf(winner)} knocks ${nameOf(loser)} back to ${nameOf(exp.from)}; ${theName(dropped)} is left in ${nameOf(layer.room)}.`
        : ` ${nameOf(winner)} knocks ${nameOf(loser)} back to ${nameOf(exp.from)}.`,
    };
  }

  return null;
}

const plainObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

const itemList = (s, list) =>
  Array.isArray(list) &&
  list.every((id) => typeof id === "string" && Object.hasOwn(s.items || {}, id));

function validStop(s, stop, i) {
  const kind = stop?.kind ?? "monster";
  return (
    plainObject(stop) &&
    (stop.toll === undefined || (kind === "monster" && Object.hasOwn(s.items || {}, stop.toll))) &&
    (stop.tollTag === undefined || (stop.toll !== undefined && typeof stop.tollTag === "string")) &&
    stop.depth === i + 1 &&
    Object.hasOwn(places, stop.room) &&
    (STOP_KINDS.includes(kind) || (kind === "sanctuary" && isWildSanctuary(stop.room)) || (kind === "shade" && aetherRoom(stop.room) && stop.monsterCleared &&
      (stop.shade === undefined || Object.hasOwn(s.actors || {}, stop.shade)))) &&
    (kind !== "monster" || WILDERNESS_MONSTER_IDS.has(stop.monster)) &&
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
    !itemList(s, w.listenerItems) ||
    !validFoundSanctuaries(w.foundSanctuaries)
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
      (exp.lost !== undefined && (typeof exp.lost !== "string" || !Object.hasOwn(s.items || {}, exp.lost))) ||
      (exp.rope !== undefined && (exp.rope !== true || exp.lost === undefined)) ||
      (exp.boost !== undefined && !(Number.isInteger(exp.boost) && exp.boost > 0)) ||
      !exp.stops.length ||
      exp.depth < 1 ||
      exp.depth > exp.stops.length ||
      !validWoodland(s, exp, doors().find((door) => door.from === exp.from), WILDERNESS_MONSTER_IDS) ||
      !exp.stops.every((stop, i) => validStop(s, stop, i) && (stop.kind === "shade") === (exp.from === FAR_BANK))
    )
      return false;
  }
  if (w.rescuing !== undefined && !plainObject(w.rescuing)) return false;
  for (const [actor, visit] of Object.entries(w.rescuing || {}))
    if (!humanAvatar(actor) || !Object.hasOwn(s.actors, actor) || !plainObject(visit) ||
        actor === visit.owner || !humanAvatar(visit.owner) ||
        !Object.hasOwn(s.actors, visit.owner) || !doors().some((door) => door.from === visit.from) ||
        !isWildernessRoom(visit.room)) return false;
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
