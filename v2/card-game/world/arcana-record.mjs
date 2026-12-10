import { nameOf } from "./catalog.mjs";
import data from "../arcana.json" with { type: "json" };
import { LEVEL_CAP, trackLevel } from "../level-tiers.mjs";
import { humanAvatar, humanPresent } from "../human-cast.mjs";

const cardIds = new Set(data.cards.map((card) => card.id));
export const STARTER = data.starterId;
export const LISTENER = data.visit.match.targetId;
export const isArcanum = (id) => cardIds.has(id);
export const CALLS = data.calls;
const didsOf = (c) =>
  c.kind === "did"
    ? [c]
    : [...(c.conditions || []), ...(c.condition ? [c.condition] : [])].flatMap(
        didsOf,
      );
const givingUp = new Set(
  data.cards
    .filter((card) =>
      card.proof.flatMap(didsOf).some((c) => (c.with || []).includes("gone")),
    )
    .map((card) => card.id),
);

export function recordOf(s, traveler) {
  const record = s.actors?.[traveler]?.arcana;
  return {
    proved: record?.proved || [],
    did: record?.did || [],
    ...(record?.cards ? { cards: record.cards } : {}),
    level: record?.level ?? null,
    questCount: record?.questCount ?? 0,
    calls: record?.calls ?? 0,
    callers: record?.callers || [],
    need: record?.need || [],
    done: record?.done || [],
    spread: record?.spread || [],
    ...(record?.offer ? { offer: record.offer } : {}),
    sale: record?.sale === true,
    paid: record?.paid === true,
    ...(record?.dreamt ? { dreamt: true } : {}),
  };
}

const seedCards = (actor, record) => {
  const earned = [...(record?.proved || []).filter(isArcanum)];
  const target = record?.level ?? earned.length;
  for (const card of (actor?.upgrades || []).filter(isArcanum)) {
    if (earned.length >= target) break;
    if (!earned.includes(card)) earned.push(card);
  }
  const cards = Object.fromEntries(earned.map((card) => [card, 1]));
  if (target > earned.length && earned.length)
    cards[earned[0]] += target - earned.length;
  return cards;
};

export const tarotLevels = (s, id) => {
  const actor = s?.actors?.[id],
    record = actor?.arcana;
  return record?.cards ? { ...record.cards } : seedCards(actor, record);
};

// Older saves kept the receipt for each Collect, but sorted their collection by ID.
export function lastCollectedCards(world, traveler) {
  const record = world.actors[traveler]?.arcana;
  if (record?.lastCards) return [...record.lastCards];
  const earned = Object.keys(tarotLevels(world, traveler));
  if (earned.length < 2) return earned;
  const receipts = new Map(earned.map((id) => [`${nameOf(traveler)} collects ${nameOf(id)}.`, id]));
  const recent = new Set();
  for (let i = world.log.length - 1; i >= 0 && recent.size < 3; i--) {
    const entry = world.log[i];
    if (entry.kind !== "action" || entry.verb !== "accept" || entry.actorId !== traveler || entry.generated) continue;
    const id = receipts.get(entry.text);
    if (id) recent.add(id);
  }
  return [...recent].reverse();
}

export const tarotCardLevel = (s, id, card) => tarotLevels(s, id)[card] ?? 0;

export function earnTarot(actor, id, { prove = true, upgrade = true } = {}) {
  const record = (actor.arcana ??= { proved: [], did: [] });
  if (!record.cards) record.cards = seedCards(actor, record);
  record.cards[id] = Math.min(LEVEL_CAP, (record.cards[id] ?? 0) + 1);
  if (prove)
    record.proved = [...new Set([...(record.proved || []), id])].sort();
  if (upgrade)
    actor.upgrades = [...new Set([...(actor.upgrades || []), id])].sort();
  const total = Object.values(record.cards).reduce((sum, n) => sum + n, 0);
  record.level = Math.min(LEVEL_CAP, total);
  return record.cards[id];
}

export const questThreshold = (level) => level * (level + 1) / 2;
export const MAX_QUESTS = questThreshold(LEVEL_CAP);

const tarotTotal = (s, id) => {
  const record = s.actors[id]?.arcana;
  if (record?.cards) {
    const total = Object.values(record.cards).reduce((sum, n) => sum + n, 0);
    return Math.min(LEVEL_CAP, total);
  }
  return Math.min(LEVEL_CAP, record?.level ?? record?.proved?.length ?? 0);
};

export function arcanaLevel(s, id) {
  const quests = s.actors[id]?.arcana?.questCount;
  return quests === undefined ? tarotTotal(s, id) : Math.floor((Math.sqrt(8 * quests + 1) - 1) / 2);
}

export function recordQuestCompletion(s, id) {
  const level = arcanaLevel(s, id);
  const record = (s.actors[id].arcana ??= { proved: [], did: [] });
  if (record.questCount === undefined) {
    record.questCount = questThreshold(level) + (record.calls ?? 0);
    record.readings = level;
    for (const key of ["offer", "paid", "sale", "dreamt", "calls", "callers"])
      delete record[key];
    if (record.spread?.some((slot) => slot.choice)) {
      const kept = record.spread.filter((slot) => !slot.choice);
      if (kept.length) record.spread = kept;
      else delete record.spread;
    }
  }
  record.questCount = Math.min(MAX_QUESTS, record.questCount + 1);
  return arcanaLevel(s, id) > level;
}

