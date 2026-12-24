import { expect, it } from "vitest";
import { FEELINGS } from "../v2/card-game/feelings.mjs";
import { derivePerformance, expressionTrack, lineMood } from "../v2/card-game/live-expression.mjs";

it("reads whole words and gives solemn cues priority over urgency and hesitation", () => {
  expect(lineMood("Sorry, my friend!")).toBe("sad");
  for (const text of ["Stop, my friend!", "Stay, and mind your words.", "How dare you?"]) expect(lineMood(text)).toBe("angry");
  expect(lineMood("Look out!")).toBe("afraid");
  expect(lineMood("Ha! A fine joke, friend.")).toBe("amused");
  for (const text of ["Welcome!", "Thank you."]) expect(lineMood(text)).toBe("warm");
  for (const text of ["…", "I doubt it."]) expect(lineMood(text)).toBe("guarded");
  for (const text of ["Stay.", "Home?", "The waves wash over the sand."]) expect(lineMood(text)).toBe("calm");
  expect(lineMood()).toBe("calm");
});

it("moves from approach through speech and hold, ending at the deadline", () => {
  const beat = { speaker: "vale", listener: "mara", text: "Stay." };
  expect(derivePerformance()).toEqual({
    phase: "idle", speaker: null, listener: null, typing: false, silent: false, mood: "calm", holdUntil: 0,
  });
  expect(derivePerformance({ busy: true, revealing: true }).phase).toBe("approach");
  for (const signal of [{ revealing: true }, { voice: true }]) {
    expect(derivePerformance({ busy: true, beat, holdUntil: 20, ...signal })).toEqual({
      phase: "speaking", speaker: "vale", listener: "mara", typing: true, silent: false, mood: "calm", holdUntil: 20,
    });
  }
  expect(derivePerformance({ beat, holdUntil: 20, now: 19, busy: true })).toMatchObject({ phase: "hold", typing: false });
  expect(derivePerformance({ beat, holdUntil: 20, now: 20 }).phase).toBe("idle");
});

it("holds a silent beat even while voice and reveal signals are active", () => {
  const beat = { speaker: "vale", text: "…", silent: true, mood: "sad" };
  expect(derivePerformance({ beat, revealing: true, voice: true, busy: true })).toMatchObject({
    phase: "hold", typing: false, silent: true, mood: "sad",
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
  expect(tilt("sad")).toBeGreaterThan(tilt("calm"));
  for (const role of ["react", "speak"]) {
    const read = mood => sample(0.2, role, "right", null, mood).weights.slice();
    const normal = read("calm");
    if (role === "react") expect(normal[2]).toBeCloseTo(0.79);
    expect(read("warm")[0]).toBeGreaterThan(normal[0]);
    for (const mood of ["guarded", "angry", "sad"]) {
      expect(read(mood)[0]).toBeLessThan(normal[0]);
      if (mood === "angry") expect(read(mood)[4]).toBeLessThan(0);
      else expect(read(mood).slice(4, 9)).not.toEqual(normal.slice(4, 9));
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

it("gives each feeling its own face, and lets a curse win over it", () => {
  const sample = expressionTrack("vale");
  const read = (mood, fates = {}) => [...sample(.9, "react", "right", fates, mood, null, .1).weights];
  const faces = FEELINGS.map(mood => read(mood));
  for (const [i, a] of faces.entries()) for (const b of faces.slice(i + 1))
    expect(Math.hypot(...a.map((w, k) => w - b[k]))).toBeGreaterThan(.45);
  for (const mood of FEELINGS) {
    expect(read(mood, { mad: true })).toEqual(read("calm", { mad: true }));
    expect(read(mood, { raving: true })).toEqual(read("calm", { raving: true }));
    expect(read(mood, { blind: true })[7]).toBe(1);
    expect(sample(.2, "speak", "right", { mute: true }, mood, .9, .1).weights[2]).toBeCloseTo(.79);
  }
});
