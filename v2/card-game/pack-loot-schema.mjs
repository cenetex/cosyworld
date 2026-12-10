// Schema checks for pack-driven loot tables, levelable gems (1 + 20 fragments),
// treasures, and item_level conditions.
import { LEVEL_CAP, tiers } from "./level-tiers.mjs";

const record = (v) => v && typeof v === "object" && !Array.isArray(v);
const owns = (o, key) => record(o) && typeof key === "string" && Object.hasOwn(o, key);
const idOk = (v) => typeof v === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(v);
const intOk = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const keysOk = (o, allowed) => record(o) && Object.keys(o).every((k) => allowed.includes(k));

export const LOOT_ITEM_FIELDS = ["gem", "fragmentOf", "treasureValue", "lootDepth", "biomes"];
export const LOOT_WHEN = ["always", "unfound", "gem-found"];

export function itemLevelConditionOk(c, hasItem) {
  return (
    keysOk(c, ["kind", "item", "min", "tier"]) &&
    hasItem(c.item) &&
    (c.min !== undefined) !== (c.tier !== undefined) &&
    (c.min === undefined || intOk(c.min, 1, LEVEL_CAP)) &&
    (c.tier === undefined || tiers.some((t) => t.id === c.tier))
  );
}

export function lootTableItems(pack) {
  const out = new Set();
  for (const table of Object.values(pack?.lootTables || {}))
    for (const entry of Array.isArray(table?.entries) ? table.entries : [])
      if (typeof entry?.item === "string") out.add(entry.item);
  return out;
}

export function lootProblems(pack, mountedItems = []) {
  const problems = [];
  const check = (ok, message) => {
    if (!ok) problems.push(`${pack.id}: ${message}`);
    return ok;
  };
  const items = record(pack.items) ? pack.items : {};
  const knownItem = (id) => owns(items, id) || mountedItems.includes(id);

  for (const [id, i] of Object.entries(items)) {
    if (i.gem !== undefined) {
      check(
        i.gem === true ||
          (keysOk(i.gem, ["maxLevel"]) &&
            (i.gem.maxLevel === undefined || intOk(i.gem.maxLevel, 2, LEVEL_CAP))),
        `item ${id} gem must be true or { maxLevel: 2..${LEVEL_CAP} }`,
      );
      check(i.fragmentOf === undefined, `item ${id} cannot be both a gem and a fragment`);
    }
    if (i.fragmentOf !== undefined) {
      check(
        owns(items, i.fragmentOf) && Boolean(items[i.fragmentOf]?.gem) && i.fragmentOf !== id,
        `item ${id} fragmentOf must name a local gem`,
      );
    }
    if (i.treasureValue !== undefined) {
      check(intOk(i.treasureValue, 2, 20), `item ${id} treasureValue must be 2..20`);
    }
    if (i.lootDepth !== undefined) {
      check(intOk(i.lootDepth, 0, 3), `item ${id} lootDepth must be 0..3`);
    }
    if (i.biomes !== undefined) {
      check(
        Array.isArray(i.biomes) && i.biomes.length >= 1 && i.biomes.length <= 6 &&
          new Set(i.biomes).size === i.biomes.length && i.biomes.every(idOk),
        `item ${id} biomes must list 1..6 distinct biome ids`,
      );
    }
  }
  for (const c of Array.isArray(pack.crossings) ? pack.crossings : []) {
    const j = c?.journey;
    if (j === undefined) continue;
    check(
      keysOk(j, ["exitFrom", "chances", "levelPerOrb"]) &&
        intOk(j.exitFrom, 2, 12) &&
        (j.levelPerOrb === undefined || intOk(j.levelPerOrb, 0, 20)) &&
        (j.chances === undefined ||
          (keysOk(j.chances, ["monster", "item", "exit"]) &&
            Object.values(j.chances).every((n) => intOk(n, 0, 100)))),
      `crossing ${c.id} journey needs exitFrom, chances for monster, item and exit, and levelPerOrb`,
    );
  }
  for (const [id, p] of Object.entries(record(pack.places) ? pack.places : {})) {
    check(p.biome === undefined || idOk(p.biome), `place ${id} biome must be a biome id`);
  }

  if (pack.lootTables === undefined) return problems;
  if (!check(record(pack.lootTables), "lootTables must be a map")) return problems;
  const entries = Object.entries(pack.lootTables);
  check(entries.length > 0 && entries.length <= 24, "lootTables must have 1..24 tables");

  for (const [tableId, table] of entries) {
    check(idOk(tableId), `loot table id ${tableId} must be lowercase hyphenated`);
    const ok =
      keysOk(table, ["depth", "rolls", "scatter", "entries"]) &&
      (table.depth === undefined || intOk(table.depth, 1, 3)) &&
      (table.rolls === undefined || intOk(table.rolls, 1, 4)) &&
      (table.scatter === undefined ||
        (keysOk(table.scatter, ["road", "wilderness"]) &&
          (table.scatter.road === undefined || intOk(table.scatter.road, 0, 4)) &&
          (table.scatter.wilderness === undefined || typeof table.scatter.wilderness === "boolean"))) &&
      Array.isArray(table.entries) &&
      table.entries.length >= 1 &&
      table.entries.length <= 32 &&
      table.entries.every((e) => {
        if (e?.nothing === true)
          return keysOk(e, ["nothing", "weight"]) && intOk(e.weight, 1, 100);
        if (e?.tag !== undefined)
          return (
            keysOk(e, ["tag", "weight", "when", "depth"]) &&
            idOk(e.tag) &&
            intOk(e.weight, 1, 100) &&
            (e.when === undefined || e.when === "unfound") &&
            (e.depth === undefined || intOk(e.depth, 1, 3))
          );
        return (
          keysOk(e, ["item", "weight", "when", "depth"]) &&
          typeof e.item === "string" &&
          knownItem(e.item) &&
          intOk(e.weight, 1, 100) &&
          (e.when === undefined || LOOT_WHEN.includes(e.when)) &&
          (e.depth === undefined || intOk(e.depth, 1, 3)) &&
          (e.when !== "gem-found" ||
            Boolean(items[e.item]?.fragmentOf || items[items[e.item]?.type]?.fragmentOf))
        );
      });
    check(ok, `loot table ${tableId} is invalid`);
  }
  return problems;
}
