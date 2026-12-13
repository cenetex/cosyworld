const serpent = "wilderness-brook-serpent";
const stalker = "wilderness-frost-stalker";
export const DEPTH_MONSTERS = Object.freeze({
  1: ["wilderness-briar-boar", serpent],
  2: ["wilderness-scree-harpy", serpent, stalker],
  3: ["wilderness-moss-guardian", stalker],
});
export const WILDERNESS_MONSTER_IDS = new Set(Object.values(DEPTH_MONSTERS).flat());
