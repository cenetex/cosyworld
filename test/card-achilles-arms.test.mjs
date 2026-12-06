import { describe, expect, it } from "vitest";
import { createWorld, exits } from "../v2/card-game/world.mjs";
import { activeWeapon, chooseHeldItem } from "../v2/card-game/held-item.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { heirloomTable, heirloomWant } from "../v2/card-game/world/heirloom.mjs";
import { validWant } from "../v2/card-game/want.mjs";

const spear = "greek-guards-spear",
  shield = "greek-ajax-shield",
  achilles = "greek-story-euripides-iphigenia-at-aulis-second",
  peleus = "greek-story-euripides-andromache-second";
const world = () => {
  const s = createWorld({ seed: 13 });
  s.crossings["pond-greek-harbor"].discovered = true;
  return s;
};

describe("Achilles' arms", () => {
  it("names one spear and one shield", () => {
    expect([packThings[spear].name, packThings[shield].name]).toEqual(["Ash Spear", "Achilles’ Shield"]);
  });

  it.each([
    ["greek-guard", "spear"],
    [achilles, "spear"],
    ["greek-colonus-theseus", "spear"],
    ["vale", undefined],
    ["greek-elder", undefined],
  ])("%s holding the spear fights with %s", (id, weapon) => {
    const s = world();
    s.items[spear].holder = id;
    chooseHeldItem(s, id, spear);
    expect(activeWeapon(s, id)).toBe(weapon);
  });

  it("makes Achilles the heir, spear then shield, with Peleus to help", () => {
    const heir = heirloomTable().heirs.find((h) => h.heir === achilles);
    expect(heir).toMatchObject({ pieces: [spear, shield], members: [peleus] });
    const s = world();
    expect(heirloomWant(s, achilles)).toMatchObject({ target: spear, story: true, step: { verb: "bring", at: "greek-aulis" } });
    expect(heirloomWant(s, peleus)).toMatchObject({ target: spear, step: { verb: "give", to: achilles } });
    s.actors[achilles].want = heirloomWant(s, achilles);
    expect(validWant(s, achilles)).toBe(true);
    s.items[spear].holder = "greek-aulis";
    expect(heirloomWant(s, achilles)?.target).toBe(shield);
  });

  it("a guard without the spear still keeps his gate", () => {
    const s = world();
    s.actors.vale.place = "greek-gate";
    s.items[spear].holder = "vale";
    expect(s.actors["greek-guard"].place).toBe("greek-gate");
    expect(exits(s, "greek-gate", "vale")).not.toContain("greek-battlefield");
  });
});
