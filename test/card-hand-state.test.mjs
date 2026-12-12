import { describe, expect, it } from "vitest";
import {
  packTapKind,
  resolveEscape,
  transitionFoldHand,
  transitionHandTap,
  transitionOpenPack,
} from "../v2/card-game/hand-state.mjs";

const baseState = (overrides = {}) => ({
  selected: [],
  roomFan: null,
  avatarFan: null,
  questOpen: false,
  rowCollapsed: false,
  restedChoice: null,
  expandedHolders: new Set(),
  ...overrides,
});

describe("hand transition state machine", () => {
  it("prioritizes abandon cancel, then folding an open hand on Escape", () => {
    expect(
      resolveEscape({
        abandonQuest: true,
        actionBeatHidden: false,
        hasOpenHand: true,
      }),
    ).toBe("cancel_abandon");
    expect(
      resolveEscape({
        abandonQuest: true,
        actionBeatHidden: true,
        hasOpenHand: true,
      }),
    ).toBe("fold_hand");
    expect(resolveEscape({ hasOpenHand: true })).toBe("fold_hand");
    expect(resolveEscape({ hasModal: true, hasOpenHand: true })).toBe("none");
  });

  it("resets stale avatar and room fans when folding or opening a discovery pack", () => {
    const folded = transitionFoldHand(["lamp"]);
    expect(folded.selected).toEqual(["lamp"]);
    expect(folded.avatarFan).toBeNull();
    expect(folded.roomFan).toBeNull();
    expect(folded.rowCollapsed).toBe(true);
    expect(folded.dismissPack).toBe(true);

    const opened = transitionOpenPack();
    expect(opened.selected).toEqual([]);
    expect(opened.avatarFan).toBeNull();
    expect(opened.roomFan).toBeNull();
    expect(opened.dropQueuedPlay).toBe(true);
  });

  it("handles discovery pack taps before selection and drops queued plays on selection", () => {
    const open = transitionHandTap(baseState(), {
      id: "lamp",
      actor: "vale",
      placeHere: "station",
      packHas: true,
      packState: "closed",
      packTop: true,
    });
    expect(open.kind).toBe("open_pack");

    const skip = transitionHandTap(baseState(), {
      id: "lamp",
      actor: "vale",
      placeHere: "station",
      packHas: true,
      packState: "running",
      packRunning: true,
    });
    expect(skip.kind).toBe("skip_pack");
  });

  it.each([["closed", "noop"], ["running", "skip_pack"]])(
    "preserves an open lock pair when tapping a covered card in a %s pack",
    (packState, kind) => {
      const state = baseState({ selected: ["lamp", "box"], roomFan: "locks" });
      const next = transitionHandTap(state, {
        id: "figs", actor: "vale", roomLocks: ["box"], packHas: true,
        packState, packRunning: packState === "running",
      });
      expect(next).toMatchObject({ kind, ...state });
    },
  );

  it("lowers just the tapped partner, even in a lock fan or after a play", () => {
    for (const selected of [["lamp", "box"], ["lamp", "moth"], ["lamp", "moth", "vale"]]) {
      for (const id of selected) {
        const choiceKey = selected.join("+");
        const next = transitionHandTap(
          baseState({ selected, restedChoice: choiceKey, roomFan: selected.includes("box") ? "locks" : null }),
          { id, actor: "vale", isThing: id === "lamp", choiceKey, roomLocks: ["box"], isClosed: id === "box" },
        );
        expect(next).toMatchObject({
          kind: "select", selection: selected.filter((card) => card !== id),
          keepOpen: true, dropQueuedPlay: true,
        });
        if (selected.includes("box")) expect(next.roomFan).toBe("locks");
      }
    }
  });

  it("still wakes a lone rested item on the first tap and lowers it on the next", () => {
    const tap = { id: "lamp", actor: "vale", isThing: true, choiceKey: "lamp" };
    const awake = transitionHandTap(baseState({ selected: ["lamp"], restedChoice: "lamp" }), tap);
    expect(awake).toMatchObject({ kind: "wake_rested", selected: ["lamp"], restedChoice: null });
    expect(transitionHandTap(awake, tap).selection).toEqual([]);
  });

  it("keeps the avatar's stack fanned after choosing a thing from it", () => {
    const next = transitionHandTap(
      baseState({ selected: ["vale"], expandedHolders: new Set(["vale"]) }),
      { id: "figs", actor: "vale", isThing: true, holder: "vale", part: { kind: "items", under: true, chosen: false } },
    );
    expect(next.selection).toEqual(["figs"]);
    expect(next.avatarFan).toBe("items");
    expect(next.expandAfter).toBe("vale");
    const plain = transitionHandTap(baseState(), { id: "pond", actor: "vale" });
    expect(plain.expandAfter).toBe(null);
  });

  it("gives a quest card the same pack tap as any card", () => {
    expect(packTapKind({ packHas: true, packState: "closed", packTop: true })).toBe("open_pack");
    expect(packTapKind({ packHas: true, packState: "closed", packTop: false })).toBe("noop");
    expect(packTapKind({ packHas: true, packState: "running", packRunning: true })).toBe("skip_pack");
    expect(packTapKind({ packHas: true, packState: "open" })).toBe(null);
    expect(packTapKind({ packHas: true, meeting: true, packState: "closed", packTop: true })).toBe(null);
    expect(packTapKind({ packHas: false, packState: "closed", packTop: true })).toBe(null);
  });

  it("keeps a chosen dark way when its bearer is selected outside the lock fan", () => {
    const next = transitionHandTap(
      baseState({ selected: ["pond"], roomFan: "locks" }),
      { id: "moth", actor: "vale", roomLocks: ["pond", "attic"],
        keepLampWay: (way, partner) => way === "pond" && partner === "moth" },
    );
    expect(next.selection).toEqual(["pond", "moth"]);
  });

  it("clears locked box selections when leaving a room locks fan for a way fan", () => {
    const fanned = transitionHandTap(
      baseState({ selected: ["lamp"], avatarFan: "items" }),
      {
        id: "lock-1",
        actor: "vale",
        placeHere: "station",
        room: { kind: "locks", under: 2 },
        roomLocks: ["lock-1", "lock-2"],
      },
    );
    expect(fanned.roomFan).toBe("locks");
    expect(fanned.avatarFan).toBeNull();
    expect(fanned.dropQueuedPlay).toBe(true);

    const switched = transitionHandTap(
      baseState({
        selected: ["lamp", "lock-1"],
        roomFan: "locks",
      }),
      {
        id: "pond",
        actor: "vale",
        placeHere: "station",
        room: { kind: "ways", under: 2 },
        roomLocks: ["lock-1", "lock-2"],
        cameFrom: "attic",
        atHere: (card) => card === "station",
      },
    );
    expect(switched.roomFan).toBe("ways");
    expect(switched.selected).toEqual(["lamp"]);
    expect(switched.selection).toEqual(["lamp"]);
  });

  it("folds an avatar fan on first self-tap and collapses the avatar on the second", () => {
    const first = transitionHandTap(
      baseState({
        selected: ["vale"],
        avatarFan: "items",
        expandedHolders: new Set(["vale"]),
      }),
      { id: "vale", actor: "vale", placeHere: "station" },
    );
    expect(first.avatarFan).toBeNull();
    expect(first.expandedHolders.has("vale")).toBe(true);
    expect(first.selection).toEqual(["vale"]);

    const second = transitionHandTap(
      baseState({
        selected: ["vale"],
        avatarFan: null,
        expandedHolders: new Set(["vale"]),
      }),
      { id: "vale", actor: "vale", placeHere: "station" },
    );
    expect(second.expandedHolders.has("vale")).toBe(false);
    expect(second.selection).toEqual([]);
  });
});
