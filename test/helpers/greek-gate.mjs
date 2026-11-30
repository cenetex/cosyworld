import { settleGuards } from "../../v2/card-game/resident-guard.mjs";

// An open gate for journeys whose subject is elsewhere: the guard holds
// Creon's Writ, as he does once the errands before the funeral are done.
export function openGreekGate(world) {
  world.items["greek-creon-writ"].holder = "greek-guard";
  settleGuards(world);
  return world;
}
