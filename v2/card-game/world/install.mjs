import forest from "../forest.json" with { type: "json" };
import { placeDoors } from "../homecoming.mjs";
import { humanHomeGates } from "../human-cast.mjs";
import { canBackfillPackResidents } from "../legacy-saves.mjs";
import { installLife } from "../life.mjs";
import { newMemories } from "../memory.mjs";
import { installItemCycle } from "../pack-items.mjs";
import {
  crossings,
  packActorIds,
  packDefinitions,
} from "../pack-registry.mjs";
import {
  newCrossingState,
  newPackRecord,
  newTemperament,
} from "../pack-rules.mjs";
import { installSpecials } from "../pack-specials.mjs";
import { installTransports } from "../pack-transport.mjs";
import {
  authoredRouteEdges,
  restoreStationRoutes,
} from "../roaming-routes.mjs";
import { installWants, travels } from "../want.mjs";
import { installArcana } from "./arcana.mjs";
import { addTrustLinks, startingTrust } from "./company.mjs";
import { scatterWildernessLoot } from "./wilderness.mjs";

const actorIds = [...Object.keys(forest.people), ...packActorIds];

// Mount missing packs while preserving the save's history.
export function installPacks(s) {
  const added = [],
    mounted = [];
  installTransports(s);
  s.crossings ??= {};
  s.packs ??= {};
  const fresh = newMemories();
  // A hub item added after this save was written joins it where it starts.
  for (const [id, item] of Object.entries(forest.initialState.items))
    if (!Object.hasOwn(s.items, id)) {
      s.items[id] = structuredClone(item);
      s.memories[id] ??= fresh[id];
    }
  for (const [id, person] of Object.entries(forest.people))
    if (person.place && !s.actors[id]) {
      s.actors[id] = {
        place: person.place,
        crossed: 0,
        lastTalk: -9,
        trust: startingTrust(id, actorIds),
      };
      addTrustLinks(s.actors, id);
      s.peaceUntil[id] = 0;
      s.memories[id] ??= fresh[id];
      if (s.motives) s.motives.grievances[id] ??= [];
    }
  // A crossing these rules no longer have, such as a home's old pond door,
  // leaves the save.
  for (const home of Object.keys(humanHomeGates))
    for (const id of [`pond-${home}`, `${home}-pond`])
      if (!crossings.some((c) => c.id === id)) delete s.crossings[id];
  const ways = new Set(authoredRouteEdges().map((e) => e.join(">")));
  for (const [id, known] of Object.entries(s.routeKnowledge || {})) {
    s.routeKnowledge[id] = known.filter(
      (e) => !e.some((p) => humanHomeGates[p]) || ways.has(e.join(">")),
    );
    restoreStationRoutes(s, id);
  }
  if (!s.doors) placeDoors(s);
  for (const pack of packDefinitions) {
    for (const c of pack.crossings) {
      s.crossings[c.id] ??= newCrossingState(c);
      if (c.unlockWhen) {
        delete s.crossings[c.id].phase;
        delete s.crossings[c.id].until;
      }
    }
    const previous = s.packs[pack.id];
    // A revised pack can add residents to an existing save.
    if (previous && !canBackfillPackResidents(pack, previous)) continue;
    if (!previous) {
      s.packs[pack.id] = newPackRecord(pack);
      mounted.push(pack);
    }
    for (const [id, a] of Object.entries(pack.avatars)) {
      if (previous && s.actors[id]) continue;
      if (s.actors[id]) throw new Error("A pack resident is already present.");
      s.actors[id] = {
        place: a.place,
        crossed: 0,
        lastTalk: -9,
        trust: startingTrust(id, actorIds),
        ...newTemperament(id), ...(a.exile && { exile: null }),
      };
      addTrustLinks(s.actors, id);
      s.peaceUntil[id] = 0;
      s.memories[id] = fresh[id];
      if (s.motives) s.motives.grievances[id] = [];
    }
    if (!previous)
      for (const [id, item] of Object.entries(pack.items || {})) {
        if (s.items[id]) throw new Error("A pack item is already present.");
        s.items[id] = { holder: item.holder, history: [] };
        s.memories[id] = fresh[id];
        added.push(id);
      }
    for (const id of Object.keys(pack.places)) s.memories[id] ??= fresh[id];
  }
  for (const pack of packDefinitions) installSpecials(s, pack);
  for (const pack of mounted)
    for (const [id, a] of Object.entries(pack.avatars))
      for (const [other, n] of Object.entries(a.bonds || {}))
        if (id !== other && Object.hasOwn(s.actors, other)) s.actors[id].trust[other] = n;
  installArcana(s);
  installItemCycle(s, added);
  scatterWildernessLoot(s);
  installLife(s, travels);
  installRouteKnowledge(s);
  installWants(s);
}

// Travellers who learn the roads start from their home region's routes.
export function installRouteKnowledge(s) {
  s.routeKnowledge ??= {};
}
