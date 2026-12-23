import { expect, it } from "vitest";
import { derivePerformance, expressionTrack, lineMood } from "../v2/card-game/live-expression.mjs";

it("reads whole words and gives solemn cues priority over urgency and hesitation", () => {
  expect(lineMood("Sorry, my friend!")).toBe("grief");
  expect(lineMood("Stop, please?")).toBe("tense");
  expect(lineMood("Welcome!")).toBe("warm");
  for (const text of ["Look out!", "Stop, my friend!"]) expect(lineMood(text)).toBe("tense");
  for (const text of ["Wait", "Home?", "…", "..."]) expect(lineMood(text)).toBe("guarded");
  expect(lineMood("Thank you.")).toBe("warm");
  expect(lineMood("The waves wash over the sand.")).toBe("neutral");
  expect(lineMood()).toBe("neutral");
});

it("moves from approach through speech and hold, ending at the deadline", () => {
  const beat = { speaker: "vale", listener: "mara", text: "Stay." };
  expect(derivePerformance()).toEqual({
    phase: "idle", speaker: null, listener: null, typing: false, silent: false, mood: "neutral", holdUntil: 0,
  });
  expect(derivePerformance({ busy: true, revealing: true }).phase).toBe("approach");
  for (const signal of [{ revealing: true }, { voice: true }]) {
    expect(derivePerformance({ busy: true, beat, holdUntil: 20, ...signal })).toEqual({
      phase: "speaking", speaker: "vale", listener: "mara", typing: true, silent: false, mood: "warm", holdUntil: 20,
    });
  }
  expect(derivePerformance({ beat, holdUntil: 20, now: 19, busy: true })).toMatchObject({ phase: "hold", typing: false });
  expect(derivePerformance({ beat, holdUntil: 20, now: 20 }).phase).toBe("idle");
});

it("holds a silent beat even while voice and reveal signals are active", () => {
  const beat = { speaker: "vale", text: "…", silent: true, mood: "grief" };
  expect(derivePerformance({ beat, revealing: true, voice: true, busy: true })).toMatchObject({
    phase: "hold", typing: false, silent: true, mood: "grief",
  });
});

it("waits quietly and reflects the line in the listener and speaker", () => {
  const sample = expressionTrack("vale");
  const waiting = sample(0.2, "anticipate", "left");
  expect(waiting.weights[2]).toBeCloseTo(0.79);
  expect(waiting.weights[4]).toBeCloseTo(0.22);
  expect(waiting.gaze).toBeLessThan(0);
  expect(Math.abs(waiting.nod)).toBeLessThanOrEqual(0.6);
  const tilt = mood => Math.abs(sample(0.2, "react", "right", null, mood).tilt);
  expect(tilt("grief")).toBeGreaterThan(tilt("neutral"));
  for (const role of ["react", "speak"]) {
    const read = mood => sample(0.2, role, "right", null, mood).weights.slice();
    const normal = read("neutral");
    if (role === "react") expect(normal[2]).toBeCloseTo(0.79);
    expect(read("warm")[0]).toBeGreaterThan(normal[0]);
    for (const mood of ["guarded", "tense", "grief"]) {
      expect(read(mood)[0]).toBeLessThan(normal[0]);
      if (mood === "tense") expect(read(mood)[4]).toBeLessThan(0);
      else expect(read(mood)[4]).toBeGreaterThan(normal[4]);
    }
  }
});

it("closes the mouth over 140 ms and snaps shut on seeks and mute", () => {
  const sample = expressionTrack("vale");
  const lips = (time, role, fates) => sample(time, role, "right", fates).weights[2];
  const open = lips(0.2, "speak");
  expect(open).toBeLessThan(0);
  expect(lips(0.235, "hold")).toBeCloseTo(open + (0.79 - open) * 0.25);
  expect(lips(0.27, "react")).toBeCloseTo((open + 0.79) / 2);
  expect(lips(0.34, "listen")).toBeCloseTo(0.79);
  for (const time of [0.2, 0.1, 1]) {
    lips(0.2, "speak");
    expect(lips(time, "focus")).toBeCloseTo(0.79);
  }
  lips(0.2, "speak");
  expect(lips(0.21, "anticipate", { mute: true })).toBeCloseTo(0.79);
});
