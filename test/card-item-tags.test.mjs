import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hub, packDefinition, packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { itemTagWarnings, tagListOk } from "../v2/card-game/pack-items-schema.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";

const shared = ["shiny", "sweet"];
const pack = (items, itemTags) => ({ id: "toy", ...(itemTags && { itemTags }), items });

describe("item tags", () => {
  it("accepts shared tags and the pack's own tags", () => {
    const items = { coin: { tags: ["shiny"] }, loaf: { tags: ["food", "sweet"] }, rock: {} };
    expect(itemTagWarnings(pack(items, ["food"]), shared)).toEqual([]);
  });

  it("flags a tag that is neither shared nor declared", () => {
    const notes = itemTagWarnings(pack({ coin: { tags: ["shiny", "glittery"] } }), shared);
    expect(notes).toEqual(["toy: item coin tag glittery is not a shared tag or one of the pack's itemTags"]);
  });

  it("flags a pack that declares a shared tag again", () => {
    expect(itemTagWarnings(pack({}, ["shiny"]), shared)).toEqual([
      "toy: itemTags declares shiny, which is already a shared tag",
    ]);
  });

  it("needs distinct ids within the size limit", () => {
    expect(tagListOk(["a", "b"], 4)).toBe(true);
    expect(tagListOk([], 4)).toBe(false);
    expect(tagListOk(["a", "a"], 4)).toBe(false);
    expect(tagListOk(["A b"], 4)).toBe(false);
    expect(tagListOk(["a", "b", "c"], 2)).toBe(false);
  });

  it("blocks a malformed itemTags list", () => {
    const smallest = [...packDefinitions].sort(
      (a, b) => Object.keys(a.places).length - Object.keys(b.places).length,
    )[0];
    const problems = (itemTags) =>
      packProblems(
        { ...structuredClone(packDefinition(smallest.id)), itemTags },
        hub,
        packDefinitions.flatMap((d) => Object.keys(d.places)),
        packDefinitions.flatMap((p) => Object.keys(p.items || {})),
        [],
        packDefinitions.flatMap((p) => Object.keys(p.avatars || {})),
      ).join(" ");
    expect(problems(["ok"])).not.toContain("itemTags");
    expect(problems(["ok", "ok"])).toContain("itemTags must be 1 to 12 distinct ids");
  });

  it("keeps the shared list small and well formed", () => {
    const { tags } = JSON.parse(readFileSync(new URL("../v2/content/hub/item-tags.json", import.meta.url)));
    expect(tagListOk(tags, 24)).toBe(true);
  });
});
