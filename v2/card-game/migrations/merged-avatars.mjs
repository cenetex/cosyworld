import merged from "../merged-avatars.json" with { type: "json" };
import { packPeople } from "../pack-registry.mjs";

function rename(value, map, targets) {
  if (typeof value === "string") return map.get(value) ?? value;
  if (Array.isArray(value)) {
    const out = value.map((v) => rename(v, map, targets));
    return out.filter((v, i) => !targets.has(v) || out.indexOf(v) === i);
  }
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    const to = map.get(key) ?? key;
    if (!Object.hasOwn(out, to)) out[to] = rename(v, map, targets);
  }
  return out;
}

export function mergeAvatars(s, merges = merged, people = packPeople) {
  const pairs = Object.entries(merges ?? {}).filter(
    ([old, to]) => old !== to && !people[old] && people[to] && s.actors?.[old] && !s.actors[to],
  );
  if (!pairs.length) return [];
  const map = new Map(pairs.sort(([a], [b]) => (a < b ? -1 : 1)));
  const targets = new Set(map.values());
  Object.assign(s, rename({ ...s }, map, targets));
  for (const to of targets) {
    const a = s.actors[to];
    delete a.trust?.[to];
    if (people[to].exile && !Object.hasOwn(a, "exile")) a.exile = null;
  }
  return [...targets].sort();
}
