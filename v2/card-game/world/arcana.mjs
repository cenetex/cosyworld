import { emptyCrossing, FOOL_PATHS, foolInscription, readingMemory, rememberFavor, validJourney } from "./fool-journey.mjs";
import data from "../arcana.json" with { type: "json" };
import {
  heldByHuman,
  humanAvatar,
  humanAvatarIds,
  humanPresent,
} from "../human-cast.mjs";
import {
  consumable,
  entityActive,
  isFood,
  localRoadEnds,
  neverBack,
  packDefinition,
  packEntity,
  packIdOf,
  packOn,
  retiredPlace,
  transports,
} from "../pack-registry.mjs";
import { conditionMet, runHash } from "../pack-rules.mjs";
import { specialsAllow } from "../pack-specials.mjs";
import { coordinateEntityActive } from "./elysium-coordinates.mjs";
import { nameOf, places, sanctuaries } from "./catalog.mjs";
import {
  arcanaLevel,
  called,
  choosing,
  earnTarot,
  levelDue,
  pathOwed,
  CALLS,
  firstFoolSlot,
  isArcanum,
  LISTENER,
  MAX_QUESTS,
  owesGiving,
  recordOf,
  rewardPending,
  STARTER,
  tarotCardLevel,
  tarotLevels,
  unlockedOf,
} from "./arcana-record.mjs";
import { boxDefs } from "./boxes.mjs";
import { restAccomplishment } from "./minor-quests.mjs";
import { firstTrust } from "./company.mjs";
import { homeOf } from "./home.mjs";
import { rootHolder, shining } from "./items.mjs";
import { questOwners } from "../quest-learn.mjs";
import { storeDream } from "../memory.mjs";
import { LEVEL_CAP, maddened, tiers } from "../level-tiers.mjs";
import { tickDoom } from "./prophecy.mjs";
import {
  heldOf,
  MAX_HELD,
  releaseQuest,
  sleepQuest,
  slotsUsed,
} from "../want.mjs";

export const deck = { cards: data.cards };
export { arcanaLevel, isArcanum, recordOf, tarotCardLevel, tarotLevels };

export function resolve(value, binding) {
  if (typeof value === "string")
    return value.startsWith("$") ? (binding[value.slice(1)] ?? value) : value;
  if (Array.isArray(value)) return value.map((v) => resolve(v, binding));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [key, resolve(v, binding)]),
  );
}

const unfilled = (value) =>
  typeof value === "string"
    ? value.startsWith("$")
    : Boolean(value) &&
      typeof value === "object" &&
      Object.values(value).some(unfilled);

const COUNTS = {
  carried: (s, who) =>
    Object.keys(s.items || {}).filter((id) => rootHolder(s, id) === who).length,
  visited: (s, who) => (s.actors[who]?.visited || []).length,
  heard: (s, who) => questOwners(s, who).length,
  trusting: (s, who, c) =>
    Object.keys(s.actors).filter(
      (other) =>
        other !== who &&
        conditionMet(
          s,
          {
            kind: "trusted",
            actor: other,
            min: Math.max(c.level ?? 1, firstTrust(other, who) + 1),
          },
          null,
          null,
          who,
        ),
    ).length,
  opened: (s, who, c) =>
    Object.entries(s.opened || {}).filter(
      ([id, ids]) => ids.includes(who) && boxOf(id, c.box),
    ).length,
  helped: (s, who) => recordOf(s, who).calls,
};
const LOCK = { kind: "count", of: "helped", min: CALLS };

const boxOf = (id, kind) =>
  !kind || boxDefs().some((def) => def.id === id && def.kind === kind);
const residents = (s) => candidates(s, "resident");
const unseen = (ids, seen) => ids.filter((id) => !seen.includes(id)).length;
const ROOM = {
  carried: (s, who) =>
    candidates(s, "item").filter((id) => rootHolder(s, id) !== who).length,
  visited: (s, who) =>
    unseen(candidates(s, "place"), s.actors[who]?.visited || []),
  heard: (s, who) => unseen(residents(s), questOwners(s, who)),
  trusting: (s, who, c) =>
    residents(s).filter(
      (other) =>
        other !== who &&
        !conditionMet(
          s,
          {
            kind: "trusted",
            actor: other,
            min: Math.max(c.level ?? 1, firstTrust(other, who) + 1),
          },
          null,
          null,
          who,
        ),
    ).length,
  opened: (s, who, c) =>
    new Set(
      boxDefs()
        .filter(
          (def) =>
            (!c.box || def.kind === c.box) &&
            packOn(s, packIdOf(def.at)) &&
            entityActive(s, def.at) &&
            (!def.pack || packOn(s, def.pack)) &&
            !s.opened?.[def.id]?.includes(who),
        )
        .map((def) => def.id),
    ).size,
};

export function holds(s, condition, binding) {
  const c = resolve(condition, binding);
  const each = (r) => holds(s, r, binding);
  if (c.kind === "all") return c.conditions.every(each);
  switch (c.kind) {
    case "any":
      return c.conditions.some(each);
    case "not":
      return !each(c.condition);
    case "count": {
      const n = COUNTS[c.of](s, binding.traveler, c);
      return c.min === undefined
        ? n <= c.max
        : n - (binding.base?.[c.of] ?? 0) >= c.min;
    }
    case "did":
      return recordOf(s, binding.traveler).did.includes(c.key);
    case "fighting":
      return (s.standoffs || []).some((fight) =>
        Object.hasOwn(fight.resolve || {}, binding.traveler),
      );
    case "unburdened-arrival":
      return emptyCrossing(binding.before, s, binding.traveler, binding.played);
    case "company":
      return binding.played?.verb === "accompany" && binding.played.accepted === true;
    case "lit":
      return candidates(s, "item", "lamp").some(
        (id) =>
          (!c.item || id === c.item) &&
          rootHolder(s, id) === binding.traveler &&
          glows(s, id),
      );
    default:
      return conditionMet(s, c, null, null, binding.traveler);
  }
}

function plain(s, id) {
  const e = packEntity(id);
  if (!e) return packOn(s, packIdOf(id));
  const pack = packDefinition(e.packId);
  const release = pack?.release;
  return (
    packOn(s, e.packId) &&
    coordinateEntityActive(s, id) &&
    specialsAllow(s.packs?.[e.packId], pack, id) &&
    !e.requires?.length &&
    !e.appearsWhen?.length &&
    !e.sealed &&
    (!release ||
      [release.places, release.avatars, release.items].some((list) =>
        list.includes(id),
      ))
  );
}

