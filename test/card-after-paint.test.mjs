import { describe, expect, it, vi } from "vitest";
import { afterPaint, onceSet, whenIdle } from "../v2/card-game/after-paint.mjs";

const clock = () => {
  const due = [], frames = [];
  return {
    frame: (run) => frames.push(run),
    schedule: (run, ms) => due.push({ run, ms }),
    paint: () => frames.splice(0).forEach((run) => run()),
    pass: (ms) => due.splice(0).forEach((job) => (job.ms <= ms ? job.run() : due.push(job))),
  };
};

describe("work put off until the picture is drawn", () => {
  it("runs once, after the next frame", () => {
    const step = vi.fn(), time = clock();
    afterPaint(step, time);
    time.pass(0);
    expect(step).not.toHaveBeenCalled();
    time.paint();
    expect(step).not.toHaveBeenCalled();
    time.pass(0);
    expect(step).toHaveBeenCalledTimes(1);
    time.pass(1000);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("still runs when no frame is drawn", () => {
    const step = vi.fn(), time = clock();
    afterPaint(step, time);
    time.pass(200);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("waits for a quiet moment, or a short time where there is no such signal", () => {
    const step = vi.fn(), idle = vi.fn(), time = clock();
    whenIdle(step, { idle });
    expect(idle).toHaveBeenCalledWith(step, { timeout: 2000 });
    whenIdle(step, { idle: null, schedule: time.schedule });
    time.pass(80);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it("waits for an attribute to be set, once", () => {
    let changed, set = false;
    const step = vi.fn(), disconnect = vi.fn(), element = { hasAttribute: () => set };
    const Observer = class {
      constructor(run) { changed = run; }
      observe() {}
      disconnect() { disconnect(); }
    };
    onceSet(element, "data-ready", step, { Observer });
    changed();
    expect(step).not.toHaveBeenCalled();
    set = true;
    changed();
    expect(step).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
    onceSet(element, "data-ready", step, { Observer });
    expect(step).toHaveBeenCalledTimes(2);
  });
});
