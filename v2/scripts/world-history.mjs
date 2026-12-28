import { createWorld, legalActions, play, seedRun, validateWorld } from "../card-game/world.mjs";
import { enableMotives } from "../card-game/motives.mjs";
import { fateAvatars, humanAvatarIds } from "../card-game/human-cast.mjs";
import { levelOf } from "../card-game/want.mjs";
import { levelTier } from "../card-game/level-tiers.mjs";
import { DOOM_WANTS } from "../card-game/world/prophecy.mjs";
import { residentForm } from "../card-game/world/forms.mjs";
import { rootHolder } from "../card-game/world/items.mjs";
import { boxDefs, boxOpen } from "../card-game/world/boxes.mjs";
import { DAY_TURNS, worldLife } from "../card-game/resident-home.mjs";
import { beginHistory } from "../card-game/world/history.mjs";
import { unbecome } from "../card-game/world/forms.mjs";
import { entityActive, packDefinition } from "../card-game/pack-registry.mjs";
import { trimPlace } from "../card-game/memory.mjs";
import forest from "../card-game/forest.json" with { type: "json" };

export const HISTORY_TURNS = 10 * DAY_TURNS;
export const HISTORY_SEEDS = [11, 23];
export const HISTORY_DAYS = [10, 60];
const humans = new Set(humanAvatarIds);
const openingCast = new Set([...humans, ...Object.keys(forest.initialState.actors)]);
const openingItems = new Set([...Object.keys(forest.initialState.items), ...Object.keys(forest.opening.items)]);
const thebes = packDefinition("greek-drama");
const protectedIds = new Set([...openingCast, ...openingItems, ...fateAvatars.map((a) => a.id),
  ...[thebes.avatars, thebes.items || {}, thebes.places].flatMap(Object.keys)]);
const thebesCast = Object.keys(thebes.avatars).filter((id) => !openingCast.has(id)).sort();
const FATED = ["xp", "level", "form", "primed", "doom", "curses", "fateCards", "foretold", "exile"];
const KEPT = new Set(["actors", "items", "memories", "placeMemory", "conversations", "knowledge", "placeCard", "ecosystem", "shapes", "turn", "revision", "eventSeq", "log"]);
const RESTING = new Set(["sanctuary", "waitSpeech", "slept", "sleeping"]);
let plain;
const plainWorld = () => (plain ??= createWorld());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const playerOf = (s) => s.playerActorId || "vale";

export function startWorld(seed) {
  return seedRun(enableMotives(createWorld({ opening: true })), seed);
}

const plainWait = (s) =>
  legalActions(s).find((a) => a.kind === "wait" && !a.sleep && !a.guards);

export function runHistory(start, turns = HISTORY_TURNS, scene = new Set()) {
  // Public appointments begin when players arrive. Preserve ordinary roaming
  // and the untouched first crossings during the pre-player simulation.
  const visits = worldLife.visits;
  worldLife.visits = false;
  try {
    return advanceHistory(start, turns, scene);
  } finally {
    worldLife.visits = visits;
  }
}

function advanceHistory(start, turns, scene) {
  const player = playerOf(start);
  let s = start, seen = s.eventSeq;
  while (s.turn < turns) {
    const done = play(s, plainWait(s), s.revision);
    if (!done.ok) throw new Error(done.error);
    s = done.state;
    const here = s.actors[player].place;
    for (const e of s.log)
      if (e.seq >= seen && (humans.has(e.actorId) || e.locationId === here || (e.witnesses || []).some((id) => humans.has(id))))
        scene.add(e.seq);
    seen = s.eventSeq;
  }
  return { end: s, scene };
}

const residentsOf = (s) => Object.keys(s.actors).filter((id) => !protectedIds.has(id)).sort();
const protectedRoot = (s, id) => protectedIds.has(id) || protectedIds.has(rootHolder(s, id));
const keptKnowledge = (start, end) => {
  const known = { ...(start.knowledge?.known || {}) };
  for (const [id, facts] of Object.entries(end.knowledge?.known || {}))
    if (!protectedIds.has(id)) known[id] = facts;
  const used = new Set(Object.values(known).flatMap((facts) => Object.keys(facts)));
  const facts = Object.fromEntries(Object.entries(end.knowledge?.facts || {}).filter(([id]) => used.has(id)));
  return { ...end.knowledge, known, facts, pending: start.knowledge?.pending };
};
const keptTalks = (end) =>
  (end.conversations || []).filter((row) => !row.actors.some((id) => protectedIds.has(id)));