const KINDS = {
  resident: (s) => Object.keys(s.actors || {}).filter((id) => !humanAvatar(id)),
  item: (s) => Object.keys(s.items || {}),
  place: () =>
    Object.keys(places).filter(
      (id) =>
        !localRoadEnds(id) &&
        !retiredPlace(id) &&
        !Object.values(transports).some((ship) => ship.place === id),
    ),
  transport: () => Object.values(transports).map((ship) => ship.place),
};
const glows = (s, id) =>
  id === "lamp"
    ? shining(s)
    : s.items[id]?.lit === true &&
      (s.items[id].fuel ?? 1) > 0 &&
      s.items.cloth?.holder !== id;
const TRAITS = {
  food: isFood,
  drink: (id) => consumable(id) === "drink",
  lamp: (id, s) => typeof s.items[id]?.lit === "boolean",
  sanctuary: (id) => sanctuaries.includes(id),
  wanted: (id, s) =>
    residents(s).some(
      (who) =>
        s.actors[who].want?.kind === "item" && s.actors[who].want.target === id,
    ),
};

export const candidates = (s, kind, is) =>
  KINDS[kind](s)
    .filter((id) => plain(s, id) && (!is || TRAITS[is](id, s)))
    .sort();

export function bindingOf(s, card, traveler, pool = candidates) {
  const binding = { traveler };
  const home = homeOf(traveler, s);
  if (home) binding.home = home;
  const taken = [];
  for (const role of card.roles || []) {
    const free = [...pool(s, role.kind, role.is)]
      .sort()
      .filter((id) => !taken.includes(id) && !neverBack(s, id));
    if (!free.length) return null;
    const score = (id) =>
      runHash(s, `arcana-role:${card.id}:${role.name}:${id}`);
    binding[role.name] = free.reduce((best, id) =>
      score(id) < score(best) ? id : best,
    );
    taken.push(binding[role.name]);
  }
  return unfilled(resolve([card.proof, card.desire || []], binding))
    ? null
    : binding;
}

export function proves(s, card, traveler) {
  const binding = bindingOf(s, card, traveler);
  return Boolean(binding) && card.proof.every((c) => holds(s, c, binding));
}

const didsIn = (c) =>
  c.kind === "did"
    ? [c]
    : [...(c.conditions || []), ...(c.condition ? [c.condition] : [])].flatMap(
        didsIn,
      );

const set = (value) => value !== undefined && value !== null && value !== false;

const fits = (entry, c) =>
  !entry.generated &&
  Object.entries(c.match || {}).every(([field, want]) =>
    [want].flat().includes(entry[field]),
  ) &&
  (c.with || []).every((field) => set(entry[field])) &&
  (c.without || []).every((field) => !set(entry[field])) &&
  (c.present || []).every((id) => (entry.cast || []).includes(id));

const countsIn = (c) =>
  c.kind === "count"
    ? [c]
    : [...(c.conditions || []), ...(c.condition ? [c.condition] : [])].flatMap(
        countsIn,
      );
const risingIn = (card) =>
  card.proof.flatMap(countsIn).filter((c) => c.min !== undefined);
const cardOf = (id) => deck.cards.find((card) => card.id === id) ?? null;

const WORLD = 21;
const listenerCardLine = (traveler) =>
  `${nameOf(LISTENER)} offers ${nameOf(traveler)} a face-down card.`;
const legacyReading = (entry, traveler) =>
  entry.text === listenerCardLine(traveler) ||
  entry.text === `${nameOf(LISTENER)} gives ${nameOf(traveler)} a face-down card.`;
const listenerTalk = (entry) =>
  entry.kind === "action" && !entry.generated &&
  entry.verb === "talk" && entry.targetId === LISTENER;
const followsReadingTalk = (entry, talk) =>
  entry.turn === talk.turn && entry.seq > talk.seq &&
  entry.locationId === talk.locationId && entry.witnesses?.includes(talk.actorId);

export function listenerDeal(world, traveler) {
  const talk = world.log.findLast(
    (entry) => entry.turn === world.turn && entry.kind === "action" &&
      !entry.generated && entry.actorId === traveler &&
      (entry.verb === "accept" || listenerTalk(entry)),
  );
  if (talk?.verb !== "talk") return null;
  return world.log.findLast(
    (entry) => followsReadingTalk(entry, talk) &&
      entry.kind === "narration" && !entry.generated && entry.consequence &&
      entry.actorId === LISTENER &&
      (entry.listenerEvent === undefined
        ? legacyReading(entry, traveler)
        : entry.listenerEvent?.kind === "reading" && entry.listenerEvent.sourceSeq === talk.seq),
  ) ?? null;
}

export function validListenerEvent(world, entry) {
  const event = entry.listenerEvent;
  if (event === undefined) return true;
  if (entry.generated || !plainObject(event) ||
    !["fool", "spread"].includes(event.offer) ||
    Object.keys(event).some((key) => !["kind", "offer", "sourceSeq"].includes(key)))
    return false;
  if (event.kind === "reading") {
    if (event.offer !== "fool" || entry.kind !== "narration" ||
      entry.actorId !== LISTENER || entry.consequence !== true ||
      !Number.isSafeInteger(event.sourceSeq) || event.sourceSeq <= 0 ||
      event.sourceSeq >= entry.seq || !entry.witnesses?.includes(LISTENER) ||
      !entry.witnesses?.some(humanAvatar)) return false;
    const talk = world.log.find((line) => line.seq === event.sourceSeq);
    return !talk || (listenerTalk(talk) && humanAvatar(talk.actorId) && followsReadingTalk(entry, talk));
  }
  if (event.sourceSeq !== undefined || entry.kind !== "action" ||
    entry.targetId !== LISTENER || !humanAvatar(entry.actorId))
    return false;
  if (event.kind === "offer")
    return event.offer === "spread" && entry.verb === "give" && entry.accepted === true &&
      Array.isArray(entry.gone) && entry.gone.includes(entry.itemId);
  return event.kind === "handover" && entry.verb === "accept" && entry.consequence === true;
}

const numberOf = (id) => cardOf(id)?.number;
const isMiddle = (id) =>
  Boolean(cardOf(id)) && id !== STARTER && numberOf(id) !== WORLD;
const numbered = (n) => deck.cards.find((card) => card.number === n)?.id;
const sorted = (ids) => [...new Set(ids)].sort();
const collect = (actor, ids) =>
  (actor.upgrades = sorted([...(actor.upgrades || []), ...ids]));
const shuffled = (s, traveler, level, ids) => {
  const score = (id) => runHash(s, `arcana-deal:${traveler}:${level}:${id}`);
  return [...ids].sort(
    (a, b) => score(a) - score(b) || (a < b ? -1 : a > b ? 1 : 0),
  );
};

