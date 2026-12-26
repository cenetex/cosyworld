import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

function after(lit, pick) {
  const s = createWorld({ seed: 7 });
  if (s.opening) s.opening.crossed = true;
  s.actors.vale.place = s.actors.moth.place = "pond";
  s.items.cloth.holder = "attic";
  Object.assign(s.items.lamp, { holder: "vale", lit, fuel: 12 });
  s.actors.vale.heldItem = "lamp";
  const done = play(s, legalActions(s).find(pick), s.revision);
  expect(done.ok, done.error).toBe(true);
  return [done.state, done.state.log.some((e) => e.verb === "want_met" && e.actorId === "moth")];
}
const invite = (a) => a.kind === "accompany" && a.target === "moth" && a.destination === "station";

describe("Pip's want for the lit Lamp", () => {
  it("is met by a walk together in its light, and the holder keeps the Lamp", () => {
    const [s, met] = after(true, invite);
    expect([met, s.actors.moth.place, s.items.lamp.holder]).toEqual([true, "station", "vale"]);
  });
  it("is not met by standing near it, or by a walk in the dark", () => {
    expect(after(true, (a) => a.kind === "wait" && !a.sleep)[1]).toBe(false);
    expect(after(false, invite)[1]).toBe(false);
  });
});
