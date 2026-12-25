import { describe, expect, it, vi } from "vitest";
import { createExchange, createPlayQueue } from "../v2/card-game/dialogue.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

describe("plays queued during dialogue", () => {
  it("runs one chosen play after the last speaker finishes", () => {
    let world = createWorld();
    let busy = false;
    const perform = vi.fn((action, revision) => {
      world = play(world, action, revision).state;
    });
    const queue = createPlayQueue({ ready: () => !busy, play: perform });
    const exchange = createExchange({
      show: () => {},
      busy: (value) => {
        busy = value;
        if (!value) queue.flush();
      },
    });
    exchange.begin();
    exchange.load([
      { seq: 1, text: "Vale speaks." },
      { seq: 2, text: "Pip replies." },
    ]);
    const action = legalActions(world).find((a) => a.kind === "wait");
    queue.submit(action, world.revision);
    expect(world.turn).toBe(0);
    exchange.revealed(1);
    exchange.advance();
    expect(perform).not.toHaveBeenCalled();
    exchange.revealed(2);
    expect(exchange.active).toBe(true);
    exchange.advance();
    expect(world.turn).toBe(1);
    expect(perform).toHaveBeenCalledTimes(1);
    expect(queue.flush()).toBe(false);
  });

  it("redraws only for a play that has to wait", () => {
    let ready = true;
    const changed = vi.fn(), perform = vi.fn();
    const queue = createPlayQueue({ ready: () => ready, play: perform, changed });
    queue.submit({ key: "now" }, 4);
    expect(perform).toHaveBeenCalledExactlyOnceWith({ key: "now" }, 4);
    expect(changed).not.toHaveBeenCalled();
    expect(queue.pending).toBe(null);
    ready = false;
    queue.submit({ key: "later" }, 5);
    expect(changed).toHaveBeenCalledTimes(1);
    ready = true;
    queue.flush();
    expect(perform).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("allows a queued play to be replaced or cleared as a pairing changes", () => {
    let ready = false;
    const perform = vi.fn();
    const queue = createPlayQueue({ ready: () => ready, play: perform });
    queue.submit({ key: "first" }, 4);
    queue.submit({ key: "second" }, 4);
    ready = true;
    queue.flush();
    expect(perform).toHaveBeenCalledExactlyOnceWith({ key: "second" }, 4);
    ready = false;
    queue.submit({ key: "third" }, 5);
    queue.clear();
    ready = true;
    queue.flush();
    expect(perform).toHaveBeenCalledTimes(1);
  });

  it("keeps the selected revision so a changed world rejects a stale play", () => {
    let ready = false;
    let world = createWorld();
    const action = legalActions(world).find((a) => a.kind === "wait");
    const results = [];
    const queue = createPlayQueue({
      ready: () => ready,
      play: (a, revision) => results.push(play(world, a, revision)),
    });
    queue.submit(action, world.revision);
    world = play(world, action).state;
    ready = true;
    queue.flush();
    expect(results[0].ok).toBe(false);
    expect(results[0].state.turn).toBe(1);
  });
});