export function deckOrder(s, traveler, level = 0) {
  const ids = (list) => list.map((card) => card.id);
  const middle = shuffled(
    s,
    traveler,
    level,
    deck.cards.filter((card) => isMiddle(card.id)).map((card) => card.id),
  );
  return [
    ...ids(deck.cards.filter((card) => card.id === STARTER)),
    ...middle,
    ...ids(deck.cards.filter((card) => card.number === WORLD)),
  ];
}

export function dealable(s, card, traveler, base = null) {
  const binding = bindingOf(s, card, traveler);
  return (
    Boolean(binding) &&
    resolve(risingIn(card), binding).every(
      (c) =>
        ROOM[c.of](s, traveler, c) >=
        c.min - (base ? COUNTS[c.of](s, traveler, c) - (base[c.of] ?? 0) : 0),
    )
  );
}

export const stepAt = (level) =>
  (data.levels || [])
    .filter((step) => level >= step.from)
    .reduce((last, step) => ({ ...last, ...step }), { scale: 1 });
const nextScale = (level) =>
  (data.levels || []).find((step) => step.scale > stepAt(level).scale)?.scale ??
  stepAt(level).scale;

export function scaled(card, scale = 1) {
  if (!card || scale === 1) return card;
  const grow = (c) =>
    c.kind === "count" && c.min !== undefined
      ? { ...c, min: c.min * scale }
      : c.conditions
        ? { ...c, conditions: c.conditions.map(grow) }
        : c.condition
          ? { ...c, condition: grow(c.condition) }
          : c;
  return { ...card, proof: card.proof.map(grow) };
}

const slotCard = (slot) => scaled(cardOf(slot?.card), slot?.scale ?? 1);
const lostRole = (s, id) =>
  neverBack(s, id) || !(s.items?.[id] || s.actors?.[id] || places[id]);

export function slotBinding(s, slot, traveler) {
  const card = slotCard(slot);
  if (!card) return null;
  const binding = { traveler };
  const home = homeOf(traveler, s);
  if (home) binding.home = home;
  const taken = [];
  for (const role of card.roles || []) {
    const pinned = slot.bind?.[role.name];
    if (pinned && !lostRole(s, pinned) && !taken.includes(pinned))
      binding[role.name] = pinned;
    else {
      const free = candidates(s, role.kind, role.is).filter(
        (id) => !taken.includes(id) && !lostRole(s, id),
      );
      if (!free.length) return null;
      const score = (id) =>
        runHash(s, `arcana-role:${card.id}:${role.name}:${id}`);
      binding[role.name] = free.reduce((best, id) =>
        score(id) < score(best) ? id : best,
      );
    }
    taken.push(binding[role.name]);
  }
  if (unfilled(resolve([card.proof, card.desire || []], binding))) return null;
  return slot.base ? { ...binding, base: slot.base } : binding;
}

function makeSlot(s, traveler, id, face, scale = 1) {
  const card = scaled(cardOf(id), scale);
  const binding = card && bindingOf(s, card, traveler);
  if (!binding) return null;
  const slot = { card: id, face };
  if (card.roles?.length)
    slot.bind = Object.fromEntries(
      card.roles.map((role) => [role.name, binding[role.name]]),
    );
  if (scale > 1) slot.scale = scale;
  return slot;
}

const SPENDS = ["eat", "give", "trade"];
function uses(s, traveler, slot) {
  const card = slotCard(slot);
  const binding = slotBinding(s, slot, traveler);
  const spent = new Set(
    resolve(card.proof.flatMap(didsIn), binding)
      .filter((c) => [c.match?.verb].flat().some((v) => SPENDS.includes(v)))
      .map((c) => c.match.itemId),
  );
  return Object.values(slot.bind || {}).map((id) => [id, spent.has(id)]);
}

function clash(s, traveler, a, b) {
  const kept = new Map(uses(s, traveler, a));
  return uses(s, traveler, b).some(
    ([id, spent]) => kept.has(id) && (spent || kept.get(id)),
  );
}

export function nextSpread(s, traveler) {
  const level = arcanaLevel(s, traveler);
  if (level >= LEVEL_CAP || rewardPending(s, traveler)) return [];
  const unlocked = unlockedOf(s, traveler);
  const world = numbered(WORLD);
  if (world && level === LEVEL_CAP - 1) {
    const slot =
      dealable(s, cardOf(world), traveler) &&
      makeSlot(s, traveler, world, "locked");
    return slot ? [slot] : [];
  }
  const scale = stepAt(level + 1).scale;
  const order = deckOrder(s, traveler, level);
  const known = shuffled(
    s,
    traveler,
    level,
    order.filter((id) => id !== world && unlocked.includes(id)),
  );
  const unknown = order.filter((id) => isMiddle(id) && !unlocked.includes(id));
  const used = new Set();
  const tried = recordOf(s, traveler).need;
  const pick = (all, face, at, other = null) => {
    for (const id of [
      ...all.filter((card) => !tried.includes(card)),
      ...all.filter((card) => tried.includes(card)),
    ]) {
      if (used.has(id) || !dealable(s, scaled(cardOf(id), at), traveler))
        continue;
      const slot = makeSlot(s, traveler, id, face, at);
      if (!slot || (other && clash(s, traveler, other, slot))) continue;
      used.add(id);
      return slot;
    }
    return null;
  };
  const knownSlot = pick(known, "up", scale);
  const lockedSlot = unknown.length
    ? pick(unknown, "locked", scale, knownSlot)
    : pick(known, "locked", nextScale(level + 1), knownSlot);
  const randomPool = unknown.length
    ? shuffled(s, traveler, level + 17, unknown)
    : known;
  const randomSlot = pick(randomPool, "up", scale, knownSlot || lockedSlot);
  const choices = [knownSlot, randomSlot, lockedSlot].filter(Boolean);
  return choices.length > 1
    ? choices.map((slot) => ({ ...slot, choice: true }))
    : choices;
}

const needOf = (spread) =>
  sorted(spread.filter((slot) => !slot.bonus).map((slot) => slot.card));

function place(s, traveler, slot, reset = true) {
  const record = s.actors[traveler].arcana;
  const card = slotCard(slot);
  const binding = slotBinding(s, slot, traveler);
  if (reset) {
    const fresh = new Set(resolve(card.proof.flatMap(didsIn), binding).map((c) => c.key));
    record.did = record.did.filter((key) => !fresh.has(key));
  }
  const rising = resolve(risingIn(card), binding);
  if (rising.length)
    slot.base = Object.fromEntries(
      rising.map((c) => [c.of, COUNTS[c.of](s, traveler, c)]),
    );
  return slot;
}

