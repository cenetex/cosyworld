import { expect, it } from "vitest";
import {
  phase,
  holdDialogueChoice,
  isDuplicateRefusal,
  isStaleRefusal,
  isUncertainRefusal,
  STALE_REFUSALS,
  refusalLabel,
  refusalSentence,
  THINKING_GRACE_MS,
} from "../v2/card-game/presentation.mjs";
import { WORLD_UPDATE } from "../v2/card-game/shared-auth.mjs";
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
    // A chosen action waits behind the current speech.
    [{ ...choosing, revealing: true }, "revealing"],
    [{ ...choosing, inFlight: true }, "thinking"],
    [{ revealing: true, inFlight: true }, "revealing"],
    // Words past the grace for a committed play stop holding the hand: the
    // Thinking card stays, and a choice comes forward.
    [{ ...choosing, inFlight: true, lingering: true }, "choosing"],
    [{ inFlight: true, lingering: true }, "idle"],
    [
      { ...choosing, inFlight: true, lingering: true, revealing: true },
      "revealing",
    ],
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

it("gives slow words only a short grace", () => {
  expect(THINKING_GRACE_MS).toBeGreaterThanOrEqual(4000);
  expect(THINKING_GRACE_MS).toBeLessThanOrEqual(6000);
});

it("labels a refused play's button with the reason's first sentence", () => {
  expect(refusalLabel(WORLD_UPDATE)).toBe("Waiting for an update");
  expect(
    refusalLabel("That play has changed. Check the cards and choose again."),
  ).toBe("That play has changed");
  expect(refusalLabel("The room filled just now. Wait for a place.")).toBe(
    "The room filled just now",
  );
  expect(refusalLabel("")).toBe("Not played");
});

it("ends a refusal's status sentence with one mark", () => {
  expect(refusalSentence("Choose a current play.")).toBe(
    "Choose a current play.",
  );
  expect(refusalSentence("Is anyone there? Try again.")).toBe(
    "Is anyone there?",
  );
  expect(refusalSentence("Wait… then try again.")).toBe("Wait…");
  expect(refusalSentence("Not now!")).toBe("Not now.");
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
