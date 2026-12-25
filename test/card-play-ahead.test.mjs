import { describe, expect, it, vi } from "vitest";
import { createPlayAhead } from "../v2/card-game/play-ahead.mjs";
import { workOut } from "../v2/card-game/play-worker.mjs";
import { attemptPlay } from "../v2/card-game/save-guard.mjs";
import { createWorld, currentActor, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";

const codec = { encode: encodeSave, read: decodeSave };
const desk = () => {
  const worker = { asked: [], postMessage: (question) => worker.asked.push(question), terminate: () => (worker.ended = true) };
  const answer = (data) => worker.onmessage({ data });
  return { worker, answer, ahead: createPlayAhead(() => worker) };
};
const world = { revision: 1 }, action = { key: "move:a" };

describe("a play worked out before the tap", () => {
  it("gives the same world as the play made at the tap", () => {
    let state = decodeSave(encodeSave(createWorld({ seed: 7 })));
    for (let turn = 0; turn < 12; turn++) {
      const actor = currentActor(state), choices = legalActions(state, actor), choice = choices[(turn * 5) % choices.length];
      const made = attemptPlay(() => play(state, choice, state.revision, actor, []), codec);
      expect(made.fault).toBeUndefined();
      expect(workOut({ text: JSON.stringify(state), action: structuredClone(choice), actor, receipts: [] })).toBe(encodeSave(made.state));
      state = made.state;
    }
  });

  it("gives nothing for a play the rules refuse", () => {
    const state = createWorld({ seed: 7 });
    expect(workOut({ text: JSON.stringify(state), action: { kind: "move", target: "nowhere" }, actor: "vale", receipts: [] })).toBe(null);
  });

  it("is used only for the same world, action and actor", () => {
    const { worker, answer, ahead } = desk();
    ahead.prepare(world, action, "vale", []);
    expect(ahead.take(world, action, "vale", [])).toBe(null);
    answer('{"revision":2}');
    expect(worker.asked).toHaveLength(1);
    expect(ahead.take(world, action, "vale", [])).toEqual({ ok: true, state: { revision: 2 }, saved: '{"revision":2}' });
    expect(ahead.take({ ...world, turn: 1 }, action, "vale", [])).toBe(null);
    expect(ahead.take(world, { key: "wait" }, "vale", [])).toBe(null);
    expect(ahead.take(world, action, "nell", [])).toBe(null);
  });

  it("asks once for one choice and keeps only the newest of the others", () => {
    const { worker, answer, ahead } = desk();
    ahead.prepare(world, action, "vale", []);
    ahead.prepare(world, action, "vale", []);
    ahead.prepare(world, { key: "b" }, "vale", []);
    ahead.prepare(world, { key: "c" }, "vale", []);
    expect(worker.asked).toHaveLength(1);
    answer('{"revision":2}');
    expect(worker.asked.map((q) => q.action.key)).toEqual(["move:a", "c"]);
    expect(ahead.take(world, action, "vale", [])).toBe(null);
  });

  it("goes back to the choice in hand when the player returns to it", () => {
    const { worker, answer, ahead } = desk();
    ahead.prepare(world, action, "vale", []);
    ahead.prepare(world, { key: "b" }, "vale", []);
    ahead.prepare(world, action, "vale", []);
    answer('{"revision":2}');
    expect(worker.asked).toHaveLength(1);
    expect(ahead.take(world, action, "vale", []).state.revision).toBe(2);
  });

  it("asks after a run of redraws, and only while a play can be made here", () => {
    vi.useFakeTimers();
    const { worker, ahead } = desk();
    for (let i = 0; i < 5; i++) ahead.soon(() => [world, action, "vale", []]);
    vi.runAllTimers();
    expect(worker.asked).toHaveLength(1);
    ahead.soon(() => false);
    vi.runAllTimers();
    expect(worker.asked).toHaveLength(1);
    vi.useRealTimers();
  });

  it("leaves the play to the tap when the worker cannot start or fails", () => {
    const none = createPlayAhead(() => { throw new Error("no workers"); });
    none.prepare(world, action, "vale", []);
    expect(none.take(world, action, "vale", [])).toBe(null);
    const cut = desk();
    cut.ahead.prepare(world, action, "vale", []);
    cut.answer('{"revision":');
    expect(cut.ahead.take(world, action, "vale", [])).toBe(null);
    const { worker, answer, ahead } = desk();
    ahead.prepare(world, action, "vale", []);
    answer('{"revision":2}');
    worker.onerror();
    expect(worker.ended).toBe(true);
    expect(ahead.take(world, action, "vale", [])).toBe(null);
  });

  it("holds a tap only for the answer being worked out, by a worker that has answered before", () => {
    vi.useFakeTimers();
    const settled = vi.fn(), asked = [];
    const worker = { postMessage: (question) => asked.push(question), terminate: () => {} };
    const ahead = createPlayAhead(() => worker, settled);
    ahead.prepare(world, action, "vale", []);
    expect(ahead.holds(world, action)).toBe(false);
    worker.onmessage({ data: '{"revision":2}' });
    expect(settled).toHaveBeenCalledTimes(1);
    expect(ahead.holds(world, action)).toBe(false);
    const other = { key: "b" };
    ahead.prepare(world, other, "vale", []);
    expect(ahead.holds(world, action)).toBe(false);
    expect(ahead.holds({ ...world }, other)).toBe(false);
    expect(ahead.holds(world, other)).toBe(true);
    worker.onmessage({ data: '{"revision":3}' });
    expect(settled).toHaveBeenCalledTimes(2);
    expect(ahead.holds(world, other)).toBe(false);
    expect(ahead.take(world, other, "vale", []).state.revision).toBe(3);
    vi.useRealTimers();
  });

  it("lets a held tap go when the worker is too slow or stops", () => {
    vi.useFakeTimers();
    for (const end of [() => vi.runAllTimers(), (worker) => worker.onerror()]) {
      const settled = vi.fn(), worker = { postMessage: () => {}, terminate: () => {} };
      const ahead = createPlayAhead(() => worker, settled);
      ahead.warm(world, { key: "wait" }, "vale", []);
      worker.onmessage({ data: null });
      ahead.prepare(world, action, "vale", []);
      expect(ahead.holds(world, action)).toBe(true);
      settled.mockClear();
      end(worker);
      expect(settled).toHaveBeenCalled();
      expect(ahead.holds(world, action)).toBe(false);
      expect(ahead.take(world, action, "vale", [])).toBe(null);
    }
    vi.useRealTimers();
  });

  it("warms up only before the first question", () => {
    const { worker, ahead } = desk();
    ahead.warm(world, undefined, "vale", []);
    expect(worker.asked).toHaveLength(0);
    ahead.prepare(world, action, "vale", []);
    ahead.warm(world, { key: "wait" }, "vale", []);
    expect(worker.asked.map((question) => question.action.key)).toEqual(["move:a"]);
  });
});
