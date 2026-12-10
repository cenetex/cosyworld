// A carved lid shows its next requirement. Its reward enters discovery when the rules open it.
import { LAMP_LOCK, LOCKED_BOX, lockWords, sealedReason } from "./cards.mjs";
import { PACK_TEXT } from "./pack-opening.mjs";
import { questCaption, questVerb } from "./quest-card.mjs";
import { boxOffer, currentActor, curseOffer, legalActions, questsOf } from "./rules.mjs";

export { LOCKED_BOX };
// What opens a locked box (cards.mjs `lockWords`), or null for any other card.
export function lockedQuest(world, id, known = () => false) {
  const text = lockWords(world, id, known);
  return text === null ? null : { text, cards: [] };
}

// A known bearer can accompany the player through a way that is locked for a solo walk.
export function lampInvitation(world, actions, covered) {
  return actions.find(action => action.kind === "accompany" && !covered(action.target) &&
    sealedReason(world, action.cards[1]) === LAMP_LOCK);
}

export function inspectClosedCards(world, selected, coveredPick, covered, known) {
  for (const id of selected) {
    const quest = lockedQuest(world, id, known);
    if (quest) {
      if (quest.text === LAMP_LOCK) return { ...quest, id, status: "Locked" };
      const accept = legalActions(world).find(
        (action) => action.kind === "accept" && action.box === id,
      );
      const actor = currentActor(world);
      const curse = curseOffer(world, actor, id);
      if (curse) {
        return {
          ...quest,
          id,
          curse: curse.card,
          fate: curse.fate,
          accept,
          status: "Curse",
        };
      }
      const offer = boxOffer(world, id, actor);
      const goal = offer && { ...offer.want, actor };
      const tracked = questsOf(world, actor).some((q) => q.from === `quest:box:${id}`);
      return {
        ...quest, id, accept,
        acceptText: accept && goal && questCaption(goal, false, questVerb(world, goal), known),
        status: tracked ? "Quest accepted" : offer?.full ? "Quest slots full" : "Locked",
      };
    }
  }
  const reveal = selected.find(covered) ?? coveredPick;
  return { id: reveal, reveal, text: reveal ? PACK_TEXT.one : LOCKED_BOX, status: "Locked" };
}

export function lockCaption(world, id, known) {
  const text = lockWords(world, id, known, 1);
  return text === LOCKED_BOX ? "" : text;
}

// The locked carved lid has a recessed iron keyhole (assets/README.md).
export const LOCKED_BACK = "./assets/card-back-locked.webp";
export const TAROT_BACK = "./assets/arcana/tarot-back.png";
export const TAROT_LOCKED_BACK = "./assets/arcana/tarot-back-locked.png";

// Whether the card is still locked behind its quest for this player.
export const isLockedBox = (world, id) => sealedReason(world, id) !== null;

// Tracks cards drawn locked, then reports each when it is drawn open.
// `shown` lists the current cards; `locked` includes tucked cards.
// By default a box that leaves the view locked still turns when next seen.
// Tarot opts out so a completed spread slot cannot unlock again later.
export function createLockedBoxes({ retainAbsent = true } = {}) {
  const boxed = new Set();
  return {
    draw(shown, locked) {
      if (!retainAbsent)
        for (const id of boxed) if (!shown.includes(id)) boxed.delete(id);
      const shut = new Set(locked);
      for (const id of shut) boxed.add(id);
      return shown.filter((id) => !shut.has(id) && boxed.delete(id));
    },
    boxed: (id) => boxed.has(id),
    clear: () => boxed.clear(),
  };
}
