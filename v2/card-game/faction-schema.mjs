import life from "./world-life.json" with { type: "json" };

const record = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const owns = (o, key) =>
  record(o) && typeof key === "string" && Object.hasOwn(o, key);
export const FACTION_GUARD_KEYS = ["guard", "posts", "want", "forbids"];
export const MAX_GUARD_FACTIONS = 8;
export const MAX_FACTION_POSTS = 8;

function waysOf(pack) {
  const ways = [];
  for (const [from, place] of Object.entries(pack.places || {}))
    for (const to of Array.isArray(place?.exits) ? place.exits : [])
      ways.push([from, to, false]);
  for (const route of Array.isArray(pack.routes) ? pack.routes : [])
    if (record(route))
      ways.push([route.from, route.to, Boolean(route.requires?.length)]);
  return ways;
}

export function factionProblems(pack, hub = null, guardable = life.guardable || []) {
  const all = record(pack?.factions) ? Object.entries(pack.factions) : [];
  const guarded = all.filter(([, f]) =>
    FACTION_GUARD_KEYS.some((k) => owns(f, k)),
  );
  if (!guarded.length) return [];
  const problems = [];
  if (guarded.length > MAX_GUARD_FACTIONS)
    problems.push(`${pack.id}: at most ${MAX_GUARD_FACTIONS} factions keep a guard`);
  const thing = (id) =>
    owns(pack.items, id) || Boolean(hub?.items?.includes(id));
  const ways = waysOf(pack);
  const way = (a, b) => ways.some(([from, to]) => from === a && to === b);
  const ordered = (a, b) =>
    ways.some(([from, to, order]) => order && from === a && to === b) &&
    !guardable.some((w) => w.from === a && w.to === b);
  for (const [id, f] of guarded) {
    const bad = (message) => problems.push(`${pack.id}: faction ${id} ${message}`);
    if (f.shield !== undefined && (!owns(pack.items, f.shield) || !owns(pack.places, f.shieldHome)))
      bad("shield needs its own item and a shield home in the pack");
    if (f.shieldHome !== undefined && f.shield === undefined)
      bad("shield home needs a shield");
    if (!FACTION_GUARD_KEYS.every((k) => owns(f, k))) {
      bad("needs a guard, posts, a want and a forbidden thing together");
      continue;
    }
    if (!Array.isArray(f.members) || !f.members.includes(f.guard))
      bad("needs one of its members as its guard");
    if (!thing(f.want) || !thing(f.forbids) || f.want === f.forbids)
      bad("needs one thing to want and another to forbid");
    const posts = f.posts;
    if (
      !Array.isArray(posts) ||
      posts.length > MAX_FACTION_POSTS ||
      !posts.every(
        (p) =>
          record(p) &&
          Object.keys(p).sort().join() === "from,to" &&
          owns(pack.places, p.from) &&
          owns(pack.places, p.to) &&
          way(p.from, p.to) &&
          way(p.to, p.from),
      ) ||
      new Set(posts.map((p) => `${p.from}>${p.to}`)).size !== posts.length
    )
      bad(`posts must be at most ${MAX_FACTION_POSTS} distinct ways {from, to} of the pack, open both ways`);
    else
      for (const p of posts.filter((p) => ordered(p.from, p.to)))
        bad(`post ${p.from}>${p.to} has its own order; only a guardable way may carry one`);
  }
  return problems;
}
