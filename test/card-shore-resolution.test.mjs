import { describe, expect, it, vi } from "vitest";
import { shoreDensity, shorePace, shoreResolution, softwareRenderer } from "../v2/card-game/shore-view.mjs";

vi.mock("../v2/card-game/depth-parallax-view.mjs", () => ({ renderDepth() {} }));

describe("Shore rendering resolution", () => {
  it("supersamples fine linework until the quality steps release the extra pixels", () => {
    const desktop = (scale, boost) => shoreDensity(1672, 941, 1, scale, boost);
    const full = desktop(1, true);
    expect(full).toBeGreaterThan(1.4);
    expect(full * full * 1672 * 941).toBeLessThanOrEqual(3200001);
    expect(desktop(.8, true)).toBeLessThan(full);
    expect(desktop(.5, true)).toBe(desktop(.5, false));
    expect(desktop(1, false)).toBeCloseTo(Math.sqrt(1250000 / (1672 * 941)));
    expect(shoreDensity(390, 844, 3, .62, false)).toBe(.62 * 1.5);
    expect(shoreDensity(393, 695, 3, 1, true)).toBe(2);
  });

  it("restores detail one step at a time after a slowdown", () => {
    const sample = shoreResolution(false);
    const frames = (count, ms, walking = false) => {
      for (let i = 0; i < count; i++) sample(ms, walking);
      return sample(0);
    };
    expect(frames(7, 80)).toBe(1);
    expect(frames(1, 80)).toBe(0.8);
    expect(frames(8, 80)).toBe(0.64);
    expect(frames(150, 20, true)).toBe(0.64);
    expect(frames(100, 55)).toBe(0.64);
    expect(frames(74, 40)).toBe(0.64);
    expect(frames(1, 40)).toBe(0.8);
    expect(frames(75, 40)).toBe(1);
    expect(frames(150, 40)).toBe(1);
  });

  it("drops detail at once when a frame takes several times its budget", () => {
    const sample = shoreResolution(false);
    sample(300);
    expect(sample(0)).toBe(1);
    sample(300);
    expect(sample(0)).toBe(0.8);
    for (let i = 0; i < 4; i++) sample(300);
    expect(sample(0)).toBe(0.5);
  });

  it("rests as long as a slow frame took and not at all after a quick one", () => {
    const pace = shorePace();
    expect(pace.rest(1000)).toBe(0);
    pace.drew(1000);
    expect(pace.rest(1900)).toBe(900);
    expect(pace.rest(1916)).toBe(900);
    pace.drew(2800);
    expect(pace.rest(2840)).toBe(0);
    pace.drew(2840);
    expect(pace.rest(3090)).toBe(0);
  });

  it("keeps the lower ceiling on weak devices and resets recovery on stalls", () => {
    const sample = shoreResolution(true);
    expect(sample(0)).toBe(0.62);
    for (let i = 0; i < 100; i++) sample(120);
    expect(sample(0)).toBe(0.5);
    for (let i = 0; i < 40; i++) sample(70);
    sample(120);
    for (let i = 0; i < 40; i++) sample(70);
    expect(sample(0)).toBe(0.5);
    for (let i = 0; i < 100; i++) sample(70);
    expect(sample(0)).toBe(0.62);
  });

  it("knows drawing done without a graphics processor", () => {
    const context = name => ({
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
      getParameter: () => name,
    });
    expect(softwareRenderer(context("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)"))).toBe(true);
    expect(softwareRenderer(context("llvmpipe (LLVM 15.0.7, 256 bits)"))).toBe(true);
    for (const name of ["ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)", "Adreno (TM) 642L", "Mali-G68", "Apple GPU"])
      expect(softwareRenderer(context(name))).toBe(false);
    expect(softwareRenderer({ getExtension: () => null })).toBe(false);
  });
});
