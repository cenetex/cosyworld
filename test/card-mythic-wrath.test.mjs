import { settleStandoffs } from "../v2/card-game/world/standoffs.mjs";
import { describe, expect, it } from "vitest";
import { questing } from "./helpers/first-quest.mjs";
import { createWorld as baseCreateWorld, decodeSave, encodeSave, legalActions, plan, play, validateWorld, wantAPI } from "../v2/card-game/world.mjs";
import { newWant, reviseStalledWants } from "../v2/card-game/want.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { enableMythicWrath, isWithdrawn, openRansom, ransomOf, slightWarrior, triggerGriefFlip, vengeanceOf } from "../v2/card-game/rules.mjs";
import { settleMythicWrath } from "../v2/card-game/world/mythic-wrath.mjs";

const createWorld = (...args) => questing(baseCreateWorld(...args));

describe("mythic wrath: honor withdrawal, grief flip and ransom", () => {
  it("keeps hub actors unwithdrawn by default and makes a slighted warrior withdraw from errands", () => {
    const s = createWorld();
    expect(isWithdrawn(s, "moth")).toBe(false);
    s.actors.moth.place = "pond";
    s.actors.moth.want = newWant("place", "station", s.turn);
    expect(plan(s, "moth").action.kind).toBe("move");
    enableMythicWrath(s, ["moth", "greek-guard"]);
    expect(slightWarrior(s, "moth", "keeper", "lamp")).toBe(true);
    expect(isWithdrawn(s, "moth")).toBe(true);
    expect(plan(s, "moth").action.kind).toBe("wait");
    s.items.lamp.holder = "greek-creon";
    settleMythicWrath(s, { kind: "ask", actor: "greek-creon", target: "greek-guard", item: "lamp" });
    expect(isWithdrawn(s, "greek-guard")).toBe(true);
    expect(s.mythic.wrath.withdrawn["greek-guard"].slightedBy).toBe("greek-creon");
  });

  it("shatters withdrawal into unexpiring vengeance on trusted grief flip", () => {
    const s = createWorld();
    enableMythicWrath(s, ["moth"]);
    s.actors.moth.place = "pond";
    s.actors.keeper.place = "station";
    s.actors.vale.place = "pond";
    s.actors.moth.trust = { ...(s.actors.moth.trust || {}), vale: 2 };
    slightWarrior(s, "moth", "keeper", "lamp");
    expect(triggerGriefFlip(s, "vale", "keeper", "listener")).toContain("moth");
    expect(isWithdrawn(s, "moth")).toBe(false);
    expect(vengeanceOf(s, "moth")).toEqual({ target: "keeper", fallen: "vale", turn: s.turn, kin: "listener" });
    expect(s.actors.moth.want).toEqual({ kind: "person", target: "keeper", since: s.turn, refusals: 0, step: { verb: "attack" } });
    expect(narrativeContext(s).entities.find((e) => e.id === "moth")?.facts.some((f) => f.includes("vengeance"))).toBe(true);
    s.turn += 500;
    s.revision += 500;
    reviseStalledWants(s, ["moth"], wantAPI(s), s);
    expect(s.actors.moth.want?.target).toBe("keeper");
    expect(s.actors.moth.want?.step?.verb).toBe("attack");
    expect(plan(s, "moth").action).toMatchObject({ kind: "move", target: "station" });
    s.actors.moth.place = "station";
    expect(plan(s, "moth").action).toMatchObject({ kind: "threaten", target: "keeper" });
    s.defeats = { keeper: 1 };
    settleMythicWrath(s, { kind: "attack", actor: "moth", target: "keeper" });
    expect(vengeanceOf(s, "moth")).not.toBeNull();
    s.actors.keeper.beatenAt = s.turn;
    settleMythicWrath(s, { kind: "attack", actor: "moth", target: "keeper" });
    expect(vengeanceOf(s, "moth")).toBeNull();
    expect(ransomOf(s, "listener")).toEqual({ holder: "moth", fallen: "keeper", turn: s.turn });
  });

  it("keeps ransom kin out of a three-person battle until the truce ends", () => {
    const start = createWorld({ seed: 3 });
    for (const id of ["vale", "moth", "keeper"]) start.actors[id].place = "pond";
    const threat = legalActions(start).find((a) => a.kind === "threaten" && a.target === "moth");
    const s = play(start, threat).state;
    expect(s.standoffs[0].resolve).toEqual({ vale: 4, moth: 4, keeper: 4 });
    expect(openRansom(s, "keeper", "moth", "listener")).toBe(true);
    settleStandoffs(s);
    expect(s.standoffs[0].resolve).toEqual({ vale: 4, moth: 4 });
    expect(decodeSave(encodeSave(s)).standoffs[0].resolve).not.toHaveProperty("keeper");
    settleMythicWrath(s, { kind: "talk", actor: "keeper", target: "moth" });
    settleStandoffs(s);
    expect(s.standoffs[0].resolve.keeper).toBe(4);
  });

  it("guides unarmed ransom kin to peaceful talk, surfaces narrative facts and validates saves", () => {
    let s = createWorld();
    enableMythicWrath(s, ["moth"]);
    s.actors.moth.place = "station";
    s.actors.keeper.place = "pond";
    s.actors.vale.place = "station";
    expect(openRansom(s, "keeper", "moth", "vale")).toBe(true);
    expect(ransomOf(s, "keeper")).toEqual({ holder: "moth", fallen: "vale", turn: s.turn });
    expect(plan(s, "keeper").action).toMatchObject({ kind: "move", target: "station" });
    s.actors.keeper.place = "station";
    s.standoffs = [{ place: "station", challenger: "moth", defender: "keeper", resolve: { moth: 4, keeper: 4 }, guarding: {}, struck: {}, steppedBack: {}, covering: {}, hitBy: {} }];
    expect(openRansom(s, "keeper", "moth", "vale")).toBe(true);
    expect(s.standoffs).toEqual([]);
    expect(plan(s, "keeper").action).toMatchObject({ kind: "talk", target: "moth" });
    slightWarrior(s, "moth", "vale", "lamp");
    const ctx = narrativeContext(s);
    expect(ctx.entities.find((e) => e.id === "keeper")?.facts.some((f) => f.includes("ransom"))).toBe(true);
    expect(ctx.entities.find((e) => e.id === "moth")?.facts.some((f) => f.includes("Withdrawn"))).toBe(true);
    const roundtrip = decodeSave(encodeSave(s));
    expect(roundtrip.mythic).toEqual(s.mythic);
    expect(validateWorld(roundtrip)).toBe(roundtrip);
    expect(openRansom(s, "vale", "moth", "keeper")).toBe(true);
    expect(legalActions(s, "vale").some((a) => a.kind === "threaten" && a.target === "moth")).toBe(false);
    const talkAction = legalActions(s, "vale").find((a) => a.kind === "talk" && a.target === "moth");
    s = play(s, talkAction, s.revision, "vale").state;
    expect(ransomOf(s, "vale")).toBeNull();
    const corrupt = [
      (w) => { w.mythic.unknown = {}; },
      (w) => { w.mythic.wrath.withdrawn.nobody = { slightedBy: "vale", turn: 0 }; },
      (w) => { w.mythic.wrath.withdrawn.moth.prize = "no-such-item"; },
      (w) => { w.mythic.wrath.ransom.keeper.turn = w.turn + 10; },
      (w) => { w.mythic.wrath.vengeance.moth = { target: "vale", fallen: "keeper", turn: 0 }; },
    ];
    for (const mutate of corrupt) {
      const bad = structuredClone(roundtrip);
      mutate(bad);
      expect(() => validateWorld(bad)).toThrow();
    }
  });

  it("finds the killer's kin when none is named, so beating the killer opens a ransom", () => {
    const s = createWorld();
    enableMythicWrath(s);
    s.actors.moth.trust = { ...(s.actors.moth.trust || {}), vale: 2 };
    s.actors.listener.trust = { ...(s.actors.listener.trust || {}), keeper: 3 };
    s.actors.badger.trust = { ...(s.actors.badger.trust || {}), keeper: 2 };
    expect(triggerGriefFlip(s, "vale", "keeper")).toContain("moth");
    expect(vengeanceOf(s, "moth").kin).toBe("listener");
    s.actors.keeper.beatenAt = s.turn;
    settleMythicWrath(s, { kind: "attack", actor: "moth", target: "keeper" });
    expect(ransomOf(s, "listener")).toEqual({ holder: "moth", fallen: "keeper", turn: s.turn });

    const t = createWorld();
    enableMythicWrath(t);
    t.actors.moth.trust = { ...(t.actors.moth.trust || {}), vale: 2 };
    triggerGriefFlip(t, "vale", "greek-guard");
    expect(vengeanceOf(t, "moth").kin).toBe("greek-creon");
  });
});
