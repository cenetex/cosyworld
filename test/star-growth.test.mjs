import { expect, it } from "vitest";
import { constellations, soulPoint } from "../v2/card-game/black-pond/ink/constellations.mjs";
import { soulCapacity } from "../v2/card-game/star-field.mjs";

const pack = (x,y) => 256 + 2*x + 512*(256 + 2*y);
const segment = /if\(count>(\d+)\)thread\(p,vec2\((-?\d+)\.,(-?\d+)\.\),vec2\((-?\d+)\.,(-?\d+)\.\),ink\);/gu;
const diagrams = constellations.split(/if\(house==\d+\)\{/u).slice(1);

it("grows the bell from its crown and balances the first two edges", () => {
  expect([0,1,2,3].map(i => soulPoint(2,i))).toEqual([pack(0,83), pack(-13,68), pack(13,68), pack(0,58)]);
});

it("reveals each authored edge only once souls occupy both ends", () => {
  expect(diagrams).toHaveLength(8);
  const totals = [22,36,14,41,17,30,28,27];
  for (const [house, diagram] of diagrams.entries()) {
    const points = Array.from({ length: soulCapacity }, (_, slot) => soulPoint(house,slot));
    const thresholds = Array.from(diagram.matchAll(segment), match => {
      const [after, ax, ay, bx, by] = match.slice(1).map(Number);
      const a = points.indexOf(pack(ax,ay)), b = points.indexOf(pack(bx,by));
      expect(Math.min(a,b)).toBeGreaterThanOrEqual(0);
      expect(after).toBe(Math.max(a,b));
      return after;
    });
    const visible = count => thresholds.filter(after => count > after).length;
    expect(visible(0)).toBe(0);
    expect(visible(1)).toBe(0);
    expect(visible(2)).toBe(1);
    expect(visible(soulCapacity)).toBe(totals[house]);
  }
});
