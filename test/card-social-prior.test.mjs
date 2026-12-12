import { describe, expect, it } from "vitest";
import { createWorld, plan } from "../v2/card-game/world.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { act, reload } from "./helpers/play.mjs";

function station() {
  const w = questing(createWorld());
  w.actors.keeper.place = "station";
  w.actors.keeper.want = newWant("item", "bell", w.turn);
  w.items.lamp.holder = w.items.bell.holder = "vale";
  w.items.cloth.holder = "keeper";
  w.actors.vale.want = newWant("place", "pond", w.turn);
  w.actors.moth.want = null;
  return w;
}

function afterRefusal() {
  return act(act(station(), "wait"), "wait");
}

function withoutTrials(w) {
  const clone = structuredClone(w);
  delete clone.memories.keeper.learning;
  return clone;
}

describe("resident social planning", () => {
  it("uses the Keeper's measured failures when the room and log are identical", () => {
    const w = reload(afterRefusal());
    expect(plan(w, "keeper").action.kind).toBe("talk");
    expect(plan(withoutTrials(w), "keeper").action.kind).toBe("wait");
  });
});
