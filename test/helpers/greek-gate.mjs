import { settleGuards } from "../../v2/card-game/resident-guard.mjs";
import { gateGuardIds } from "../../v2/card-game/gate-presence.mjs";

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