const recordFor = (s, traveler) =>
  (s.actors[traveler].arcana ??= { proved: [], did: [] });

export function dealSpread(s, traveler) {
  const slots = nextSpread(s, traveler);
  if (!slots.length || maddened(s.actors[traveler])) return false;
  const a = s.actors[traveler];
  while (heldOf(a).length) releaseQuest(a, heldOf(a)[0]);
  const record = recordFor(s, traveler);
  record.spread = slots.map((slot) => place(s, traveler, slot));
  if (slots.some((slot) => slot.choice)) delete record.need;
  else record.need = needOf(record.spread);
  delete record.done;
  delete record.sale;
  delete record.paid;
  delete record.offer;
  return true;
}

function giveFool(s, traveler) {
  const slot = firstOfferSlot(s, traveler);
  if (!slot || maddened(s.actors[traveler])) return false;
  const record = recordFor(s, traveler);
  const a = s.actors[traveler];
  while (slotsUsed(a) >= MAX_HELD && heldOf(a).length)
    releaseQuest(a, heldOf(a).at(-1));
  record.spread = [...(record.spread || []), place(s, traveler, slot)];
  record.need = [STARTER];
  delete record.done;
  delete record.offer;
  return true;
}

function firstOfferSlot(s, traveler) {
  const { spread } = recordOf(s, traveler);
  return cardOf(STARTER) && spread.length < MAX_HELD && spread.every((slot) => slot.card !== STARTER)
    ? makeSlot(s, traveler, STARTER, "down") : null;
}

const TAROT_LEVELS = [3, ...tiers.slice(1).map(({ minLevel }) => minLevel)];
const FINAL_TAROT_LEVEL = TAROT_LEVELS.at(-1);

function previousTarotMilestones(s, traveler) {
  const record = s.actors[traveler].arcana;
  const receipts = { ...record.tierTarots };
  const cards = tarotLevels(s, traveler);
  const credited = new Set([STARTER, ...Object.values(receipts)]);
  const earned = [...new Set([...lastCollectedCards(s, traveler), ...Object.keys(cards)])];
  const other = earned.filter(card => !credited.has(card));
  const level = arcanaLevel(s, traveler);
  for (const at of TAROT_LEVELS) {
    if (at > level || receipts[at] || record.spread?.some(slot => slot.tierLevel === at)) continue;
    const card = at === 3 ? cards[STARTER] && STARTER : other.shift();
    if (card) receipts[at] = card;
  }
  return receipts;
}

export function tarotTierHistory(s, traveler) {
  const receipts = s.actors[traveler]?.arcana?.tierTarots;
  if (!receipts || !Object.keys(receipts).length) return null;
  return TAROT_LEVELS.filter(level => receipts[level]).map(level => ({ level, card: receipts[level] }));
}

export function tarotFinalReflection(s, traveler) {
  const actor = s.actors[traveler];
  return Boolean(actor?.sleeping && actor.arcana?.tarotReflected === actor.sleeping.since);
}

export function tarotRewardDue(s, traveler) {
  const record = s.actors[traveler]?.arcana;
  if (record?.questCount === undefined) return null;
  const level = arcanaLevel(s, traveler);
  if (level < 3) return null;
  const taken = previousTarotMilestones(s, traveler);
  return TAROT_LEVELS.find(at => at <= level && !taken[at] &&
    !record.spread?.some(slot => slot.tierLevel === at)) ?? null;
}

function dreamTierChoices(s, traveler, at, first) {
  const order = deckOrder(s, traveler, at);
  const used = new Set([...recordOf(s, traveler).spread.map(slot => slot.card),
    ...Object.keys(tarotLevels(s, traveler))]);
  const pick = (ids, face) => {
    for (const id of ids) {
      if (used.has(id) || !dealable(s, cardOf(id), traveler)) continue;
      const slot = makeSlot(s, traveler, id, face);
      if (!slot) continue;
      used.add(id);
      return { ...place(s, traveler, slot, false), choice: true, dream: true, tierLevel: at };
    }
    return null;
  };
  const deck = order.filter(id => id !== STARTER && (id !== numbered(WORLD) || at === FINAL_TAROT_LEVEL));
  return [
    first ?? pick(at === 3 ? [STARTER] : deck, "up"),
    pick(deck, "down"),
    pick(deck, "locked"),
  ].filter(Boolean);
}

export function offerDreamReading(s, traveler, say) {
  const actor = s.actors[traveler], record = actor?.arcana;
  if (!humanAvatar(traveler) || !actor?.sleeping || record?.questCount === undefined ||
      arcanaLevel(s, traveler) < 3 || choosing(actor) || maddened(actor)) return false;
  const at = tarotRewardDue(s, traveler);
  record.tierTarots = previousTarotMilestones(s, traveler);
  const detail = {
    kind: "narration", actorId: LISTENER, locationId: actor.place,
    cast: [traveler], witnesses: [traveler], consequence: true,
  };
  if (at === null) {
    if (Object.keys(record.tierTarots).length !== TAROT_LEVELS.length ||
        record.tarotReflected !== undefined) return false;
    record.tarotReflected = actor.sleeping.since;
    say("The Listener turns the last three cards over in the reflection.", detail);
    return true;
  }
  const available = dreamTierChoices(s, traveler, at);
  if (!available.length) return false;
  record.spread = [...(record.spread || []), ...available];
  say("The Listener lays out cards in the dark. Choose one to dream.", detail);
  return true;
}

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

