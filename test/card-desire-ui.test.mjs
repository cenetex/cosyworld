import { describe, expect, it } from "vitest";
import { desireBadge, desireNote, FACTION_SUIT } from "../v2/card-game/action-panel.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import {
  createWorld,
  itemDesireOf,
  itemRoleKey,
  nameOf,
  placeDesireOf,
  placeRoleKey,
} from "../v2/card-game/rules.mjs";

const entityFacts = (world, id, isCovered = null) =>
  narrativeContext(world, null, isCovered).entities.find((e) => e.id === id)?.facts ?? [];

describe("emergent desire and faction alignment UI/narrator surfacing", () => {
  it("re-exports itemRoleKey and placeRoleKey from rules.mjs", () => {
    const world = createWorld();
    expect(typeof itemRoleKey).toBe("function");
    expect(typeof placeRoleKey).toBe("function");
    expect(["crowned", "uncrowned", "natural"]).toContain(placeRoleKey(world, "greek-palace"));
    expect(["crowned", "uncrowned", "natural"]).toContain(itemRoleKey(world, "bell"));
  });

  it("maps desires and faction ground to CosyWorld suit symbols (Moth, Bell, Scarf, Lamp) and hides unknown targets", () => {
    const world = createWorld();
    world.ecosystem = {
      placeDesire: {
        "greek-palace": { kind: "visitor", target: "vale", role: placeRoleKey(world, "greek-palace") },
        pond: { kind: "visitor", target: "moth", role: "natural" },
        station: { kind: "item", target: "lamp", role: "natural" },
      },
      itemDesire: {
        bell: { kind: "holder", target: "moth", role: itemRoleKey(world, "bell") },
        lamp: { kind: "visit", target: "pond", role: itemRoleKey(world, "lamp") },
      },
    };
    const palace = desireBadge(world, "greek-palace", () => true);
    expect(palace).toEqual({ suit: FACTION_SUIT.crowned, text: `Longs for ${nameOf("vale")}.`, label: `Longs for ${nameOf("vale")} (Crowned).` });
    expect(palace.text.length).toBeLessThanOrEqual(56);
    expect(desireBadge(world, "greek-palace", () => false)).toEqual({ suit: "Bell", text: "", label: "Crowned ground." });
    expect(desireBadge(world, "greek-courtyard", () => false)).toEqual({ suit: "Scarf", text: "", label: "Uncrowned ground." });

    expect(desireBadge(world, "pond", () => true)).toEqual({ suit: "Moth", text: `Longs for ${nameOf("moth")}.`, label: `Longs for ${nameOf("moth")}.` });
    expect(desireBadge(world, "station", () => true)).toEqual({ suit: "Lamp", text: `Longs for ${nameOf("lamp")}.`, label: `Longs for ${nameOf("lamp")}.` });
    expect(desireBadge(world, "pond", () => false)).toBeNull();

    expect(desireBadge(world, "bell", (id) => id === "moth")).toEqual({ suit: "Lamp", text: `Pulls toward ${nameOf("moth")}.`, label: `Pulls toward ${nameOf("moth")}.` });
    expect(desireBadge(world, "lamp", (id) => id === "pond")).toEqual({ suit: "Moth", text: `Pulls toward ${nameOf("pond")}.`, label: `Pulls toward ${nameOf("pond")}.` });
    expect(desireBadge(world, "bell", () => false)).toBeNull();
    expect(desireNote(world, "bell", () => false)).toBe("");
    expect(desireBadge(world, "greek-creon-writ", () => false)).toEqual({ suit: "Bell", text: "", label: "Crowned item." });
    expect(desireBadge(world, "greek-household-token", () => false)).toEqual({ suit: "Scarf", text: "", label: "Uncrowned item." });
  });

  it("surfaces known desires and faction ground in narrativeContext without leaking unseen targets", () => {
    const world = createWorld();
    const palaceRole = placeRoleKey(world, "greek-palace");
    world.actors.vale.place = "greek-palace";
    world.actors.vale.visited = ["greek-palace", "pond"];
    world.actors.vale.talked = ["moth"];
    world.items.bell.holder = "greek-palace";
    world.ecosystem = {
      placeDesire: { "greek-palace": { kind: "visitor", target: "moth", role: palaceRole } },
      itemDesire: { bell: { kind: "visit", target: "pond", role: itemRoleKey(world, "bell") } },
    };
    const palaceFacts = entityFacts(world, "greek-palace");
    expect(placeDesireOf(world, "greek-palace")?.target).toBe("moth");
    expect(palaceFacts.some((f) => f.includes(`Longs for ${nameOf("moth")}`) && f.includes("Crowned"))).toBe(true);
    const bellFacts = entityFacts(world, "bell");
    expect(itemDesireOf(world, "bell")?.target).toBe("pond");
    expect(bellFacts.some((f) => f.includes(`Pulls toward ${nameOf("pond")}`))).toBe(true);

    const unseen = structuredClone(world);
    unseen.ecosystem.itemDesire.bell = { kind: "visit", target: "greek-egypt-tomb", role: itemRoleKey(unseen, "bell") };
    expect(itemDesireOf(unseen, "bell")?.target).toBe("greek-egypt-tomb");
    const leaked = entityFacts(unseen, "bell").join("\n");
    expect(leaked).not.toContain(nameOf("greek-egypt-tomb"));
    expect(leaked).not.toContain("Pulls toward");

    const covered = entityFacts(world, "greek-palace", (id) => id === "moth").join("\n");
    expect(covered).not.toContain(nameOf("moth"));
    expect(covered).toContain("Crowned ground.");
  });
});
