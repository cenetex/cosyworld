import byDepth from "./depth-monsters.json" with { type: "json" };

export const DEPTH_MONSTERS = Object.freeze(byDepth);
export const WILDERNESS_MONSTER_IDS = new Set(Object.values(DEPTH_MONSTERS).flat());
