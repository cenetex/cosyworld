import { describe, expect, it } from "vitest";
import { createDrawSteps } from "../v2/card-game/draw-steps.mjs";

function table({ walks = true, walking = true, cardMoves = true } = {}) {
  const waiting = [], drawn = { hand: "road", scene: "road" }, log = [];
  const state = { place: "gate", lead: "road" };
  const steps = createDrawSteps({
    later: (run) => waiting.push(run),
    walks: () => walks,
    walking: () => walking,
    sign: () => state.lead,
    all: () => drawAll(),
    hand: (finish) => {
      steps.drawn("hand");
      drawn.hand = state.place;
      if (cardMoves) state.lead = state.place;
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

const at = (place) => ({ hand: place, scene: place });

describe("a table drawn over several frames", () => {
  it("sets off with the scene, then draws the hand, then what the hand changed", () => {
    const { steps, drawn, log, frame } = table();
    steps.setOff();
    expect(log).toEqual(["scene"]);
    expect(steps.handOwed).toBe(true);
    frame();
    expect(steps.handOwed).toBe(false);
    expect(log).toEqual(["scene", "hand"]);
    for (let i = 0; i < 3; i++) frame();
    expect(log).toEqual(["scene", "hand", "scene"]);
    expect(drawn).toEqual(at("gate"));
  });

  it("does not draw the scene twice when the hand changed nothing in it", () => {
    const { steps, drawn, log, frame } = table({ cardMoves: false });
    steps.setOff();
    for (let i = 0; i < 3; i++) frame();
    expect(log).toEqual(["scene", "hand"]);
    expect(drawn).toEqual(at("gate"));
  });

  it.each([{ walks: false }, { walking: false }])("draws everything at once with no walk to show: %o", (options) => {
    const { steps, drawn } = table(options);
    steps.setOff();
    expect(drawn).toEqual(at("gate"));
    expect(steps.handOwed).toBe(false);
  });

  it("has the new hand ready before anything that waits for the landing", () => {
    const { steps, drawn } = table();
    steps.inSteps();
    expect(drawn.hand).toBe("gate");
    expect(steps.handOwed).toBe(false);
  });

  it.each(["setOff", "inSteps"])("draws all it owes before a play that overtakes %s, and nothing late", (start) => {
    const { steps, drawn, log, frame } = table();
    steps[start]();
    steps.settle();
    expect(drawn).toEqual(at("gate"));
    expect(steps.handOwed).toBe(false);
    const before = log.length;
    for (let i = 0; i < 3; i++) frame();
    expect(log).toHaveLength(before);
  });

  it("keeps the second trip's redraw when the first trip's frame comes late", () => {
    const { state, steps, drawn, frame } = table();
    steps.setOff();
    steps.settle();
    state.place = "hall";
    steps.setOff();
    for (let i = 0; i < 3; i++) frame();
    expect(drawn).toEqual(at("hall"));
  });

  it("does not repeat a part that something else has drawn", () => {
    const { steps, log, drawAll, drawScene, frame } = table();
    steps.setOff();
    drawAll();
    frame();
    expect(log).toEqual(["scene", "hand", "scene"]);
    steps.inSteps();
    drawScene();
    frame();
    expect(log).toEqual(["scene", "hand", "scene", "hand", "scene"]);
  });

  it("still owes the hand when only the scene has been drawn", () => {
    const { steps, log, drawScene, frame } = table();
    steps.setOff();
    drawScene();
    expect(steps.handOwed).toBe(true);
    frame();
    expect(log).toEqual(["scene", "scene", "hand"]);
  });
});
