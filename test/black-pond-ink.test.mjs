import {
  greek,
  guest,
  pond,
  selection,
  member,
  count,
} from "../v2/card-game/black-pond/ink/cast.mjs";
import { point, seatedReach } from "../v2/card-game/black-pond/ink/seated.mjs";
import { actionSample } from "../v2/card-game/black-pond/ink/rig.mjs";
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

it("selects one identity for all cameras and keeps role names separate from appearances", () => {
  expect(pond.map((a) => a.name)).toEqual([
    "Vale",
    "Mara",
    "Ash",
    "Iris",
    "Tavi",
    "Rue",
    "Cass",
    "Sage",
  ]);
  expect(member(...selection("?actor=ada"))).toMatchObject({
    name: "Sage",
    cut: "seated",
  });
  expect(guest(242)).toMatchObject({
    id: "guest-242",
    headFamily: "round",
    hair: "coils",
    eyeSpacing: -0.08,
    face: [1.071, 0.922, 1.06, 1.096, 0.039],
  });
  expect(member(...selection("?actor=guest-9999"))).toMatchObject({
    id: "guest-9999",
    jawShape: "strong",
    hairVariant: 3,
  });
  expect(selection("?resident=0")).toEqual(["shore", 0]);
  expect(selection("?resident=10000")).toEqual(["pond", 0]);
  expect(() => guest(-1)).toThrow(RangeError);
  expect(() => guest(10000)).toThrow(RangeError);
  expect(() => guest(1.2)).toThrow(RangeError);
  expect(greek).toHaveLength(110);
  expect(new Set(greek.map((a) => a.model)).size).toEqual(106);
  const kings = greek.filter((a) => a.name === "Theseus");
  expect(new Set(kings.map((a) => a.id)).size).toEqual(3);
  expect(new Set(kings.map((a) => a.face)).size).toEqual(1);
  expect(greek.find((a) => a.name === "Polyphemus").details).toContain(
    "cyclops",
  );
  expect(member(...selection("?actor=greek-tiresias")).details).toContain(
    "clouded",
  );
});

it("decodes all version 3 residents with complete drawing recipes", () => {
  expect(count("shore")).toBe(10000);
  const bad = [];
  for (let i = 0; i < count("shore"); i++) {
    const r = guest(i);
    if (
      r.version !== 3 ||
      r.face.length !== 5 ||
      !r.face.every(Number.isFinite) ||
      !r.build ||
      !r.hair ||
      !r.eyeShape ||
      !r.mouthShape ||
      !r.cut ||
      !Array.isArray(r.details) ||
      ![
        r.skin,
        r.hairColor,
        r.eyes,
        r.cloth,
        r.lining,
        r.shirt,
        r.trousers,
      ].every((c) => /^[0-9a-f]{6}$/i.test(c))
    )
      bad.push(i);
  }
  expect(bad).toEqual([]);
});

it("maps the same grip cue onto the actual animation timeline in either direction", () => {
  const clip = { duration: 2.5, cue: 29 / 24 };
  expect(actionSample(0, clip)).toBe(0);
  expect(actionSample(groundCue, clip)).toBeCloseTo(clip.cue);
  expect(actionSample(1, clip)).toBeCloseTo(clip.duration);
  const values = Array.from({ length: 101 }, (_, i) =>
    actionSample(i / 100, clip),
  );
  expect(values.every((v, i) => i === 0 || v > values[i - 1])).toBe(true);
});
it("keeps the chair fixed while the wrist carries the lamp and leaves it grounded on release", () => {
  const rest = new Float32Array(25 * 16);
  for (let j = 0; j < 25; j++)
    rest.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.4, 0, 1], j * 16);
  const lamp = [0.416, 0.582, 0.332],
    wrist = [0.365, 1.23, 0.243];
  const start = point(rest, 10, wrist);
  for (let i = 0; i <= 100; i++) {
    const skin = rest.slice();
    const { lower, release } = pose(i / 100);
    const at = seatedReach(skin, lamp, lower, release);
    if (release > 0) expect(at).toEqual([0.598, 0, 0.332]);
    else
      point(skin, 10, wrist).forEach((value, k) =>
        expect(value - at[k]).toBeCloseTo(start[k] - lamp[k], 4),
      );
    expect(skin.every(Number.isFinite)).toBe(true);
    expect(skin.slice(15 * 16)).toEqual(rest.slice(15 * 16));
  }
});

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
