import {
  becameOf,
  entityActive,
  packDefinitions,
  packRouteOpen,
  packThings,
} from "./pack-registry.mjs";
import { packPlaces } from "./pack-registry.mjs";
import { grievanceActive } from "./knowledge.mjs";
import { usedUp } from "./item-use.mjs";
import { hops } from "./resident-home.mjs";
import { itemPlace, rootHolder } from "./world/items.mjs";
import { warOpponents } from "./world/factions.mjs";
import life from "./world-life.json" with { type: "json" };

const isGateWay = (p) =>
  (life.guardable || []).some((g) => g.from === p.from && g.to === p.to);

export const factionData = { override: null };
let source,
  table = [],
  guards = new Map(),
  guardIds = [];
const authored = () =>
  packDefinitions.flatMap((pack) =>
    Object.entries(pack.factions || {})
      .filter(([, f]) => f.guard)
      .map(([id, f]) => ({ id, ...f })),
  );
let orders = null;
export const orderedWays = () =>
  (orders ??= new Set(
    packDefinitions.flatMap((pack) =>
      (pack.routes || [])
        .filter((r) => r.requires?.length)
        .map((r) => `${r.from}>${r.to}`),
    ),
  ));
export const wayLifted = (s, from, to) =>
  orderedWays().has(`${from}>${to}`) && packRouteOpen(s, from, to);
function load() {
  const from = factionData.override ?? packDefinitions;
  if (source === from) return;
  source = from;
  const orders = orderedWays();
  table = (factionData.override ?? authored()).map((f) => {
    const posts = (f.posts || []).filter(isGateWay);
    return {
      ...f,
      posts,
      gateOrders: posts.filter((p) => orders.has(`${p.from}>${p.to}`)),
      ordered: posts.filter((p) => !orders.has(`${p.from}>${p.to}`)),
    };
  });
  guards = new Map(table.map((f) => [f.guard, f]));
  guardIds = [...guards.keys()].sort();
}
export const factions = () => (load(), table);
export const factionOfGuard = (id) => (load(), guards.get(id) ?? null);
export const factionPosts = (id) => factionOfGuard(id)?.posts ?? [];

const holder = (s, item) => (s.items?.[item] ? rootHolder(s, item) : null);
const placeOf = (s, item) => (s.items?.[item] ? itemPlace(s, item) : null);
export const membersOf = (s, f) => f.members.map((m) => becameOf(s, m));
const stands = (s, f) =>
  membersOf(s, f).map((m) => s.actors[m]?.place).filter(Boolean);
const rests = (item) =>
  [packThings[item]?.home, packThings[item]?.holder].filter(Boolean);

export function factionStanding(s, f, actor) {
  let best = 0;
  for (const m of membersOf(s, f)) {
    if (m === actor) continue;
    if (
      (s.motives?.grievances?.[m] || []).some(
        (g) => g.other === actor && grievanceActive(s, g),
      )
    )
      return 0;
    best = Math.max(best, s.actors[m]?.trust?.[actor] || 0);
  }
  return best;
}

function troubleSpot(s, f) {
  for (const member of membersOf(s, f)) {
    for (const g of s.motives?.grievances?.[member] || []) {
      const at = s.actors[g.other]?.place;
      if (
        at &&
        !membersOf(s, f).includes(g.other) &&
        grievanceActive(s, g) &&
        entityActive(s, g.other)
      )
        return at;
    }
  }
  for (const enemy of warOpponents(s, f.id)) {
    const at = s.actors[enemy]?.place;
    if (
      at &&
      f.ordered.some((p) => p.from === at || p.to === at) &&
      entityActive(s, enemy)
    )
      return at;
  }
  return null;
}