const openBoxes = (s, actor) =>
  boxDefs().filter((def) => boxOpen(s, def, actor)).map((def) => `${def.kind}:${def.at}:${def.id}`).sort();
const without = (actor, keys) =>
  Object.fromEntries(Object.entries(actor || {}).filter(([k]) => !keys.has(k)));

export function score(start, end) {
  const n = { xp: 0, levels: 0, wants: 0, trust: 0, moved: 0 };
  const changed = new Set();
  for (const id of residentsOf(end).filter((id) => start.actors[id])) {
    const a = end.actors[id], b = start.actors[id];
    const gain = Math.max(0, (a.xp || 0) - (b.xp || 0));
    const up = Math.max(0, (levelOf(end, id) || 0) - (levelOf(start, id) || 0));
    const want = same(a.want?.target, b.want?.target) ? 0 : 1;
    const moves = residentsOf(end).reduce((t, o) => t + Math.abs((a.trust?.[o] || 0) - (b.trust?.[o] || 0)), 0);
    n.xp += gain, n.levels += up, n.wants += want, n.trust += moves;
    if (gain || up || want || moves) changed.add(id);
  }
  for (const id of Object.keys(end.items))
    if (start.items[id] && !protectedRoot(start, id) && !protectedRoot(end, id) && rootHolder(start, id) !== rootHolder(end, id))
      n.moved++, changed.add(rootHolder(end, id));
  const total = n.xp + 5 * n.levels + n.wants + 2 * n.trust + 3 * n.moved + 2 * changed.size;
  const thebes = thebesCast.filter((id) => start.actors[id] && end.actors[id])
    .reduce((t, id) => t + Math.max(0, (levelOf(end, id) || 0) - (levelOf(start, id) || 0)), 0);
  return { ...n, residents: changed.size, thebes, total };
}

const ATOMIC = new Set(["want", "gaveUp", "stay", "glimpse", "doom"]);
const diff = (a, b, path, out) => {
  if (same(a, b)) return out;
  if (
    a && b && typeof a === "object" && typeof b === "object" &&
    !Array.isArray(a) && !Array.isArray(b) &&
    !ATOMIC.has(path.at(-1)) && !["itemDesire", "placeDesire"].includes(path.at(-2))
  ) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)]))
      diff(a[key], b[key], [...path, key], out);
    return out;
  }
  out.push(b === undefined ? [path] : [path, b]);
  return out;
};

const rearmed = (end, id, a) => {
  const out = { ...a }, level = levelOf(end, id);
  if (a.doom) out.doom = { ...a.doom, turn: end.turn, remaining: DOOM_WANTS };
  return out;
};

export function changes(start, end, scene) {
  const out = [];
  const guarded = new Set([...protectedIds, start.actors[playerOf(start)].place]);
  for (const id of residentsOf(end)) {
    const a = end.actors[id], was = start.actors[id];
    const kept = [start, plainWorld()].every((s) => entityActive(s, a.place)) ? a : { ...a, place: was.place, stay: was.stay };
    diff(without(was, RESTING), without(rearmed(end, id, kept), RESTING), ["actors", id], out);
  }
  for (const id of thebesCast) {
    const was = start.actors[id], now = end.actors[id];
    if (!was || !now) continue;
    const fated = { ...was };
    for (const key of FATED)
      if (Object.hasOwn(now, key)) fated[key] = now[key];
      else delete fated[key];
    diff(was, rearmed(end, id, fated), ["actors", id], out);
  }
  for (const id of Object.keys(end.items).sort())
    if (!guarded.has(id) && !protectedRoot(start, id)) {
      const holder = end.items[id].holder, root = rootHolder(end, id);
      const place = end.actors[root]?.place ?? root;
      if ([start, plainWorld()].every((s) => entityActive(s, holder) && entityActive(s, root) && entityActive(s, place)))
        diff(start.items[id], end.items[id], ["items", id], out);
    }
  for (const place of Object.keys(end.placeMemory || {}).sort()) {
    if (guarded.has(place)) continue;
    const before = start.placeMemory?.[place] || [];
    const had = new Set(before.map((r) => r.seq));
    const added = end.placeMemory[place]
      .filter((r) => !had.has(r.seq) && !scene.has(r.seq))
      .map((r) => ({ ...r, witnesses: r.witnesses.filter((id) => !guarded.has(id)) }))
      .filter((r) => r.witnesses.length);
    if (added.length)
      out.push([["placeMemory", place], trimPlace([...before, ...added].sort((a, b) => a.seq - b.seq))]);
  }
  diff(start.knowledge, keptKnowledge(start, end), ["knowledge"], out);
  diff(start.placeCard, end.placeCard, ["placeCard"], out);
  diff(start.ecosystem, end.ecosystem, ["ecosystem"], out);
  diff(start.shapes, end.shapes, ["shapes"], out);
  if (!same(start.conversations || [], keptTalks(end))) out.push([["conversations"], keptTalks(end)]);
  out.push([["turn"], end.turn], [["revision"], end.revision], [["eventSeq"], end.eventSeq]);
  return out;
}

