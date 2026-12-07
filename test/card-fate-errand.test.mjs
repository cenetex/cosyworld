import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const { companyPacks } = await import("./helpers/company-world.mjs");
  const [home, away] = structuredClone(companyPacks);
  home.avatars["co-seer"] = { ...structuredClone(home.avatars["co-cy"]), name: "Seer", place: "co-b", home: "co-b", prophesies: [10, 20, 40] };
  return { default: { ...real.default, packs: [...real.default.packs, home, away] } };
});
vi.mock("../v2/card-game/shared-cast.json", async (importOriginal) => {
  const cast = structuredClone((await importOriginal()).default);
  for (const fate of cast.fates) fate.home = "co-a";
  return { default: cast };
});

const { createWorld, decodeSave, encodeSave, exits, legalActions, play, settleStationExits, wantAPI } = await import("../v2/card-game/world.mjs");
const { GROUPS, packPeople } = await import("../v2/card-game/pack-registry.mjs");
const { armFates, fateKeeper, layFate } = await import("../v2/card-game/world/fate-cards.mjs");
const { doomCount } = await import("../v2/card-game/world/prophecy.mjs");

const seer = "co-seer", target = "co-cy", next = "co-ann", fate = "fate-blind";
const world = () => {
  const s = createWorld({ seed: 7 });
  s.sharedVersion = 1;
  s.disabledPacks = Object.keys(GROUPS).filter((g) => g !== "shore").sort();
  settleStationExits(s);
  return decodeSave(encodeSave(s));
};
const wait = (s) => {
  const done = play(s, legalActions(s).find((a) => a.kind === "wait" && !a.sleep && !a.guards), s.revision);
  expect(done.ok, done.error).toBe(true);
  return done.state;
};

describe("a Fate's errand", () => {
  it("takes a curse from the seer, walks to its target on an errand, delivers it and goes back for the next", () => {
    let s = world();
    expect(fateKeeper(s)).toBe(seer);
    expect(layFate(s, target, seer, "blind")).toBe(true);
    expect(layFate(s, next, seer, "blind")).toBe(true);
    const seen = [];
    for (let turn = 0; turn < 12 * 48 && !seen.includes("back"); turn++) {
      s = wait(s);
      const a = s.actors[fate];
      if (!seen.includes("carry") && a.fateStack.length) {
        seen.push("carry");
        expect(a.want).toEqual({ kind: "person", target, since: s.turn, refusals: 0 });
      }
      if (!seen.includes("delivered") && s.actors[target].fateCards?.blind !== undefined) {
        seen.push("delivered");
        expect(s.actors[target].place).toBe(a.place);
      }
      if (seen.includes("delivered") && a.fateStack[0]?.for === next && a.want?.target === next) seen.push("back");
    }
    expect(seen).toEqual(["carry", "delivered", "back"]);
  });

  it("passes a locked way only while it carries a curse card", () => {
    const s = world();
    s.actors[fate].place = "co-b";
    expect(exits(s, "co-b", fate)).not.toContain("co-yard");
    s.actors[fate].fateStack = [{ fate: "blind", for: target, by: seer, turn: s.turn }];
    expect(exits(s, "co-b", fate)).toContain("co-yard");
    expect(exits(s, "co-b", next)).not.toContain("co-yard");
  });

  for (const [where, place, exile] of [["behind a locked way", "co-yard", undefined], ["in exile", "co-dock", "co-dock"]])
    it(`collects from a seer ${where}`, () => {
      let s = world();
      Object.assign(s.actors[seer], { place, exile });
      expect(layFate(s, target, seer, "blind")).toBe(true);
      for (let turn = 0; turn < 10 * 48 && s.actors[seer].fateQueue.length; turn++) s = wait(s);
      expect(s.actors[fate].fateStack.map((card) => card.for)).toEqual([target]);
      expect(s.actors[seer].fateQueue).toEqual([]);
    });

  it("passes a locked way on its way back to the seer", () => {
    const s = world();
    s.actors[fate].place = "co-b";
    layFate(s, target, seer, "blind");
    s.actors[fate].want = { kind: "person", target: seer, since: s.turn, refusals: 0 };
    expect(exits(s, "co-b", fate)).toContain("co-yard");
    s.actors[seer].fateQueue = [];
    expect(exits(s, "co-b", fate)).not.toContain("co-yard");
  });

  it("is handed a curse for a target behind a locked way", () => {
    const s = world();
    for (const id of [fate, seer]) s.actors[id].place = "co-b";
    s.actors[target].place = "co-yard";
    expect(layFate(s, target, seer, "blind")).toBe(true);
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[fate].fateStack.map((card) => card.for)).toEqual([target]);
  });

  it("loses every undelivered curse when the seer dies, carried ones too", () => {
    const s = world();
    layFate(s, target, seer, "blind");
    layFate(s, next, seer, "blind");
    s.actors[fate].place = s.actors[seer].place;
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[fate].want).toMatchObject({ kind: "person", target });
    s.actors[seer].fate = { state: "shade", place: s.actors[seer].place, turn: s.turn };
    armFates(s, wantAPI(s).reachable);
    expect(s.actors[seer].fateQueue).toBeUndefined();
    expect(s.actors[fate].fateStack).toEqual([]);
    expect(s.actors[fate].want).toBeNull();
    delete s.actors[seer].fate;
    expect(layFate(s, target, seer, "blind")).toBe(true);
    expect(s.actors[seer].fateQueue.map((card) => card.for)).toEqual([target]);
  });
});

describe("the Greek prophet's dooms", () => {
  it("lay a handful of curses per tier in a world of about 170", () => {
    const population = { actors: Object.fromEntries([...Array(170).keys()].map((i) => [`a${i}`, {}])) };
    const prophet = Object.keys(packPeople).find((id) => id.startsWith("greek-") && packPeople[id].prophesies);
    expect(packPeople[prophet].prophesies.map((p) => doomCount(population, p))).toEqual([3, 3, 3, 5]);
  });
});
