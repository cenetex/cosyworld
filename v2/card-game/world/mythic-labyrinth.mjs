import forest from "../forest.json" with { type: "json" };
import { currentActor } from "../human-cast.mjs";
import { entityActive, packPeople, packPlaces, packThings } from "../pack-registry.mjs";
import { entityTierOf } from "./ecosystem.mjs";
import { rootHolder } from "./items.mjs";

const ensureLab = (s) => ((s.mythic ??= {}).labyrinth ??= {});
const labOf = (s) => s?.mythic?.labyrinth;
const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const hasPlace = (id) => Object.hasOwn(forest.places, id) || Object.hasOwn(packPlaces, id);
const nameOf = (id) =>
  forest.places[id]?.name || packPlaces[id]?.name || forest.people[id]?.name || packPeople[id]?.name ||
  forest.things[id]?.name || packThings[id]?.name || id;
const LAB_KEYS = new Set(["tributes", "mazes", "beasts"]);
const TRIBUTE_KEYS = new Set(["vassalPlace", "overlord", "period", "lastTurn", "demanded"]);
const MAZE_KEYS = new Set(["threadItem", "exitTo"]);
const hasKeys = (obj, allowed) => isObj(obj) && Object.keys(obj).every((k) => allowed.has(k));
const fallenLair = (s, lab, placeId) =>
  Object.entries(lab.beasts ?? {}).some(([bid, b]) => b.lair === placeId && Boolean(s.actors?.[bid]?.fate));

export function registerTribute(s, placeId, { vassalPlace, overlord, period = 1, lastTurn, demanded } = {}) {
  return ((ensureLab(s).tributes ??= {})[placeId] = {
    vassalPlace, period, lastTurn: lastTurn ?? s.turn ?? 0,
    ...(overlord !== undefined ? { overlord } : {}),
    ...(demanded !== undefined ? { demanded } : {}),
  });
}

export function registerMaze(s, placeId, { threadItem, exitTo } = {}) {
  return ((ensureLab(s).mazes ??= {})[placeId] = { threadItem, exitTo });
}

export function registerBeast(s, actorId, lair) {
  return ((ensureLab(s).beasts ??= {})[actorId] = { lair });
}
export const beastLairOf = (s, actorId) => s?.mythic?.labyrinth?.beasts?.[actorId]?.lair ?? null;

export function tributeDesireForPlace(s, placeId) {
  const lab = labOf(s), t = lab?.tributes?.[placeId];
  if (!t || fallenLair(s, lab, placeId)) return null;
  const okVictim = (id) => Boolean(s.actors?.[id] && !s.actors[id].fate && !id.startsWith("fate-") && entityActive(s, id));
  const due = (s.turn ?? 0) - t.lastTurn >= t.period;
  const target = (t.demanded && okVictim(t.demanded) ? t.demanded : null) ??
    (due ? Object.keys(s.actors ?? {}).sort().find((id) =>
      id !== t.overlord && !lab.beasts?.[id] && s.actors[id]?.place === t.vassalPlace && okVictim(id)) ?? null : null);
  return target ? { kind: "visitor", target, predatory: true, tier: entityTierOf(s, target) } : null;
}

export function threadDesireForItem(s, itemId) {
  const mazes = labOf(s)?.mazes;
  if (!mazes || !s?.items?.[itemId]) return null;
  const actor = s.actors?.[rootHolder(s, itemId)];
  const maze = actor && !actor.fate ? mazes[actor.place] : null;
  if (!maze || maze.threadItem !== itemId || !hasPlace(maze.exitTo) || !entityActive(s, maze.exitTo)) return null;
  return { kind: "visit", target: maze.exitTo, guiding: true, tier: entityTierOf(s, maze.exitTo) };
}

export function mazeBlocksExit(s, placeId, to, actor) {
  const lab = labOf(s), maze = lab?.mazes?.[placeId];
  if (!maze || to !== maze.exitTo) return false;
  return !(actor && (lab.beasts?.[actor]?.lair === placeId || rootHolder(s, maze.threadItem) === actor));
}

export function beastTargetInLair(s, actorId, okTarget = null) {
  const lab = labOf(s), beast = lab?.beasts?.[actorId], self = s?.actors?.[actorId];
  if (!beast || !self || self.fate || self.place !== beast.lair) return null;
  const overlord = lab.tributes?.[beast.lair]?.overlord;
  const hold = s?.mythic?.odyssey?.holds?.[beast.lair];
  const offering = hold?.host === actorId && hold.releaseItem ? hold.releaseItem : null;
  return Object.keys(s.actors)
    .filter((id) => id !== actorId && !lab.beasts?.[id] && !id.startsWith("fate-") &&
      s.actors[id] && !s.actors[id].fate && s.actors[id].place === beast.lair && entityActive(s, id) &&
      (!offering || rootHolder(s, offering) !== id) &&
      (!okTarget || okTarget(id)))
    .sort((a, b) => Number(a === overlord) - Number(b === overlord) || a.localeCompare(b))[0] ?? null;
}

