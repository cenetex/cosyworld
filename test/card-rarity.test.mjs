import { describe, expect, it } from "vitest";
import {
  cardLevel,
  levelTier,
  rarityColor,
  romanLevel,
  shownLevel,
} from "../v2/card-game/rarity.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { packDefinitions, packPeople, packPlaces, packThings, hub } from "../v2/card-game/pack-registry.mjs";

describe("card level presentation", () => {
  it.each([
    [0, 5, "common", "#c8dce6"],
    [6, 10, "uncommon", "#8cdcff"],
    [11, 14, "rare", "#be82ff"],
    [15, 18, "epic", "#ffc85a"],
    [19, 20, "legendary", "#fff082"],
    [21, 21, "mythic", "#ff9ce6"],
  ])(
    "keeps levels %i through %i in one Signal colour",
    (from, to, id, color) => {
      for (const level of [from, to]) {
        expect(levelTier(level)).toMatchObject({ id, color, minLevel: from });
        expect(rarityColor(level)).toBe(color);
      }
    },
  );

  it("reads earned levels without giving an owner's level to their things or place", () => {
    const world = {
      actors: {
        keeper: { xp: 45 },
        vale: { xp: 45, arcana: { proved: ["arcanum-0", "arcanum-1"], did: [] } },
      },
      items: { oil: { holder: "keeper" } },
    };
    expect(cardLevel(world, "keeper")).toBe(6);
    expect(cardLevel(world, "vale")).toBe(2);
    expect(cardLevel(world, "oil")).toBe(6);
    expect(cardLevel(world, "attic")).toBe(1);
    world.actors.keeper.xp = 5050;
    expect(cardLevel(world, "keeper")).toBe(21);
    expect(levelTier(cardLevel(world, "keeper")).id).toBe("mythic");
    expect(world.actors.keeper.xp).toBe(5050);
  });

  it("shows a traveler with no cards a blank level, and others their number", () => {
    const world = createWorld({ seed: 3 });
    expect(cardLevel(world, "vale")).toBe(0);
    expect(shownLevel("vale", cardLevel(world, "vale"))).toBe("");
    world.actors.vale.arcana = { proved: ["arcanum-0"], did: [], level: 1 };
    expect(shownLevel("vale", cardLevel(world, "vale"))).toBe("I");
    expect(shownLevel("keeper", 0)).toBe(romanLevel(0));
    expect(shownLevel("lamp", cardLevel(world, "lamp"))).toBe("XIX");
  });

  it("gives items their authored start level and tier, whatever holds them", () => {
    const world = { actors: { vale: { xp: 0 } }, items: {} };
    expect(cardLevel(world, "lamp")).toBe(19);
    expect(levelTier(cardLevel(world, "willows-pipe")).id).toBe("legendary");
    expect(levelTier(cardLevel(world, "greek-olive-branch")).id).toBe("epic");
    expect(levelTier(cardLevel(world, "willows-paddle")).id).toBe("rare");
    expect(levelTier(cardLevel(world, "hoppycat-context-seed")).id).toBe(
      "uncommon",
    );
    expect(cardLevel(world, "greek-water-jar")).toBe(1);
    const pack = structuredClone(
      packDefinitions.find((p) => p.id === "willows"),
    );
    const problems = () => packProblems(pack, hub, Object.keys(packPlaces), Object.keys(packThings), { mountedAvatars: Object.keys(packPeople) });
    expect(problems().join(" ")).not.toContain("item ");
    pack.items["willows-paddle"].startLevel = 0;
    expect(problems().join(" ")).toContain(
      "willows-paddle startLevel",
    );
  });

  it("keeps actual levels in Roman numerals, including subtractive notation", () => {
    expect(
      [0, 1, 4, 9, 10, 19, 20, 29, 30, 49, 50, 144, 2026].map(romanLevel),
    ).toEqual("N I IV IX X XIX XX XXIX XXX XLIX L CXLIV MMXXVI".split(" "));
  });
});
