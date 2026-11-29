const record = (v) => v && typeof v === "object" && !Array.isArray(v);
const idOk = (v) => typeof v === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(v);
const owns = (o, key) => record(o) && typeof key === "string" && Object.hasOwn(o, key);
const KEYS = ["name", "members", "holds", "claims", "want", "forbids"];
export const MAX_FACTIONS = 8;
export const MAX_FACTION_NODES = 8;

const distinct = (list, min) =>
  Array.isArray(list) &&
  list.length >= min &&
  list.length <= MAX_FACTION_NODES &&
  new Set(list).size === list.length;

export function factionProblems(pack, hub) {
  const factions = pack?.factions;
  if (factions === undefined) return [];
  if (!record(factions) || Object.keys(factions).length > MAX_FACTIONS)
    return [`${pack.id}: factions must map at most ${MAX_FACTIONS} ids to factions`];
  const problems = [];
  const thing = (id) => owns(pack.items, id) || Boolean(hub?.items?.includes(id));
  const node = (id) => owns(pack.places, id) || owns(pack.avatars, id) || thing(id);
  const member = new Map(),
    holder = new Map();
  for (const [id, f] of Object.entries(factions)) {
    const bad = (message) => problems.push(`${pack.id}: faction ${id} ${message}`);
    if (!idOk(id) || !record(f) || Object.keys(f).some((k) => !KEYS.includes(k))) {
      bad("needs a stable id and only name, members, holds, claims, want and forbids");
      continue;
    }
    if (
      typeof f.name !== "string" ||
      !f.name.trim() ||
      f.name.length > 80 ||
      /[\u0000-\u001f]/.test(f.name)
    )
      bad("needs a name of at most 80 characters");
    if (!distinct(f.members, 1) || !f.members.every((m) => owns(pack.avatars, m)))
      bad("members must be 1 to 8 distinct residents of the pack");
    else
      for (const m of f.members) {
        if (member.has(m)) bad(`shares the member ${m} with ${member.get(m)}`);
        member.set(m, id);
      }
    if (!distinct(f.holds, 1) || !f.holds.every(node))
      bad("holds must be 1 to 8 distinct places or residents of the pack, or things");
    else
      for (const n of f.holds) {
        if (holder.has(n)) bad(`holds ${n}, which ${holder.get(n)} holds`);
        holder.set(n, id);
      }
    if (
      f.claims !== undefined &&
      (!distinct(f.claims, 0) ||
        !f.claims.every(node) ||
        f.claims.some((n) => (f.holds || []).includes?.(n)))
    )
      bad("claims must be distinct nodes that it does not hold");
    if (!thing(f.want) || !thing(f.forbids) || f.want === f.forbids)
      bad("needs one thing to want and another to forbid");
  }
  return problems;
}