export function acceptTarot(s, traveler, index, say = () => {}) {
  const a = s.actors[traveler];
  const record = a.arcana;
  const slot = record?.spread?.[index];
  const tell = (text) => say(text, {
    kind: "narration", actorId: traveler, witnesses: [traveler], consequence: true,
  });
  const act = (text, detail = {}) => say(text, {
    kind: "action", verb: "accept", actorId: traveler, witnesses: [traveler], consequence: true,
    ...detail,
  });
  if (slot?.choice && slot.dream) {
    const id = slot.card;
    const locked = slot.face === "locked";
    const { choice, ...chosen } = slot;
    chosen.face = slot.tierLevel === 3 && id === STARTER ? "reward" : locked ? "locked" : "up";
    record.spread = [...record.spread.filter((other) => !other.choice), place(s, traveler, chosen)];
    record.readings = Math.min(arcanaLevel(s, traveler), record.readings + 1);
    storeDream(s, traveler, s.turn, {
      card: id, text: cardOf(id).dream, ...(locked ? { locked: true } : {}),
    });
    act(`${nameOf(traveler)} chooses ${locked ? "a locked card" : nameOf(id)} in the Listener’s dream.`, {
      dream: "reading", locationId: a.place,
    });
    return true;
  }
  if (slot?.choice) {
    const id = slot.card;
    const next = { ...slot };
    delete next.choice;
    record.spread = [...record.spread.filter((other) => !other.choice), place(s, traveler, next)];
    record.need = [id];
    if (record.foolAt !== undefined && !record.foolPath && FOOL_PATHS.includes(id)) {
      record.foolPath = id;
      collect(a, [id]);
    }
    delete record.sale;
    act(`${nameOf(traveler)} takes ${slot.face === "locked" ? "a locked card" : nameOf(id)}.`);
    return true;
  }
  if (index === "offer") {
    const offer = listenerOffer(s, traveler);
    if (!offer?.ready) return false;
    if (!(offer.kind === "fool" ? giveFool(s, traveler) : dealSpread(s, traveler))) return false;
    act(listenerAcceptLine(traveler, offer.kind), {
      targetId: LISTENER,
      listenerEvent: { kind: "handover", offer: offer.kind },
    });
    return true;
  }
  if (slot?.face === "down" && slot === firstFoolSlot(s, traveler)) {
    slot.face = "reward";
    act(`${nameOf(traveler)} turns over ${nameOf(slot.card)}.`);
    return true;
  }
  if (slot?.face !== "reward") return false;
  const id = slot.card;
  if (slot.tierLevel && record.tierTarots?.[slot.tierLevel]) return false;
  const before = arcanaLevel(s, traveler);
  if (slot === firstFoolSlot(s, traveler) && !slot.done) record.foolAt = null;
  if (!slot.bonus && record.need?.includes(id))
    record.done = sorted([...(record.done || []), id]);
  const previous = lastCollectedCards(s, traveler);
  earnTarot(a, id, { prove: Boolean(slot.done) });
  if (slot.tierLevel) {
    record.tierTarots[slot.tierLevel] = id;
    if (slot.tierLevel === 3 && id === STARTER) record.foolAt = null;
  }
  record.lastCards = [...previous.filter((card) => card !== id), id].slice(-3);
  leave(record, slot);
  tickDoom(s, traveler);
  act(`${nameOf(traveler)} collects ${nameOf(id)}.`);
  if (record.questCount === undefined) rise(s, traveler, tell, before);
  return true;
}

function leave(record, slot) {
  record.spread = record.spread.filter((other) => other !== slot);
  if (!record.spread.length) delete record.spread;
}

function laySpread(s, traveler, tell) {
  const record = recordFor(s, traveler);
  const choices = pathChoices(s, traveler)
    .map((id) => makeSlot(s, traveler, id, "up"))
    .filter(Boolean);
  if (!choices.length || (record.spread || []).length + choices.length > MAX_HELD) return false;
  record.spread = [
    ...(record.spread || []),
    ...choices.map((slot) => ({ ...place(s, traveler, slot), choice: true })),
  ];
  tell(`${nameOf(LISTENER)} lays out a spread for ${nameOf(traveler)}.`);
  return true;
}

function visit(s, traveler, talk, tell) {
  const record = recordFor(s, traveler);
  if (record.offer) return;
  if (
    arcanaLevel(s, traveler) === 0 &&
    !(record.spread || []).some((slot) => slot.card === STARTER) &&
    !(record.done || []).includes(STARTER)
  ) {
    if (!firstOfferSlot(s, traveler)) return;
    record.offer = talk.locationId ?? s.actors[LISTENER].place;
    const memory = readingMemory(record, traveler);
    delete record.firstFavor;
    tell([memory, listenerCardLine(traveler)].filter(Boolean).join(" "), {
      listenerEvent: { kind: "reading", offer: "fool", sourceSeq: talk.seq },
    });
  }
  delete record.calls;
  delete record.callers;
  rise(s, traveler, tell);
}

const unlocks = (s, traveler) => {
  const first = firstFoolSlot(s, traveler);
  return recordOf(s, traveler).spread.some((slot) => slot.face === "down" && slot !== first) &&
    holds(s, LOCK, { traveler });
};

function turnOver(s, traveler) {
  const record = s.actors[traveler].arcana;
  const first = firstFoolSlot(s, traveler);
  delete record.calls;
  delete record.callers;
  for (const slot of [...record.spread]) {
    if (slot.face !== "down" || slot === first) continue;
    slot.face = "reward";
  }
  delete record.sale;
}

function rise(s, traveler, tell, before = arcanaLevel(s, traveler)) {
  if (maddened(s.actors[traveler])) return;
  const record = s.actors[traveler].arcana;
  const need = record.need || [];
  if (need.length && need.every((id) => (record.done || []).includes(id))) {
    const rises = arcanaLevel(s, traveler) > before;
    if (rises) tell(`${nameOf(traveler)} rises a level.`);
    delete record.need;
    delete record.done;
    if (rises && slotsUsed(s.actors[traveler]) < MAX_HELD)
      sleepQuest(s, traveler, { home: (id) => homeOf(id, s) });
  }
  const held = (record.spread || []).map((slot) => slot.card);
  if (
    arcanaLevel(s, traveler) >= 1 &&
    !choosing(s.actors[traveler]) &&
    !(record.need || []).some(
      (id) => held.includes(id) && !(record.done || []).includes(id),
    ) &&
    !(record.foolAt !== undefined && !record.foolPath && arcanaLevel(s, traveler) === 1) &&
    nextSpread(s, traveler).length
  )
    record.sale = true;
}

export const sells = (s, traveler) =>
  recordOf(s, traveler).sale && !recordOf(s, traveler).paid &&
  nextSpread(s, traveler).length > 0;

export const takes = (s, traveler) =>
  sells(s, traveler) || owesGiving(s, traveler);

export function listenerOffer(s, traveler) {
  const locationId = s.actors[traveler]?.place;
  if (!locationId || !humanPresent(s, traveler) || s.actors[LISTENER]?.place !== locationId)
    return null;
  const record = recordOf(s, traveler);
  if (record.offer === locationId) {
    if (record.paid && nextSpread(s, traveler).length)
      return { actorId: LISTENER, locationId, kind: "spread", ready: true };
    if (!record.paid && firstOfferSlot(s, traveler))
      return { actorId: LISTENER, locationId, kind: "fool", ready: true };
  }
  return sells(s, traveler)
    ? { actorId: LISTENER, locationId, kind: "spread", ready: false }
    : null;
}

const listenerAcceptLine = (traveler, kind) =>
  `${nameOf(traveler)} accepts ${kind === "fool" ? "a face-down card" : "the spread"} from ${nameOf(LISTENER)}.`;

