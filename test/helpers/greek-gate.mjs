import { settleGuards } from "../../v2/card-game/resident-guard.mjs";
import { gateGuardIds, gateHeld, gatePost } from "../../v2/card-game/gate-presence.mjs";

// An open gate for journeys whose subject is elsewhere.
export function openGreekGate(world) {
  world.items["greek-creon-writ"].holder = "greek-guard";
  for (const id of gateGuardIds())
    if (world.actors[id]?.place === "greek-gate")
      world.actors[id].place = "greek-courtyard";
  settleGuards(world);
  return world;
}

export function clearGreekGates(world) {
  for (const id of gateGuardIds()) {
    world.actors[id].place = "greek-courtyard";
    world.packs["greek-drama"].met[id] = 0;
  }
  settleGuards(world);
  return world;
}

export function standAside(world, kind, fields, actor = "vale") {
  const to = kind === "accompany" ? fields?.destination : kind === "move" ? fields?.target : null;
  const from = world?.actors?.[actor]?.place;
  if (!to || !from) return world;
  for (let id; (id = gateHeld(world, from, to, actor)); )
    world.actors[id].place = "greek-courtyard";
  return world;
}

export function gatesAside(world) {
  const view = structuredClone(world);
  for (const id of gateGuardIds())
    if (gatePost(view.actors[id]?.place)) view.actors[id].place = "greek-courtyard";
  return view;
}
