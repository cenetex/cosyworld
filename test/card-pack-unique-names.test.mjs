import { describe, expect, it } from "vitest";
import built from "../v2/card-game/packs.json" with { type: "json" };

const nameOf = (items, id) => items[id].name ?? items[items[id].type]?.name;

describe("each item in a pack has its own name", () => {
  for (const pack of built.packs)
    it(pack.id, () => {
      const items = pack.items || {};
      const byName = {};
      for (const id of Object.keys(items)) (byName[nameOf(items, id)] ??= []).push(id);
      const shared = Object.entries(byName)
        .filter(([, ids]) => ids.length > 1)
        .map(([name, ids]) => `${name}: ${ids.sort().join(", ")}`);
      expect(shared).toEqual([]);
    });
});
