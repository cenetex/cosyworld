import { applyPackChoice, itemCopies, packBurialChoice, packOn, packPeople, packThings } from "../pack-registry.mjs";
import { usedUp, useUpForGood } from "../item-use.mjs";
import { consume } from "../pack-items.mjs";
import { restForGood } from "./for-good.mjs";
import { itemPlace, rootHolder } from "./items.mjs";
import { bindSoul } from "./astrology.mjs";
import { layCurse } from "./fate-cards.mjs";
import { king, officePlace, officesOf } from "./office.mjs";
import { burialPlace } from "./prophecy.mjs";

const RITE = {
  spent: [["greek-oil-flask"], ["greek-shelter-blanket"]],
  kept: [["greek-shovel"]],
};
const FALLBACK_KEPT = [["oil"], ["cloth"]];

const RITE_ITEMS = new Set([...RITE.spent, ...RITE.kept].flat().flatMap(itemCopies));

const presentAt = (s, place, kinds) =>
  kinds
    .flatMap(itemCopies)
    .find((id) => s.items[id] && !usedUp(s, id) && itemPlace(s, id) === place) ?? null;

const hasGreekRite = (s) =>
  [...RITE_ITEMS].some(
    (id) =>
      Boolean(s.items?.[id]) &&
      (!packThings[id] || (Boolean(s.packs?.[packThings[id].packId]) && packOn(s, packThings[id].packId))),
  );

export function riteAt(s, place) {
  if (!hasGreekRite(s)) {
    const needed = FALLBACK_KEPT.filter((kinds) => kinds.some((id) => Boolean(s.items?.[id])));
    const kept = needed.map((kinds) => presentAt(s, place, kinds));
    return kept.every(Boolean) ? { spent: [], kept } : null;
  }
  const spent = RITE.spent.map((kinds) => presentAt(s, place, kinds));
  const kept = RITE.kept.map((kinds) => presentAt(s, place, kinds));
  return [...spent, ...kept].every(Boolean) ? { spent, kept } : null;
}

export const shadesAt = (s, place) =>
  Object.keys(s.actors)
    .filter((id) => s.actors[id].fate?.state === "shade" && burialPlace(s, id) === place)
    .sort();

export const buryOffers = (s, actor, offer, nameOf) => {
  const here = s.actors[actor].place;
  return shadesAt(s, here).flatMap((shade) => {
    if (shade === actor) return [];
    const named = packPeople[shade]?.burialPlace;
    const choice = named && packBurialChoice(s, actor, shade);
    if (named ? !choice : !riteAt(s, here)) return [];
    const action = offer("bury", actor, null, shade, `${nameOf(actor)} buries ${nameOf(shade)}.`, named ? [shade] : []);
    return [choice ? { ...action, ...choice } : action];
  });
};

export function hearShades(s, ...ids) {
  for (const id of ids) if (s.actors[id]?.fate?.state === "shade") s.actors[id].fate.heard = true;
}

export function buryShade(s, action) {
  if (action.choiceId) return applyPackChoice(s, action, { mode: "bury", turn: s.turn - 1 });
  const id = action.target;
  const home = burialPlace(s, id);
  const rite = home && riteAt(s, home);
  if (!rite || s.actors[id].fate?.state !== "shade") return false;
  for (const item of rite.spent)
    if (packThings[item]?.home || packThings[item]?.locked) consume(s, item);
    else useUpForGood(s, item, restForGood(item));
  for (const item of Object.values(s.items || {}))
    if (item.holder === id) item.holder = home;
  if (s.actors[id].heldItem !== undefined) s.actors[id].heldItem = null;
  bindSoul(s, id);
  Object.assign(s.actors[id].fate, { state: "grave", place: home, buriedAt: s.turn });
  s.actors[id].place = home;
  return true;
}

export function burialWithheld(s) {
  const holders = new Set();
  for (const item of RITE_ITEMS)
    if (s.items[item]) holders.add(rootHolder(s, item));
  for (const id of Object.keys(s.actors)) {
    if (!holders.has(id) || !king(s, id)) continue;
    const places = new Set(officesOf(s, id).map(officePlace));
    const shade = Object.keys(s.actors)
      .sort()
      .find(
        (other) =>
          other !== id &&
          s.actors[other].fate?.state === "shade" &&
          (places.has(burialPlace(s, other)) || places.has(s.actors[other].place)),
      );
    if (shade) layCurse(s, id, shade);
  }
}
