// The Obols for the dead. A buried player waits at the Underworld Landing
// until someone living leaves the Obols at their grave for a whole night.
// At dawn the Obols pass to the shade, who can give them to Charon to cross
// the river; the crossing scatters them back into the world (wilderness.mjs).
// Nothing here, or anywhere, brings the dead back.
import { isNight } from "../level-tiers.mjs";
import { humanAvatarIds } from "../human-cast.mjs";
import { entityActive } from "../pack-registry.mjs";
import { FARE, LANDING } from "./aether.mjs";
import { nameOf } from "./catalog.mjs";
import { itemPlace } from "./items.mjs";

const buried = (s, id) => s.actors?.[id]?.fate?.state === "grave";

// Whose grave holds the Obols now, among buried players still at the Landing.
export function obolGrave(s) {
  if (!FARE || !s.items?.[FARE] || !entityActive(s, FARE)) return null;
  const place = itemPlace(s, FARE);
  return humanAvatarIds.find((id) =>
    buried(s, id) && s.actors[id].fate.place === place &&
    s.actors[id].place === LANDING) ?? null;
}

// At dawn, Obols that lay at a buried player's grave all night go to the shade.
export function settleGraveObols(s, addLog, previousTurn = null) {
  if (!previousTurn || !isNight(previousTurn) || isNight(s)) return;
  const id = obolGrave(s);
  if (!id || obolGrave(previousTurn) !== id) return;
  const grave = s.actors[id].fate.place;
  s.items[FARE].holder = id;
  const text = `At dawn, the Obols left at ${nameOf(id)}'s grave pass to ${nameOf(id)}'s shade.`;
  s.items[FARE].history = [...(s.items[FARE].history ?? []), `Turn ${s.turn}: ${text}`].slice(-12);
  addLog(s, "World", text, { kind: "narration", itemId: FARE, locationId: grave });
}