export function refusal(start, end, scene) {
  const player = playerOf(start);
  for (const key of new Set([...Object.keys(start), ...Object.keys(end)]))
    if (key !== "offstageSchedule" && key !== "mythic" && !KEPT.has(key) && !same(start[key], end[key])) return `history changed ${key}`;
  for (const row of end.conversations || [])
    if (row.actors.some((id) => protectedIds.has(id)) && row.actors.some((id) => !protectedIds.has(id)))
      return `history talked with ${row.actors.find((id) => protectedIds.has(id))}`;
  for (const [id, facts] of Object.entries(end.knowledge?.known || {}))
    if (!protectedIds.has(id))
      for (const fact of Object.values(facts))
        if (protectedIds.has(fact.teller)) return `history told ${id} what ${fact.teller} knew`;
  for (const id of humans)
    if (!same(without(start.actors[id], RESTING), without(end.actors[id], RESTING)))
      return `history changed ${id}`;
  for (const id of residentsOf(end))
    for (const other of protectedIds)
      if ((start.actors[id]?.trust?.[other] || 0) !== (end.actors[id].trust?.[other] || 0))
        return `history changed trust in ${other}`;
  const near = (at) => humans.has(at) || at === start.actors[player].place;
  for (const id of Object.keys(end.items))
    if (!same(start.items[id], end.items[id]) && (openingItems.has(id) || near(rootHolder(start, id)) ||
      near(rootHolder(end, id)) || protectedRoot(start, id) !== protectedRoot(end, id)))
      return `history moved ${id}`;
  for (const id of Object.keys(end.actors))
    if (!same(start.actors[id]?.fate, end.actors[id].fate)) return `history landed a death for ${id}`;
  const after = beginHistory(structuredClone(start), changes(start, end, scene));
  for (const id of Object.keys(after.actors))
    if (residentForm(after, id)?.fate && !residentForm(start, id)?.fate) return `history readied a death for ${id}`;
  try {
    validateWorld(after);
    validateWorld(beginHistory(structuredClone(plainWorld()), changes(start, end, scene)));
  } catch (error) {
    return `history left ${error.check}`;
  }
  if (!same(openBoxes(start, player), openBoxes(after, player))) return "history opened or shut a box";
  const keys = (s) => legalActions(s, player).map((a) => a.key).sort();
  if (!same(keys(start), keys(after))) return "history changed the first plays";
  return null;
}

function forgetFadedSights(s, start = null) {
  if (s.motives && start?.motives) s.motives = structuredClone(start.motives);
  else if (s.motives?.seen) delete s.motives.seen;
  return s;
}

export function makeHistory({ seeds = HISTORY_SEEDS, days = HISTORY_DAYS, report = () => {} } = {}) {
  const worlds = [];
  for (const seed of seeds) {
    const start = startWorld(seed), scene = new Set();
    let end = structuredClone(start);
    for (const day of days) {
      end = runHistory(structuredClone(end), day * DAY_TURNS, scene).end;
      const seen = forgetFadedSights(unbecome(end), start);
      const refused = refusal(start, seen, scene);
      const scored = score(start, seen);
      report({ seed, day, refused, ...scored });
      if (!refused) worlds.push({ seed, turns: end.turn, score: scored.total, changes: changes(start, seen, scene) });
    }
  }
  return { worlds };
}
