import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { SHAPE_BUDGET, offerPull, shapeBeat, shapeOrder, shapePhase, validShapes } from "../v2/card-game/world/story-shapes.mjs";

const scored = (...rows) => rows.map(([target, score, tier = 0]) => ({ c: { kind: "place", target: "clearing", tier, selfNovel: true, label: target }, score, tie: 0 }));

describe("story shapes", () => {
  it("moves Odysseus through his phases one beat at a time", () => {
    const s = createWorld({ seed: 7 });
    expect(shapePhase(s, "greek-odysseus")).toBe("hold");
    for (let i = 0; i < SHAPE_BUDGET; i++) shapeBeat(s, "greek-odysseus");
    expect(shapePhase(s, "greek-odysseus")).toBe("fall");
    expect(validShapes(s)).toBe(true);
    expect(decodeSave(encodeSave(s)).shapes).toEqual(s.shapes);
  });

  it("leaves residents without a shape alone", () => {
    const s = createWorld({ seed: 7 });
    shapeBeat(s, "moth");
    expect(s.shapes).toBeUndefined();
    const rows = scored(["a", 900], ["b", 880, 2]);
    shapeOrder(s, "moth", rows, 0);
    expect(rows.map((r) => r.c.label)).toEqual(["a", "b"]);
  });

  it("reorders only choices close to the top score", () => {
    const s = createWorld({ seed: 7 });
    const near = scored(["a", 3000], ["b", 2900, 1]);
    shapeOrder(s, "badger", near, 0);
    expect(near[0].c.label).toBe("b");
    const far = scored(["a", 3000], ["b", 1000, 1]);
    shapeOrder(s, "badger", far, 0);
    expect(far[0].c.label).toBe("a");
  });

  it("puts a rising resident's request first and a falling one's last", () => {
    const s = createWorld({ seed: 7 });
    expect(offerPull(s, "badger")).toBe(-1);
    expect(offerPull(s, "moth")).toBe(0);
    s.shapes = { "greek-odysseus": { phase: 1, base: 0, beats: 0 } };
    expect(offerPull(s, "greek-odysseus")).toBe(1);
  });

  it("refuses a malformed shape record", () => {
    expect(validShapes({ shapes: { badger: { phase: 1, base: 0 } } })).toBe(false);
    expect(validShapes({ shapes: { badger: { phase: 1, base: 0, beats: SHAPE_BUDGET } } })).toBe(false);
  });
});
