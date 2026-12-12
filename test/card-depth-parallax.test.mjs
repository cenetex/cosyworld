import { describe, expect, it } from "vitest";
import {
  IDLE_MS,
  REACH,
  depthAt,
  depthMapFor,
  easeToward,
  frameMeter,
  parallaxMode,
  parallaxOffset,
  parallaxZoom,
  tiltAim,
  weakDevice,
} from "../v2/card-game/depth-parallax.mjs";
import { placeLight, stageDepthAssets } from "../v2/card-game/stage-light.mjs";

describe("depth parallax falls back to the still", () => {
  it("is live only with WebGL, motion allowed and a capable device", () => {
    expect(parallaxMode({ webgl: true, reduced: false, weak: false })).toBe("live");
    expect(parallaxMode({ webgl: false, reduced: false, weak: false })).toBe("still");
    expect(parallaxMode({ webgl: true, reduced: true, weak: false })).toBe("still");
    expect(parallaxMode({ webgl: true, reduced: false, weak: true })).toBe("still");
  });
  it("calls a phone weak on little memory, few cores or saved data", () => {
    expect(weakDevice({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe(false);
    expect(weakDevice({})).toBe(false);
    expect(weakDevice({ deviceMemory: 2, hardwareConcurrency: 8 })).toBe(true);
    expect(weakDevice({ deviceMemory: 8, hardwareConcurrency: 2 })).toBe(true);
    expect(weakDevice({ saveData: true })).toBe(true);
  });
  it("applies a depth map only to its own painting", () => {
    const depth = { painting: "assets/pond.png", map: "assets/pond-depth.png" };
    expect(depthMapFor(depth, "./assets/pond.png")).toBe("assets/pond-depth.png");
    expect(depthMapFor(depth, "./assets/pond-night.png")).toBeNull();
    expect(depthMapFor(undefined, "./assets/pond.png")).toBeNull();
  });
  it("keeps the existing pond map and projects only matching architecture", () => {
    expect(stageDepthAssets).toEqual(["assets/pond-depth.png"]);
    expect(placeLight("pond").depth.painting).toBe("assets/pond.png");
    const station = placeLight("station").depth;
    const room = depthMapFor(station, "./assets/station.png");
    expect(depthAt(room, 60, 30)).toBeLessThan(depthAt(room, 25, 30));
    expect(depthAt(room, 25, 30)).toBeLessThan(depthAt(room, 25, 86));
    expect(depthMapFor(station, "./assets/shared/places/station.png")).toBeNull();
    for (const time of ["day", "night"]) {
      const gate = placeLight("greek-gate").depth;
      const file = (state) => `./assets/greek-drama/city-gate-${state}${time}.webp`;
      const open = depthMapFor(gate, file(""));
      const closed = depthMapFor(gate, file("closed-"));
      expect(depthAt(open, 68, 40)).toBeLessThan(depthAt(closed, 68, 40));
      expect(depthAt(open, 68, 83)).toBe(depthAt(closed, 68, 83));
    }
  });
});

describe("parallax offset", () => {
  it("never moves a sample more than the reach", () => {
    for (const aim of [[9, -9], [1, 1], [-1, 0.3], [0, 0]])
      for (const time of [0, 3000, IDLE_MS / 4, IDLE_MS / 2])
        for (const v of parallaxOffset({ aim, time }))
          expect(Math.abs(v)).toBeLessThanOrEqual(REACH);
  });
  it("drifts slowly and loops when nothing is aimed", () => {
    const at = (time) => parallaxOffset({ time });
    expect(at(0)).toEqual([0, 0]);
    expect(at(IDLE_MS / 4)[0]).toBeGreaterThan(0);
    expect(at(IDLE_MS)[0]).toBeCloseTo(0, 12);
  });
  it("follows the aim and lets the drift fall away", () => {
    const [x] = parallaxOffset({ aim: [1, 0], time: (IDLE_MS * 3) / 4 });
    expect(x).toBeCloseTo(REACH, 12);
    expect(parallaxOffset({ aim: [-1, 0] })[0]).toBeLessThan(0);
  });
  it("draws the painting larger than the shift can uncover", () => {
    expect((parallaxZoom() - 1) / 2).toBeGreaterThan(REACH / 2);
  });
});

describe("aim and timing", () => {
  it("eases toward the target without passing it", () => {
    const [x] = easeToward([0, 0], [1, 0], 0.1);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(1);
    expect(easeToward([0.5, 0.5], [1, 1], 0)).toEqual([0.5, 0.5]);
    expect(easeToward([0, 0], [1, 1], 100)[0]).toBeCloseTo(1, 6);
  });
  it("reads tilt as -1..1 and ignores missing sensors", () => {
    expect(tiltAim({ beta: 45, gamma: 0 })).toEqual([0, 0]);
    expect(tiltAim({ beta: 90, gamma: -80 })).toEqual([-1, 1]);
    expect(tiltAim({})).toEqual([0, 0]);
  });
  it("keeps a rolling mean and worst frame time", () => {
    const meter = frameMeter(3);
    for (const ms of [50, 10, 20, 30]) meter.add(ms);
    expect(meter.mean()).toBe(20);
    expect(meter.worst()).toBe(30);
  });
});
