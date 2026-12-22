import { dormant, entityActive, neverBack, packOf, packPeople, transports } from "../pack-registry.mjs";
import { packDiscovered, runHash } from "../pack-rules.mjs";
import { usedUp } from "../item-use.mjs";
import { arcanaLevel, LISTENER, owesGiving, recordOf, selling } from "./arcana-record.mjs";
import { rootHolder } from "./items.mjs";
import { applyDeathCurse } from "./prophecy.mjs";
import { controlledByHuman, currentActor, humanAvatar } from "../human-cast.mjs";
import {
  MAX_HELD,
  PLACE_FROM,
  closedAny,
  closedBy,
  heldOf,
  holdQuest,
  releaseQuest,
  lostOf,
  slotsUsed,
  newWant,
  questMet,
  sameQuest,
} from "../want.mjs";
import { questFactId } from "../knowledge.mjs";
import { recalled } from "../quest-recall.mjs";
import { questFor, toldWant } from "../talk-quest.mjs";
import { revealed } from "../want-talk.mjs";
import { boxDefs, boxIdOpen, boxWant, creditOpened, shutBoxesAt } from "./boxes.mjs";
import { coordinateEntityActive } from "./elysium-coordinates.mjs";
import { nameOf, people, places, theName, things } from "./catalog.mjs";

export const OFFER_KINDS = ["box", "resident", "home", "listener", "place"];
export const offerId = (kind, source) =>
  kind === "place" ? `${PLACE_FROM}${source}` : `quest:${kind === "resident" ? "from" : kind}:${source}`;
export const isOfferId = (id) => typeof id === "string" && id.startsWith("quest:");

const boxQuest = (s, { kind, target, step, lit }) => ({
  kind,
  target,
  since: s.turn,
  refusals: 0,
  story: true,
  ...(step ? { step: { ...step } } : {}),
  ...(lit === undefined ? {} : { lit }),
});

const isPlayer = (s, actor) =>
  actor === currentActor(s) || controlledByHuman(s, actor);

const stands = (s, actor, kind, source, want) => {
  const a = s.actors[actor],
    id = offerId(kind, source);
  return Boolean(
    want &&
      !lostOf(s, want) &&
      !closedBy(a, id, want) &&
      !closedAny(a, want) &&
      !heldOf(a).some((held) => sameQuest(held, want)),
  );
};
const ownDoor = (box, actor) =>
  box.kind === "crossing" && actor !== "vale" && box.id === humanAvatar(actor)?.home?.id;

export function boxOffer(s, source, actor = currentActor(s)) {
  const a = s.actors[actor];
  if (!a || !isPlayer(s, actor)) return null;
  const box = shutBoxesAt(s, a.place, actor).find((shut) => shut.id === source);
  const goal = box && !ownDoor(box, actor) && boxWant(s, box, actor);
  const want = goal && !doomGoal(s, goal) && boxQuest(s, goal);
  if (!stands(s, actor, "box", source, want)) return null;
  return { id: offerId("box", source), kind: "box", source, want, full: slotsUsed(a) >= MAX_HELD };
}

export function freshBoxQuest(before, source, actor) {
  const want = boxOffer(before, source, actor)?.want;
  return want && before.turn > 0 && !questMet(before, actor, want) ? want : null;
}

export const placeMet = (s, place) =>
  s.placeMet && Object.hasOwn(s.placeMet, place) ? s.placeMet[place] : [];
export function looseThings(s) {
  const wanted = new Set(
    Object.entries(s.actors)
      .filter(([id]) => !humanAvatar(id))
      .flatMap(([, a]) => [a.want?.target, ...(a.want?.step?.items || [])]),
  );
  const aboard = new Set(Object.values(transports).map((t) => t.place));
  const loose = (at) => !s.items[at] && !s.actors[at] && !aboard.has(at);
  const out = {};
  for (const id of Object.keys(s.items).sort()) {
    const place = things[id]?.holder;
    if (
      Object.hasOwn(places, place) &&
      s.items[id].holder !== place &&
      loose(s.items[id].holder) &&
      !things[id].locked &&
      !things[id].sealed &&
      !things[id].startsUsed &&
      !wanted.has(id) &&
      !placeMet(s, place).includes(id) &&
      entityActive(s, id) &&
      !neverBack(s, id) &&
      !usedUp(s, id)
    )
      (out[place] ??= []).push(id);
  }
  return out;
}
export function placeWant(s, place) {
  const item = s.placeCard?.[place] ?? looseThings(s)[place]?.[0];
  return item
    ? {
        ...newWant("place", place, s.turn),
        story: true,
        step: { verb: "lay", items: [item] },
      }
    : null;
}
export function validPlaceMet(s) {
  if (s.placeMet === undefined) return true;
  const entries =
    s.placeMet && typeof s.placeMet === "object" && !Array.isArray(s.placeMet)
      ? Object.entries(s.placeMet)
      : null;
  return Boolean(
    entries?.length &&
      entries.every(
        ([place, items]) =>
          Object.hasOwn(places, place) &&
          Array.isArray(items) &&
          items.length >= 1 &&
          new Set(items).size === items.length &&
          items.every((id) => things[id]?.holder === place),
      ),
  );
}
export function placeOffer(s, actor = currentActor(s)) {
  const a = s.actors[actor];
  if (!a || !isPlayer(s, actor) || !Object.hasOwn(places, a.place)) return null;
  const want = placeWant(s, a.place);
  if (!stands(s, actor, "place", a.place, want)) return null;
  return {
    id: offerId("place", a.place),
    kind: "place",
    source: a.place,
    want,
    full: slotsUsed(a) >= MAX_HELD,
  };
}