export const choosing = (actor) => Boolean(actor?.arcana?.spread?.some((slot) => slot.choice));
export const tarotsHeld = (actor) =>
  actor?.arcana?.questCount !== undefined ? 0 :
  (actor?.arcana?.spread || []).filter((slot) => !slot.choice).length + (choosing(actor) ? 1 : 0);

export const unlockedOf = (s, traveler) =>
  [...new Set((s.actors?.[traveler]?.upgrades || []).filter(isArcanum))].sort();
export const rewardPending = (s, traveler) =>
  recordOf(s, traveler).spread.some((slot) => slot.face === "reward");

export function firstFoolSlot(s, traveler, record = recordOf(s, traveler)) {
  if ((record.level ?? record.proved.length) > 0 || !record.need.includes(STARTER)) return null;
  return record.spread.find((entry) => entry.card === STARTER &&
    ["down", "reward"].includes(entry.face)) ?? null;
}

export function firstFoolProgress(s, traveler) {
  if (arcanaLevel(s, traveler) > 0) return null;
  const record = recordOf(s, traveler);
  const slot = firstFoolSlot(s, traveler, record);
  if (slot) {
    const phase = slot.face === "reward" ? "revealed" : "dealt";
    return { count: CALLS, target: CALLS, phase };
  }
  if (record.offer && !record.paid) return { count: CALLS, target: CALLS, phase: "offered" };
  return { count: record.calls, target: CALLS, phase: record.calls >= CALLS ? "called" : "help" };
}

export function countResidentQuest(actor, resident) {
  const record = (actor.arcana ??= { proved: [], did: [] });
  const callers = record.callers || [];
  if (!resident || callers.includes(resident) || (record.calls ?? 0) >= CALLS)
    return;
  record.callers = [...callers, resident].sort();
  record.calls = (record.calls ?? 0) + 1;
}

export function pathOwed(s, traveler) {
  const record = s.actors?.[traveler]?.arcana;
  return record?.questCount === undefined && Boolean(record?.foolAt) && !record.foolPath && arcanaLevel(s, traveler) === 1 &&
    !record.need?.length && !record.paid && !record.offer && !choosing(s.actors[traveler]);
}

export function called(s, traveler) {
  if (!humanPresent(s, traveler) || rewardPending(s, traveler)) return false;
  const record = recordOf(s, traveler);
  if (record.offer) return record.offer === s.actors[traveler].place;
  return Boolean(record.dreamt) && levelDue(s, traveler, record);
}

export const levelDue = (s, traveler, record = recordOf(s, traveler)) =>
  s.actors[traveler]?.arcana?.questCount === undefined &&
  !record.paid && !record.offer && !rewardPending(s, traveler) && (
    record.sale || pathOwed(s, traveler) ||
    (record.calls >= CALLS && arcanaLevel(s, traveler) < LEVEL_CAP &&
      !firstFoolSlot(s, traveler, record))
  );

export const calledTravelers = (s) =>
  Object.keys(s.actors || {})
    .sort()
    .filter((id) => called(s, id));

export const selling = (s, traveler) =>
  humanPresent(s, traveler) &&
  !rewardPending(s, traveler) && !recordOf(s, traveler).paid &&
  recordOf(s, traveler).sale;

export const owesGiving = (s, traveler) =>
  recordOf(s, traveler).spread.some(
    (slot) => ["up", "locked"].includes(slot.face) && !slot.choice && givingUp.has(slot.card),
  );

export function residentDreamSpread(s, id, rank, hash) {
  const proved = recordOf(s, id).proved;
  const all = data.cards.map((card) => card.id);
  const unseen = all.filter((card) => !proved.includes(card));
  const pool = unseen.length ? unseen : all;
  return [...pool]
    .sort((x, y) =>
      hash(s, `resident-spread:${id}:${rank}:${x}`) -
      hash(s, `resident-spread:${id}:${rank}:${y}`) || x.localeCompare(y),
    )
    .slice(0, Math.min(3, pool.length));
}

export function residentDreamTake(s, id, rank, hash) {
  const a = s.actors?.[id];
  if (!a || humanAvatar(id)) return null;
  const spread = residentDreamSpread(s, id, rank, hash);
  if (!spread.length) return null;
  const picked = spread[hash(s, `resident-pick:${id}:${rank}`) % spread.length];
  earnTarot(a, picked, { upgrade: false });
  a.glimpse = {
    level: Math.min(LEVEL_CAP, trackLevel(rank)),
    kind: "arcanum",
    id: picked,
    at: a.place,
  };
  const name = data.cards.find((card) => card.id === picked)?.name ?? picked;
  return { spread, picked, name };
}

export function residentDreamEntry(event, nameOf, witnesses) {
  return {
    text: `${nameOf(event.id)} dreams of ${nameOf(LISTENER)} and takes ${event.taken.name}.`,
    detail: {
      kind: "action",
      actorId: event.id,
      verb: "wait",
      locationId: event.place,
      witnesses,
      rest: "long",
      dream: "glimpse",
    },
  };
}
