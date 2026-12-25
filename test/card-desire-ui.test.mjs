import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import {
  createWorld,
  itemDesireOf,
  itemRoleKey,
  nameOf,
  placeDesireOf,
  placeRoleKey,
} from "../v2/card-game/rules.mjs";
import { sourceOffers } from "../v2/card-game/world/assist-offers.mjs";
import { minorForWant } from "../v2/card-game/world/minor-want.mjs";
import { validateWorld } from "../v2/card-game/world.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { tableQuests } from "../v2/card-game/quest-hand.mjs";
import { act, reload } from "./helpers/play.mjs";

function restoredOffer(world, owner) {
  const saved = reload(world);
  return tableQuests(saved, "vale", availableCards(saved)).find(card => card.owner === owner)?.quest;
}

const entityFacts = (world, id, isCovered = null) =>
  narrativeContext(world, null, isCovered).entities.find((e) => e.id === id)?.facts ?? [];

describe("unified neural desire help offers and narrator surfacing", () => {
  it("re-exports itemRoleKey and placeRoleKey from rules.mjs", () => {
    const world = createWorld();
    expect(typeof itemRoleKey).toBe("function");
    expect(typeof placeRoleKey).toBe("function");
    expect(["crowned", "crownless", "natural"]).toContain(placeRoleKey(world, "greek-palace"));
    expect(["crowned", "crownless", "natural"]).toContain(itemRoleKey(world, "bell"));
  });

  it("unifies neural item and place desires into real assist help offers with Minor Arcana suits", () => {
    let world = createWorld({ opening: false, seed: 17 });
    const player = world.actors.vale;
    player.place = "pond";
    player.visited = ["attic", "station", "behind-station", "pond"];
    world.actors.moth.trust.vale = 1;
    world.actors.moth.place = "station";
    player.arcana = { proved: [], did: [], questCount: 3, readings: 0 };
    world.items.cloth.holder = "vale";
    world.items.bell.holder = "behind-station";
    world.ecosystem = {
      itemDesire: {
        cloth: { kind: "visit", target: "station", role: "natural", since: 0 },
      },
      placeDesire: {
        station: { kind: "item", target: "bell", role: "natural", since: 0 },
      },
    };

    const offers = sourceOffers(world, "vale");
    const clothOffer = offers.find((o) => o.kind === "item" && o.source === "cloth");
    expect(clothOffer?.want).toMatchObject({ kind: "item", target: "cloth", step: { verb: "bring", at: "station" } });
    expect(minorForWant(clothOffer.want, { kind: "item" })?.suit).toBe("Lamp");

    expect(restoredOffer(world, "cloth")).toMatchObject({ offer: "cloth", step: clothOffer.want.step });
    world = act(world, { kind: "assist", target: "cloth" });
    expect(() => validateWorld(world)).not.toThrow();

    const placeWorld = createWorld({ opening: false, seed: 17 });
    placeWorld.actors.vale.place = "station";
    placeWorld.actors.vale.arcana = { proved: [], did: [], questCount: 3, readings: 0 };
    placeWorld.actors.vale.visited = ["attic", "station", "behind-station", "pond"];
    placeWorld.actors.moth.trust.vale = 1;
    placeWorld.items.bell.holder = "behind-station";
    placeWorld.ecosystem = {
      placeDesire: {
        station: { kind: "item", target: "bell", role: "natural", since: 0 },
      },
    };
    const stationOffer = sourceOffers(placeWorld, "vale").find((o) => o.kind === "place" && o.source === "station");
    expect(stationOffer?.want).toMatchObject({ kind: "place", target: "station", step: { verb: "lay", items: ["bell"] } });
    expect(minorForWant(stationOffer.want, { kind: "place" })?.suit).toBe("Lamp");

    expect(restoredOffer(placeWorld, "station")).toMatchObject({ offer: "station", step: stationOffer.want.step });

    const giveWorld = createWorld({ opening: false, seed: 17 });
    giveWorld.actors.vale.place = "pond";
    giveWorld.actors.moth.place = "station";
    giveWorld.actors.moth.trust.vale = 1;
    giveWorld.items.cloth.holder = "vale";
    giveWorld.ecosystem = {
      itemDesire: { cloth: { kind: "holder", target: "moth", role: "natural", since: 0 } },
    };
    const giveOffer = sourceOffers(giveWorld, "vale").find((o) => o.kind === "item" && o.source === "cloth");
    expect(giveOffer?.want).toMatchObject({ kind: "item", target: "cloth", step: { verb: "give", to: "moth" } });
    expect(minorForWant(giveOffer.want, { kind: "item" })?.suit).toBe("Lamp");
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
