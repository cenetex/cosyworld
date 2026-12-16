import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, exits, legalActions, nameOf, play, validateWorld, wantAPI } from "../v2/card-game/world.mjs";
import { addSeaGrudge, homeAnchorOf, isHeldAtPlace, seaLaneBlockedByGrudge, setHomeAnchor, setRetentiveHold } from "../v2/card-game/rules.mjs";
import { filterOdysseyCandidates, MAX_SEA_GRUDGES, settleMythicOdyssey } from "../v2/card-game/world/mythic-odyssey.mjs";
import { pickWeightedWant } from "../v2/card-game/world/ecosystem.mjs";
import { newWant, reviseStalledWants } from "../v2/card-game/want.mjs";
import { courseOptions, learnLane, summonTransport } from "../v2/card-game/pack-transport.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";

describe("mythic odyssey", () => {
  it("keeps anchored home desire unexpiring, clears it on arrival, and boosts crownless rivals", () => {
    let s = createWorld({ opening: false, seed: 7 });
    s.actors.moth.place = "station";
    s.actors.moth.want = newWant("place", "pond", 0);
    setHomeAnchor(s, "moth", "pond");
    s.turn = s.revision = 500;
    reviseStalledWants(s, ["moth"], { ...wantAPI(s), reachable: () => [] });
    expect(s.actors.moth.want).toMatchObject({ kind: "place", target: "pond" });
    expect(homeAnchorOf(s, "moth")).toEqual({ place: "pond", since: 0 });

    expect(filterOdysseyCandidates(s, "greek-antigone", [{ kind: "place", target: "attic" }, { kind: "place", target: "pond" }]).map((c) => c.target)).toEqual(["pond"]);
    expect(filterOdysseyCandidates(s, "greek-creon", [{ kind: "place", target: "attic" }, { kind: "place", target: "pond" }])).toHaveLength(2);
    for (let roll = 0; roll < 10; roll++)
      expect(pickWeightedWant(s, "greek-antigone", ["place:attic", "place:pond", "place:station"], roll)).toBe("place:pond");

    s.actors.vale.place = "station";
    s.items.lamp.holder = "vale";
    s.actors.vale.heldItem = "lamp";
    setHomeAnchor(s, "vale", "pond");
    s = play(s, legalActions(s, "vale").find((a) => a.kind === "move" && a.target === "pond")).state;
    expect(s.actors.vale.place).toBe("pond");
    expect(homeAnchorOf(s, "vale")).toBeNull();
    setHomeAnchor(s, "moth", "pond");
    s.actors.moth.place = "pond";
    settleMythicOdyssey(s, { kind: "accompany", actor: "vale", target: "moth" });
    expect(homeAnchorOf(s, "moth")).toBeNull();
    expect(filterOdysseyCandidates(s, "greek-antigone", [{ kind: "place", target: "attic" }, { kind: "place", target: "pond" }])).toHaveLength(2);
  });

  it("holds a guest with a retentive host until released by item, host trust, or turn", () => {
    const s = createWorld({ opening: false, seed: 11 });
    s.actors.vale.place = "station";
    s.items.lamp.holder = "vale";
    s.actors.vale.heldItem = "lamp";
    s.items.bell.holder = "pond";
    expect(exits(s, "station", "vale").length).toBeGreaterThan(0);

    setRetentiveHold(s, "station", { host: "moth", guest: "vale", releaseItem: "bell", untilTurn: 20 });
    expect(isHeldAtPlace(s, "station", "vale")).toBe(true);
    expect(exits(s, "station", "vale")).toEqual([]);
    expect(exits(s, "station", "moth").length).toBeGreaterThan(0);

    const byItem = structuredClone(s);
    byItem.items.bell.holder = "vale";
    expect(isHeldAtPlace(byItem, "station", "vale")).toBe(false);
    expect(exits(byItem, "station", "vale").length).toBeGreaterThan(0);
    const settledItem = play(byItem, legalActions(byItem, "vale").find((a) => a.kind === "wait")).state;
    expect(settledItem.mythic.odyssey.holds?.station).toBeUndefined();

    const byTrust = structuredClone(s);
    byTrust.actors.moth.trust.vale = 2;
    expect(isHeldAtPlace(byTrust, "station", "vale")).toBe(false);
    expect(exits(byTrust, "station", "vale").length).toBeGreaterThan(0);

    const byTurn = structuredClone(s);
    byTurn.turn = byTurn.revision = 20;
    expect(isHeldAtPlace(byTurn, "station", "vale")).toBe(false);
    expect(exits(byTurn, "station", "vale").length).toBeGreaterThan(0);
    const settledTurn = play(byTurn, legalActions(byTurn, "vale").find((a) => a.kind === "wait")).state;
    expect(settledTurn.mythic.odyssey.holds?.station).toBeUndefined();
  });

  it("shows a learned course barred by a grudge at Scylla’s dock", () => {
    const s = createWorld({ seed: 13 });
    s.packs["greek-drama"].scope = "full";
    const dock = "greek-pagasae", port = "greek-sicily";
    summonTransport(s, "greek-scylla", dock);
    s.actors.vale.place = "greek-scylla";
    addSeaGrudge(s, "vale", dock, port, "Poseidon");
    expect(availableCards(s)).not.toContain(port);
    learnLane(s, "vale", dock, port);
    expect(availableCards(s)).toContain(port);
    expect(courseOptions(s, "greek-scylla", "vale")).not.toContain(port);
    expect(cardPlay(s, [port]).action).toBeFalsy();
    expect(cardPlay(s, [port]).hint).toBe("Sea lane barred by grudge.");
  });

  it("blocks cursed sea lanes, validates saves strictly, and surfaces odyssey narrative facts", () => {
    const s = createWorld({ opening: false, seed: 13 });
    s.packs["greek-drama"].scope = "full";
    summonTransport(s, "greek-scylla", "greek-pagasae");
    s.actors.vale.place = "greek-scylla";
    learnLane(s, "vale", "greek-pagasae", "greek-lemnos");
    learnLane(s, "vale", "greek-pagasae", "greek-sicily");
    addSeaGrudge(s, "vale", "greek-pagasae", "greek-lemnos", "Poseidon");
    expect(seaLaneBlockedByGrudge(s, "vale", "greek-lemnos", "greek-pagasae")).toBe(true);
    expect(courseOptions(s, "greek-scylla", "vale")).not.toContain("greek-lemnos");
    expect(courseOptions(s, "greek-scylla", "vale")).toContain("greek-sicily");

    const other = structuredClone(s);
    other.actors.vale.place = "greek-pagasae";
    other.actors.moth.place = "greek-scylla";
    learnLane(other, "moth", "greek-pagasae", "greek-lemnos");
    expect(courseOptions(other, "greek-scylla", "moth")).toContain("greek-lemnos");

    setHomeAnchor(s, "vale", "attic");
    setRetentiveHold(s, "greek-scylla", { host: "moth", guest: "vale", releaseItem: "bell", untilTurn: 10 });
    const loaded = decodeSave(encodeSave(s));
    expect(validateWorld(loaded)).toBe(loaded);
    expect(loaded.mythic.odyssey).toEqual(s.mythic.odyssey);

    const badPlace = structuredClone(s);
    badPlace.mythic.odyssey.anchors.vale.place = "nowhere";
    expect(() => validateWorld(badPlace)).toThrow();
    const badKey = structuredClone(s);
    badKey.mythic.extra = {};
    expect(() => validateWorld(badKey)).toThrow();
    const tooMany = structuredClone(s);
    tooMany.mythic.odyssey.grudges.vale = Array.from({ length: MAX_SEA_GRUDGES + 1 }, () => ({ from: "greek-pagasae", to: "greek-lemnos", patron: "Poseidon", since: 0 }));
    expect(() => validateWorld(tooMany)).toThrow();

    const facts = narrativeContext(s).entities.find((e) => e.id === "vale")?.facts.join("\n") ?? "";
    expect(facts).toContain(nameOf("attic"));
    expect(facts).toContain(nameOf("moth"));
    expect(facts).toContain("Poseidon");
  });
});
