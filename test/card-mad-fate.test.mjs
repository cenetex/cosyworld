import { describe, expect, it } from "vitest";
import { fateAvatars, humanAvatars } from "../v2/card-game/human-cast.mjs";
import { layFate, passFateCards, settleMadness } from "../v2/card-game/world/fate-cards.mjs";
import { wantMet } from "../v2/card-game/want.mjs";
import { fateAvatarFor } from "./fixtures/fate-stacks.mjs";

const keeper = "greek-tiresias";
const level = () => 1;
const synthetic = () => {
  const actors = {
    "test-a": { place: "test-here", xp: 0, trust: { "test-b": 3, "test-c": 1 } },
    "test-b": { place: "test-here", xp: 0 },
    "test-c": { place: "test-there", xp: 0 },
  };
  for (const { id } of fateAvatars) actors[id] = { place: "test-loft", visited: [], fateStack: [] };
  for (const { id } of humanAvatars.filter((a) => a.carriesFates)) actors[id] = { place: "test-loft", fateStack: [] };
  actors[keeper] = { place: "test-tower" };
  return { turn: 4, run: { seed: 9 }, sharedVersion: 1, packs: { "shared-homes": { revision: 2, met: {} } }, actors };
};
const deliver = (s, id, fate) => {
  expect(layFate(s, id, "test-c", fate)).toBe(true);
  const fateAvatar = s.actors[fateAvatarFor(fate)];
  fateAvatar.fateStack.push(...s.actors[keeper].fateQueue.filter((card) => card.fate === fate));
  s.actors[keeper].fateQueue = s.actors[keeper].fateQueue.filter((card) => card.fate !== fate);
  fateAvatar.place = s.actors[id].place;
  passFateCards(s, level);
  settleMadness(s);
};

describe("Mad fate", () => {
  it("turns the mad avatar on the friend it trusts most", () => {
    const s = synthetic();
    deliver(s, "test-a", "mad");
    expect(s.actors["test-a"].curses.mad).toBeDefined();
    expect(s.actors["test-a"].want).toMatchObject({ kind: "person", target: "test-b", step: { verb: "attack" } });
  });

  it("keeps fighting: its own attack never lays Death or lifts the madness", () => {
    const s = synthetic();
    deliver(s, "test-a", "mad");
    expect(wantMet(s, "test-a", null, { kind: "attack", actor: "test-a", target: "test-b" })).toBe(false);
    s.actors["test-a"].want = null;
    settleMadness(s);
    expect(s.actors["test-a"].curses.mad).toBeDefined();
    expect(s.actors["test-a"].want).toMatchObject({ target: "test-b", step: { verb: "attack" } });
    expect(s.actors["test-b"].doom).toBeUndefined();
  });

  it("lifts the madness once a Fate hands the target Death, as a met want", () => {
    const s = synthetic();
    deliver(s, "test-a", "mad");
    s.turn++;
    deliver(s, "test-b", "death");
    const a = s.actors["test-a"];
    expect(s.actors["test-b"].doom).toBeDefined();
    expect(a.curses.mad).toBeUndefined();
    expect(a.fateCards.mad).toBeUndefined();
    expect(a.want).toBeNull();
    expect(a).toMatchObject({ xp: 1, metTurn: 5, content: true });
  });

  it("passes over a friend who already carries Death, and lifts at once if none is left", () => {
    const s = synthetic();
    s.actors["test-b"].doom = { by: "test-c", turn: 1, tier: 1, want: true };
    deliver(s, "test-a", "mad");
    expect(s.actors["test-a"].want).toMatchObject({ target: "test-c", step: { verb: "attack" } });
    const alone = synthetic();
    alone.actors["test-a"].trust = { "test-b": 2 };
    alone.actors["test-b"].doom = { by: "test-c", turn: 1, tier: 1, want: true };
    deliver(alone, "test-a", "mad");
    expect(alone.actors["test-a"].curses.mad).toBeUndefined();
    expect(alone.actors["test-a"].want ?? null).toBeNull();
  });
});
