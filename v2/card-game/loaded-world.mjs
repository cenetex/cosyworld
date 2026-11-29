import { installJourneyProgress } from "./pack-journeys.mjs";
import { installConversations } from "./conversation.mjs";
import { settleGuards } from "./resident-guard.mjs";
import { settleHeldItems } from "./held-item.mjs";
import { settleLamp } from "./lamp-state.mjs";
import { restoreStationExits } from "./world/station.mjs";
import { laneFactText } from "./world/lanes.mjs";
import { packDefinitions } from "./pack-registry.mjs";
import { SAVE_SCHEMA, upgradeSave } from "./legacy-saves.mjs";

export function upgradeLoaded(s, installPacks) {
  upgradeSave(s, { installPacks, laneText: laneFactText });
  installJourneyProgress(s, packDefinitions);
  installConversations(s);
  settleGuards(s);
  settleHeldItems(s);
  settleLamp(s);
  restoreStationExits(s);
  return s;
}

export const checkpointed = (request) =>
  request.trusted === true &&
  request.op !== "upgrade" &&
  request.world.schema === SAVE_SCHEMA;
