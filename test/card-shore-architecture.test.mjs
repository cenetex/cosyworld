import { expect, it } from "vitest";
import { hamlets } from "../v2/card-game/landscape/hamlets.mjs";
import { buildTerrain, rgb } from "../v2/card-game/shore-terrain.mjs";

it("varies the roof by seed, keeps it across relighting and hides an undiscovered cottage", () => {
  const lot = { x: -22, z: 20.5, size: 1, town: 0 };
  const draw = (homes, seed = 23, night = false, seen = ["forest-cottage"]) =>
    buildTerrain(kit => hamlets(kit, { homes }, { night, seed, seen }))[0].vertices;
  const base = draw([]);
  const cottage = [{ ...lot, cottage: true }];
  expect(draw(cottage, 23, false, [])).toEqual(base);
  const geometry = data => data.slice(base.length).filter((_, i) => i % 9 < 3);
  const painted = (data, hex) => {
    const [r, g, b] = rgb(hex);
    for (let i = base.length + 5; i < data.length; i += 9) {
      const k = data[i] / r;
      if (Math.abs(data[i + 1] - g * k) < 1e-6 && Math.abs(data[i + 2] - b * k) < 1e-6) return true;
    }
    return false;
  };
  const roofs = new Set();
  for (let seed = 0; seed < 12; seed++) {
    const home = draw([lot], seed);
    const night = draw([lot], seed, true);
    expect(geometry(home)).toEqual(geometry(night));
    for (const color of ["#ff9c3d", "#344761", "#ffc563"]) {
      expect(painted(home, color)).toBe(false);
      expect(painted(night, color)).toBe(true);
    }
    const cabin = draw(cottage, seed);
    expect(geometry(cabin)).toEqual(geometry(draw(cottage, seed, true)));
    expect((cabin.length - base.length) / 9).toBeLessThan(1300);
    roofs.add(Math.max(...geometry(home).filter((_, i) => i % 3 === 1)));
    expect((home.length - base.length) / 9).toBeLessThan(900);
    const market = draw([{ ...lot, town: 1 }], seed);
    expect((market.length - base.length) / 9).toBeLessThan(900);
    expect(geometry(market)).not.toEqual(geometry(home));
  }
  expect(roofs.size).toBe(3);
});
