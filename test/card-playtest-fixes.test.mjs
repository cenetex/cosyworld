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

describe("burial at a player's home", () => {
  const dead = () => {
    let s = createWorld({ seed: 7 });
    s.actors.vale.place = "greek-courtyard";
    s.actors.vale.doom = { by: "greek-tiresias", remaining: 0 };
    s = wait(s);
    return s;
  };
  it("anoints with the hub's oil, which is kept, shrouds in linen and needs no shovel", () => {
    let s = dead();
    const home = s.actors.vale.fate.home;
    expect(home).toBe("attic");
    s.items.oil.holder = home;
    s.usedUp = (s.usedUp || []).filter((x) => x !== "greek-shelter-blanket");
    s.items["greek-shelter-blanket"].holder = home;
    s.items.cloth.holder = home;
    s.actors.keeper.place = home;
    for (let i = 0; i < 10 && s.actors.vale.fate.state !== "grave"; i++) s = wait(s);
    expect(s.actors.vale.fate.state).toBe("grave");
    expect(s.usedUp).not.toContain("oil");
    expect(s.usedUp).toContain("greek-shelter-blanket");
    expect(s.usedUp || []).not.toContain("cloth");
  });
  it("doesn't shroud in the Black cloth", () => {
    let s = dead();
    s.items.oil.holder = "attic";
    s.items.cloth.holder = "attic";
    s.actors.keeper.place = "attic";
    for (let i = 0; i < 6; i++) s = wait(s);
    expect(s.actors.vale.fate.rites).toEqual(["anoint"]);
  });
  it("asks a resident who can reach the body to bring the next rite's thing", () => {
    let s = dead();
    s.actors.moth.want = null;
    s.actors.moth.place = "pond";
    s.items.oil.holder = "moth";
    s.items.lamp.holder = "moth";
    s = wait(s);
    expect(s.actors.moth.want).toMatchObject({
      kind: "item", target: "oil", step: { verb: "bring", at: "attic" },
    });
    for (let i = 0; i < 80 && !s.actors.vale.fate.rites?.length; i++) s = wait(s);
    expect(s.actors.vale.fate.rites).toEqual(["anoint"]);
  });
});
