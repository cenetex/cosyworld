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

describe("players in a shared world", () => {
  const sharedPond = () => {
    const local = createWorld({ seed: 7 });
    const w = dispatchShared({ op: "create", save: encodeSave(local) }).world;
    w.controlledActors = ["vale", "mara"];
    w.presentActors = ["vale", "mara"];
    for (const id of ["vale", "mara", "moth"]) w.actors[id].place = "pond";
    for (const id in w.peaceUntil) w.peaceUntil[id] = 0;
    return w;
  };
  const twoAlone = () => {
    const w = sharedPond();
    for (const id of Object.keys(w.actors))
      if (!["vale", "mara"].includes(id) && w.actors[id].place === "pond") w.actors[id].place = "station";
    return w;
  };
  const fight = (w) => {
    w.items.lamp.holder = "vale";
    return act(w, (a) => a.kind === "threaten" && a.target === "vale", "mara");
  };
  it("gives each player in a fight one play a round", () => {
    let w = fight(twoAlone());
    expect(legalActions(w, "mara").map((a) => a.kind)).toEqual(["wait"]);
    w = act(w, (a) => a.kind === "attack" && a.target === "mara", "vale");
    expect(legalActions(w, "mara").some((a) => a.kind === "attack")).toBe(true);
  });
  it("lets a waiting player play again once the other lets the round pass", () => {
    let w = fight(twoAlone());
    for (let i = 0; i < 4; i++) w = wait(w, "mara");
    expect(legalActions(w, "mara").some((a) => a.kind === "attack")).toBe(true);
  });
  it("mends two players' trust with a gift or a shared meal", () => {
    for (const mend of ["give", "eat"]) {
      let w = sharedPond();
      w.actors.vale.trust.mara = 0;
      w.actors.mara.trust.vale = 0;
      w.usedUp = (w.usedUp || []).filter((x) => x !== "greek-figs");
      w.items["greek-figs"].holder = "vale";
      w = act(w, (a) => a.kind === mend && a.item === "greek-figs" && a.target === "mara", "vale");
      expect([w.actors.vale.trust.mara, w.actors.mara.trust.vale]).toEqual([1, 1]);
    }
  });
  it("has Pip hand the Lamp back to a player who asks", () => {
    let s = createWorld({ seed: 42 });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.items.lamp.holder = "moth";
    s.actors.moth.place = s.actors.vale.place = "pond";
    s = act(s, (a) => a.kind === "ask" && a.item === "lamp" && a.target === "moth");
    expect(s.items.lamp.holder).toBe("vale");
  });
});

describe("boarding at a berth you walked to", () => {
  it("hears the lane home from the Piraeus pilot once the ship is called, then boards", () => {
    let s = createWorld({ seed: 7 });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = "greek-piraeus";
    s.turn = s.revision = 50;
    Object.assign(s.transports["greek-ship"], { dock: "greek-harbor", phase: "docked" });
    s = act(s, (a) => a.kind === "talk" && a.target === "greek-piraeus-pilot");
    expect(s.log.some((l) => l.text.includes("Ships for The Wine-Dark Harbor leave from Piraeus Quays."))).toBe(true);
    for (let i = 0; i < 4 && s.transports["greek-ship"].dock !== "greek-piraeus"; i++) s = wait(s);
    expect(legalActions(s).some((a) => a.kind === "move" && a.target === "greek-ship")).toBe(true);
  });
});
