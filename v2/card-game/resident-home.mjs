// World life: residents keep a home, roam by day, sleep at home by night, and
// an anchored one walks back when displaced. Sleep and Guard have their own
// modules. `world-life.json` has default and per-pack `sleep` schedules, and
// resident `sleep`, `guards` and guardable ways.
import forest from "./forest.json" with { type: "json" };
import life from "./world-life.json" with { type: "json" };
import {
  packPeople, packPlaces,
  conditionsMet,
  packDefinitions,
  entityActive,
  anchored,
} from "./pack-registry.mjs";
import { fateAvatars, humanAvatar, unplayedAvatar } from "./human-cast.mjs";
import { fatesAwake } from "./world/fate-cards.mjs";
import { authoredRouteEdges } from "./roaming-routes.mjs";
import { BOARDY } from "./boardyai.mjs";
import { watchDestination, watchDelivery, watchDrink } from "./world/watch.mjs";
import { factionPost } from "./faction.mjs";
import { formHome, homeless } from "./world/forms.mjs";
import { DAYLIGHT_TURNS, levelReady } from "./level-tiers.mjs";
import { kingOf, rivalries } from "./world/office.mjs";

export { life };
// The rules day: day then night, turn 0 is 06:00 and each turn half an hour.
export const DAY_TURNS = DAYLIGHT_TURNS * 2;
export const OFFSTAGE_STEPS = 36;
// Still-cast tests turn this off to isolate the story. The rules leave it unchanged.
export const worldLife = { on: true, visits: true };


const own = (o, k) => Boolean(o) && Object.hasOwn(o, k);
const sleepOk = (z) =>
  z === null ||
  (Boolean(z) &&
    Object.keys(z).sort().join() === "from,to" &&
    [z.from, z.to].every((n) => Number.isInteger(n) && n >= 0 && n < 48) &&
    z.from !== z.to);
const recordOk = (r, keys) =>
  Boolean(r) &&
  typeof r === "object" &&
  Object.keys(r).every((k) => keys.includes(k)) &&
  (r.sleep === undefined || sleepOk(r.sleep));
export function lifeDataProblems(places, people) {
  const problems = [];
  if (!recordOk(life.defaults, ["sleep"]))
    problems.push("defaults need a sleep schedule");
  for (const [id, p] of Object.entries(life.packs || {}))
    if (!packDefinitions.some((d) => d.id === id) || !recordOk(p, ["sleep"]))
      problems.push(`pack ${id} needs a known pack and a sleep schedule`);
  for (const r of life.guardable || [])
    if (
      Object.keys(r).sort().join() !== "from,to" ||
      !own(places, r.from) ||
      !own(places, r.to) ||
      !authoredRouteEdges().some(([a, b]) => a === r.from && b === r.to)
    )
      problems.push(`guardable way ${r.from}>${r.to} needs an authored route`);
  for (const [id, r] of Object.entries(life.residents || {}))
    if (
      !own(people, id) ||
      !recordOk(r, ["sleep", "guards", "escort"]) ||
      (r.guards !== undefined &&
        !(life.guardable || []).some(
          (w) => w.from === homeOf(id) && w.to === r.guards,
        )) ||
      (r.escort !== undefined &&
        r.escort !== true &&
        (!Array.isArray(r.escort) ||
          !r.escort.length ||
          !r.escort.every((place) => own(places, place))))
    )
      problems.push(`resident ${id} has an unknown or invalid field`);
  return problems;
}
export const lifeField = (id, key) =>
  own(life.residents?.[id], key) ? life.residents[id][key] : undefined;
export const ESCORT_RULES = {
  "greek-ismene": [
    "greek-sanctuary",
    "greek-palace",
    "greek-well",
    "greek-courtyard",
    "greek-gate",
  ],
};
const escortRule = (id) =>
  lifeField(id, "escort") ?? (own(ESCORT_RULES, id) ? ESCORT_RULES[id] : undefined);
export const needsEscort = (id) => Boolean(escortRule(id));
export function escortBlocksMove(s, id, to) {
  const rule = escortRule(id);
  if (!rule || !s?.actors?.[id] || s.actors[id].fate || s.actors[id].doom) return false;
  const safe = rule === true ? [homeOf(id, s)] : rule;
  const inside = (place) => safe.includes(place) ||
    Boolean(packPlaces[place]?.road?.every((end) => safe.includes(end)));
  return !inside(s.actors[id].place) || !inside(to);
}


export function wayHome(s, id, action, route) {
  const home = homeOf(id, s), here = s.actors[id].place, to = action?.target;
  if (action?.kind !== "move" || !home || to === home || s.actors[id]?.doom || !entityActive(s, home)) return action || null;
  return !route(s, here, home, id) || route(s, to, home, id) ? action : null;
}
const FATE_IDS = new Set(fateAvatars.map((a) => a.id));
export const solarTempleVisited = (s) =>
  Boolean(s?.actors) &&
  Object.entries(s.actors).some(
    ([id, a]) =>
      packPeople[id]?.packId !== "solar-temple" &&
      (a?.place?.startsWith("solar-") ||
        a?.visited?.some((place) => place.startsWith("solar-"))),
  );
const fateWaiting = (s, id) =>
  Boolean(s) && FATE_IDS.has(id) && packPeople[id]?.home === "greek-fates-terrace" && !fatesAwake(s);
const solarWaiting = (s, id) =>
  Boolean(s) && packPeople[id]?.packId === "solar-temple" && !solarTempleVisited(s);
