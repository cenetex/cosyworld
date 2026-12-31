import { describe, expect, it, vi } from "vitest";
import { createEventStrip, splitTold, toldItems } from "../v2/card-game/event-strip.mjs";

describe("the what-happened strip", () => {
  it("keeps beats with words in the box and sends the rest to the strip", () => {
    const line = { key: "s:1", line: { text: "Hello." }, actions: [{ text: "Pip waves." }] };
    const act = { key: "a:2", actions: [{ text: "Vale took the Lamp." }] };
    const { read, told } = splitTold([line, act]);
    expect(read).toEqual([line]);
    expect(told).toEqual([act]);
    expect(toldItems([...told, line]).map((item) => item.text)).toEqual(["Vale took the Lamp.", "Pip waves."]);
  });

  it("shows only new captions after the first render of a run, then fades", () => {
    vi.useFakeTimers();
    const strip = { hidden: true, dataset: {}, textContent: "" };
    const events = createEventStrip(() => strip);
    events.show(1, [{ key: "a", text: "Old news." }]);
    expect(strip.hidden).toBe(true);
    events.show(1, [{ key: "a", text: "Old news." }, { key: "b", text: "Pip lit the Lamp." }]);
    expect(strip.hidden).toBe(false);
    expect(strip.textContent).toBe("Pip lit the Lamp.");
    events.show(1, [{ key: "a", text: "Old news." }, { key: "b", text: "Pip lit the Lamp." }]);
    expect(strip.textContent).toBe("Pip lit the Lamp.");
    vi.advanceTimersByTime(5000);
    expect(strip.hidden).toBe(true);
    vi.useRealTimers();
  });
});
