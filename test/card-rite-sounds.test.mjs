import { describe, expect, it } from "vitest";
import { riteTracker, playRite } from "../v2/card-game/rite-sfx.mjs";
import { courtHushDue, funeralMusicDue } from "../v2/card-game/music-cues.mjs";

const world = (flags, place = "greek-polynices-hollow") => ({
  run: { seed: 1 }, actors: { vale: { place } }, packs: { "greek-drama": { flags } },
});

describe("the burial's sounds", () => {
  it("sounds each rite once, as its flag turns on", () => {
    const track = riteTracker();
    expect(track(world({}))).toBe(null);
    expect(track(world({ "greek-polynices-anointed": true }))).toBe("oil");
    expect(track(world({ "greek-polynices-anointed": true }))).toBe(null);
    expect(track(world({ "greek-polynices-anointed": true, "greek-polynices-veiled": true }))).toBe("cloth");
    expect(track(world({ "greek-polynices-anointed": true, "greek-polynices-veiled": true, "greek-burial-performed": true }))).toBe("earth");
  });

  it("starts the funeral music with the first rite, and quiets the palace once the burial is seen", () => {
    expect(funeralMusicDue(world({}), "vale")).toBe(false);
    expect(funeralMusicDue(world({ "greek-polynices-anointed": true }), "vale")).toBe(true);
    expect(courtHushDue(world({}, "greek-palace"), "vale")).toBe(false);
    expect(courtHushDue(world({ "greek-burial-seen": true }, "greek-palace"), "vale")).toBe(true);
    expect(courtHushDue(world({ "greek-burial-seen": true }, "greek-gate"), "vale")).toBe(false);
  });

  it("plays three handfuls of earth", () => {
    const starts = [];
    const node = () => ({ connect() {}, start: (at) => starts.push(at), stop() {},
      gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { value: 1 } });
    const context = { currentTime: 0, sampleRate: 8000, createGain: node, createOscillator: node,
      createBufferSource: node, createBiquadFilter: node,
      createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
    playRite(context, node(), "earth", () => 0.5);
    expect(new Set(starts.map((t) => Math.round(t * 10))).size).toBe(3);
  });
});
