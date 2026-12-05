import { afterEach, describe, expect, it } from "vitest";
import { settleHeirlooms, stagedNext } from "../v2/card-game/want.mjs";
import { heirloomData, heirloomWant, scatterAboard } from "../v2/card-game/world/heirloom.mjs";

const table = {
  heirs: [{ heir: "test-heir", pieces: ["test-loom", "test-bow", "test-string"], members: ["test-kin"] }],
  ships: ["test-ship"],
  scatter: { "test-loom": ["test-isle", "test-shore"], "test-bow": ["test-isle", "test-shore"] },
};
const world = (exile = null) => {
  const actors = {};
  for (const id of ["test-heir", "test-kin", "test-stranger"])
    actors[id] = { place: "test-shore", trust: {}, talked: [], want: null };
  actors["test-heir"].exile = exile;
  const items = {};
  for (const [id, holder] of [["test-loom", "test-isle"], ["test-bow", "test-kin"], ["test-string", "test-shore"]])
    items[id] = { holder, history: [] };
  return { turn: 7, run: { seed: 3 }, packs: {}, usedUp: [], actors, items };
};
const target = (w) => (w ? [w.target, w.step?.verb ?? null, w.step?.to ?? w.step?.at ?? null] : null);

afterEach(() => {
  heirloomData.override = null;
});

describe("an exiled heir", () => {
  it("wants the first piece he does not hold, in order", () => {
    heirloomData.override = table;
    const s = world();
    expect(target(heirloomWant(s, "test-heir"))).toEqual(["test-loom", null, null]);
    s.items["test-loom"].holder = "test-heir";
    expect(target(heirloomWant(s, "test-heir"))).toEqual(["test-bow", null, null]);
    s.items["test-bow"].holder = "test-heir";
    s.items["test-string"].holder = "test-heir";
    expect(heirloomWant(s, "test-heir")).toBeNull();
    expect(heirloomWant(s, "test-stranger")).toBeNull();
  });

  it("a kinsman wants to give him the next piece he does not hold", () => {
    heirloomData.override = table;
    const s = world();
    expect(target(heirloomWant(s, "test-kin"))).toEqual(["test-loom", "give", "test-heir"]);
    expect(target(stagedNext(s, "test-kin"))).toEqual(["test-loom", "give", "test-heir"]);
    s.items["test-loom"].holder = "test-heir";
    expect(target(heirloomWant(s, "test-kin"))).toEqual(["test-bow", "give", "test-heir"]);
    s.actors["test-heir"].fate = { state: "shade", place: "test-shore", turn: 2 };
    expect(heirloomWant(s, "test-kin")).toBeNull();
  });

  it("a kinsman drops a piece the heir no longer needs", () => {
    heirloomData.override = table;
    const s = world();
    s.actors["test-kin"].want = heirloomWant(s, "test-kin");
    settleHeirlooms(s);
    expect(target(s.actors["test-kin"].want)).toEqual(["test-loom", "give", "test-heir"]);
    s.items["test-loom"].holder = "test-heir";
    settleHeirlooms(s);
    expect(s.actors["test-kin"].want).toBeNull();
  });
});

describe("an heir with a home", () => {
  it("wants each piece brought home, and kin skip one he already carries", () => {
    heirloomData.override = table;
    const s = world("test-hall");
    expect(target(heirloomWant(s, "test-heir"))).toEqual(["test-loom", "bring", "test-hall"]);
    s.items["test-loom"].holder = "test-heir";
    expect(target(heirloomWant(s, "test-heir"))).toEqual(["test-loom", "bring", "test-hall"]);
    expect(target(heirloomWant(s, "test-kin"))).toEqual(["test-bow", "give", "test-heir"]);
    s.items["test-loom"].holder = "test-hall";
    expect(target(heirloomWant(s, "test-heir"))).toEqual(["test-bow", "bring", "test-hall"]);
  });
});

describe("pieces scatter aboard", () => {
  const scatter = (s) => {
    const lines = [];
    scatterAboard(s, (id) => id.slice(5), (text, at) => lines.push([text, at]));
    return lines;
  };

  it("a piece on deck or held by anyone aboard goes to a seeded place, still in play", () => {
    heirloomData.override = table;
    const s = world();
    s.items["test-loom"].holder = "test-ship";
    s.actors["test-kin"].place = "test-ship";
    expect(scatter(s)).toEqual([["The sea takes the loom.", "test-ship"], ["The sea takes the bow.", "test-ship"]]);
    expect(table.scatter["test-loom"]).toContain(s.items["test-loom"].holder);
    expect(table.scatter["test-bow"]).toContain(s.items["test-bow"].holder);
    expect(s.usedUp).toEqual([]);
    expect(s.items["test-bow"].history.at(-1)).toMatch(/^Turn 7: The sea took it to /u);
  });

  it("spares pieces ashore and things that do not scatter", () => {
    heirloomData.override = table;
    const s = world();
    s.items["test-string"].holder = "test-ship";
    expect(scatter(s)).toEqual([]);
    expect(s.items["test-string"].holder).toBe("test-ship");
    expect(s.items["test-bow"].holder).toBe("test-kin");
  });
});
