import { describe, expect, it } from "vitest";
import { createDrawSteps } from "../v2/card-game/draw-steps.mjs";

function table() {
  const waiting = [], drawn = { hand: "road", scene: "road" }, log = [];
  const state = { place: "road" };
  const steps = createDrawSteps({
    later: (run) => waiting.push(run),
    hand: (finish) => {
      steps.drawn("hand");
      drawn.hand = state.place;
      log.push("hand");
      finish();
    },
    scene: () => drawScene(),
  });
  const drawScene = () => {
    steps.drawn("scene");
    drawn.scene = state.place;
    log.push("scene");
  };
  const drawAll = () => {
    steps.drawn("hand");
    drawn.hand = state.place;
    log.push("hand");
    drawScene();
  };
  const frame = () => waiting.splice(0).forEach((run) => run());
  return { state, steps, drawn, log, drawAll, drawScene, frame };
}

describe("a table drawn over several frames", () => {
  it("draws the hand and then the scene, each once", () => {
    const { state, steps, drawn, log, frame } = table();
    state.place = "gate";
    steps.handNext();
    expect(steps.handOwed).toBe(true);
    frame();
    expect(steps.handOwed).toBe(false);
    expect(log).toEqual(["hand"]);
    frame();
    frame();
    expect(log).toEqual(["hand", "scene"]);
    expect(drawn).toEqual({ hand: "gate", scene: "gate" });
  });

  it("has the new hand ready before anything that waits for the landing", () => {
    const { state, steps, drawn } = table();
    state.place = "gate";
    steps.handNext();
    steps.inSteps();
    expect(drawn.hand).toBe("gate");
    expect(steps.handOwed).toBe(false);
  });

  it("draws all it owes before a play that overtakes it, and nothing late", () => {
    for (const start of ["handNext", "inSteps"]) {
      const { state, steps, drawn, log, frame } = table();
      state.place = "gate";
      steps[start]();
      steps.settle();
      expect(drawn).toEqual({ hand: "gate", scene: "gate" });
      expect(steps.handOwed).toBe(false);
      const before = log.length;
      frame();
      frame();
      expect(log).toHaveLength(before);
    }
  });

  it("keeps the second trip's redraw when the first trip's frame comes late", () => {
    const { state, steps, drawn, frame } = table();
    state.place = "gate";
    steps.handNext();
    steps.settle();
    state.place = "hall";
    steps.handNext();
    frame();
    frame();
    expect(drawn).toEqual({ hand: "hall", scene: "hall" });
  });

  it("does not repeat a part that something else has drawn", () => {
    const { steps, log, drawAll, drawScene, frame } = table();
    steps.handNext();
    drawAll();
    frame();
    expect(log).toEqual(["hand", "scene"]);
    steps.inSteps();
    drawScene();
    frame();
    expect(log).toEqual(["hand", "scene", "hand", "scene"]);
  });

  it("still owes the hand when only the scene has been drawn", () => {
    const { steps, log, drawScene, frame } = table();
    steps.handNext();
    drawScene();
    expect(steps.handOwed).toBe(true);
    frame();
    expect(log).toEqual(["scene", "hand"]);
  });
});
