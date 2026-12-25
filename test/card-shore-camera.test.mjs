import { expect, it } from "vitest";
import { createFightCamera, fightShot, frameFight } from "../v2/card-game/combat-shots.mjs";
import { BEAT_MS } from "../v2/card-game/combat-beats.mjs";
import { fightMarks } from "../v2/card-game/shore-company.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

const screens = [[390, 844], [1440, 900], [844, 390]];
const cueFor = (extra = {}) => ({ kind: "fight", first: "a", second: "b", start: 0, duration: 800, ...extra });
const act = (phase, { actorId = "a", targetId = "b", at = 1000, kind = "attack" } = {}) =>
  ({ beat: { kind, actorId, targetId, loserId: targetId }, phase, at, scale: 1, timing: BEAT_MS });

it.each(screens)("keeps the struck one and the blow in frame at %i × %i", (w, h) => {
  const floor = shoreFloor(h);
  for (const span of [.82, 1.06, 2.12, 2.6, -1.06, -2.6]) {
    const a = { x: -span / 2, y: 0, z: 0 }, b = { ...a, x: span / 2 };
    for (const kind of ["set", "wind", "hit"]) {
      const camera = frameFight({ kind }, a, b, w, h, floor);
      expect(camera[2]).toBeGreaterThan(0);
      const near = kind === "set" || (kind === "hit" && (w > h || Math.abs(span) < 1.3)) ? [a, b] : [a];
      for (const p of near) for (const up of [0, 1.78]) {
        const { left, top } = projectFoot({ ...p, y: up }, camera, w, h, floor);
        expect(left).toBeGreaterThan(0);
        expect(left).toBeLessThan(w);
        expect(top).toBeGreaterThan(0);
        expect(top).toBeLessThan(h);
      }
      const [left, right] = [a, b].map(p => projectFoot(p, camera, w, h, floor).left);
      expect(Math.sign(right - left)).toBe(Math.sign(span));
    }
  }
});

it("sets the pair, shows the wind-up, then cuts to the struck one before contact", () => {
  const cue = cueFor();
  const set = fightShot(cue, 100);
  expect(set).toMatchObject({ kind: "set", subject: "a", partner: "b" });
  expect(fightShot(cue, 500, set)).toBe(set);
  cue.act = act("telegraph");
  const wind = fightShot(cue, 1000, set);
  expect(wind).toMatchObject({ kind: "wind", subject: "a" });
  cue.act = act("strike", { at: 1360 });
  expect(fightShot(cue, 1400, wind)).toBe(wind);
  const hit = fightShot(cue, 1360 + BEAT_MS.recoil - 100, wind);
  expect(hit).toMatchObject({ kind: "hit", subject: "b", partner: "a" });
  for (const phase of ["impact", "resolve", "beaten"]) {
    cue.act = act(phase);
    expect(fightShot(cue, 2000, hit)).toBe(hit);
  }
});

it("answers in the same shot and goes straight to the wind-up of a new pair", () => {
  const cue = cueFor({ act: act("resolve") });
  const hit = fightShot(cue, 1000);
  cue.act = act("telegraph", { actorId: "b", targetId: "a" });
  expect(fightShot(cue, 1200, hit)).toBe(hit);
  const next = cueFor({ first: "c", regroup: true, start: 1200, duration: 90 });
  expect(fightShot(next, 1210, hit)).toMatchObject({ kind: "wind", subject: "c", partner: "b" });
});

it("holds one angle for a shot and pushes in without moving the feet off their mark", () => {
  const [w, h] = screens[0], floor = shoreFloor(h), film = createFightCamera();
  const places = new Map([["a", { x: -.5, y: 0, z: 0 }], ["b", { x: .5, y: 0, z: 0 }]]);
  const cue = cueFor({ act: act("resolve") });
  const shots = [1000, 1400, 1900].map(now => film.film(cue, now, { places, w, h, floor }));
  expect(new Set(shots.map(c => c[3])).size).toBe(1);
  expect(shots[2][4]).toBeGreaterThan(shots[0][4] * 1.1);
  const chest = shots.map(c => projectFoot({ x: .5, y: 1.2, z: 0 }, c, w, h, floor));
  expect(chest[2].left).toBeCloseTo(chest[0].left, 0);
  expect(chest[2].top).toBeCloseTo(chest[0].top, 0);
  film.forget();
  expect(film.shot).toBeFalsy();
});

it("moves everyone else clear of the fight", () => {
  const homes = new Map([["a", -.6], ["near", -.1], ["b", .6], ["far", 2], ["edge", .7]]
    .map(([id, x]) => [id, { x, y: 0, z: id === "b" ? .4 : 0 }]));
  for (const gap of [1.06, 2.6]) {
    const marks = fightMarks(homes, { first: "a", second: "b", gap });
    const a = marks.get("a"), b = marks.get("b");
    expect(b.x - a.x).toBeCloseTo(gap);
    expect(a.z).toBe(b.z);
    const others = ["near", "far", "edge"].map(id => marks.get(id));
    for (const p of others) {
      expect(Math.max(a.x - p.x, p.x - b.x)).toBeGreaterThan(1.3);
      expect(p.z).toBeLessThanOrEqual(a.z - 1);
    }
    const line = others.map(p => p.x).sort((p, q) => p - q);
    for (let i = 1; i < line.length; i++) expect(line[i] - line[i - 1]).toBeGreaterThan(.7);
  }
  expect(fightMarks(new Map([["a", homes.get("a")]]), { first: "a", second: "b" })).toBeUndefined();
});

it("holds one shot of the blow when motion is reduced", () => {
  const cue = cueFor({ frozen: true, duration: 0, act: act("telegraph") });
  const shot = fightShot(cue, 1000);
  expect(shot).toMatchObject({ kind: "hit", subject: "b", partner: "a" });
  cue.act = act("beaten");
  expect(fightShot(cue, 2000, shot)).toBe(shot);
  const [w, h] = screens[0], film = createFightCamera();
  const places = new Map([["a", { x: -.5, y: 0, z: 0 }], ["b", { x: .5, y: 0, z: 0 }]]);
  const at = now => film.film(cue, now, { places, w, h, floor: shoreFloor(h) });
  expect(at(1000)).toEqual(at(1900));
});
