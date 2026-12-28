// A discoverable secret waits in the location's ordinary item stack. This
// is presentation custody only: a boxed resident is not an inventory item,
// and a boxed destination is not a traversable exit. Only already-authored
// locks count; absence, disabled packs and personal avatar discovery do not.
import { isLockedBox } from "./locked-box.mjs";
import { cardType, gateBoxLabel } from "./cards.mjs";
import { playerGraveArt } from "./player-fate-art.mjs";
import { lockedStackProjection } from "./presentation.mjs";
import { currentActor, cursedHere, fateCardOf, rootHolder, things } from "./rules.mjs";

export function tableHolder(world, id) {
  if (gateBoxLabel(world, id) || cursedHere(world, currentActor(world)).has(id)) return null;
  if (isLockedBox(world, id)) return world.actors[currentActor(world)].place;
  return things[id] ? rootHolder(world, id) : fateCardOf(world, id)?.holder ?? null;
}

// All mysteries have the same silhouette until the committed rules reveal
// their contents. On opening, their original type and holder take over.
export function tableType(world, id) {
  if (isLockedBox(world, id)) return "item";
  return playerGraveArt(world, id) ? "grave" : cardType(id);
}

export function roomItemLead(world, cards, quests, actions, closed, kept) {
  const here = world.actors[currentActor(world)].place;
  const floor = cards.filter((id) => world.items[id]?.holder === here && !closed(id));
  if (!floor.length) return null;
  if (floor.includes(kept)) return kept;
  for (const quest of quests) {
    if (!quest || quest.completed || quest.face === "down") continue;
    const lead = [quest.target, quest.goal?.target, ...(quest.step?.items || [])]
      .find((id) => floor.includes(id));
    if (lead) return lead;
  }
  const known = new Set(cards.filter((id) => !closed(id)));
  const usable = new Set(actions.filter((action) => action.kind !== "take" &&
    action.cards.every((id) => known.has(id))).flatMap((action) => action.cards));
  const takeable = new Set(actions.filter((action) => action.kind === "take").map((action) => action.item));
  return floor.find((id) => usable.has(id)) ?? floor.find((id) => takeable.has(id)) ?? floor[0];
}

export function lockedStack(cards, id, open, holderExpanded) {
  const index = cards.indexOf(id);
  if (index < 0) return null;
  const state = lockedStackProjection(cards.length, index, open, holderExpanded);
  if (state) return state;
  open = open && cards.length > 1;
  const top = index === 0;
  return {
    kind: "locks",
    open,
    top,
    under: top && !open ? cards.length - 1 : 0,
    shown: open || (top && (cards.length > 1 || holderExpanded)),
  };
}

export function syncStackFrame(frame, part) {
  frame.hidden = !part.shown;
  if (part.kind !== "quest") frame.dataset.stack = part.kind;
  const button = frame.querySelector(".card");
  if (part.expandable || (part.kind !== "quest" && part.top && (part.open || part.under))) {
    frame.dataset.expanded = String(part.open);
    button.setAttribute("aria-expanded", String(part.open));
  } else {
    delete frame.dataset.expanded;
    button.removeAttribute("aria-expanded");
  }
  if (part.kind === "locks") {
    const clue = button.querySelector(".name")?.textContent;
    button.setAttribute(
      "aria-label",
      part.under ? `${part.under + 1} locked boxes. Select to fan out.` :
        clue ? `Locked box. ${clue}` : "Locked box",
    );
  }
}
