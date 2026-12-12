import { humanAvatar, heldByHuman } from "../human-cast.mjs";
import stories from "../arc-stories.json" with { type: "json" };
import { usedUp } from "../item-use.mjs";
import { questFactId } from "../knowledge.mjs";
import { minorCard } from "../minor-arcana.mjs";
import { minorForWant } from "./minor-want.mjs";
import { resentment } from "../motives.mjs";
import {
  choiceText, entityActive, itemCopies, itemTypeMatches, packDefinition, packGiveChoice, packPeople, packThings,
} from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { reservedItem, restOf } from "../pack-items.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { revealed } from "../want-talk.mjs";
import { heldOf, newWant, releaseQuest, sameQuest, setWant, stagedNext, travels } from "../want.mjs";
import { nameOf, places, theName } from "./catalog.mjs";
import { expects } from "./social.mjs";
import { wantWords } from "./want-words.mjs";

const opportunities = Object.entries(stories ?? {}).filter(([, beat]) => beat.firstUse);

// A shared placement can serve everyone. Only a Give that actually selects
// one of the pack's alternatives can settle it on behalf of one resident.
function claim(world, action) {
  const { actor, item, target } = action;
  const resident = world.actors[target], want = resident?.want;
  if (!want || humanAvatar(target) || heldByHuman(world, target) || resident.fate ||
      resident.doom || residentAsleep(world, target) || packPeople[target]?.watchItem)
    return null;
  const lay = want.step?.verb === "lay" && !want.step.finish &&
    want.target === resident.place && want.step.items.length === 1 &&
    itemTypeMatches(want.step.items[0], item);
  const hold = want.kind === "item" && !want.step && !want.tag && itemTypeMatches(want.target, item);
  if ((!lay && !hold) || want.lit !== undefined || !revealed(world, target, want, actor)) return null;

  const gift = packGiveChoice(world, action);
  if (gift) {
    const choice = packDefinition(gift.packId).choices.find(c => c.id === gift.choiceId);
    const outcome = choice.effects.find(e => e.kind === "choose");
    return outcome && { action, lay, choice, pack: gift.packId, key: outcome.key, value: outcome.value };
  }

  // First use has to matter to these claimants. A unique object can
  // ordinarily pass from hand to hand and satisfy both requests.
  const thing = packThings[item];
  if (!hold || !thing || thing.home || thing.type || thing.locked || thing.office ||
      thing.sealed || itemCopies(item).length !== 1 || reservedItem(world, item) ||
      world.knowledge?.known?.[actor]?.[questFactId(target, want)]?.teller !== target ||
      !expects(world, action))
    return null;
  const opportunity = opportunities.find(([, beat]) => beat.item === item && beat.source === target);
  if (!opportunity) return null;
  const [, beat] = opportunity;
  const spent = opportunities.filter(([, other]) => other.item === item && other.exclusive === beat.exclusive);
  if (Object.values(world.actors).some(a => a.arcMemory?.some(e => spent.some(([id]) => e.id === id)))) return null;
  return { action, beat };
}

// Only attach the choice to legal plays. play() rebuilds this list on the
// authoritative revision, so a stale preview cannot expire a newer request.
export function markGiftChoices(world, actions) {
  const groups = new Map();
  for (const action of actions) {
    if (action.kind !== "give") continue;
    const offer = claim(world, action);
    if (!offer) continue;
    const key = JSON.stringify([action.item, offer.pack, offer.key]);
    const group = groups.get(key) ?? [];
    group.push(offer);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.length !== 2) continue;
    const [left, right] = group;
    if (left.key && left.value === right.value) continue;
    if (!left.key && (left.beat.other !== right.action.target || right.beat.other !== left.action.target)) continue;
    if (left.lay && right.lay) {
      const drop = actions.find(a => a.kind === "drop" && a.item === left.action.item && !a.ritual);
      if (drop) drop.minor = minorCard("Coins", "Three").id;
      if (drop) drop.shown = `Lay down ${theName(drop.item)} for ${nameOf(left.action.target)} and ${nameOf(right.action.target)}.`;
    }
    for (const { action, choice, beat } of group) {
      const other = action === left.action ? right.action.target : left.action.target;
      action.minor = minorCard("Swords", "Two").id;
      action.decision = { other, authored: Boolean(choice) };
      const result = choice ? choiceText(choice, action.actor)
        : `Give ${theName(action.item)} to ${nameOf(action.target)} for first use${beat.purpose ? " to " + beat.purpose : ""}.`;
      action.shown = `${result} ${nameOf(other)} will set aside this request.`;
    }
  }
}

