import sea from "../sea-story.json" with { type: "json" };
import { humanAvatarIds, humanPresent } from "../human-cast.mjs";
import rite from "../polynices.json" with { type: "json" };
import { becameOf, entityActive } from "../pack-registry.mjs";

const { guard, sister, seer, antigone, well, elder } = sea ?? {};
const household = s => becameOf(s, sister);
const buried = s => s.packs?.[rite.pack]?.flags?.[rite.buried] === true;
const both = s => Boolean(s.thebanWitnesses?.family && s.thebanWitnesses.watch);
const closed = s => buried(s) && s.thebanWitnesses?.sealed === true && !both(s);
export const thebanAllowed = (s, number) => number !== 20 || !closed(s);

export function validThebanWitnesses(s) {
  const w = s.thebanWitnesses;
  if (w === undefined) return true;
  return Boolean(w && typeof w === "object" && !Array.isArray(w) &&
    Object.keys(w).length && Object.keys(w).every(key => ["family", "watch", "sealed"].includes(key)) &&
    (w.family === undefined || [sister, seer].includes(w.family)) &&
    (w.watch === undefined || w.watch === true) &&
    (w.sealed === undefined || (w.sealed === true && buried(s))));
}

const interaction = (e, target) => e.targetId === target && e.witnesses?.includes(target);

export function settleThebes(before, s, traveler, fresh) {
  if (!s.packs?.[rite.pack] || s.thebanWitnesses?.sealed) return;
  const family = household(before);
  if (humanPresent(s, traveler)) for (const event of fresh) {
    if (event.kind !== "action" || event.actorId !== traveler || event.generated ||
        event.accepted === false || event.handover || event.reason) continue;
    const talk = event.verb === "talk";
    const gift = event.verb === "give" && event.accepted && before.items[event.itemId]?.holder === traveler;
    if (!s.thebanWitnesses?.family && interaction(event, family) &&
        (talk || (gift && event.itemId === sea.token)))
      (s.thebanWitnesses ??= {}).family = family;
    if (event.locationId === sea.gate && interaction(event, guard) &&
        (talk || (gift && event.itemId === sea.writ)))
      (s.thebanWitnesses ??= {}).watch = true;
  }
  if (!buried(s) || buried(before)) return;
  (s.thebanWitnesses ??= {}).sealed = true;
  if (!closed(s)) return;
  for (const id of humanAvatarIds) {
    const record = s.actors[id]?.arcana;
    if (!record?.invitations?.includes("arcanum-20") || record.cards?.["arcanum-20"] ||
        record.spread?.some(slot => slot.card === "arcanum-20" && slot.done)) continue;
    record.invitations = record.invitations.filter(card => card !== "arcanum-20");
    if (!record.invitations.length) delete record.invitations;
    if (!record.spread) continue;
    record.spread = record.spread.filter(slot => slot.card !== "arcanum-20" || slot.story === undefined);
    if (!record.spread.length) delete record.spread;
  }
}

export function thebanFocus(s, number) {
  const family = household(s);
  const met = id => s.packs?.[rite.pack]?.met?.[id] !== undefined;
  if (number === 20) {
    if (closed(s)) return [];
    if (buried(s) && both(s)) return [well];
    const known = [s.thebanWitnesses?.family && family, s.thebanWitnesses?.watch && guard].filter(Boolean);
    return known.length ? known : [elder];
  }
  if (number === 5 && buried(s)) return [s.actors[seer]?.fate || !entityActive(s, seer) ? sea.sanctuary : seer];
  if (met(antigone) && (number === 5 || s.thebanWitnesses?.family || buried(s))) return [antigone];
  return [family];
}

export function thebanStep(s, number, event) {
  const talk = event.verb === "talk", wait = event.verb === "wait";
  if (number === 8) {
    if (!s.thebanWitnesses?.family && !buried(s)) return 0;
    if (!interaction(event, antigone)) return 1;
    if (talk && (buried(s) || event.locationId === rite.grave)) return 10;
    if (event.verb === "accompany" && event.accepted && event.destinationId === rite.grave &&
        s.actors[antigone].place === rite.grave && s.actors[event.actorId].place === rite.grave) return 10;
    const rites = s.packs[rite.pack].receipts;
    return event.verb === "give" && event.accepted && event.locationId === rite.grave &&
      [...sea.rites, rite.burialChoice]
        .some(id => rites[id] === event.turn) ? 10 : 1;
  }
  if (number === 20) {
    if (!both(s)) return s.thebanWitnesses ? 1 : 0;
    const hearing = talk && (interaction(event, elder) || (event.locationId === sea.gate && interaction(event, guard)));
    return buried(s) && (hearing || (wait && event.locationId === well)) ? 10 : 2;
  }
  if (!buried(s)) return 0;
  const absent = s.actors[seer]?.fate || !entityActive(s, seer);
  return (talk && interaction(event, seer)) || (absent && wait && event.locationId === sea.sanctuary) ? 10 : 1;
}
