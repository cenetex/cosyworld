import { describe, expect, it } from "vitest";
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
    reading.verse("card-a", ms => cues.push(["a", ms]));
    await settle();
    reading.verse("card-b", ms => cues.push(["b", ms]));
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
