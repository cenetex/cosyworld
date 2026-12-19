// Blockers found by the Dec 19 2026 agent play-test (playtest/report.md).
import { describe, it, expect } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave } from "../v2/card-game/world.mjs";

const act = (s, pred, actor) => {
  const a = legalActions(s, actor).find(pred);
  expect(a, "play offered").toBeTruthy();
  const r = play(s, a, s.revision, actor);
  expect(r.ok).toBe(true);
  return r.state;
};
const wait = (s, actor) => act(s, (a) => a.kind === "wait" && !a.sleep, actor);

describe("play-test blockers", () => {
  it("keeps another player out of a fight they didn't start in shared play", () => {
    const local = createWorld({ seed: 7 });
    let w = dispatchShared({ op: "create", save: encodeSave(local) }).world;
    w.controlledActors = ["vale", "mara"];
    w.presentActors = ["vale", "mara"];
    for (const id of ["vale", "mara", "moth"]) w.actors[id].place = "pond";
    w.standoffs = [{
      challenger: "vale", defender: "moth", location: "pond", item: null,
      opened: w.turn, answered: false,
      resolve: { vale: 4, moth: 4 }, guarding: { vale: false, moth: false },
      struck: { vale: false, moth: false }, steppedBack: { vale: false, moth: false },
      covering: {}, hitBy: {},
    }];
    // Mara is free to leave while the fight goes on.
    expect(legalActions(w, "mara").some((a) => a.kind === "move")).toBe(true);
    w = wait(w, "vale");
    for (const c of w.standoffs) expect(Object.keys(c.resolve)).not.toContain("mara");
  });

  it("leaves Myrto's provisions on the quay so they can go aboard", () => {
    let s = createWorld({ seed: 7 });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = "greek-harbor";
    for (const id of ["greek-bread", "greek-figs", "greek-wine-skin"]) {
      s.usedUp = (s.usedUp || []).filter((x) => x !== id);
      s.items[id].holder = "vale";
    }
    for (const id of ["greek-bread", "greek-figs", "greek-wine-skin"])
      s = act(s, (a) => a.kind === "give" && a.item === id && a.target === "greek-shipmaster");
    for (let i = 0; i < 10; i++) s = wait(s);
    expect(s.items["greek-provisions"].holder).toBe("greek-harbor");
    s = act(s, (a) => a.kind === "take" && a.item === "greek-provisions");
    s = act(s, (a) => a.kind === "move" && a.target === "greek-ship" && a.item === "greek-provisions");
    s = act(s, (a) => a.kind === "drop" && a.item === "greek-provisions");
    expect(legalActions(s).some((a) => a.kind === "course" && a.target === "greek-piraeus")).toBe(true);
  });

  it("lets a traveller board a ship they called to a berth", () => {
    let s = createWorld({ seed: 7 });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = "greek-piraeus";
    s.turn = s.revision = 50;
    Object.assign(s.transports["greek-ship"], { dock: "greek-harbor", phase: "docked" });
    for (let i = 0; i < 4 && s.transports["greek-ship"].dock !== "greek-piraeus"; i++) s = wait(s);
    expect(s.transports["greek-ship"].dock).toBe("greek-piraeus");
    expect(legalActions(s).some((a) => a.kind === "move" && a.target === "greek-ship")).toBe(true);
  });

  it("lets a resident perform the rites for an unburied body", () => {
    let s = createWorld({ seed: 7 });
    s.actors.vale.place = "greek-courtyard";
    s.actors.vale.doom = { by: "greek-tiresias", remaining: 0 };
    s = wait(s);
    expect(s.actors.vale.fate?.state).toBe("shade");
    const home = s.actors.vale.fate.home;
    for (const id of ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"]) {
      s.usedUp = (s.usedUp || []).filter((x) => x !== id);
      s.items[id].holder = home;
    }
    s.actors.moth.place = home;
    for (let i = 0; i < 10 && s.actors.vale.fate.state !== "grave"; i++) s = wait(s);
    expect(s.actors.vale.fate.state).toBe("grave");
    expect(s.actors.vale.fate.rites).toEqual(["anoint", "shroud", "bury"]);
  });
});
