import { packDefinitions, packThings } from "./pack-registry.mjs";
import { grievanceActive } from "./knowledge.mjs";
import { usedUp } from "./item-use.mjs";
import { hops } from "./resident-home.mjs";
import { itemPlace, rootHolder } from "./world/items.mjs";

export const factionData = { override: null };
let source,
  table = [],
  guards = new Map();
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
function load() {
  const from = factionData.override ?? packDefinitions;
  if (source === from) return;
  source = from;
  const orders = orderedWays();
  table = (factionData.override ?? authored()).map((f) => ({
    ...f,
    ordered: f.posts.filter((p) => !orders.has(`${p.from}>${p.to}`)),
  }));
  guards = new Map(table.map((f) => [f.guard, f]));
}
export const factions = () => (load(), table);
export const factionOfGuard = (id) => (load(), guards.get(id) ?? null);
export const factionPosts = (id) => factionOfGuard(id)?.posts ?? [];

const holder = (s, item) => (s.items?.[item] ? rootHolder(s, item) : null);
const placeOf = (s, item) => (s.items?.[item] ? itemPlace(s, item) : null);
const stands = (s, f) =>
  f.members.map((m) => s.actors[m]?.place).filter(Boolean);
const rests = (item) =>
  [packThings[item]?.home, packThings[item]?.holder].filter(Boolean);

export function factionStanding(s, f, actor) {
  let best = 0;
  for (const m of f.members) {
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

export function factionMood(s, f) {
  const held = holder(s, f.want),
    seen = placeOf(s, f.forbids),
    spots = stands(s, f);
  const wantHeld =
    held === null ||
    usedUp(s, f.want) ||
    f.members.includes(held) ||
    (!s.actors[held] &&
      (spots.includes(held) ||
        rests(f.want).includes(held) ||
        f.posts.some((post) => post.from === held || post.to === held)));
  const home = f.posts[0] ? [f.posts[0].from, f.posts[0].to] : [];
  const forbiddenAt =
    seen !== null && (spots.includes(seen) || home.includes(seen)) ? seen : null;
  return {
    atEase: wantHeld && !forbiddenAt,
    wantHeld,
    wantAt: placeOf(s, f.want),
    forbiddenAt,
  };
}

export const siteHolder = (s, site, but = null) =>
  Object.keys(s.actors)
    .sort()
    .find(
      (id) =>
        id !== but &&
        s.actors[id].guarding === site &&
        Boolean(factionOfGuard(id)),
    ) ?? null;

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
  const mood = factionMood(s, f),
    [home, ...claims] = f.posts;
  const at = mood.forbiddenAt ?? (mood.wantHeld ? null : mood.wantAt);
  if (at)
    return nearest(f.posts, (post) => {
      const far = hops(post.to, at);
      return [Math.min(hops(post.from, at), far), far];
    });
  return (
    nearest(
      claims.filter((post) => !siteHolder(s, post.to, id)),
      (post) => [hops(home.from, post.from), 0],
    ) ?? home
  );
}

const carries = (s, actor, item) => holder(s, item) === actor;
export const factionPass = (s, f, traveller) =>
  f.members.includes(traveller) ||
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
export function factionLock(guard, post, beyond) {
  const f = order(guard, post, beyond);
  return f
    ? { kind: "item", target: f.want, step: { verb: "give", to: guard } }
    : null;
}

export function factionTable(s) {
  return factions()
    .filter((f) => s.actors[f.guard])
    .map((f) => {
      const guard = s.actors[f.guard];
      return {
        id: f.id,
        name: f.name,
        members: [...f.members],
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
        `${nameOf(f.guard)} guards the way to ${nameOf(f.guarding)} for ${f.name}` +
        (f.forbiddenAt
          ? `, watching ${nameOf(f.forbids)}.`
          : f.wantHeld
            ? "."
            : `, waiting for ${nameOf(f.want)}.`),
    );
}
