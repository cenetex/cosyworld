import { describe, expect, it } from "vitest";
import { minorCard } from "../v2/card-game/minor-arcana.mjs";
import { questFor } from "../v2/card-game/talk-quest.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { minorForWant } from "../v2/card-game/world/minor-want.mjs";
import { act } from "./helpers/play.mjs";

const request = (s, source) => questFor(s, source, s.actors[source].want);
const avatar = source => ({ kind: "avatar", source, phase: "helping" });

describe("Minor Arcana on disclosed objectives", () => {
  it("distinguishes taking on Pip's request, delivering a gift and calling the crossing", () => {
    const s = createWorld({ seed: 7 });
    const lamp = request(s, "moth");
    expect(minorForWant(lamp, avatar("moth"))).toBe(minorCard("Cups", "Two"));
    expect(minorForWant(lamp, avatar("keeper"))).toBe(minorCard("Coins", "Knight"));
    expect(minorForWant(request(s, "keeper"), avatar("keeper"))).toBe(minorCard("Batons", "Ten"));
  });

  it("reads the same placement as a shared meal or a choice only with the corresponding evidence", () => {
    const s = createWorld({ seed: 7 });
    for (const id of ["greek-electra-aeschylus", "greek-orestes-aeschylus"]) {
      const want = request(s, id);
      expect(minorForWant(want, { ...avatar(id), contested: true })).toBe(minorCard("Swords", "Two"));
      expect(minorForWant(want, { ...avatar(id), shared: true })).toBe(minorCard("Coins", "Three"));
      expect(minorForWant(want, avatar(id))).toBe(minorCard("Coins", "Queen"));
    }
    const flask = request(s, "ruby-high-ravi");
    expect(minorForWant(flask, avatar("ruby-high-ravi"))).toBe(minorCard("Cups", "Two"));
    expect(minorForWant(flask, { contested: true })).toBe(minorCard("Swords", "Two"));
  });

  it("reads the reason for a journey from the disclosed request, never a resident's name", () => {
    const s = createWorld({ seed: 7 });
    const king = "greek-story-aeschylus-suppliant-women-first";
    const leader = "greek-story-aeschylus-suppliant-women-second";
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = s.actors[king].place;
    s.actors.vale.visited.push(s.actors.vale.place);
    s.actors[king].trust.vale = 2;
    expect(minorForWant(request(s, leader), { shelter: true })).toBe(minorCard("Coins", "Four"));
    const heard = act(s, { kind: "talk", target: king });
    const escort = request(heard, king);
    expect(escort.step).toEqual({ verb: "bring", at: "greek-argive-jury" });
    expect(minorForWant(escort, avatar(king))).toBe(minorCard("Batons", "Knight"));
    expect(minorForWant(escort, { shelter: true })).toBe(minorCard("Batons", "Queen"));
    expect(minorForWant(escort, { publicHearing: true })).toBe(minorCard("Swords", "Knight"));
  });

  it("keeps a follow-up question open and distinguishes it from other responses", () => {
    const question = Object.freeze({ kind: "person", target: "vale", step: Object.freeze({ verb: "talk" }) });
    const context = Object.freeze({ followUp: true, responseSuit: "Swords" });
    expect(minorForWant(question, context)).toBe(minorCard("Swords", "Page"));
    const offered = { kind: "person", target: "ruby-high-sally-science", step: { verb: "bring", to: "vale" } };
    expect(minorForWant(offered, context)).toBe(minorForWant(question, context));
    expect(minorForWant(question, { responseSuit: "Cups" })).toBe(minorCard("Cups", "Queen"));
    expect(minorForWant({ kind: "item", target: "greek-bread" }, { responseSuit: "Coins" }))
      .toBe(minorCard("Coins", "Five"));
    expect(minorForWant({ kind: "place", target: "greek-athens" }, { responseSuit: "Batons" }))
      .toBe(minorCard("Batons", "Seven"));
  });

  it("reads personal homecomings as Sixes and distinguishes a later rest", () => {
    const personal = { phase: "personal" };
    const visit = { kind: "place", target: "pond" };
    const bring = { kind: "item", target: "oil", step: { verb: "bring", at: "station" } };
    const meet = { kind: "person", target: "moth", step: { verb: "meet", at: "pond" } };
    expect(minorForWant(visit, personal)).toBe(minorCard("Batons", "Six"));
    expect(minorForWant(bring, personal)).toBe(minorCard("Coins", "Six"));
    expect(minorForWant(meet, personal)).toBe(minorCard("Cups", "Six"));
    expect(minorForWant(visit, { kind: "route" })).toBe(minorCard("Batons", "Six"));
    expect(minorForWant({ kind: "place", target: "attic" }, { phase: "rest" }))
      .toBe(minorCard("Batons", "Four"));
  });

  it("leaves covered, locked and unsupported objectives unclassified", () => {
    const hidden = { knownGoal: false, contested: true, shared: true };
    const covered = { get target() { throw new Error("Cannot inspect the covered goal"); } };
    expect(minorForWant(covered, hidden)).toBeNull();
    expect(minorForWant({ kind: "connect", target: "humans" }, { phase: "helping" })).toBeNull();
    expect(minorForWant({ kind: "place", target: "station", step: { verb: "give" } })).toBeNull();
    expect(minorForWant({ kind: "person", target: null })).toBeNull();
    expect(minorForWant(null)).toBeNull();
  });
});