export function spreadOf(s, traveler) {
  const record = recordOf(s, traveler);
  const first = firstFoolSlot(s, traveler, record);
  return record.spread.map((slot, index) => ({
    index,
    card: slot.card,
    face: slot.face,
    ...(slot === first && slot.face === "down" ? { turnable: true } : {}),
    ...(slot.bonus ? { bonus: true } : {}),
    ...(slot.choice ? { choice: true } : {}),
    ...(slot.dream ? { dream: true } : {}),
    binding: slotBinding(s, slot, traveler),
  })).filter((slot) => !slot.dream || !slot.choice || s.actors[traveler].sleeping);
}

function pathChoices(s, actor) {
  const person = s.actors[actor];
  if (!pathOwed(s, actor) || slotsUsed(person) >= MAX_HELD) return [];
  return FOOL_PATHS.filter((id) => cardOf(id) && dealable(s, cardOf(id), actor));
}

export function tarotActions(s, actor, offer) {
  const spread = spreadOf(s, actor);
  const choiceCount = spread.filter((slot) => slot.choice).length;
  const actions = spread.map(({ card, face, index, turnable, choice, dream }) => {
    if (choice && dream) {
      const label = face === "down" ? "Dream the hidden card" : face === "locked"
        ? "Dream the locked card" : `Dream ${nameOf(card)}`;
      const action = offer("accept", actor, null, null, label, []);
      return { ...action, tarot: index, take: true, label, key: `${action.key}:tarot:${index}:dream` };
    }
    if (choice) {
      const hidden = face === "locked";
      const text = `${nameOf(actor)} chooses ${hidden ? "a locked card" : nameOf(card)} from the spread of ${choiceCount}; the rest return to the deck.`;
      const action = offer("accept", actor, null, null, text, []);
      return { ...action, tarot: index, take: true, label: hidden ? "Take locked card" : `Take ${nameOf(card)}`, key: `${action.key}:tarot:${index}:take` };
    }
    if (turnable) {
      const text = `${nameOf(actor)} turns over the face-down card.`;
      const action = offer("accept", actor, null, null, text, []);
      return { ...action, tarot: index, label: "Turn over", key: `${action.key}:tarot:${index}:turn` };
    }
    const reward = face === "reward";
    const text = reward
      ? `${nameOf(actor)} collects ${nameOf(card)}.`
      : `${nameOf(actor)} sets down ${face === "down" ? "a face-down card" : nameOf(card)}.`;
    const action = offer(reward ? "accept" : "drop", actor, null, null, text, []);
    return {
      ...action, tarot: index,
      ...(reward ? { label: "Collect" } : {}),
      key: `${action.key}:tarot:${index}:${card}`,
    };
  });
  const pending = listenerOffer(s, actor);
  if (pending?.ready) {
    const text = listenerAcceptLine(actor, pending.kind);
    const action = offer("accept", actor, null, LISTENER, text, []);
    const label = pending.kind === "fool" ? "Accept card" : "Accept spread";
    actions.push({ ...action, tarot: "offer", label, key: `${action.key}:tarot:offer` });
  }
  return actions;
}

const termsOf = (card) =>
  card.desire?.length
    ? [...card.desire, ...card.proof.filter((c) => !didsIn(c).length)]
    : card.proof;

export function arcanumTerms(s, traveler, index) {
  const slot = recordOf(s, traveler).spread[index];
  if (slot?.face === "reward" || (slot?.dream && slot.face !== "up") || slot === firstFoolSlot(s, traveler)) return [];
  const binding = slot && slotBinding(s, slot, traveler);
  if (!binding) return [];
  const { did } = recordOf(s, traveler);
  const left = (c) => {
    if (c.kind !== "count" || c.min === undefined) return c;
    const n = COUNTS[c.of](s, traveler, c) - (binding.base?.[c.of] ?? 0);
    return n > 0 ? { ...c, min: Math.max(1, c.min - n), more: true } : c;
  };
  const grow = (c) =>
    c.conditions ? { ...c, conditions: c.conditions.map(grow) } : left(c);
  if (slot.face === "down") return [left(LOCK)];
  return resolve(
    termsOf(slotCard(slot)).filter((c) => !c.key || !did.includes(c.key)),
    binding,
  ).map(grow);
}

export function discardTarot(s, traveler, index) {
  const record = s.actors[traveler]?.arcana;
  const slot = record?.spread?.[index];
  if (!slot || slot.face === "reward" || slot.choice || slot === firstFoolSlot(s, traveler)) return;
  leave(record, slot);
  if (slot.card === record.foolPath && record.level === 1 && record.need?.includes(slot.card)) {
    delete record.need;
    if (nextSpread(s, traveler).length) record.sale = true;
  }
}

export function dreamCard(s, traveler) {
  const unlocked = unlockedOf(s, traveler);
  const held = recordOf(s, traveler).spread.map((slot) => slot.card);
  const available = deckOrder(s, traveler, arcanaLevel(s, traveler)).filter(
    id => isMiddle(id) && !unlocked.includes(id) && !held.includes(id),
  );
  const recent = restAccomplishment(s, traveler);
  if (!recent) return available[0] ?? null;
  const { deed, minor } = recent;
  const motif = { Moth: "home-together", Lamp: "kept", Scarf: "trusting", Bell: "heard" }[minor?.suit];
  const match = predicate => available.find(id => cardOf(id).proof?.some(predicate));
  const meal = minor?.suit === "Scarf" && deed.verb === "eat";
  return match(p => meal ? p.key === "shared-meal" : deed.verb && p.match?.verb === deed.verb) ??
    match(p => motif && (p.key === motif || p.of === motif)) ?? available[0] ?? null;
}

function settleSlots(s, traveler) {
  const record = s.actors[traveler].arcana;
  for (const slot of [...(record?.spread || [])]) {
    if (["down", "reward"].includes(slot.face) || slot.choice) continue;
    const binding = slotBinding(s, slot, traveler);
    if (!binding) {
      leave(record, slot);
      continue;
    }
    const roles = slotCard(slot).roles || [];
    if (roles.length)
      slot.bind = Object.fromEntries(
        roles.map((role) => [role.name, binding[role.name]]),
      );
    if (slot.done || !slotCard(slot).proof.every((c) => holds(s, c, binding)))
      continue;
    if (slot.dream && slot.face === "locked")
      for (const dream of s.memories[traveler]?.innerLife?.dreams ?? [])
        if (dream.card === slot.card) delete dream.locked;
    slot.done = true;
    slot.face = "reward";
    delete record.sale;
  }
}

