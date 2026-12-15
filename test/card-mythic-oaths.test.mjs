import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { newWant, wantCandidates } from "../v2/card-game/want.mjs";
import { pickWeightedWant, settleEcosystem } from "../v2/card-game/world/ecosystem.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { grievancesForActor, isContestedTarget, recordOathGrievance, registerContested, swearCoalition } from "../v2/card-game/rules.mjs";
import { filterOathCandidates, validMythicOaths } from "../v2/card-game/world/mythic-oaths.mjs";

const wantApi = (s) => ({
  carried: () => [],
  rootHolder: (id) => s.items[id].holder,
  valueOf: () => 5,
  reachable: () => ["attic"],
  obtainable: (_, id) => id === "cloth" || id === "oil",
  player: (id) => id === "vale",
});

describe("mythic oaths: contested desires and coalition war", () => {
  it("allows multiple residents to want a contested item while keeping non-contested suppression", () => {
    const s = createWorld();
    s.actors.moth.place = "station"; s.actors.keeper.place = "attic";
    s.items.cloth.holder = "keeper"; s.items.oil.holder = "keeper";
    s.actors.keeper.want = newWant("place", "attic", 0);
    const rival = Object.keys(s.actors).find((id) => !["moth", "keeper", "vale"].includes(id));
    s.actors[rival].want = newWant("item", "cloth", 0);
    expect(wantCandidates(s, "moth", wantApi(s)).filter((c) => c.startsWith("item:"))).toEqual(["item:oil"]);

    registerContested(s, "cloth");
    expect([isContestedTarget(s, "cloth"), isContestedTarget(s, "oil")]).toEqual([true, false]);
    expect(wantCandidates(s, "moth", wantApi(s)).filter((c) => c.startsWith("item:"))).toEqual(["item:cloth", "item:oil"]);

    s.actors[rival].want = newWant("item", "oil", 0);
    expect(wantCandidates(s, "moth", wantApi(s)).filter((c) => c.startsWith("item:"))).toEqual(["item:cloth"]);
  });

  it("propagates grievances to coalition allies on seizure and ranks prize and rival leader #1", () => {
    const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    s.items["greek-water-jar"].holder = "greek-creon";
    registerContested(s, "greek-water-jar");
    expect(filterOathCandidates(s, "greek-theseus", [{ kind: "place", target: "pond" }, { kind: "item", target: "greek-water-jar" }]).map((c) => c.target)).toEqual(["greek-water-jar"]);
    expect(filterOathCandidates(s, "greek-creon", [{ kind: "place", target: "pond" }, { kind: "item", target: "greek-water-jar" }])).toHaveLength(2);
    swearCoalition(s, "greek-creons-thebes", "greek-spartans");

    s.items["greek-water-jar"].holder = "greek-theseus";
    settleEcosystem(s, { kind: "take", actor: "greek-theseus", item: "greek-water-jar" }, s.actors["greek-theseus"].place);

    expect(grievancesForActor(s, "greek-creon")).toEqual([
      { fromFaction: "greek-creons-thebes", againstFaction: "greek-athenians", target: "greek-water-jar", turn: 0 },
    ]);
    expect(grievancesForActor(s, "greek-menelaus-egypt")).toEqual([
      { fromFaction: "greek-spartans", againstFaction: "greek-athenians", target: "greek-water-jar", turn: 0 },
    ]);
    expect(grievancesForActor(s, "greek-theseus")).toEqual([]);
    const prizePool = ["place:pond", "person:greek-antigone", "item:greek-water-jar"];
    const rivalPool = ["place:pond", "person:greek-antigone", "person:greek-theseus"];
    expect(filterOathCandidates(s, "greek-creon", [{ kind: "place", target: "pond" }, { kind: "item", target: "greek-water-jar" }]).map((c) => c.target)).toEqual(["greek-water-jar"]);
    for (let roll = 0; roll < 10; roll++) {
      expect(pickWeightedWant(s, "greek-creon", prizePool, roll)).toBe("item:greek-water-jar");
      expect(pickWeightedWant(s, "greek-menelaus-egypt", prizePool, roll)).toBe("item:greek-water-jar");
      expect(pickWeightedWant(s, "greek-creon", rivalPool, roll)).toBe("person:greek-theseus");
      expect(pickWeightedWant(s, "greek-menelaus-egypt", rivalPool, roll)).toBe("person:greek-theseus");
    }
  });

  it("clears grievances on return, validates saves strictly, and surfaces oath narrative facts", () => {
    const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    s.items["greek-water-jar"].holder = "greek-creon";
    registerContested(s, "greek-water-jar");
    expect(filterOathCandidates(s, "greek-theseus", [{ kind: "place", target: "pond" }, { kind: "item", target: "greek-water-jar" }]).map((c) => c.target)).toEqual(["greek-water-jar"]);
    expect(filterOathCandidates(s, "greek-creon", [{ kind: "place", target: "pond" }, { kind: "item", target: "greek-water-jar" }])).toHaveLength(2);
    swearCoalition(s, "greek-creons-thebes", "greek-spartans");
    recordOathGrievance(s, "greek-creons-thebes", "greek-athenians", "greek-water-jar");
    recordOathGrievance(s, "greek-spartans", "greek-athenians", "greek-water-jar");

    const restored = decodeSave(encodeSave(s));
    expect(validateWorld(restored)).toBeTruthy();
    expect(restored.mythic.oaths.grievances).toHaveLength(2);

    delete s.opening;
    s.packs["greek-drama"].met["greek-creon"] = 0;
    s.actors.vale.place = "greek-palace"; s.actors["greek-creon"].place = "greek-palace";
    s.items["greek-water-jar"].holder = "greek-palace";
    const ctx = narrativeContext(s);
    expect(ctx.entities.find((e) => e.id === "greek-creon")?.facts.some((f) => /Bound by coalition oath against .*Athenians/i.test(f))).toBe(true);
    expect(ctx.entities.find((e) => e.id === "greek-water-jar")?.facts).toContain("Contested prize sought by rival factions.");

    s.items["greek-water-jar"].holder = "greek-creon";
    settleEcosystem(s, { kind: "give", actor: "greek-theseus", target: "greek-creon", item: "greek-water-jar" }, "greek-palace");
    expect([grievancesForActor(s, "greek-creon"), grievancesForActor(s, "greek-menelaus-egypt")]).toEqual([[], []]);

    const badTurn = structuredClone(s);
    badTurn.mythic.oaths.grievances = [{ fromFaction: "greek-spartans", againstFaction: "greek-athenians", target: "greek-water-jar", turn: 99 }];
    expect(validMythicOaths(badTurn)).toBe(false);
    expect(() => validateWorld(badTurn)).toThrow();

    const badKey = structuredClone(s);
    badKey.mythic.bogus = true;
    expect(() => validateWorld(badKey)).toThrow();

    const badContested = structuredClone(s);
    badContested.mythic.oaths.contested = ["no-such-entity"];
    expect(validMythicOaths(badContested)).toBe(false);
    expect(() => validateWorld(badContested)).toThrow();

    const badFaction = structuredClone(s);
    badFaction.mythic.oaths.coalitions = { "no-such-faction": ["greek-spartans"] };
    expect(validMythicOaths(badFaction)).toBe(false);
    expect(() => validateWorld(badFaction)).toThrow();
  });
});