export function dropOpenedBoxQuests(s) {
  for (const [actor, a] of Object.entries(s.actors))
    for (const held of heldOf(a))
      if (held.from?.startsWith("quest:box:") && boxIdOpen(s, held.from.slice(10), actor))
        releaseQuest(a, held);
}
export function settleQuests(s) {
  dropOpenedBoxQuests(s);
  for (const actor of Object.keys(s.actors).sort()) {
    if (
      !(actor === currentActor(s) || controlledByHuman(s, actor)) ||
      !entityActive(s, actor)
    )
      continue;
    for (const offer of questOffers(s, actor)) {
      if (offer.kind === "box") continue;
      if (heldOf(s.actors[actor]).some((held) => sameQuest(held, offer.want)))
        continue;
      if (!holdQuest(s, actor, offer.want, offer.id)) break;
    }
  }
}

export function questOffers(s, actor = currentActor(s)) {
  const a = s.actors[actor];
  if (!a || !isPlayer(s, actor)) return [];
  const full = slotsUsed(a) >= MAX_HELD;
  const here = a.place,
    out = [];
  const add = (kind, source, want) => {
    if ((full && kind !== "listener") || !stands(s, actor, kind, source, want)) return;
    out.push({ id: offerId(kind, source), kind, source, want });
  };
  const home = humanAvatar(actor)?.home;
  for (const box of shutBoxesAt(s, here, actor)) {
    if (ownDoor(box, actor))
      add(
        "home",
        box.id,
        {
          ...newWant("item", humanAvatar(actor).item.id, s.turn),
          story: true,
          step: { verb: "bring", at: home.id },
        },
      );
    else {
      const goal = boxWant(s, box, actor);
      if (goal && !doomGoal(s, goal)) add("box", box.id, boxQuest(s, goal));
    }
  }
  if (
    (selling(s, actor) || owesGiving(s, actor)) &&
    s.actors[LISTENER]?.place === here &&
    entityActive(s, LISTENER) &&
    !Object.values(s.items).some((item) => item.holder === actor)
  )
    for (const target of fetchPool(s, actor))
      add("listener", target, {
        ...newWant("item", target, s.turn),
        story: true,
        step: { verb: "give", to: LISTENER },
      });
  return out;
}

const doomGoal = (s, goal) =>
  goal?.kind === "item" && !goal.step && packPeople[s.items[goal.target]?.holder]?.doomCard === goal.target
    ? goal.target
    : null;
const curseOf = (s, goal) => {
  const card = doomGoal(s, goal);
  return card && !usedUp(s, card) ? card : null;
};
export function curseOffer(s, actor, source) {
  const a = s.actors[actor];
  if (!a || !isPlayer(s, actor)) return null;
  if (!boxDefs(s).some((def) => def.at === a.place && def.id === source)) return null;
  const box = shutBoxesAt(s, a.place, actor).find((shut) => shut.id === source);
  const card = box && curseOf(s, boxWant(s, box, actor));
  return card ? { card, fate: "death" } : null;
}
// The table asks this of every card in one tap, so the answer lasts that long.
let cursed = null;
export function cursedHere(s, actor) {
  const place = s.actors[actor]?.place;
  if (cursed?.s === s && cursed.revision === s.revision && cursed.actor === actor && cursed.place === place)
    return cursed.ids;
  if (!cursed) Promise.resolve().then(() => { cursed = null; });
  const ids = new Set(shutBoxesAt(s, place, actor).map((box) => box.id).filter((id) => curseOffer(s, actor, id)));
  cursed = { s, revision: s.revision, actor, place, ids };
  return ids;
}
export function boxAccepts(s, actor, offer) {
  const take = (box, text, extra = {}) => {
    const action = offer("accept", actor, null, null, text, []);
    return { ...action, box, ...extra, key: `${action.key}box:${box}` };
  };
  const cursed = shutBoxesAt(s, s.actors[actor]?.place, actor)
    .map((box) => [box.id, curseOffer(s, actor, box.id)])
    .filter(([, c]) => c)
    .map(([box, { card }]) =>
      take(box, `${nameOf(actor)} takes ${theName(card)}.`, { curse: card, label: `Take ${theName(card)}` }));
  return cursed;
}
export function acceptCurse(before, s, actor, box, say) {
  const card = curseOffer(before, actor, box)?.card,
    prophet = s.items[card]?.holder;
  const text = dormant(s, prophet)
    ? `${nameOf(actor)} takes ${theName(card)} at the gate.`
    : `${nameOf(actor)} takes ${theName(card)} from ${nameOf(prophet)}.`;
  applyDeathCurse(s, actor, prophet, card);
  s.opened ??= {};
  s.opened[box] = [...new Set([...(s.opened[box] || []), actor])].sort();
  creditOpened(before, s, actor);
  say(text, { kind: "action", verb: "accept", actorId: actor, targetId: prophet, witnesses: [actor], consequence: true });
}