export function scheduledVisit(s, id) {
  const visit = packPeople[id]?.visits;
  if (!visit || !worldLife.visits) return null;
  const resident = s.actors[id];
  if (!worldLife.on || resident.fate || Object.hasOwn(resident, "exile") ||
      resident.lastWalk || (!wanders(s, id) && !solarWaiting(s, id))) return null;
  const hour = s.turn % DAY_TURNS;
  const open = visit.from < visit.to ? hour >= visit.from && hour < visit.to : hour >= visit.from || hour < visit.to;
  return open && entityActive(s, visit.at) ? visit.at : null;
}
export function homeOf(id, world) {
  const walk = world?.actors[id]?.lastWalk;
  if (walk && !world.actors[id].fate && !Object.hasOwn(world.actors[id], "exile") && !levelReady(world.actors[id])) return walk.to;
  const resident = packPeople[id], form = formHome(world, id);
  if (form || homeless(world, id)) return form;
  const delivery = world && watchDelivery(world, id);
  if (delivery) return world.actors[delivery.step.to].place;
  if (world?.actors[id]?.homeward && lifeField(id, "guards")) return resident.home;
  const next = resident?.homeWhen;
  if (world && next && conditionsMet(world, resident.packId, next.requires, id)) {
    const friend = world.actors[next.withActor]?.place;
    return watchDrink(world, id)?.step.at ?? world.actors[id].want?.step?.at ?? (friend && friend !== resident.home ? friend : next.place);
  }
  // With the thing it wants in hand, a posted resident's place is where, and
  // with whom, it means to share it.
  const want = world?.actors[id]?.want;
  if (want?.kind === "item" && want.step?.verb === "eat" && world.items[want.target]?.holder === id && anchored(id, world)) {
    const there = want.step.at ?? world.actors[want.step.with]?.place;
    if (there && entityActive(world, there)) return there;
  }
  const court = world && rivalries().find((r) => r.guard === id && !kingOf(world, r))?.place;
  if (court) return court;
  const seeking = world && watchDestination(world, id);
  if (seeking) return seeking;
  if (lifeField(id, "guards")) return resident.home;
  const post = world ? factionPost(world, id) : null;
  if (post) return post.from;
  return (
    resident?.home ??
    forest.people[id]?.home ??
    humanAvatar(id)?.home?.id ??
    null
  );
}
// Zero keeps an anchored resident home, Infinity roams, and null has no home routine.
export function rangeOf(s, id) {
  if (s && unplayedAvatar(s, id)) return Infinity;
  if (own(forest.people, id))
    return id === "vale" || forest.people[id].stops ? null : Infinity;
  if (!packPeople[id] || humanAvatar(id) || id === BOARDY) return null;
  if (s?.actors?.[id]?.fate) return 0;
  if (fateWaiting(s, id) || solarWaiting(s, id)) return 0;
  const p = packPeople[id], unmet = p.requires?.some((c) => !["shared_world", "guard_ready"].includes(c.kind)) && !s?.packs?.[p.packId]?.met?.[id];
  return unmet || anchored(id, s) ? 0 : Infinity;
}
export const wanders = (s, id) =>
  Boolean(packPeople[id]) && !humanAvatar(id) && rangeOf(s, id) === Infinity;
export const keepsHome = (s, id) => rangeOf(s, id) === 0;

// Hops over the authored map, open or not: geography, not access.
let adjacency = null;
const hopTables = new Map();
function hopsFrom(from) {
  if (!adjacency) {
    adjacency = new Map();
    for (const [a, b] of authoredRouteEdges()) {
      if (!adjacency.has(a)) adjacency.set(a, new Set());
      adjacency.get(a).add(b);
    }
  }
  let found = hopTables.get(from);
  if (found) return found;
  found = new Map([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++)
    for (const next of adjacency.get(queue[i]) || [])
      if (!found.has(next)) {
        found.set(next, found.get(queue[i]) + 1);
        queue.push(next);
      }
  hopTables.set(from, found);
  return found;
}
export const hops = (from, to) => hopsFrom(from).get(to) ?? Infinity;
export function rangeTest(s, id) {
  const home = homeOf(id, s);
  return rangeOf(s, id) === 0 && home ? (place) => place === home : null;
}
export const inRange = (s, id, place) => !rangeTest(s, id) || place === homeOf(id, s);
// Away from home and beyond its range: pushed, sent, scattered or knocked.
export function displaced(s, id) {
  const range = rangeOf(s, id),
    home = homeOf(id, s),
    here = s.actors[id]?.place;
  return (
    range !== null &&
    Boolean(home) &&
    here !== home &&
    entityActive(s, home) &&
    !inRange(s, id, here)
  );
}
export function onDuty(s, id) {
  const post = factionPost(s, id);
  return Boolean(post) && homeOf(id, s) === post.from && s.actors[id].place !== post.from;
}
// While what it wants stays in sight, a resident is not walking home
// (world/drawn.mjs settles `drawnAt`).
export const DRAWN_TURNS = 12;
export const drawnAway = (s, id) => {
  const since = s.actors[id]?.drawnAt;
  return since !== undefined && s.turn - since < DRAWN_TURNS;
};
// Walking home: displaced, or marked so by a retreat or bedtime.
export const walksHome = (s, id) =>
  worldLife.on &&
  s.actors[id].place !== homeOf(id, s) &&
  !drawnAway(s, id) &&
  (Boolean(s.actors[id].homeward) || !scheduledVisit(s, id)) &&
  (onDuty(s, id) ||
    (rangeOf(s, id) !== null &&
      (Boolean(s.actors[id].homeward) || displaced(s, id))));

export const validHome = (s) =>
  Object.values(s.actors).every(
    (a) => a.homeward === undefined || a.homeward === true,
  );