export function settleMythicLabyrinth(s, action, from) {
  const lab = labOf(s);
  if (!lab) return;
  if (lab.beasts && lab.tributes) {
    for (const [bid, b] of Object.entries(lab.beasts)) if (s.actors?.[bid]?.fate) delete lab.tributes[b.lair];
  }
  const actor = action?.actor, a = actor ? s.actors?.[actor] : null, here = a && !a.fate ? a.place : null;
  if (!here || !from || here === from) return;
  const arrived = [actor, ...(action.kind === "accompany" && s.actors?.[action.target]?.place === here ? [action.target] : [])];
  const maze = lab.mazes?.[here];
  if (maze) {
    for (const id of arrived) {
      if (lab.beasts?.[id]?.lair !== here && rootHolder(s, maze.threadItem) !== id) delete s.actors[id].returnTrail;
    }
  }
  const t = lab.tributes?.[here];
  if (t) {
    const due = (s.turn ?? 0) - t.lastTurn >= t.period;
    for (const id of arrived) {
      if (t.demanded === id) { t.lastTurn = s.turn ?? 0; delete t.demanded; break; }
      if (!t.demanded && due && id !== t.overlord && !lab.beasts?.[id]) { t.lastTurn = s.turn ?? 0; break; }
    }
  }
}

export function labyrinthNarrativeFacts(s, entityId) {
  const lab = labOf(s);
  if (!lab) return [];
  const out = [];
  const t = lab.tributes?.[entityId];
  if (t) {
    const d = tributeDesireForPlace(s, entityId);
    out.push(d
      ? `Predatory labyrinth demands tribute from ${nameOf(t.vassalPlace)}: ${nameOf(d.target)}.`
      : `Predatory labyrinth exacts tribute from ${nameOf(t.vassalPlace)} every ${t.period} turns.`);
  }
  const maze = lab.mazes?.[entityId];
  if (maze) {
    const viewer = currentActor(s);
    out.push(viewer && rootHolder(s, maze.threadItem) === viewer
      ? `${nameOf(maze.threadItem)} threads the labyrinth and guides the way out to ${nameOf(maze.exitTo)}.`
      : `The labyrinth scrambles every turn; without ${nameOf(maze.threadItem)}, the way out stays lost.`);
  }
  if (s.items?.[entityId]) {
    const guide = threadDesireForItem(s, entityId);
    if (guide) out.push(`The guiding thread pulls steadily toward ${nameOf(guide.target)} out of the labyrinth.`);
    else if (Object.values(lab.mazes ?? {}).some((m) => m.threadItem === entityId))
      out.push("A labyrinth thread able to hold true bearing through twisting passages.");
  }
  const beast = lab.beasts?.[entityId];
  if (beast) {
    const prey = beastTargetInLair(s, entityId);
    out.push(prey
      ? `Territorial beast of ${nameOf(beast.lair)} confronts intruder ${nameOf(prey)}.`
      : `Territorial beast stalks its lair at ${nameOf(beast.lair)}.`);
  }
  const actorPlace = s.actors?.[entityId]?.place;
  if (actorPlace && lab.mazes?.[actorPlace] && !beast) {
    const m = lab.mazes[actorPlace];
    out.push(rootHolder(s, m.threadItem) === entityId
      ? `Guided through the labyrinth by ${nameOf(m.threadItem)}.`
      : `Disoriented in the labyrinth without ${nameOf(m.threadItem)}.`);
  }
  return out;
}

export function validMythicLabyrinth(s) {
  const lab = labOf(s);
  if (lab === undefined) return true;
  if (!hasKeys(lab, LAB_KEYS)) return false;
  const turn = s.turn ?? 0;
  const validMap = (map, check) => map === undefined || (isObj(map) && Object.entries(map).every(([k, v]) => check(k, v)));
  return (
    validMap(lab.tributes, (p, t) =>
      hasPlace(p) && hasKeys(t, TRIBUTE_KEYS) &&
      typeof t.vassalPlace === "string" && hasPlace(t.vassalPlace) && t.vassalPlace !== p &&
      (t.overlord === undefined || (typeof t.overlord === "string" && Object.hasOwn(s.actors, t.overlord))) &&
      Number.isInteger(t.period) && t.period >= 1 &&
      Number.isSafeInteger(t.lastTurn) && t.lastTurn >= 0 && t.lastTurn <= turn &&
      (t.demanded === undefined || (typeof t.demanded === "string" && Object.hasOwn(s.actors, t.demanded)))) &&
    validMap(lab.mazes, (p, m) =>
      hasPlace(p) && hasKeys(m, MAZE_KEYS) &&
      typeof m.threadItem === "string" && Object.hasOwn(s.items, m.threadItem) &&
      typeof m.exitTo === "string" && hasPlace(m.exitTo) && m.exitTo !== p) &&
    validMap(lab.beasts, (id, b) =>
      Object.hasOwn(s.actors, id) && isObj(b) && Object.keys(b).length === 1 &&
      typeof b.lair === "string" && hasPlace(b.lair))
  );
}