function heardFromAnother(s, actor, them) {
  const want = s.actors[them]?.want;
  if (!want) return false;
  const id = questFactId(them, want);
  const teller = s.knowledge?.known?.[actor]?.[id]?.teller;
  return teller && teller !== them && recalled(s, actor).includes(id);
}

export function residentOffer(s, actor, them, allowRelay = false) {
  const a = s.actors[actor];
  if (
    !a ||
    !them ||
    !isPlayer(s, actor) ||
    !people[them] ||
    (s.actors[them]?.place !== a.place && !(allowRelay && heardFromAnother(s, actor, them))) ||
    !entityActive(s, them) ||
    !toldWant(s, actor, them) ||
    !revealed(s, them, s.actors[them].want, actor)
  )
    return null;
  const id = offerId("resident", them),
    want = questFor(s, them, s.actors[them].want, actor);
  if (!stands(s, actor, "resident", them, want)) return null;
  return { id, kind: "resident", source: them, want, full: slotsUsed(a) >= MAX_HELD };
}

export function acceptQuestOffer(s, actor, action, log) {
  s.polynicesRitual.acceptedBy.push(actor);
  log(s, "World", action.text, { kind: "action", verb: "accept", actorId: actor, targetId: action.target, witnesses: [actor] });
}
export function lockedOffer(s, actor, them) {
  const a = s.actors[actor],
    want = s.actors[them]?.want;
  if (
    !a ||
    !isPlayer(s, actor) ||
    !people[them] ||
    them === actor ||
    s.actors[them].place !== a.place ||
    !entityActive(s, them) ||
    !revealed(s, them, want) ||
    toldWant(s, actor, them)
  )
    return null;
  const quest = questFor(s, them, want, actor);
  return quest && stands(s, actor, "resident", them, quest) ? { kind: "resident", source: them } : null;
}
export const residentOffers = (s, actor = currentActor(s)) =>
  Object.keys(s.actors)
    .sort()
    .map((them) => residentOffer(s, actor, them))
    .filter(Boolean);

function fetchPool(s, actor) {
  const level = arcanaLevel(s, actor);
  const order = (ids) =>
    ids
      .map((id) => [runHash(s, `listener-fetch:${actor}:${level}:${id}`), id])
      .sort(([x, a], [y, b]) => x - y || (a < b ? -1 : 1))
      .map(([, id]) => id);
  const known = (id) => {
    const pack = packOf(id);
    return !pack || packDiscovered(s, pack.id);
  };
  const wanted = (active) =>
    new Set(
      Object.entries(s.actors)
        .filter(
          ([id, a]) =>
            !humanAvatar(id) &&
            a.want?.kind === "item" &&
            (!active || entityActive(s, id)),
        )
        .map(([, a]) => a.want.target),
    );
  const fits = (id) =>
    Object.hasOwn(s.items, id) &&
    coordinateEntityActive(s, id) &&
    !neverBack(s, id) &&
    !usedUp(s, id) &&
    ![actor, LISTENER].includes(rootHolder(s, id));
  const near = wanted(true),
    far = wanted(false);
  const ids = Object.keys(s.items);
  const tiers = [
    ids.filter((id) => near.has(id) && known(id)),
    ids.filter((id) => entityActive(s, id) && known(id)),
    ids.filter((id) => far.has(id)),
    ids,
  ];
  const pool = [];
  for (const tier of tiers)
    for (const id of order(tier.filter(fits)))
      if (pool.length < 3 && !pool.includes(id)) pool.push(id);
  return pool;
}

export function offer(kind, actor, item, target, text, cards) {
  return {
    kind,
    actor,
    item,
    target,
    text,
    cards,
    key: [kind, actor, item || "", target || ""].join(":"),
  };
}
