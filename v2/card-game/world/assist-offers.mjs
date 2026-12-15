import { controlledByHuman, currentActor, humanAvatar } from "../human-cast.mjs";
import { usedUp } from "../item-use.mjs";
import { departureWaits, entityActive } from "../pack-registry.mjs";
import { isCourse } from "../pack-transport.mjs";
import { crossingBetween } from "../pack-rules.mjs";
import { closedAny, heldOf, lostOf, newWant, questMet, sameQuest } from "../want.mjs";
import { places, things } from "./catalog.mjs";
import { exits } from "./geography.mjs";
import { carried, itemPlace } from "./items.mjs";
import { offerId, placeMet, placeOffer, residentOffer } from "./offers.mjs";
import { itemDesireOf, placeDesireOf } from "./ecosystem.mjs";
import { packBlocksMove } from "./pack-hooks.mjs";
import { routeBetween } from "./routing.mjs";

export function walkTargets(s, actor) {
  const here = s.actors[actor].place;
  return [...new Set(exits(s, here, actor))].filter(to => {
    const guides = crossingBetween(here, to, s)?.guides;
    return to !== here && entityActive(s, to) && (!guides || guides.includes(actor)) &&
      !isCourse(s, here, to, actor) && !departureWaits(s, actor, to) &&
      !packBlocksMove(s, here, to, actor);
  });
}

export function explorationStep(s, actor, source, legal = null) {
  const player = s.actors[actor], start = player.place;
  const visited = new Set([...player.visited, source]);
  const first = new Map([[start, null]]), queue = [start];
  for (const here of queue) {
    const world = here === start ? s :
      { ...s, actors: { ...s.actors, [actor]: { ...player, place: here } } };
    for (const to of walkTargets(world, actor)) {
      if (first.has(to) || (here === start && legal && !legal.has(to))) continue;
      const step = first.get(here) ?? to;
      first.set(to, step);
      if (visited.has(to)) queue.push(to);
      else if (routeBetween(s, to, source, actor)) return step;
    }
  }
  return null;
}

// Check only when offering new help. A journey can outlast the trust that opened it.
export function hasResidentTrust(s, actor = currentActor(s)) {
  return Object.keys(s.actors).some(id =>
    s.actors[id].trust?.[actor] >= 1 && !humanAvatar(id) && entityActive(s, id));
}

export function sourceOffers(s, actor = currentActor(s)) {
  const player = s.actors[actor];
  if (!player || (actor !== currentActor(s) && !controlledByHuman(s, actor)) ||
      !hasResidentTrust(s, actor)) return [];
  const here = player.place, offers = [], reads = {};
  const route = (from, to) => routeBetween(s, from, to, actor, reads);
  const available = (item) => s.items[item] && !usedUp(s, item) && entityActive(s, item);
  const add = (kind, source, want, neural = false) => {
    if (want.kind === "person" && want.step?.verb === "bring" && want.step.to === actor) return;
    if (lostOf(s, want) || (kind !== "route" && questMet(s, actor, want)) ||
        heldOf(player).some((w) => sameQuest(w, want))) return;
    const shared = kind === "avatar" && want.step?.verb === "lay";
    if (offers.some(o => !(shared && o.kind === "avatar") && sameQuest(o.want, want))) return;
    const type = kind === "avatar" ? "resident" : kind === "route" ? "place" : kind;
    offers.push({ kind, source, want: { ...want, from: offerId(type, source) }, ...(neural ? { neural: true } : {}) });
  };

  for (const id of Object.keys(s.actors).sort()) {
    const resident = s.actors[id];
    if (resident.place !== here || humanAvatar(id) || !(resident.trust?.[actor] >= 2)) continue;
    const offer = residentOffer(s, actor, id);
    if (offer) add("avatar", id, offer.want);
  }

  for (const item of carried(s, actor).sort()) {
    if (!available(item)) continue;
    const home = things[item]?.home ?? things[item]?.holder;
    let offered = false;
    if (Object.hasOwn(places, home) && home !== here && entityActive(s, home) &&
        !placeMet(s, home).includes(item)) {
      const want = { ...newWant("item", item, s.turn), story: true, step: { verb: "bring", at: home } };
      if (!closedAny(player, want) && route(here, home)) { add("item", item, want); offered = true; }
    }
    if (offered) continue;
    const d = itemDesireOf(s, item);
    if (!d?.target) continue;
    if (d.kind === "visit" && Object.hasOwn(places, d.target) && d.target !== here && entityActive(s, d.target)) {
      const want = { ...newWant("item", item, s.turn), story: true, step: { verb: "bring", at: d.target } };
      if (!closedAny(player, want) && route(here, d.target)) add("item", item, want, true);
    } else if (d.kind === "holder" && Object.hasOwn(s.actors, d.target) && d.target !== actor &&
        !humanAvatar(d.target) && !s.actors[d.target].fate && entityActive(s, d.target) &&
        !things[item]?.office && !things[item]?.requires?.length) {
      const targetAt = s.actors[d.target].place;
      const want = { ...newWant("item", item, s.turn), story: true, step: { verb: "give", to: d.target } };
      if (!closedAny(player, want) && (targetAt === here || route(here, targetAt))) add("item", item, want, true);
    }
  }

  const place = placeOffer(s, actor);
  if (place) {
    const [item] = place.want.step.items;
    if (available(item) && !placeMet(s, here).includes(item)) {
      const at = itemPlace(s, item);
      if (route(here, at) && route(at, here)) add("place", here, place.want);
    }
  }
  if (!offers.some((o) => o.kind === "place")) {
    if (explorationStep(s, actor, here)) {
      add("route", here, newWant("place", here, s.turn));
    } else {
      const pd = placeDesireOf(s, here);
      const item = pd?.kind === "item" && !pd.classic ? pd.target : null;
      if (item && available(item) && !things[item]?.office && !things[item]?.requires?.length &&
          !things[item]?.locked && !things[item]?.sealed && !placeMet(s, here).includes(item)) {
        const at = itemPlace(s, item);
        const want = { ...newWant("place", here, s.turn), story: true, step: { verb: "lay", items: [item] } };
        if (at && at !== here && !closedAny(player, want) && route(here, at) && route(at, here))
          add("place", here, want, true);
      }
    }
  }
  return offers;
}
