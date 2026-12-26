// A post is a desire too, and it can lose. Seeing the wanted thing in
// someone's hand draws a resident, posted or not: it accepts their Invite,
// follows when they leave, and does not walk home. That ends when the desire
// is met, the thing is out of sight, or DRAWN_TURNS have passed. Then the
// post wins until the thing has been out of sight.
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

// The person here with the wanted thing in hand. Someone who wants to keep it
// is a rival, not company.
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
// Whether a role still keeps this resident here when `by` asks it along.
export const staysFor = (s, id, by) => staysByRole(s, id) && drawnTo(s, id) !== by;

// Who walks after `actor` as they leave for `to`. Boarding a ship needs an
// Invite, and no one follows to where there is no way home.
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

// `drawnAt` is the turn the thing came into sight. Once it is gone, a posted
// resident does not linger where it was led.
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
