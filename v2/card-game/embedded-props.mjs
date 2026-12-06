import { bowEmbeddedProp, bowPortraitAssets } from "./bow-art.mjs";
import { spearGuards } from "./cast-combat-art.mjs";
import { shieldEmbeddedProp } from "./guard-shields.mjs";

const bows = new Set(bowPortraitAssets);
const spears = new Set(spearGuards.flatMap((guard) => [
  guard.reference,
  ...guard.poses.map((pose) => `assets/combat/${guard.stem}-${pose}.webp`),
]));

export function embeddedProp(world, actorId, itemId, source) {
  const file = source?.replace(/^\.\//u, "");
  return (bows.has(file) && bowEmbeddedProp(world, actorId, itemId)) ||
    (itemId === "greek-guards-spear" && spears.has(file)) ||
    shieldEmbeddedProp(file, itemId);
}
