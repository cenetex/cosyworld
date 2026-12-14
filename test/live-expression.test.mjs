import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { expressionTrack } from "../v2/card-game/live-expression.mjs";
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
    bufferSubData(_, offset, points) {
      uploads.push({ offset, points: points.slice() });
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
  const jaw = uploads.find(({ offset }) => offset === 0).points;
  expect(pose("Idle", "listen")).toEqual(grip);
  expect(uploads.every(({ offset }) => offset === 0)).toBe(true);
  expect(uploads[0].points).not.toEqual(jaw);
  pose("Idle", "listen");
  expect(uploads).toHaveLength(0);
  pose("Sleep", null);
  pose("Sleep", "speak");
  expect(uploads).toHaveLength(0);
  rig.dispose();
});
