import { describe, expect, it } from "vitest";
import { visibleGift } from "../v2/card-game/stage-gestures.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

describe("giving the Lamp at Black Pond", () => {
  const before = createWorld({ opening: false, seed: 17 });
  before.actors.vale.place = "pond";
  before.actors.vale.visited.push("pond");
  before.items.lamp.holder = "vale";
  before.actors.vale.heldItem = "lamp";
  const give = legalActions(before).find(a => a.kind === "give" && a.target === "moth");
  const { state } = play(before, give, before.revision, "vale");
  const previous = { place: "pond", viewer: "vale", seed: 17, turn: before.turn, seq: before.eventSeq };
  const shown = (world = state, last = previous, hidden) =>
    visibleGift(world, last, "pond", "vale", id => id === hidden);

  it("tracks the accepted action even when more events follow", () => {
    expect(shown()).toMatchObject({ actorId: "vale", targetId: "moth", itemId: "lamp" });
  });
  it.each(["vale", "moth", "lamp"])("never discloses a hidden %s", id => {
    expect(shown(state, previous, id)).toBeUndefined();
  });
  it.each([{ accepted: false }, { generated: true }, { witnesses: [] }, { verb: "trade" }])(
    "ignores an unrelated event %j", changes => {
      expect(shown({ ...state, log: [{ ...shown(), ...changes }] })).toBeUndefined();
    },
  );
  it("requires consecutive live turns and matching custody", () => {
    expect(shown(state, null)).toBeUndefined();
    for (const change of [{ place: "attic" }, { seq: state.eventSeq }, { turn: state.turn },
      { turn: -1 }, { seed: 7 }, { viewer: "mara" }])
      expect(shown(state, { ...previous, ...change })).toBeUndefined();
    expect(shown({ ...state, items: before.items })).toBeUndefined();
  });
});
