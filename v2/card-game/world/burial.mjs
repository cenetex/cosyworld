import { itemCopies, packThings } from "../pack-registry.mjs";
import { usedUp, useUpForGood } from "../item-use.mjs";
import { consume } from "../pack-items.mjs";
import { restForGood } from "./for-good.mjs";
import { itemPlace } from "./items.mjs";

const RITE = {
  spent: [["greek-oil-flask"], ["cloth", "greek-shelter-blanket"]],
  kept: [["greek-shovel"]],
};

const presentAt = (s, place, kinds) =>
  kinds
    .flatMap(itemCopies)
    .find((id) => s.items[id] && !usedUp(s, id) && itemPlace(s, id) === place) ?? null;

export function riteAt(s, place) {
  const spent = RITE.spent.map((kinds) => presentAt(s, place, kinds));
  const kept = RITE.kept.map((kinds) => presentAt(s, place, kinds));
  return [...spent, ...kept].every(Boolean) ? { spent, kept } : null;
}

export const shadesAt = (s, place) =>
  Object.keys(s.actors)
    .filter((id) => s.actors[id].fate?.state === "shade" && s.actors[id].place === place)
    .sort();

export const buryOffers = (s, actor, offer, nameOf) => {
  const here = s.actors[actor].place;
  if (!riteAt(s, here)) return [];
  return shadesAt(s, here)
    .filter((shade) => shade !== actor)
    .map((shade) => offer("bury", actor, null, shade, `${nameOf(actor)} buries ${nameOf(shade)}.`, []));
};

export function buryShade(s, id) {
  const rite = riteAt(s, s.actors[id].place);
  if (!rite || s.actors[id].fate?.state !== "shade") return false;
  for (const item of rite.spent)
    if (packThings[item]?.home) consume(s, item);
    else useUpForGood(s, item, restForGood(item));
  Object.assign(s.actors[id].fate, { state: "grave", buriedAt: s.turn });
  return true;
}
