import { describe, expect, it } from "vitest";
import { readingScore } from "../v2/card-game/tarot-score.mjs";
import { createTarotReading, readingClips } from "../v2/card-game/tarot-reading.mjs";

const song = {
  crossfade: 0.5,
  reading: 3,
  intro: { file: "intro.mp3" },
  outro: { file: "outro.mp3" },
  cards: {
    "card-a": { file: "a.mp3" },
    "card-b": { file: "b.mp3" },
    "card-c": { file: "c.mp3" },
    "card-d": { file: "d.mp3" },
    "card-e": { file: "e.mp3" },
  },
};

describe("tarot reading order", () => {
  it("plays the intro, then the newest card and the two before it", () => {
    expect(readingClips(["card-a", "card-b", "card-c", "card-d"], { intro: true, data: song }))
      .toEqual(["intro.mp3", "d.mp3", "c.mp3", "b.mp3"]);
  });

  it("leaves the intro out after the first reading", () => {
    expect(readingClips(["card-b", "card-a"], { data: song })).toEqual(["a.mp3", "b.mp3"]);
  });

  it("adds the outro only once every card is revealed", () => {
    expect(readingClips(["card-a", "card-b", "card-c", "card-d"], { data: song })).not.toContain("outro.mp3");
    expect(readingClips(["card-e", "card-a", "card-b", "card-c", "card-d"], { data: song }))
      .toEqual(["d.mp3", "c.mp3", "b.mp3", "outro.mp3"]);
  });

  it("skips ids that are not cards and counts a card once", () => {
    expect(readingClips(["card-a", "moth", "card-b", "card-a"], { data: song })).toEqual(["a.mp3", "b.mp3"]);
  });
});

function fakeContext(started) {
  const param = () => ({
    value: 1,
    setValueCurveAtTime() {},
    cancelScheduledValues() {},
    setValueAtTime() {},
    linearRampToValueAtTime() {},
  });
  return {
    currentTime: 0,
    state: "running",
    destination: {},
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBufferSource() {
      const source = {
        connect() {},
        stop() {},
        start: () => started.push(source.buffer.file),
      };
      return source;
    },
    decodeAudioData: async (file) => ({ file, duration: 5 }),
  };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const file = (url) => url.split("/").at(-1);

describe("tarot reading player", () => {
  it("plays the intro once and goes straight to the new card on a later reveal", async () => {
    const started = [];
    const reading = createTarotReading({
      data: song,
      makeContext: () => fakeContext(started),
      fetchBytes: async (url) => file(url),
    });
    reading.unlock();
    reading.reveal(["card-a"]);
    await settle();
    expect(started).toEqual(["intro.mp3", "a.mp3"]);
    expect(reading.sounding).toBe(true);
    reading.reveal(["card-a", "card-b"]);
    await settle();
    expect(started.slice(2)).toEqual(["b.mp3", "a.mp3"]);
    reading.stop();
    reading.reveal(["card-a", "card-b", "card-c"]);
    await settle();
    expect(started.slice(4)).toEqual(["c.mp3", "b.mp3", "a.mp3"]);
  });

  it("cues the turn from the decoded verse and ignores a superseded request", async () => {
    const cues = [], started = [];
    let deliver;
    const reading = createTarotReading({
      data: song,
      makeContext: () => fakeContext(started),
      fetchBytes: url => file(url) === "a.mp3" ? new Promise(resolve => { deliver = resolve; }) : file(url),
    });
    reading.unlock();
    reading.spread(["card-a"], score => cues.push(["a", score.until(score.end)]));
    await settle();
    reading.spread(["card-b"], score => cues.push(["b", score.until(score.end)]));
    await settle();
    deliver("a.mp3");
    await settle();
    expect(started).toEqual(["b.mp3"]);
    expect(cues).toEqual([["b", 5050]]);
  });

  it("stays silent before a gesture, with music off, or without Web Audio", async () => {
    const started = [];
    const reading = createTarotReading({ data: song, makeContext: () => fakeContext(started), fetchBytes: async (url) => file(url) });
    reading.reveal(["card-a"]);
    reading.unlock();
    reading.setEnabled(false);
    reading.reveal(["card-a"]);
    const broken = createTarotReading({ data: song, makeContext: () => { throw new Error("no audio"); } });
    broken.unlock();
    expect(() => broken.reveal(["card-a"])).not.toThrow();
    await settle();
    expect(started).toEqual([]);
    expect(broken.sounding).toBe(false);
  });
});

const verses = [
  { file: "a.mp3", songStart: 10, songEnd: 15, preRoll: 0.5, postRoll: 0.5, leadMusic: 1, tailMusic: 1.5 },
  { file: "b.mp3", songStart: 30, songEnd: 35, preRoll: 0.4, postRoll: 0.6, leadMusic: 1.2, tailMusic: 1 },
];
const beats = [{ cut: 15, beat: 14.92, period: 0.63 }, { cut: 30, beat: 30.27, period: 0.64 }];

it("matches two locally measured beats during the crossfade, clear of both phrases", () => {
  const [a, b] = readingScore(verses, [6, 6], beats);
  const phase = (clip, beat) => {
    const t = clip.origin + clip.offset + b.cue - clip.start;
    return (t - beat.beat) / beat.period;
  };
  for (const [clip, beat] of [[a, beats[0]], [b, beats[1]]])
    expect(phase(clip, beat)).toBeCloseTo(Math.round(phase(clip, beat)), 7);
  expect(b.start).toBeLessThan(b.cue);
  expect(b.cue).toBeLessThan(a.end);
  expect(a.fadeOut).toBeCloseTo(a.end - b.start);
  expect(a.fadeOut).toBeCloseTo(b.fadeIn);
  expect(b.start).toBeGreaterThanOrEqual(a.duration - a.tailMusic);
  expect(b.offset + b.fadeIn).toBeLessThanOrEqual(b.leadMusic + 1e-8);
});

it("holds a missing verse visually and starts the surviving audio in order", () => {
  const [a, b, c] = readingScore([verses[0], undefined, verses[1]], [6, null, 6], beats);
  expect(a.end).toBe(6);
  expect(b.cue).toBe(6);
  expect(c.cue).toBeCloseTo(8.2);
  expect(c.offset).toBe(0);
});

it("plays the original Collect edit and schedules the extended table edit at normal speed", async () => {
  const starts = [], context = fakeContext([]);
  context.decodeAudioData = async file => ({ duration: 6, file });
  context.createBufferSource = () => ({ connect() {}, stop() {}, start(when, offset, length) {
    starts.push([this.buffer.file, when, offset, length]);
  } });
  const reading = createTarotReading({ makeContext: () => context, fetchBytes: async url => file(url),
    data: { ...song, cards: { a: verses[0], b: verses[1] }, beats } });
  reading.unlock();
  reading.reveal(["a"]);
  await settle();
  expect(starts.at(-1).slice(2)).toEqual([0.5, 5]);
  starts.length = 0;
  let timing;
  reading.spread(["a", "b"], result => { timing = result; });
  await settle();
  expect(starts.map(start => start[0])).toEqual(["a.mp3", "b.mp3"]);
  expect(starts[1][1]).toBeLessThan(starts[0][1] + starts[0][3]);
  expect(timing.until(timing.cues[1])).toBeGreaterThan(starts[1][1] * 1000);
});
