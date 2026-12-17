import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { blinkPulse, blinkTrack, expressionTrack } from "../v2/card-game/live-expression.mjs";
import { portraitEnd } from "../v2/card-game/render/face-view.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

afterEach(() => vi.unstubAllGlobals());

it("articulates the speaker while listeners watch, blink and keep their lips closed", () => {
  const sample = expressionTrack("vale");
  const speech = [], listening = [], blinks = [];
  for (let i = 0; i < 240; i++) {
    const t = i / 24;
    speech.push(sample(t, "speak", "right").weights[2]);
    const { weights } = sample(t, "listen", "left");
    listening.push(weights[2]);
    if (weights[7] > 0.8) blinks.push(i);
  }
  expect(Math.min(...speech)).toBeLessThan(-0.5);
  expect(Math.max(...speech)).toBeGreaterThan(0.7);
  expect(new Set(listening).size).toBe(1);
  expect(Math.min(...listening)).toBeGreaterThan(0.7);
  expect(blinks.length).toBeGreaterThan(1);
  expect(blinks.length).toBeLessThan(20);
  expect(sample(0, null, "left")).toBeNull();
});

it("closes the lid fast, seals it, opens it slowly and sometimes blinks twice", () => {
  expect(blinkPulse(0)).toBe(1);
  expect(blinkPulse(-0.08)).toBe(0);
  expect(blinkPulse(0.1)).toBeGreaterThan(0.1);
  expect(blinkPulse(0.18)).toBe(0);
  const peaks = (phase) => {
    let count = 0, last = 0;
    for (let i = 0; i < 60000; i++) {
      const v = blinkTrack(i / 1000, 3.5, phase);
      if (v > 0.9 && last <= 0.9) count++;
      last = v;
    }
    return count;
  };
  expect(peaks(0.3)).toBe(peaks(0.3));
  expect(peaks(0.3)).toBeGreaterThan(17);
  expect(blinkTrack(12.34, 3.5, 0.3)).toBe(blinkTrack(12.34, 3.5, 0.3));
});

it("reuses one buffer per actor and reproduces each expression after a seek", () => {
  const vale = expressionTrack("vale");
  const mara = expressionTrack("mara");
  const sample = vale(0.7, "speak", "left");
  const first = sample.weights.slice();
  expect(first).not.toEqual(mara(0.7, "speak", "left").weights);
  expect(vale(4, "focus", "right").weights).toBe(sample.weights);
  expect(sample.weights[6]).toBeLessThan(0);
  expect(vale(0.7, "speak", "left").weights).toEqual(first);
  expect(first[6]).toBeGreaterThan(0);
});

it("changes the painted face without moving the lamp grip or overriding sleep", async () => {
  const url = new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url);
  const bytes = Uint8Array.from(readFileSync(url)).buffer;
  const uploads = [];
  const gl = new Proxy({
    bufferData(_, points) {
      uploads.push(points.slice());
    },
  }, { get: (obj, key) => obj[key] ?? (() => ({})) });
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const rig = await shoreRig(gl, bytes);
  const sample = expressionTrack("vale");
  const pose = (name, role) => {
    uploads.length = 0;
    return rig.pose(0.4, name, null, 1, null, null, {
      turn: 0.15, portraitWeights: sample(0.4, role, "left")?.weights,
    });
  };
  const grip = pose("Idle", "speak");
  const [jaw] = uploads;
  expect(pose("Idle", "listen")).toEqual(grip);
  expect(uploads).toHaveLength(2);
  const [listening] = uploads;
  expect(listening.some((v, i) => i < portraitEnd * 3 && v !== jaw[i])).toBe(true);
  expect(listening.every((v, i) => i < portraitEnd * 3 || v === jaw[i])).toBe(true);
  pose("Idle", "listen");
  expect(uploads).toHaveLength(0);
  pose("Sleep", null);
  pose("Sleep", "speak");
  expect(uploads).toHaveLength(0);
  rig.dispose();
});

it("keeps blinks and saccades active through track.eyes and respects blind/mad fates", () => {
  const track = expressionTrack("vale");
  let sawBlink = false;
  const gazes = new Set();
  for (let i = 0; i < 240; i++) {
    const t = i / 24;
    const { eye, lid, blink } = track.eyes(t, "right", {});
    const full = track(t, "listen", "right", {});
    expect(Math.abs(lid - full.weights[7])).toBeLessThan(0.01);
    if (blink > 0.8) sawBlink = true;
    gazes.add(Math.round(eye * 100));
  }
  expect(sawBlink).toBe(true);
  expect(gazes.size).toBeGreaterThan(2);
  expect(track.eyes(1.2, "left", { blind: true }).lid).toBe(1);
  expect(track.eyes(1.2, "left", { mad: true }).lid).toBe(0);
  expect(track.eyes(1.2, "left", { raving: true }).lid).toBe(0);
});

it("drives mouth opening from speechLevel when provided and falls back when null", () => {
  const track = expressionTrack("mara");
  let open = 0.79;
  for (let i = 0; i < 8; i++) open = track(i * 0.04, "speak", "right", {}, "neutral", 0.9).weights[2];
  expect(open).toBeLessThan(-0.4);
  let closed = open;
  for (let i = 8; i < 20; i++) closed = track(i * 0.04, "speak", "right", {}, "neutral", 0).weights[2];
  expect(closed).toBeGreaterThan(0.6);
  expect(expressionTrack("mara")(0.5, "speak", "right", { mute: true }, "neutral", 0.9).weights[2]).toBeCloseTo(0.79, 5);
  const fallback = expressionTrack("mara")(0.7, "speak", "left", {}, "neutral", null).weights[2];
  expect(fallback).toBe(expressionTrack("mara")(0.7, "speak", "left").weights[2]);
});
