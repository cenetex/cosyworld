// Unified pack-driven loot table roller and road+wilderness scatterer.
// 100% deterministic via runHash (QuickJS journal-replay safe).
import { gone, usedUp } from "../item-use.mjs";
import { itemCopies, packDefinitions, packIdOf, packOn, packThings } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { fragmentTarget, gemFoundBy, gemMaxLevel, heldInClearingLoot, liveItemLevel } from "./gems.mjs";

const findable = (s, id) =>
  Boolean(s.items?.[id]) && usedUp(s, id) && !gone(s, id) && !heldInClearingLoot(s, id);
const scatterable = (s, id) => findable(s, id) && !s.items[id].history?.length;

function firstAvailableCopy(s, itemId, excluded, free = findable) {
  return itemCopies(itemId).find((copy) => !excluded.has(copy) && free(s, copy)) ?? null;
}

const kindsByTag = new Map();
for (const [id, thing] of Object.entries(packThings))
  for (const tag of thing.tags ?? []) {
    if (!kindsByTag.has(tag)) kindsByTag.set(tag, new Set());
    kindsByTag.get(tag).add(thing.type ?? id);
  }

export function drawTagged(s, tag, excluded, key, free = findable) {
  const found = [...(kindsByTag.get(tag) ?? [])]
    .sort()
    .filter((kind) => packOn(s, packIdOf(kind)))
    .map((kind) => firstAvailableCopy(s, kind, excluded, free))
    .filter(Boolean);
  return found.length ? found[runHash(s, key) % found.length] : null;
}

function entryCandidate(s, entry, actor, excluded, key) {
  if (entry.nothing === true) return { item: null, weight: entry.weight };
  if (typeof entry.tag === "string") {
    const item = drawTagged(s, entry.tag, excluded, key);
    return item && { item, weight: entry.weight };
  }
  const when = entry.when ?? "unfound";
  if (when === "gem-found") {
    const core = fragmentTarget(entry.item);
    if (!core || !gemFoundBy(s, actor, core)) return null;
    if (liveItemLevel(s, core) >= gemMaxLevel(core)) return null;
  }
  const copy = firstAvailableCopy(s, entry.item, excluded);
  if (!copy) return null;
  return { item: copy, weight: entry.weight };
}

export function rollDepthLoot(s, depth, actor, salt = "") {
  const picked = [];
  const excluded = new Set();
  for (const pack of packDefinitions) {
    if (!pack.lootTables || !packOn(s, pack.id)) continue;
    for (const [tableId, table] of Object.entries(pack.lootTables).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )) {
      if (table.depth !== depth) continue;
      const rolls = table.rolls ?? 1;
      for (let r = 0; r < rolls; r++) {
        const eligible = [];
        for (const [i, entry] of table.entries.entries()) {
          const key = `loot-tag:${pack.id}:${tableId}:${depth}:${salt}:${r}:${i}`;
          const cand = entryCandidate(s, entry, actor, excluded, key);
          if (cand) eligible.push(cand);
        }
        const total = eligible.reduce((sum, e) => sum + e.weight, 0);
        if (!total) break;
        let pick = runHash(s, `loot:${pack.id}:${tableId}:${depth}:${salt}:${r}`) % total;
        const chosen = eligible.find((e) => (pick -= e.weight) < 0) ?? eligible.at(-1);
        if (chosen?.item) {
          excluded.add(chosen.item);
          picked.push(chosen.item);
        }
      }
    }
  }
  return picked;
}

// Scatter pack scatter-sets: 1 (or configured count) onto a reachable road,
// and the rest into wilderness clearings at each entry's depth.
export function scatterPackLootTables(s, { ensureState, placeOnRoad, placeInWilderness }) {
  // Wait for a run seed before scattering, matching scatterOutside (seedRun runs afterward).
  if (!s.run) return [];
  const scattered = [];
  for (const pack of packDefinitions) {
    if (!pack.lootTables || !packOn(s, pack.id)) continue;
    for (const [tableId, table] of Object.entries(pack.lootTables).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )) {
      if (!table.scatter) continue;
      const key = `${pack.id}:${tableId}`;
      const w = ensureState(s);
      w.scatteredTables ??= [];
      if (w.scatteredTables.includes(key)) continue;

      const named = new Set(table.entries.map((e) => e.item).filter(Boolean));
      const entries = table.entries.flatMap((e, i) => {
        const item = typeof e.tag === "string"
          ? drawTagged(s, e.tag, named, `scatter:tag:${key}:${i}`, scatterable)
          : e.item;
        if (typeof item !== "string" || !scatterable(s, item)) return [];
        named.add(item);
        return [{ ...e, item }];
      });
      if (!entries.length) {
        w.scatteredTables.push(key);
        continue;
      }

      const remaining = entries.slice();
      // Only shallow (Depth 1) entries are eligible for the Road breadcrumb;
      // Depth 2 and Depth 3 treasures always stay deep in the wilderness.
      const roadPool = remaining.filter((e) => (e.depth ?? 1) <= 1);
      const roadCount = Math.min(table.scatter.road ?? 1, roadPool.length);
      let placed = 0;
      for (let i = 0; i < roadCount; i++) {
        const total = roadPool.reduce((sum, e) => sum + (e.weight ?? 1), 0);
        let pick = runHash(s, `scatter:road-pick:${key}:${i}`) % total;
        const idx = roadPool.findIndex((e) => (pick -= e.weight ?? 1) < 0);
        const [chosen] = roadPool.splice(idx >= 0 ? idx : roadPool.length - 1, 1);
        const remIdx = remaining.indexOf(chosen);
        if (remIdx >= 0) remaining.splice(remIdx, 1);
        if (placeOnRoad(s, chosen.item)) {
          scattered.push({ item: chosen.item, where: "road" });
          placed += 1;
        }
      }
      if (roadCount && !placed) continue;
      if (table.scatter.wilderness !== false) {
        for (const entry of remaining) {
          const depth = entry.depth ?? 1;
          if (placeInWilderness(s, entry.item, depth)) {
            scattered.push({ item: entry.item, where: `depth-${depth}` });
            placed += 1;
          }
        }
      }
      if (placed > 0) w.scatteredTables.push(key);
    }
  }
  return scattered;
}
