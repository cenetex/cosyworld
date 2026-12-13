import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const HUB_IDS = ["lamp", "oil", "vale", "pond", "attic"];
const root = new URL("../v2/card-game/", import.meta.url);
const read = (url) => readFileSync(url, "utf8");
const table = JSON.parse(read(new URL("../worlds/card-table.json", root)));
const built = JSON.parse(read(new URL("packs.json", root)));
const bundle = read(
  new URL("../../test/card-shared-bundle-modules.test.mjs", root),
);
const rules = [...bundle.matchAll(/^\s*"([a-z0-9/.-]+\.mjs)",/gm)]
  .map((match) => match[1])
  .filter(
    (file) => !file.startsWith("migrations/") && file !== "legacy-saves.mjs",
  );

const prefixes = new Set(
  table.packs
    .flatMap((id) => [id, id.split("-")[0]])
    .filter((id) => !HUB_IDS.includes(id)),
);
const entityIds = new Set(
  built.packs
    .flatMap((pack) => [
      ...Object.keys(pack.places ?? {}),
      ...Object.keys(pack.avatars ?? {}),
      ...Object.keys(pack.items ?? {}),
      ...Object.keys(pack.fixtures ?? {}),
    ])
    .filter((id) => id.includes("-") && !HUB_IDS.includes(id)),
);

function packNames(source) {
  const names = [];
  for (const [, token] of source.matchAll(
    /["'`]([a-z][a-z0-9-]*)(?=["'`$])/g,
  )) {
    if (
      prefixes.has(token) ||
      prefixes.has(token.split("-")[0]) ||
      entityIds.has(token)
    )
      names.push(token);
  }
  return names;
}

const known = {
  "elysium-models.mjs": 8,
  "pack-loot-schema.mjs": 1,
  "pack-items.mjs": 1,
  "radio-item.mjs": 1,
  "guard-shields.mjs": 2,
  "resident-home.mjs": 11,
  "station-exits.mjs": 1,
  "wine-production.mjs": 1,
  "world/academy-layout.mjs": 1,
  "world/academy.mjs": 33,
  "world/wilderness.mjs": 14,
  "world/wilderness-monsters.mjs": 5,
  "world/elysium-coordinates.mjs": 7,
  "world/elysium-frontier.mjs": 6,
  "world/elysium-travel.mjs": 1,
  "world/resident-life.mjs": 1,
  "world/social.mjs": 2,
  "world/validate.mjs": 2,
  "world/history.mjs": 2,
  "world/lanes.mjs": 8,
  "world/burial.mjs": 3,
  "world/fate-cards.mjs": 5,
  "world/office.mjs": 2,
  "world/talk-knowledge.mjs": 2,
};

it("rules modules name no pack ids beyond the recorded list, which may only shrink", () => {
  expect(HUB_IDS).toEqual(["lamp", "oil", "vale", "pond", "attic"]);
  expect(rules.length).toBeGreaterThan(100);
  const found = {};
  for (const file of rules) {
    const count = packNames(read(new URL(file, root))).length;
    if (count) found[file] = count;
  }
  const worse = Object.entries(found).filter(
    ([file, count]) => count > (known[file] ?? 0),
  );
  expect(worse).toEqual([]);
});
