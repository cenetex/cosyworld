import { describe, expect, it } from "vitest";
import { desireNote, FACTION_SYMBOL } from "../v2/card-game/action-panel.mjs";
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

  it("formats concise mobile-safe desire notes and hides unknown targets", () => {
    const world = createWorld();
    world.ecosystem = {
      placeDesire: { "greek-palace": { kind: "visitor", target: "vale", role: placeRoleKey(world, "greek-palace") } },
      itemDesire: { bell: { kind: "holder", target: "moth", role: itemRoleKey(world, "bell") } },
    };
    const palaceNote = desireNote(world, "greek-palace", () => true);
    expect(palaceNote).toBe(`${FACTION_SYMBOL.crowned} Longs for ${nameOf("vale")}.`);
    expect(palaceNote.length).toBeLessThanOrEqual(56);
    expect(desireNote(world, "greek-palace", () => false)).toBe(FACTION_SYMBOL.crowned);
    expect(desireNote(world, "greek-courtyard", () => false)).toBe(FACTION_SYMBOL.uncrowned);

    const bellNote = desireNote(world, "bell", (id) => id === "moth");
    expect(bellNote).toBe(`Pulls toward ${nameOf("moth")}.`);
    expect(bellNote.length).toBeLessThanOrEqual(56);
    expect(desireNote(world, "bell", () => false)).toBe("");
    expect(desireNote(world, "greek-creon-writ", () => false)).toBe(FACTION_SYMBOL.crowned);
    expect(desireNote(world, "greek-household-token", () => false)).toBe(FACTION_SYMBOL.uncrowned);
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