function substitute(s, id, item, api, seed) {
  const source = packThings[item];
  if (!source?.tags?.length) return null;
  const near = new Set([s.actors[id].place, ...api.reachable(id)]);
  const available = Object.keys(s.items).filter(candidate => {
    const thing = packThings[candidate];
    if (thing?.packId !== source.packId || thing.type || thing.office || thing.locked ||
        thing.sealed || itemTypeMatches(candidate, item) ||
        !thing.tags?.some(tag => tag !== "staple" && source.tags.includes(tag))) return false;
    const holder = api.rootHolder(candidate);
    return holder !== id && entityActive(s, candidate) && !usedUp(s, candidate) &&
      !reservedItem(s, candidate) && api.obtainable(id, candidate) &&
      near.has(s.actors[holder]?.place ?? holder);
  }).sort();
  if (!available.length) return null;
  return newWant("item", available[seed % available.length], s.turn);
}

function response(s, id, previous, { actor, item, target }, api) {
  const stage = stagedNext(s, id, previous);
  if (stage) return { want: stage };
  const seed = runHash(s, `response:${id}:${target}:${item}:${previous.since}`);
  const talk = person => ({ ...newWant("person", person, s.turn), step: { verb: "talk" } });
  const source = restOf(item);
  const close = s.actors[id].trust[target] >= 2 && !resentment(s, id, target);
  const suits = [
    ["Cups", () => close && talk(target)],
    ["Coins", () => substitute(s, id, item, api, seed)],
    ["Batons", () => {
      if (!places[source] || source === s.actors[id].place || !entityActive(s, source) ||
          !(travels(id, s) || api.wanders(id)) || !api.reachable(id).includes(source)) return null;
      return newWant("place", source, s.turn);
    }],
    ["Swords", () => talk(actor)],
  ];
  const start = close ? 0 : seed % suits.length;
  for (let i = 0; i < suits.length; i++) {
    const [suit, draw] = suits[(start + i) % suits.length];
    const want = draw();
    if (want && entityActive(s, want.target)) return { suit, want };
  }
  return { want: null };
}

export function settleGiftChoice(s, action, settled, api, log) {
  const { actor, target, item, decision } = action;
  if (!decision || !settled.some(entry => entry.actorId === target)) return null;
  const id = decision.other, resident = s.actors[id], previous = resident.want;
  if (!previous || settled.some(entry => entry.actorId === id)) return null;
  const card = api.card(id, previous);
  for (const player of Object.values(s.actors)) {
    for (const held of heldOf(player))
      if (card && held.from === `quest:from:${id}` && sameQuest(held, card)) releaseQuest(player, held);
    if (player.offered?.from === id) delete player.offered;
  }
  const { suit, want } = response(s, id, previous, action, api);
  setWant(resident, want);
  const next = !revealed(s, id, want, actor) ? "" : suit === "Swords"
    ? ` and wants to ask ${nameOf(actor)} why ${nameOf(target)} went first`
    : ` and now wants to ${wantWords(want)}`;
  log(s, "World", `${nameOf(id)} sets aside the request for ${theName(item)}${next}.`, {
    kind: "narration", actorId: id, witnesses: [actor, target, id], consequence: true,
    ...(suit && { suit, minor: minorForWant(want, { responseSuit: suit })?.id }),
  });
  return id;
}
