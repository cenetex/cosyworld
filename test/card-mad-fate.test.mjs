import { describe, expect, it } from "vitest";
import { fateAvatars, humanAvatars } from "../v2/card-game/human-cast.mjs";
import { layFate, passFateCards, settleMadness } from "../v2/card-game/world/fate-cards.mjs";
import { holdQuest, MAX_HELD, slotsUsed, wantMet } from "../v2/card-game/want.mjs";
import { levelReady } from "../v2/card-game/level-tiers.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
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

describe("Mad and blocked", () => {
  it("fills every quest slot and stops levelling until the target carries Death", () => {
    const s = synthetic();
    deliver(s, "test-a", "mad");
    const a = s.actors["test-a"];
    Object.assign(a, { xp: 10, level: 1 });
    expect(slotsUsed(a)).toBe(MAX_HELD);
    expect(holdQuest(s, "test-a", { kind: "place", target: "test-there", since: s.turn })).toBeNull();
    expect(levelReady(a)).toBe(false);
    s.turn++;
    deliver(s, "test-b", "death");
    expect(slotsUsed(a)).toBe(0);
    expect(levelReady(a)).toBe(true);
    expect(holdQuest(s, "test-a", { kind: "place", target: "test-there", since: s.turn })).toMatchObject({ target: "test-there" });
  });

  it("makes a mad player threaten, then strike, its target whenever they share a room", () => {
    let s = createWorld({ seed: 17 });
    const friend = "greek-baker", here = "greek-well";
    Object.assign(s.actors.vale, {
      place: here,
      curses: { mad: { by: "test", turn: s.turn } },
      want: { kind: "person", target: friend, since: s.turn, refusals: 0, step: { verb: "attack" } },
    });
    s.actors[friend].place = here;
    s.packs[packPeople[friend].packId].met[friend] = s.turn;
    const verbs = [];
    for (let i = 0; i < 2; i++) {
      const turn = s.turn + 1;
      const result = play(s, legalActions(s).find((x) => x.kind === "wait"));
      expect(result.ok, result.error).toBe(true);
      s = result.state;
      verbs.push(...s.log.filter((e) => e.turn === turn && e.actorId === "vale" && e.targetId === friend).map((e) => e.verb));
    }
    expect(verbs.slice(0, 2)).toEqual(["threaten", "attack"]);
    expect(s.actors[friend].doom).toBeUndefined();
  });
});
