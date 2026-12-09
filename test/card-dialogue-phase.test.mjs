import { expect, it } from "vitest";
import {
  phase,
  holdDialogueChoice,
  isDuplicateRefusal,
  isStaleRefusal,
  isUncertainRefusal,
  STALE_REFUSALS,
} from "../v2/card-game/presentation.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

const choosing = { raised: true, chosen: true };

it("decides what the dialogue box shows", () => {
  for (const [state, expected] of [
    [{}, "idle"],
    [{ raised: true }, "idle"],
    [choosing, "choosing"],
    // Clicking off folds the hand and deselects; a folded choice never shows.
    [{ chosen: true }, "idle"],
    // A play rests its choice until the player touches the hand again.
    [{ ...choosing, rested: true }, "idle"],
    [{ ...choosing, revealing: true }, "revealing"],
    [{ revealing: true }, "revealing"],
    [{ reviewing: true }, "reviewing"],
    [{ ...choosing, reviewing: true }, "choosing"],
  ])
    expect(phase(state), JSON.stringify(state)).toBe(expected);
});

it("holds a chosen action until a live line is explicitly continued", () => {
  const read = { queued: false, live: true, complete: true, speaking: false, next: false };
  expect(holdDialogueChoice(read)).toBe(false);
  for (const change of [{ complete: false }, { speaking: true }, { next: true }]) {
    const queued = holdDialogueChoice({ ...read, ...change });
    expect(queued).toBe(true);
    expect(holdDialogueChoice({ ...read, queued })).toBe(true);
    expect(phase({ ...choosing, revealing: queued })).toBe("revealing");
  }
  expect(holdDialogueChoice({ ...read, live: false, complete: false })).toBe(false);
});

it("has no failed phase: words that fail are a silent line", () => {
  // An old caller's flag changes nothing; play is never held for words.
  expect(phase({ ...choosing, failed: true })).toBe("choosing");
  expect(phase({ failed: true })).toBe("idle");
});

it("knows the rules' answers to a stale play, which never reach the screen", () => {
  const s = createWorld();
  const [first] = legalActions(s);
  expect(STALE_REFUSALS.has(play(s, first, s.revision + 1).error)).toBe(true);
  expect(STALE_REFUSALS.has(play(s, { ...first, key: "gone" }, s.revision).error)).toBe(true);
  expect(isStaleRefusal({ error: "Anything.", code: "stale" })).toBe(true);
  expect(isStaleRefusal(play(s, first, s.revision + 1))).toBe(true);
  expect(isDuplicateRefusal({ message: "Other copy.", code: "duplicate" })).toBe(true);
  expect(isDuplicateRefusal("Your play is already at the table.")).toBe(true);
  expect(isUncertainRefusal({ code: "uncertain" })).toBe(true);
  expect(isUncertainRefusal({ cause: new TypeError("offline") })).toBe(true);
});
