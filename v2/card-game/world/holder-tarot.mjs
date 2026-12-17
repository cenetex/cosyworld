import data from "../arcana.json" with { type: "json" };
import { humanPresent } from "../human-cast.mjs";
import { becameOf, isFood, dormant, packPeople } from "../pack-registry.mjs";
import { cappedRank, levelTier, maddened, trackLevel } from "../level-tiers.mjs";
import { MAX_HELD, slotsUsed } from "../want.mjs";
import { actorEffectiveLevel, grantTieredLevels } from "./ecosystem.mjs";
import { choosing, tarotCardLevel } from "./arcana-record.mjs";
import { invitationAllowed, settleTarotStories, stageCount, tarotEnding, tarotStories, tarotStep } from "./tarot-stories.mjs";

function holderOf(s, number) {
  const original = becameOf(s, tarotStories[number].owner);
  const lost = s.actors[original]?.fate ? original : dormant(s, original) && tarotStories.find(({ owner }) =>
    s.actors[owner]?.fate && packPeople[owner]?.poses?.some(pose => pose.becomes === original))?.owner;
  if (!lost) return original;
  const living = tarotStories.map(story => becameOf(s, story.owner))
    .filter(id => s.actors[id] && !s.actors[id].fate && !dormant(s, id));
  return living.find(id => s.actors[lost].talked?.includes(id)) ??
    living.find(id => s.actors[lost].trust?.[id] > 0) ?? living[0] ?? original;
}

const cardsFor = (s, owner) => !tarotStories.length ? [] : data.cards.filter(({ number }) => holderOf(s, number) === owner);

const recordFor = (s, traveler) => (s.actors[traveler].arcana ??= { proved: [], did: [] });

function remember(record, key, id) {
  if (!record[key]?.includes(id)) record[key] = [...(record[key] ?? []), id].sort();
}

export function rememberHelp(s, traveler, owner) {
  if (!humanPresent(s, traveler)) return;
  for (const { number, id } of cardsFor(s, owner))
    if (number > 0) remember(recordFor(s, traveler), "favors", id);
}

export function shareWithHolder(s, action, met) {
  if (!action?.accepted || action.pressured || !humanPresent(s, action.actor)) return;
  const gift = action.kind === "give" && isFood(action.item);
  if (!gift && action.kind !== "eat") return;
  for (const owner of action.target ? [action.target] : action.sharedWith ?? []) {
    const holder = s.actors[owner];
    if (!holder || holder.fate) continue;
    const cards = cardsFor(s, owner);
    if (!cards.length) continue;
    const favors = s.actors[action.actor].arcana?.favors;
    const first = cards.some(c => c.number > 0 && !favors?.includes(c.id));
    rememberHelp(s, action.actor, owner);
    const level = Math.max(actorEffectiveLevel(s, owner), trackLevel(cappedRank(holder.xp)));
    if (action.target && first && !met.some(m => m.actorId === owner))
      grantTieredLevels(s, owner, levelTier(level).rank);
  }
}

export function tarotOffer(s, traveler, owner) {
  const a = s.actors[traveler], r = a?.arcana;
  if (!a || !humanPresent(s, traveler) || maddened(a) || choosing(a) || slotsUsed(a) >= MAX_HELD ||
    !r?.invitations || !s.actors[owner]) return null;
  return data.cards.find(({ id, number }) => r.invitations.includes(id) &&
    holderOf(s, number) === owner && invitationAllowed(s, traveler, number, owner) && !tarotCardLevel(s, traveler, id) &&
    !r.spread?.some(slot => slot.card === id))?.id ?? null;
}

export function acceptHolderTarot(s, traveler, owner) {
  const card = tarotOffer(s, traveler, owner);
  if (!card) return false;
  const record = recordFor(s, traveler);
  (record.spread ??= []).push({ card, face: "up", story: 0 });
  return true;
}

export function settleHolderTarot(before, s, traveler, fresh, say, nameOf) {
  settleTarotStories(before, s, traveler, fresh);
  const record = s.actors[traveler].arcana;
  for (const event of fresh) {
    if (event.kind !== "action" || event.generated || event.verb !== "talk" ||
      event.actorId !== traveler || !s.actors[event.targetId] || !humanPresent(s, traveler)) continue;
    const owner = event.targetId;
    for (const { number, id } of cardsFor(s, owner)) {
      if (tarotCardLevel(s, traveler, id) || record?.invitations?.includes(id)) continue;
      const original = becameOf(s, tarotStories[number].owner);
      if (owner !== original) say?.(`${nameOf(owner)} remembers what ${nameOf(original)} wanted.`, {
        kind: "narration", actorId: owner, locationId: event.locationId,
        cast: [traveler, owner], witnesses: [traveler, owner], consequence: true,
      });
      if (!invitationAllowed(s, traveler, number, owner)) continue;
      if (tarotStories[number].arc) remember(recordFor(s, traveler), "favors", id);
      else if (number && !record?.favors?.includes(id)) continue;
      remember(recordFor(s, traveler), "invitations", id);
    }
  }
  for (const slot of record?.spread ?? []) {
    if (slot.story === undefined || slot.done) continue;
    const number = data.cards.find(c => c.id === slot.card).number;
    slot.story = tarotStep(before, s, traveler, number, slot.story, fresh);
    if (slot.story === 10) {
      slot.done = true;
      slot.face = "reward";
      const ending = tarotEnding(number);
      if (ending) say?.(ending, {
        kind: "narration", actorId: traveler, locationId: s.actors[traveler].place,
        cast: [traveler], witnesses: [traveler], consequence: true,
      });
    }
  }
}

export function completedHolder(before, s, traveler) {
  const prior = before.actors[traveler].arcana?.spread;
  const slot = s.actors[traveler].arcana?.spread?.find(entry => entry.done && entry.story === 10 &&
    prior?.some(old => old.card === entry.card && old.story !== undefined && !old.done));
  if (slot) return holderOf(before, data.cards.find(c => c.id === slot.card).number);
}

export function validStorySlot(slot) {
  const done = slot.story === 10;
  const number = data.cards.find(c => c.id === slot.card)?.number;
  return Number.isInteger(slot.story) && slot.story >= 0 && (done || slot.story < stageCount(number)) &&
    Object.keys(slot).every(k => ["story", "card", "face", "done"].includes(k)) &&
    (done ? slot.face === "reward" && slot.done === true : slot.face === "up" && slot.done === undefined);
}