export function settleArcana(s, actor = null, since = 0, say = null, before = s) {
  const seated = (ids) =>
    [...new Set(ids)].filter((id) => humanAvatar(id) && s.actors?.[id]).sort();
  const fresh = (s.log || []).filter((entry) => entry.seq > since);
  const seen = new Map();
  if (fresh.length)
    for (const traveler of seated([
      actor,
      ...humanAvatarIds.filter((id) => heldByHuman(s, id)),
    ])) {
      const met = (rule) =>
        fresh.find((entry) => fits(entry, resolve(rule, { traveler })));
      seen.set(traveler, { visit: met(data.visit), price: met(data.price) });
      const record = s.actors[traveler].arcana;
      rememberFavor(before, s, traveler, fresh);
      if (record?.foolAt === null && fresh.some((e) => emptyCrossing(before, s, traveler, e))) {
        record.foolAt = s.actors[traveler].place;
        record.proved = sorted([...record.proved, STARTER]);
        say?.(foolInscription(traveler, record.foolAt), {
          kind: "narration", actorId: traveler, witnesses: [traveler], consequence: true,
        });
      }
      for (const slot of record?.spread || []) {
        if (["down", "reward"].includes(slot.face) || slot.choice) continue;
        const binding = slotBinding(s, slot, traveler);
        if (!binding) continue;
        for (const c of resolve(slotCard(slot).proof.flatMap(didsIn), binding))
          if (
            fresh.some(
              (entry) =>
                fits(entry, c) &&
                (c.while || []).every((w) =>
                  holds(s, w, { ...binding, before, played: entry }),
                ),
            )
          )
            record.did = sorted([...record.did, c.key]);
      }
    }
  for (const traveler of seated([
    actor,
    ...humanAvatarIds.filter((id) => humanPresent(s, id)),
  ])) {
    const events = seen.get(traveler);
    if (s.actors[traveler].arcana?.questCount !== undefined) {
      settleSlots(s, traveler);
      continue;
    }
    if (events?.price && sells(before, traveler)) {
      const record = recordFor(s, traveler);
      record.paid = true;
      record.offer = events.price.locationId ?? s.actors[LISTENER].place;
      events.price.listenerEvent = { kind: "offer", offer: "spread" };
    }
    const person = s.actors[traveler], record = person.arcana;
    if (record?.foolAt && !record.foolPath && record.level === 1 &&
        !record.sale && !record.need && !choosing(person) && slotsUsed(person) < MAX_HELD &&
        !pathChoices(s, traveler).length && nextSpread(s, traveler).length)
      record.sale = true;
    settleSlots(s, traveler);
    const tell = (text, detail) =>
      say?.(text, {
        kind: "narration",
        actorId: LISTENER,
        cast: [LISTENER, traveler],
        witnesses: [LISTENER, traveler],
        consequence: true,
        ...detail,
      });
    if (unlocks(s, traveler)) turnOver(s, traveler);
    else if (events?.visit && called(s, traveler) && pathChoices(s, traveler).length) laySpread(s, traveler, tell);
    else if (events?.visit && called(s, traveler))
      visit(s, traveler, events.visit, tell);
    if (record?.dreamt && !levelDue(s, traveler)) delete record.dreamt;
  }
  return s;
}

const validList = (list) =>
  Array.isArray(list) &&
  list.length <= 64 &&
  list.every(
    (id, i) => typeof id === "string" && id && (i === 0 || list[i - 1] < id),
  );
const plainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function validSlot(slot) {
  if (!plainObject(slot)) return false;
  const card = cardOf(slot.card);
  if (
    !card ||
    !Object.keys(slot).every((key) =>
      ["base", "bind", "bonus", "card", "choice", "done", "dream", "face", "scale", "tierLevel"].includes(key),
    ) ||
    !["up", "down", "locked", "reward"].includes(slot.face) ||
    (slot.bonus !== undefined &&
      !(slot.bonus === true && ["up", "reward"].includes(slot.face))) ||
    (slot.choice !== undefined &&
      !(slot.choice === true && (slot.dream || slot.face !== "down") && slot.face !== "reward" && !slot.bonus)) ||
    (slot.dream !== undefined && slot.dream !== true) ||
    (slot.tierLevel !== undefined && !(slot.dream && TAROT_LEVELS.includes(slot.tierLevel) &&
      (slot.card !== STARTER || slot.tierLevel === 3))) ||
    (slot.done !== undefined &&
      !(slot.done === true && ["down", "reward"].includes(slot.face))) ||
    (slot.scale !== undefined && ![2, 3].includes(slot.scale))
  )
    return false;
  const roles = (card.roles || []).map((role) => role.name).sort();
  if (
    roles.length
      ? !plainObject(slot.bind) ||
        Object.keys(slot.bind).sort().join() !== roles.join() ||
        !Object.values(slot.bind).every((id) => typeof id === "string" && id)
      : slot.bind !== undefined
  )
    return false;
  const rising = [...new Set(risingIn(card).map((c) => c.of))].sort();
  if (card.id === STARTER && !rising.length && plainObject(slot.base) &&
    Object.keys(slot.base).length === 1 && Number.isSafeInteger(slot.base.visited) && slot.base.visited >= 0) return true;
  if (!rising.length) return slot.base === undefined;
  return (
    plainObject(slot.base) &&
    Object.keys(slot.base).sort().join() === rising.join() &&
    Object.values(slot.base).every((n) => Number.isSafeInteger(n) && n >= 0)
  );
}

const cardLimit = data.cards.length;
const validSpread = (spread, record) =>
  Array.isArray(spread) &&
  spread.length >= 1 &&
  spread.length <= (record.questCount === undefined ? 3 : cardLimit) &&
  spread.filter((slot) => slot?.choice).length <= 3 &&
  spread.every((slot) => !slot?.dream || record.questCount !== undefined) &&
  spread.every(validSlot) &&
  spread.every(slot => !slot.tierLevel || (record.tierTarots && !record.tierTarots[slot.tierLevel] &&
    spread.every(other => other === slot || other.tierLevel !== slot.tierLevel || (slot.choice && other.choice)))) &&
  new Set(spread.map((slot) => slot.card)).size === spread.length;
const validNeed = (need) =>
  Array.isArray(need) &&
  need.length >= 1 &&
  need.length <= 3 &&
  need.every(isArcanum) &&
  new Set(need).size === need.length;
const validDone = (done) => validList(done) && done.every(isArcanum);
const validLevel = (level) =>
  Number.isSafeInteger(level) && level >= 0 && level <= LEVEL_CAP;

