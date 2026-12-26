import { controlledByHuman } from "../human-cast.mjs";
import { heldItem } from "../held-item.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { entityActive } from "../pack-registry.mjs";
import { transportPlace } from "../pack-transport.mjs";
import { DRAWN_TURNS, escortBlocksMove, homeOf } from "../resident-home.mjs";
import { staysByRole } from "../resident-guard.mjs";
import { resentment } from "../motives.mjs";
import { matchesWantedItem, wantOf, wantedItems } from "../want.mjs";
import { isWithdrawn } from "./mythic-wrath.mjs";
import { hostile } from "./factions.mjs";
import { exits } from "./geography.mjs";
import { routeBetween } from "./routing.mjs";
import { standoffFor } from "./standoffs.mjs";

function bearerOf(s, id) {
  const want = wantOf(s, id), a = s.actors[id];
  if (want?.kind !== "item" || want.step?.verb === "give" || want.walk !== undefined ||
      controlledByHuman(s, id) || !entityActive(s, id) || a.fate || a.doom || a.homeward ||
      s.peaceUntil[id] > s.turn || residentAsleep(s, id) || standoffFor(s, id) || isWithdrawn(s, id)) return null;
  for (const item of wantedItems(want)) {
    const holder = s.items[item]?.holder;
    if (holder === id || s.actors[holder]?.place !== a.place || !entityActive(s, item) ||
        heldItem(s, holder) !== item) continue;
    if (want.lit !== undefined && (Boolean(s.items[item].lit) !== want.lit ||
        Object.values(s.items).some((i) => i.holder === item))) continue;
    if (matchesWantedItem(wantOf(s, holder), item) && !controlledByHuman(s, holder)) continue;
    if (hostile(s, id, holder) || resentment(s, id, holder) || resentment(s, holder, id)) continue;
    return holder;
  }
  return null;
}
export function drawnTo(s, id) {
  const since = s.actors[id]?.drawnAt;
  return since !== undefined && s.turn - since >= DRAWN_TURNS ? null : bearerOf(s, id);
}
export const staysFor = (s, id, by) => staysByRole(s, id) && drawnTo(s, id) !== by;

export function followersOf(s, actor, to) {
  if (transportPlace(to)) return [];
  const here = s.actors[actor].place;
  return Object.keys(s.actors).filter((id) => {
    if (id === actor || s.actors[id].place !== here || drawnTo(s, id) !== actor) return false;
    const home = homeOf(id, s);
    return !escortBlocksMove(s, id, to) && exits(s, here, id).includes(to) &&
      (!home || to === home || Boolean(routeBetween(s, to, home, id)));
  }).sort();
}

export function settleDrawn(s) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (bearerOf(s, id)) a.drawnAt ??= s.turn;
    else if (a.drawnAt !== undefined) {
      delete a.drawnAt;
      if (staysByRole(s, id)) delete a.dwellUntil;
    }
  }
}
export const validDrawn = (s) => Object.values(s.actors).every((a) =>
  a.drawnAt === undefined || (Number.isSafeInteger(a.drawnAt) && a.drawnAt >= 0 && a.drawnAt <= s.turn));
