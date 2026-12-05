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
