import { installConversations } from "./conversation.mjs";
import { settleGuards } from "./resident-guard.mjs";
import { settleHeldItems } from "./held-item.mjs";
import { settleLamp } from "./lamp-state.mjs";
import { restoreStationExits } from "./world/station.mjs";
import { laneFactText } from "./world/lanes.mjs";
import { restoreRelayedTopics } from "./world/talk-knowledge.mjs";
import { SAVE_SCHEMA, upgradeSave } from "./legacy-saves.mjs";
import { packDefinitions } from "./pack-registry.mjs";
import { installFates } from "./world/fate-cards.mjs";
import { restoreOffstageSchedule } from "./world/offstage.mjs";
import { validPlaceMet } from "./world/offers.mjs";
import { validPlaceCard } from "./quest-deck.mjs";
import { installLife } from "./life.mjs";
import { ELYSIUM_MODEL_IDS, elysiumTokenReturned } from "./elysium-models.mjs";
import { migrateEcosystem } from "./world/ecosystem.mjs";

export function upgradeLoaded(s, installPacks) {
  upgradeSave(s, { installPacks, laneText: laneFactText });
  migrateEcosystem(s);
  delete s.journeyProgress;
  restoreOffstageSchedule(s);
  installConversations(s);
  restoreRelayedTopics(s);
  settleGuards(s);
  settleHeldItems(s);
  settleLamp(s);
  restoreStationExits(s);
  settlePlaceRecords(s);
  installFates(s);
  installLife(s, (id) => ELYSIUM_MODEL_IDS.includes(id) && elysiumTokenReturned(s, id));
  return s;
}
function keep(s, key, valid) {
  const records = s[key];
  if (!records || typeof records !== "object" || Array.isArray(records)) return;
  for (const place of Object.keys(records))
    if (!valid(place, records[place])) delete records[place];
  if (!Object.keys(records).length) delete s[key];
}
function settlePlaceRecords(s) {
  keep(s, "placeMet", (place, items) => {
    if (!Array.isArray(items)) return false;
    const kept = [...new Set(items)].filter((id) =>
      validPlaceMet({ placeMet: { [place]: [id] } }),
    );
    items.splice(0, items.length, ...kept);
    return kept.length > 0;
  });
  keep(s, "placeCard", (place, item) =>
    validPlaceCard({ ...s, placeCard: { [place]: item } }),
  );
}

export const checkpointed = (request) =>
  request.trusted === true &&
  request.op !== "upgrade" &&
  request.world.schema === SAVE_SCHEMA;

export function checkpointCurrent(s) {
  if (
    !s?.packs ||
    typeof s.packs !== "object" ||
    !s.life ||
    typeof s.life !== "object" ||
    !s.placeDialogue ||
    typeof s.placeDialogue !== "object" ||
    Array.isArray(s.placeDialogue) ||
    s.journeyProgress !== undefined ||
    !Array.isArray(s.conversations)
  )
    return false;
  for (const pack of packDefinitions)
    if (s.packs[pack.id]?.revision !== pack.revision) return false;
  return true;
}
