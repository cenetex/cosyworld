import { settleLamp } from "../lamp-state.mjs";
import { SAVE_SCHEMA } from "../legacy-saves.mjs";
import { enableMotives } from "../motives.mjs";
import { newMemories, rememberEvent } from "../memory.mjs";
import { settleHeldItems } from "../held-item.mjs";
import { installKnowledge } from "../knowledge.mjs";
import { travels, fillWants } from "../want.mjs";
import { installLife } from "../life.mjs";
import { packDefinition, packDefinitions } from "../pack-registry.mjs";
import { validSeed } from "../pack-specials.mjs";
import forest from "../forest.json" with { type: "json" };
import { settleGuards } from "../resident-guard.mjs";
import { seedCallLead } from "../quest-call.mjs";
import { installFates, settleFateCards } from "./fate-cards.mjs";
import { scatterWayfinder } from "./elysium-travel.mjs";
import { homesMoved } from "../migrations/moved-homes.mjs";
import { settleGuardShields } from "../guard-shields.mjs";
import { installPacks, installRouteKnowledge } from "./install.mjs";
import { raiseTravelerTrust } from "./company.mjs";
import {
  wantAPI,
  settleStationExits,
  addLog,
} from "../world.mjs";

export function createWorld({ opening = false, packScopes = {}, seed } = {}) {
  const world = {
    schema: SAVE_SCHEMA,
    ...structuredClone(forest.initialState),
    memories: newMemories(),
    placeMemory: {},
    placeDialogue: {},
    turn: 0,
    revision: 0,
    eventSeq: 1,
    conversations: [],
  };
  if (seed != null && !validSeed(seed)) throw new Error("Choose a run seed.");
  if (seed != null) world.run = { seed };
  if (opening) {
    const start = structuredClone(forest.opening);
    world.opening = start.discovery;
    for (const [id, fields] of Object.entries(start.actors))
      Object.assign(world.actors[id], fields);
    for (const [id, fields] of Object.entries(start.items))
      Object.assign(world.items[id], fields);
    world.log = start.log;
  }
  installPacks(world);
  raiseTravelerTrust(world);
  for (const [id, scope] of Object.entries(packScopes)) {
    if (
      !world.packs[id] ||
      !["opening", "full"].includes(scope) ||
      !packDefinition(id)?.release
    )
      throw new Error("Unknown content scope.");
    world.packs[id].scope = scope;
  }
  enableMotives(world);
  installLife(world, travels);
  installRouteKnowledge(world);
  installKnowledge(world);
  scatterWayfinder(world);
  world.voidTokensSpread = true;
  world.homesMoved = homesMoved();
  fillWants(world, wantAPI(world), true);
  rememberEvent(world, world.log[0]);
  seedCallLead(world, addLog);
  settleGuards(world);
  settleHeldItems(world);
  settleLamp(world);
  settleStationExits(world);
  installFates(world);
  settleFateCards(world);
  settleGuardShields(world);
  settleGuards(world);
  return world;
}

export function seedRun(s, seed) {
  if (s.run || !validSeed(seed)) return s;
  s.run = { seed };
  delete s.doors;
  installPacks(s);
  if (s.revision === 0) scatterWayfinder(s);
  return s;
}