export function factionMood(s, f) {
  const held = holder(s, f.want),
    seen = placeOf(s, f.forbids),
    spots = stands(s, f);
  const wantHeld =
    held === null ||
    usedUp(s, f.want) ||
    membersOf(s, f).includes(held) ||
    (!s.actors[held] &&
      (spots.includes(held) ||
        rests(f.want).includes(held) ||
        f.posts.some((post) => post.from === held || post.to === held)));
  const home = f.posts[0] ? [f.posts[0].from, f.posts[0].to] : [];
  const forbiddenAt =
    seen !== null && (spots.includes(seen) || home.includes(seen)) ? seen : null;
  const troubleAt = troubleSpot(s, f);
  return {
    atEase: wantHeld && !forbiddenAt && !troubleAt,
    wantHeld,
    wantAt: placeOf(s, f.want),
    forbiddenAt,
    troubleAt,
  };
}

export function siteHolder(s, site, but = null) {
  load();
  return guardIds.find((id) => id !== but && s.actors[id]?.guarding === site) ?? null;
}

function nearest(posts, rank) {
  let best = null,
    near = null;
  for (const post of posts) {
    const d = rank(post);
    if (!near || d[0] < near[0] || (d[0] === near[0] && d[1] < near[1]))
      [best, near] = [post, d];
  }
  return best;
}
export function factionPost(s, id) {
  const f = factionOfGuard(id);
  if (!f?.posts.length || !s?.actors?.[id]) return null;
  const gate = f.gateOrders.find(({ from, to }) => !wayLifted(s, from, to));
  if (gate) return gate;
  if (!f.ordered.length) return null;
  const mood = factionMood(s, f);
  if (mood.atEase) return null;
  const at =
    mood.forbiddenAt ?? (mood.wantHeld ? null : mood.wantAt) ?? mood.troubleAt;
  return nearest(
    // A threat at an open gate keeps its guard nearby while traffic passes.
    f.posts.filter((post) => !siteHolder(s, post.to, id)),
    (post) => {
      const far = hops(post.to, at);
      return [Math.min(hops(post.from, at), far), far];
    },
  );
}

const carries = (s, actor, item) => holder(s, item) === actor;
export const factionPass = (s, f, traveller) =>
  membersOf(s, f).includes(traveller) ||
  (!carries(s, traveller, f.forbids) &&
    (carries(s, traveller, f.want) || factionStanding(s, f, traveller) >= 1));

const order = (guard, post, beyond) =>
  factionOfGuard(guard)?.ordered.some(
    (p) => p.from === post && p.to === beyond,
  )
    ? factionOfGuard(guard)
    : null;
export function factionLets(s, guard, post, beyond, from, traveller) {
  const f = order(guard, post, beyond);
  if (!f) return false;
  return from === beyond || (Boolean(traveller) && factionPass(s, f, traveller));
}
export function factionLock(s, guard, post, beyond, traveller) {
  const f = order(guard, post, beyond);
  if (!f) return null;
  if (carries(s, traveller, f.forbids))
    return { kind: "place", target: post, step: { verb: "lay", items: [f.forbids] } };
  return { kind: "item", target: f.want, step: { verb: "give", to: guard } };
}

export function factionTable(s) {
  return factions()
    .filter((f) => s.actors[f.guard])
    .map((f) => {
      const guard = s.actors[f.guard];
      return {
        id: f.id,
        name: f.name,
        members: membersOf(s, f),
        guard: f.guard,
        want: f.want,
        forbids: f.forbids,
        ...factionMood(s, f),
        post: factionPost(s, f.guard),
        guardAt: guard.place,
        guarding: guard.guarding ?? null,
      };
    });
}

export function factionLines(s, place, nameOf) {
  return factionTable(s)
    .filter((f) => f.guardAt === place && f.guarding)
    .map(
      (f) =>
        `${nameOf(f.guard)} guards the way to ${nameOf(packPlaces[f.guarding]?.road?.find((end) => end !== f.guardAt) ?? f.guarding)} for ${f.name}` +
        (f.forbiddenAt
          ? `, watching ${nameOf(f.forbids)}.`
          : f.wantHeld
            ? "."
            : `, waiting for ${nameOf(f.want)}.`),
    );
}
