import { describe, expect, it } from "vitest";
import { lightOnFigure, waterGlints } from "../v2/card-game/stage-light-cast.mjs";

describe("directional lighting", () => {
  const art = { left: -310, top: -50, width: 1000, height: 600 };
  const box = { left: 10, top: 80, width: 200, height: 300 };

  it("keeps the same light and floor shadow when the portrait turns", () => {
    const lamp = { x: 36, y: 40 };
    const normal = lightOnFigure(art, box, lamp, false);
    const flipped = lightOnFigure(art, box, lamp, true);
    expect(normal["--lit-at"]).toBe("40px 110px");
    expect(flipped["--lit-at"]).toBe("160px 110px");
    expect(flipped["--lit-scale"]).toBe("-1");
    expect(parseFloat(normal["--edge-x"])).toBeGreaterThan(0);
    expect(parseFloat(flipped["--edge-x"])).toBeLessThan(0);
    expect(flipped["--shadow-offset"]).toBe(normal["--shadow-offset"]);
    expect(parseFloat(normal["--shadow-offset"])).toBeGreaterThan(0);
  });

  it("reverses the shadow when the light changes hands", () => {
    const far = lightOnFigure(art, box, { x: 86, y: 40 }, false);
    expect(parseFloat(far["--shadow-offset"])).toBeLessThan(0);
    expect(parseFloat(far["--edge-x"])).toBeLessThan(0);
    const centered = lightOnFigure(art, box, { x: 42, y: 30 }, false);
    expect(centered["--shadow-offset"]).toBe("0%");
    expect(centered["--edge-x"]).toBe("0.0px");
  });

  it("keeps the same ripple pattern after reseating the cast", () => {
    expect(waterGlints()).toBe(waterGlints());
    expect(decodeURIComponent(waterGlints())).toContain("<ellipse");
  });
});
