import { describe, expect, it } from "vitest";
import { addLog, createWorld } from "../v2/card-game/world.mjs";
import { ownDead, realmOf, realms, rulerOf, settleBurialLaw } from "../v2/card-game/world/burial-law.mjs";

const bury = (dead, place, by = "vale") => {
  const before = createWorld();
  before.actors[dead].fate = { state: "shade", turn: before.turn };
  const after = structuredClone(before);
  after.actors[dead].fate = { ...after.actors[dead].fate, state: "grave", place, buriedAt: after.turn };
  after.log.push({ seq: (after.eventSeq ?? after.log.length) + 1, turn: after.turn, kind: "action", verb: "bury", actorId: by, targetId: dead, text: "" });
  after.eventSeq = (after.eventSeq ?? after.log.length - 1) + 1;
  settleBurialLaw(after, before, addLog);
  return after.burialLaw?.cases ?? [];
};

describe("burials need leave from whoever rules the land", () => {
  it("gives each faction its own lands and a ruler", () => {
    expect(realmOf("greek-polynices-hollow")?.id).toBe("greek-creons-thebes");
    expect(realmOf("greek-academy-court")?.id).toBe("greek-athenians");
    expect(realmOf("greek-delphi")).toBe(null);
    const lands = realms().flatMap((f) => f.lands);
    expect(new Set(lands).size).toBe(lands.length);
    const world = createWorld();
    expect(rulerOf(world, realms().find((f) => f.id === "greek-creons-thebes"))).toBe("greek-creon");
  });

  it("opens a case when an outsider's dead are buried in a faction's lands without leave", () => {
    const [c] = bury("greek-adrastus", "greek-academy-court");
    expect(c).toMatchObject({ dead: "greek-adrastus", realm: "greek-athenians", by: ["vale"] });
  });

  it("lets a faction bury its own dead, and needs no leave where nobody rules", () => {
    const athens = realms().find((f) => f.id === "greek-athenians");
    expect(ownDead(createWorld(), athens, "greek-academy-plato")).toBe(true);
    expect(bury("greek-academy-plato", "greek-academy-court")).toEqual([]);
    expect(bury("greek-adrastus", "greek-delphi")).toEqual([]);
  });

  it("counts Creon's rival as nobody's own dead in Thebes", () => {
    const thebes = realms().find((f) => f.id === "greek-creons-thebes");
    expect(ownDead(createWorld(), thebes, "greek-polynices-shade")).toBe(false);
  });
});
