import { describe, expect, it, vi } from "vitest";
import { createStageGestures, visibleGift } from "../v2/card-game/stage-gestures.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

describe("giving the Lamp at Black Pond", () => {
  const before = createWorld({ opening: false, seed: 17 });
  before.actors.vale.place = "pond";
  before.actors.vale.visited.push("pond");
  before.items.lamp.holder = "vale";
  before.actors.vale.heldItem = "lamp";
  const give = legalActions(before).find((a) => a.kind === "give" && a.target === "moth");
  const { state } = play(before, give, before.revision, "vale");
  const previous = { place: "pond", viewer: "vale", seed: 17, turn: before.turn, seq: before.eventSeq };
  const shown = (world = state, last = previous, hidden) =>
    visibleGift(world, last, "pond", "vale", (id) => id === hidden);

  it("keeps a handover within the same unseeded table", () => {
    const unseeded = { ...state, run: undefined };
    expect(shown(unseeded, { ...previous, seed: undefined })).toMatchObject({ itemId: "lamp" });
    expect(shown(unseeded, previous)).toBeUndefined();
    expect(shown(state, { ...previous, seed: undefined })).toBeUndefined();
  });
  it("tracks the accepted action even when more events follow", () => {
    expect(shown()).toMatchObject({ actorId: "vale", targetId: "moth", itemId: "lamp" });
  });
  it.each(["vale", "moth", "lamp"])("never discloses a hidden %s", (id) => {
    expect(shown(state, previous, id)).toBeUndefined();
  });
  it.each([{ accepted: false }, { generated: true }, { witnesses: [] }, { verb: "trade" }])(
    "ignores an unrelated event %j",
    (changes) => {
      expect(shown({ ...state, log: [{ ...shown(), ...changes }] })).toBeUndefined();
    },
  );
  it("requires consecutive live turns and matching custody", () => {
    expect(shown(state, null)).toBeUndefined();
    for (const change of [
      { place: "attic" },
      { seq: state.eventSeq },
      { turn: state.turn },
      { turn: -1 },
      { seed: 7 },
      { viewer: "mara" },
    ])
      expect(shown(state, { ...previous, ...change })).toBeUndefined();
    expect(shown({ ...state, items: before.items })).toBeUndefined();
  });
});

it("reacts once per live line and drops gestures while reviewing", () => {
  vi.stubGlobal("document", { hidden: false });
  try {
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ playState: "finished", cancel }));
    const cast = {
      children: ["vale", "moth"].map((avatar) => ({
        dataset: { avatar, pose: "listen", gaze: "moth", facing: "right" },
        getAttribute: () => "false",
        classList: { contains: () => false },
        querySelector: () => ({ animate }),
      })),
    };
    const gestures = createStageGestures(cast, { matches: false, addEventListener() {} }, () => false);
    const world = { turn: 1, eventSeq: 4, run: { seed: 17 } };
    const show = (seq, review = false) => {
      const scene = { locationId: "pond", activeSpeaker: "vale", line: { seq } };
      gestures(world, scene, "vale", review, false)?.();
    };
    show(1);
    expect(animate).not.toHaveBeenCalled();
    show(2);
    show(2);
    expect(animate).toHaveBeenCalledTimes(2);
    show(1, true);
    expect(cancel).toHaveBeenCalledTimes(2);
    show(2);
    expect(animate).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
