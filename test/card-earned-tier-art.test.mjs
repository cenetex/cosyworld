import { expect, it } from "vitest";
import { earnedTierArt } from "../v2/card-game/earned-tier-art.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { POLYNICES_GRAVE } from "../v2/card-game/rules.mjs";

const cards = (before, after) =>
  earnedTierArt(before, after).map(({ card, kind, tier }) => [card, kind, tier]);

it("commissions an avatar portrait on the displayed tier crossing", () => {
  const id = "greek-baker";
  const world = (level, quests = 20) => ({
    actors: { [id]: { level: rankOf(level) }, vale: { arcana: { questCount: quests } } },
    packs: {},
  });
  expect(cards(world(10), world(11, 21))).toEqual([
    [id, "avatar", "rare"],
    ["vale", "avatar", "uncommon"],
  ]);
  expect(earnedTierArt(world(11), world(12, 21))[0].definition.portrait)
    .toBe("assets/shared/characters/vale.png");
  expect(cards(world(11), world(12))).toEqual([]);
  const dead = world(15);
  dead.actors[id].fate = { state: "shade" };
  expect(cards(world(11), dead)).toEqual([]);
});

it("measures item and place progress from the same levels that the cards display", () => {
  const gem = "wilderness-emerald";
  const before = { actors: {}, ecosystem: { itemLevel: { oil: 10 } } };
  const after = {
    actors: {},
    items: { [gem]: { level: 6 }, lamp: { level: 6 }, "local-only-item": { level: 21 } },
    ecosystem: { itemLevel: { oil: 11 }, placeLevel: { [POLYNICES_GRAVE]: 21, pond: 6 } },
    placeMet: { attic: ["one", "two", "three", "four", "five"] },
  };
  expect(cards(before, after)).toEqual([
    ["oil", "item", "rare"],
    [gem, "item", "uncommon"],
    ["pond", "location", "uncommon"],
    ["attic", "location", "uncommon"],
  ]);
  expect(cards(after, structuredClone(after))).toEqual([]);
});

it("keeps authored tier portraits out of the paid queue", () => {
  const id = "hoppycat-arc";
  const world = (level) => ({ actors: { [id]: { level: rankOf(level) } }, packs: {} });
  expect(cards(world(14), world(15))).toEqual([]);
});
