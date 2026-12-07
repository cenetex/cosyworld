import { legalActions, play } from "../../v2/card-game/world.mjs";
import { packDefinition } from "../../v2/card-game/pack-registry.mjs";

const pack = () => packDefinition("greek-drama");
export const THEBES_ARGOS = "greek-war-thebes-argos";
export const ATHENS_SPARTA = "greek-war-athens-sparta";
export const warOf = (factions) =>
  pack().wars.find((war) => factions.every((id) => war.factions.includes(id))).id;
export const leaders = (id) =>
  pack()
    .wars.find((war) => war.id === id)
    .factions.map((faction) => pack().factions[faction].leader);

export function standAt(world, place, actor = "vale") {
  world.actors[actor].place = place;
  if (!world.actors[actor].visited.includes(place))
    world.actors[actor].visited.push(place);
  return world;
}

export function playWhere(world, pick, actor = "vale") {
  const action = legalActions(world, actor).find(pick);
  if (!action)
    throw new Error(`No such play at ${world.actors[actor].place}, turn ${world.turn}`);
  const result = play(world, action, world.revision, actor);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

export function waitUntil(world, ready, actor = "vale", limit = 12) {
  for (let i = 0; i < limit && !ready(world); i++)
    world = playWhere(world, (a) => a.kind === "wait" && !a.sleep, actor);
  return world;
}

export const warBoughId = (id) =>
  pack().wars.find((war) => war.id === id).item;

export function takeBough(world, id, actor = "vale") {
  const [offerer] = leaders(id);
  const bough = warBoughId(id);
  const at = world.actors[offerer].place;
  let s = world;
  if (s.items[bough].holder === actor) return s;
  if (s.items[bough].holder === offerer || s.items[bough].holder === at) {
    s = standAt(s, at, actor);
    for (let i = 0; i < 4 && s.items[bough].holder !== actor; i++) {
      s = waitUntil(s, (w) => legalActions(w, actor).some((a) => a.kind === "talk" && a.target === offerer), actor);
      s = playWhere(s, (a) => a.kind === "talk" && a.target === offerer, actor);
    }
    if (s.items[bough].holder !== actor) throw new Error(`${offerer} never offered ${bough}`);
    return s;
  }
  const holder = s.items[bough].holder;
  if (s.actors[holder]) {
    s = standAt(s, s.actors[holder].place, actor);
    s = waitUntil(s, (w) => legalActions(w, actor).some((a) => a.kind === "ask" && a.target === holder && a.item === bough), actor);
    return playWhere(s, (a) => a.kind === "ask" && a.target === holder && a.item === bough, actor);
  }
  s = standAt(s, holder, actor);
  return playWhere(s, (a) => a.kind === "take" && a.item === bough, actor);
}

export function givePeace(world, id, actor = "vale") {
  const [, receiver] = leaders(id);
  const bough = warBoughId(id);
  const gives = (a) => a.kind === "give" && a.target === receiver && a.item === bough;
  let s = standAt(world, world.actors[receiver].place, actor);
  s = waitUntil(s, (w) => legalActions(w, actor).some(gives), actor);
  return playWhere(s, gives, actor);
}

export function endWar(world, id, actor = "vale") {
  if (world.packs["greek-drama"].peace.includes(id)) return world;
  const back = world.actors[actor].place;
  let s = world;
  const bough = warBoughId(id);
  if (s.items[bough].holder !== actor) s = takeBough(s, id, actor);
  return standAt(givePeace(s, id, actor), back, actor);
}
