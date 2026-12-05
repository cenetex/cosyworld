import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { fateAvatars } from "../v2/card-game/human-cast.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { layFate, scatterFates, scatterPlaces, settleCurses } from "../v2/card-game/world/fate-cards.mjs";

const DAY = 2 * DAYLIGHT_TURNS;
const level = () => 1;
const synthetic = (turn = 4, seed = 9) => {
  const actors = { "test-a": { place: "test-here", visited: [] }, "test-b": { place: "test-there", visited: [] } };
  for (const { id, fate } of fateAvatars) actors[id] = { place: "test-loft", visited: ["test-loft"], fateStack: [{ fate, for: "test-b", by: "test-a", turn: 0 }] };
  return { turn, run: { seed }, sharedVersion: 1, packs: { "shared-homes": { revision: 2, met: {} } }, actors };
};
const where = (s) => fateAvatars.map(({ id }) => s.actors[id].place);

describe("Fate scatter", () => {
  it("places every Fate carrying a card at a seeded active place, the same for the same seed and day", () => {
    const s = synthetic(), again = synthetic();
    scatterFates(s);
    scatterFates(again);
    const spots = scatterPlaces(s);
    expect(spots.length).toBeGreaterThan(1);
    expect(where(s)).toEqual(where(again));
    for (const place of where(s)) expect(spots).toContain(place);
    for (const { id } of fateAvatars) expect(s.actors[id].visited).toContain(s.actors[id].place);
    const other = synthetic(4, 10);
    scatterFates(other);
    expect(where(other)).not.toEqual(where(s));
  });

  it("stays put within a day and scatters again at dawn", () => {
    const s = synthetic();
    scatterFates(s);
    const first = where(s);
    s.turn += 1;
    for (const { id } of fateAvatars) s.actors[id].place = "test-loft";
    scatterFates(s);
    expect(new Set(where(s))).toEqual(new Set(["test-loft"]));
    s.turn = DAY;
    scatterFates(s);
    const dawn = where(s);
    expect(dawn).not.toContain("test-loft");
    expect(dawn).not.toEqual(first);
  });

  it("hands a card over when a scatter lands its Fate on the target's place", () => {
    const s = synthetic();
    const probe = synthetic();
    scatterFates(probe);
    const [{ id, fate }] = fateAvatars;
    s.actors[id].fateStack = [];
    s.actors["test-a"].place = probe.actors[id].place;
    layFate(s, "test-a", "test-b", fate);
    settleCurses(s, level);
    expect(s.actors[id].place).toBe(probe.actors[id].place);
    expect(s.actors[id].fateStack).toEqual([]);
    expect(s.actors["test-a"].curses[fate]).toEqual({ by: "test-b", turn: 4 });
  });

  it("loads a save from before the scatter", () => {
    const old = createWorld({ seed: 5 });
    for (const { id } of fateAvatars) delete old.actors[id].scattered;
    const loaded = decodeSave(JSON.stringify(old));
    expect(decodeSave(encodeSave(loaded)).actors).toEqual(loaded.actors);
    const bad = structuredClone(loaded);
    bad.actors[fateAvatars[0].id].scattered = -1;
    expect(() => encodeSave(bad)).toThrow();
  });
});
