import { humanAvatarIds } from "../human-cast.mjs";
import { knowsFact, placeFactId, questFactId } from "../knowledge.mjs";
import { ownerWant } from "../quest-call.mjs";
import { recallQuest } from "../quest-recall.mjs";
import { PLACE_FROM, heldOf, releaseQuest } from "../want.mjs";

const RESIDENT_FROM = "quest:from:";
const BOX_FROM = "quest:box:";
const accepted = (want) => [RESIDENT_FROM, PLACE_FROM, BOX_FROM].some((from) => want.from?.startsWith(from));
function factOf(s, want) {
  if (want.from.startsWith(PLACE_FROM)) {
    const place = want.from.slice(PLACE_FROM.length), card = s.placeCard?.[place];
    return card ? placeFactId(place, card) : null;
  }
  if (!want.from.startsWith(RESIDENT_FROM)) return null;
  const owner = want.from.slice(RESIDENT_FROM.length), live = s.actors[owner] && ownerWant(s, owner);
  return live ? questFactId(owner, live) : null;
}
export function rememberHeldQuests(s) {
  for (const id of humanAvatarIds) {
    const a = s.actors?.[id], held = heldOf(a).filter(accepted);
    for (const want of [...held].reverse()) {
      const fact = factOf(s, want);
      if (fact && knowsFact(s, id, fact)) recallQuest(s, id, fact);
    }
    for (const want of held) releaseQuest(a, want);
  }
}
