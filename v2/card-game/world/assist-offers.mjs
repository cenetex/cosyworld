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
  const add = (kind, source, want) => {
    if (want.kind === "person" && want.step?.verb === "bring" && want.step.to === actor) return;
    if (lostOf(s, want) || (kind !== "route" && questMet(s, actor, want)) ||
        heldOf(player).some((w) => sameQuest(w, want))) return;
    const shared = kind === "avatar" && want.step?.verb === "lay";
    if (offers.some(o => !(shared && o.kind === "avatar") && sameQuest(o.want, want))) return;
    const type = kind === "avatar" ? "resident" : kind === "route" ? "place" : kind;
    offers.push({ kind, source, want: { ...want, from: offerId(type, source) } });
  };

  for (const id of Object.keys(s.actors).sort()) {
    const resident = s.actors[id];
    if (resident.place !== here || humanAvatar(id) || !(resident.trust?.[actor] >= 2)) continue;
    const offer = residentOffer(s, actor, id);
    if (offer) add("avatar", id, offer.want);
  }

  for (const item of carried(s, actor).sort()) {
    const home = things[item]?.home ?? things[item]?.holder;
    if (!Object.hasOwn(places, home) || home === here || !entityActive(s, home) ||
        !available(item) || placeMet(s, home).includes(item)) continue;
    const want = {
      ...newWant("item", item, s.turn),
      story: true,
      step: { verb: "bring", at: home },
    };
    if (!closedAny(player, want) && route(here, home)) add("item", item, want);
  }

  const place = placeOffer(s, actor);
  if (place) {
    const [item] = place.want.step.items;
    if (available(item) && !placeMet(s, here).includes(item)) {
      const at = itemPlace(s, item);
      if (route(here, at) && route(at, here)) add("place", here, place.want);
    }
  }
  if (!offers.some((o) => o.kind === "place") && explorationStep(s, actor, here))
    add("route", here, newWant("place", here, s.turn));
  return offers;
}
