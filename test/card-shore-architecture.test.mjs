import { expect, it } from "vitest";
import { hamlets } from "../v2/card-game/landscape/hamlets.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";

it("varies the roof by seed, keeps it across relighting and hides an undiscovered cottage", () => {
  const lot = { x: -22, z: 20.5, size: 1, town: 0 };
  const draw = (homes, seed = 23, night = false, seen = ["forest-cottage"]) =>
    buildTerrain(kit => hamlets(kit, { homes }, { night, seed, seen }))[0].vertices;
  const base = draw([]);
  const cottage = [{ ...lot, cottage: true }];
  expect(draw(cottage, 23, false, [])).toEqual(base);
  const geometry = data => data.slice(base.length).filter((_, i) => i % 9 < 3);
  const roofs = new Set();
  for (let seed = 0; seed < 12; seed++) {
    const home = draw([lot], seed);
    expect(geometry(home)).toEqual(geometry(draw([lot], seed, true)));
    roofs.add(Math.max(...geometry(home).filter((_, i) => i % 3 === 1)));
    expect((home.length - base.length) / 9).toBeLessThan(900);
  }
  expect(roofs.size).toBe(3);
  expect((draw(cottage).length - base.length) / 9).toBeLessThan(1300);
});