export function installArcana(s) {
  for (const [traveler, actor] of Object.entries(s.actors || {})) {
    const record = actor?.arcana;
    if (!plainObject(record)) continue;
    delete record.held;
    delete record.dealt;
    delete record.base;
    const proved = Array.isArray(record.proved)
      ? record.proved.filter(isArcanum)
      : [];
    if (record.level === undefined && proved.length) {
      record.level = Math.min(LEVEL_CAP, proved.length);
      actor.upgrades = sorted([...(actor.upgrades || []), ...proved]);
    }
    if (record.level !== undefined && !validLevel(record.level))
      delete record.level;
    const owned = new Set(actor.upgrades || []);
    const needed = Array.isArray(record.need) ? record.need : [];
    if (record.foolAt === undefined && record.level === 1 && owned.has(STARTER) &&
      !proved.includes(STARTER) && !needed.length && !record.spread?.length &&
      !record.paid && !record.offer) record.foolAt = null;
    for (const slot of Array.isArray(record.spread) ? record.spread : []) {
      if (!plainObject(slot) || slot.dream) continue;
      const firstFool = slot.card === STARTER &&
        (record.level ?? proved.length) === 0 && needed.includes(slot.card);
      if (slot.face === "up" && firstFool && !proved.includes(slot.card))
        slot.face = "reward";
      else if (slot.face === "down" && owned.has(slot.card) && !firstFool) {
        slot.face = slot.done ? "reward" : "up";
        slot.bonus = true;
        if (Array.isArray(record.need)) {
          record.need = record.need.filter((id) => id !== slot.card);
          if (!record.need.length) delete record.need;
        }
        if (Array.isArray(record.done)) {
          record.done = record.done.filter((id) => id !== slot.card);
          if (!record.done.length) delete record.done;
        }
      } else if (slot.face === "up" && !slot.choice && !needed.includes(slot.card))
        slot.bonus = true;
    }
    if (record.spread !== undefined && !validSpread(record.spread, record))
      delete record.spread;
    const pending = record.spread?.filter(slot => slot.choice);
    if (pending?.length === 1 && pending[0].tierLevel === 3 &&
        pending[0].card === STARTER && pending[0].face === "up") {
      const [, ...alternatives] = dreamTierChoices(s, traveler, 3, pending[0]);
      record.spread.push(...alternatives);
    }
    const revealed = (record.spread || [])
      .filter((slot) => slot.face === "up" && !slot.choice && !slot.dream)
      .map((slot) => slot.card);
    if (revealed.length) collect(actor, revealed);
    if (record.need !== undefined && !validNeed(record.need))
      delete record.need;
    if (record.done !== undefined && !validDone(record.done))
      delete record.done;
    if (record.sale !== undefined && record.sale !== true) delete record.sale;
    if (record.paid !== undefined && record.paid !== true) delete record.paid;
    if (record.dreamt !== undefined && record.dreamt !== true) delete record.dreamt;
    if (!validOffer(record)) delete record.offer;
    if (record.paid && !record.offer && places[s.actors[LISTENER]?.place])
      record.offer = s.actors[LISTENER].place;
  }
  return s;
}

function validTarotMilestones(s, traveler, record) {
  const receipts = record.tierTarots;
  if (receipts === undefined) return record.tarotReflected === undefined;
  if (!plainObject(receipts) || record.questCount === undefined) return false;
  const level = arcanaLevel(s, traveler);
  const entries = Object.entries(receipts);
  const cards = tarotLevels(s, traveler);
  return entries.every(([at, card]) =>
    TAROT_LEVELS.includes(Number(at)) && at === String(Number(at)) && Number(at) <= level &&
    cards[card] >= 1 && (card !== STARTER || at === "3")) &&
    (!Array.isArray(record.spread) || record.spread.every(slot => !slot?.tierLevel || slot.tierLevel <= level)) &&
    new Set(Object.values(receipts)).size === entries.length &&
    (record.tarotReflected === undefined || (entries.length === TAROT_LEVELS.length &&
      Number.isSafeInteger(record.tarotReflected) && record.tarotReflected > 0 && record.tarotReflected <= s.turn));
}

export function validArcana(s) {
  return Object.entries(s.actors || {}).every(([id, actor]) => {
    const record = actor?.arcana;
    if (record === undefined) return true;
    if (!plainObject(record)) return false;
    const keys = Object.keys(record);
    const human = Boolean(humanAvatar(id));
    if (!human && (!Array.isArray(record.proved) || !record.proved.length || keys.some((k) => !["proved", "did", "cards", "level"].includes(k))))
      return false;
    return (
      keys.includes("did") &&
      keys.includes("proved") &&
      keys.every((key) =>
        [
          "firstFavor", "foolAt", "foolPath", "lastCards",
          "callers",
          "calls",
          "cards",
          "did",
          "done",
          "dreamt",
          "level",
          "need",
          "offer",
          "paid",
          "proved",
          "questCount",
          "readings",
          "sale",
          "spread",
          "tarotReflected",
          "tierTarots",
        ].includes(key),
      ) &&
      (record.calls === undefined ||
        (Number.isSafeInteger(record.calls) &&
          record.calls >= 1 &&
          record.calls <= CALLS)) &&
      (record.callers === undefined ||
        (validList(record.callers) &&
          record.callers.length >= 1 &&
          record.callers.length <= (record.calls ?? 0))) &&
      (record.sale === undefined || record.sale === true) &&
      (record.paid === undefined || record.paid === true) &&
      (record.dreamt === undefined || record.dreamt === true) &&
      (record.level === undefined || validLevel(record.level)) &&
      (record.cards === undefined ||
        (plainObject(record.cards) &&
          Object.entries(record.cards).every(
            ([card, n]) => isArcanum(card) && Number.isSafeInteger(n) && n >= 1 && n <= LEVEL_CAP,
          ))) &&
      (record.lastCards === undefined || (Array.isArray(record.lastCards) &&
        record.lastCards.length <= 3 && new Set(record.lastCards).size === record.lastCards.length &&
        record.lastCards.every((card) => isArcanum(card) && record.cards?.[card] >= 1))) &&
      validTarotMilestones(s, id, record) &&
      (record.spread === undefined || validSpread(record.spread, record)) &&
      (record.need === undefined || validNeed(record.need)) &&
      (record.done === undefined || validDone(record.done)) &&
      (record.questCount === undefined
        ? record.readings === undefined
        : Number.isSafeInteger(record.questCount) && record.questCount >= 1 &&
          record.questCount <= MAX_QUESTS && validLevel(record.readings) &&
          record.readings <= arcanaLevel(s, id)) &&
      validJourney(s, record) && validOffer(record) &&
      validList(record.did) &&
      validList(record.proved)
    );
  });
}

const validOffer = (record) => record.offer === undefined ||
  (typeof record.offer === "string" && Object.hasOwn(places, record.offer) &&
    (record.paid === true || ((record.level ?? record.proved?.length) === 0 &&
      !(Array.isArray(record.spread) && record.spread.some((slot) => slot.card === STARTER)))));
