import { encodeSave } from "../../v2/card-game/world.mjs";
import { dispatchShared } from "../../v2/card-game/shared-world.mjs";
import { openDoorStart, openDoorWalk } from "./open-door.mjs";
import { gateGuardIds } from "../../v2/card-game/gate-presence.mjs";
import { settleGuards } from "../../v2/card-game/resident-guard.mjs";

export const agoraVisitors = ["vale", "mara", "ash", "nell", "tavi"];

// Imported local fixture: the traveler reached Eleusis through legal roads.
// Four other shared avatars are ready to claim their places in the Agora.
export function crowdedAgoraWorld() {
  const start = openDoorStart();
  // Isolate crowd capacity from physical gate occupancy. Mark the guards
  // met so importing and reloading this fixture keeps them away.
  for (const id of gateGuardIds()) {
    start.actors[id].place = "greek-courtyard";
    start.actors[id].want = null;
    start.packs["greek-drama"].met[id] = 0;
  }
  settleGuards(start);
  start.actors["greek-adrastus"].trust.vale = 1;
  const solo = openDoorWalk(start, "harbor", "athens", "eleusis");
  const world = dispatchShared({ op: "create", save: encodeSave(solo) }).world;
  for (const id of agoraVisitors.slice(1))
    world.actors[id].place = "greek-athens";
  return world;
}

export function agoraView(world, present = agoraVisitors, actor = "vale") {
  return dispatchShared({
    op: "view",
    world,
    actor,
    claimed: agoraVisitors,
    present,
  });
}
