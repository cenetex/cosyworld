import { it, expect } from "vitest";
import {
  command,
  groundCue,
  pose,
  present,
  seconds,
  seek,
  shot,
  start,
  tick,
} from "../v2/card-game/black-pond/ink/pose.mjs";
import { passage, stranded } from "../v2/card-game/black-pond/route.mjs";
import { follow } from "../v2/card-game/black-pond/ink/painting.mjs";

it("directs the camera from one reversible pose clock", () => {
  const state = start();
  for (const [time, angle, pivot] of [
    [0, "wide", "hand"],
    [0.19, "hand", "hand"],
    [0.419, "hand", "hand"],
    [groundCue, "hand", "pond"],
    [0.65, "face", "pond"],
    [1, "wide", "pond"],
    [0.37, "hand", "hand"],
    [0, "wide", "hand"],
  ]) {
    seek(state, time);
    expect([shot(state), state.world.lamp]).toEqual([angle, pivot]);
  }
  expect(pose(groundCue)).toMatchObject({ lower: 1, release: 0 });
  expect(pose(0.55).release).toBeCloseTo(0.5);
  expect(pose(1)).toEqual({ lower: 1, release: 1, look: 1 });
});

it("lets a locked camera and pause keep the exact grip", () => {
  const state = start();
  state.camera = "face";
  command(state, "carry");
  tick(state, seconds * 0.36);
  expect(shot(state)).toBe("face");
  command(state, "play");
  const paused = state.p;
  command(state, "cross");
  tick(state, seconds);
  expect(state.p).toBe(paused);
  expect(state.world.room).toBe("pond");
  command(state, "play");
  tick(state, seconds);
  expect(state.world.lamp).toBe("pond");
  expect(state.playing).toBe(false);
  command(state, "carry");
  tick(state, seconds);
  expect(state.world).toEqual(start().world);
});

it("cuts rooms once under the veil, leaving the lit Lamp on its bank", () => {
  const s = start();
  command(s, "carry", true);
  command(s, "cross");
  tick(s, 0.55);
  expect(s.world.room).toBe("pond");
  tick(s, 0.1);
  expect(s.world.room).toBe("attic");
  expect(present(s)).toBe(false);
  tick(s, 1);
  seek(s, 0);
  command(s, "flame");
  command(s, "play");
  expect(s.world).toEqual({ room: "attic", lamp: "pond", lit: true });
  expect(s.p).toBe(1);
  expect(s.glow).toBe(0);
  command(s, "cross", true);
  expect(s.world.lamp).toBe("pond");
  expect(s.glow).toBe(1);
  command(s, "carry", true);
  expect(s.world).toEqual(start().world);
});

it("honors the attic light rule and recovers a stranded traveller", () => {
  const s = start();
  command(s, "cross", true);
  expect(passage(s.world)).toBeNull();
  command(s, "flame");
  tick(s, 0.1);
  expect(s.glow).toBeGreaterThan(0);
  expect(s.glow).toBeLessThan(1);
  command(s, "carry", true);
  command(s, "cross", true);
  expect(stranded(s.world)).toBe(true);
  command(s, "cross", true);
  expect(s).toEqual(start());
});

it("traces both ways along a brightness edge and stops at a material change", () => {
  const width = 32,
    height = 20,
    light = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++)
    light[i] = Math.floor(i / width) * 3 + (i % width >= 22 ? 120 : 0);
  const path = follow(light, width, height, 15, 10, 15, 1, 3);
  expect(path.length).toBeGreaterThan(8);
  expect(path.some(([x]) => x < 15)).toBe(true);
  expect(path.some(([x]) => x > 15)).toBe(true);
  expect(path.every(([x, y]) => x < 22 && y === 10)).toBe(true);
  expect(path).toEqual(follow(light, width, height, 15, 10, 15, 1, 3));
  expect(follow(light.fill(10), width, height, 15, 10, 15, 1, 3)).toHaveLength(
    1,
  );
});

it("starts explicit playback after a still frame in reduced motion", () => {
  const s = start();
  command(s, "play", true);
  tick(s, 0);
  tick(s, 0.13);
  expect(s.p).toBeGreaterThan(0);
  command(s, "play", true);
  expect(s.playing).toBe(false);
});
