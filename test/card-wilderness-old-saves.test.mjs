import { describe, expect, it } from "vitest";
import { settleRoadWilderness } from "../v2/card-game/migrations/wilderness-journeys.mjs";

describe("a save from the per-road wilderness", () => {
  it("keeps its waiting finds and walks travelers back to their road", () => {
    const s = {
      items: { pebble: {}, feather: {} },
      actors: {
        walker: { place: "glade", stay: 3 },
        friend: { place: "glade" },
        "wilderness-beast": { place: "glade" },
        far: { place: "town" },
      },
      standoffs: [{ location: "glade" }, { location: "town" }],
      wilderness: {
        roads: {
          lane: {
            layers: {
              1: { room: "glade", loot: ["pebble"] },
              2: { room: "tarn", loot: ["feather", "missing"] },
              3: { room: "ridge", loot: [] },
            },
          },
        },
        active: { walker: { roadId: "lane", depth: 1 } },
        gates: [],
        knownGates: {},
        listenerItems: [],
      },
    };
    settleRoadWilderness(s);
    expect(s.wilderness.roads).toBeUndefined();
    expect(s.wilderness.finds).toEqual({ 1: ["pebble"], 2: ["feather"], 3: [] });
    expect(s.wilderness.active).toEqual({});
    expect(s.actors.walker).toEqual({ place: "lane" });
    expect(s.actors.friend.place).toBe("lane");
    expect(s.actors["wilderness-beast"].place).toBe("glade");
    expect(s.actors.far.place).toBe("town");
    expect(s.standoffs).toEqual([{ location: "town" }]);
  });

  it("leaves a current save alone", () => {
    const w = { finds: { 1: [], 2: [], 3: [] }, active: {} };
    const s = { wilderness: structuredClone(w) };
    settleRoadWilderness(s);
    expect(s.wilderness).toEqual(w);
  });
});
