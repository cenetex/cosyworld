import { expect, it } from "vitest";
import { geometry } from "../v2/card-game/realms/pond-world.mjs";
import { greekWorld } from "../v2/card-game/realms/greek-world.mjs";
import { swell, floatHull, afloat, deckPoint } from "../v2/card-game/realms/ocean.mjs";

const offset = [0,0,0];
const gap = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));

it.each(["greek-scylla","greek-ship"])("keeps %s rigid above the moving surface", id => {
  const g = geometry();
  greekWorld(g, { id, seed: 31, atSea: true });
  const { vertices, moving: [start] } = g.pack();
  expect(vertices[start - 1]).toBe(16);
  expect(vertices[start + 6]).not.toBe(16);
  const heights = [];
  for (let t = 0; t < 24; t += .3) {
    const ship = floatHull({ id, offset }, t);
    const bow = afloat(ship, [4,.65,0]), stern = afloat(ship, [-4,.65,0]);
    expect(gap(bow,stern)).toBeCloseTo(8, 5);
    const feet = deckPoint(ship, { x: 0, y: .65, z: 0 });
    heights.push(feet.y);
    expect(feet.y).toBeCloseTo((bow[1]+stern[1])/2, 5);
    for (const [x,y,z] of [bow,stern,[feet.x,feet.y,feet.z]]) {
      const freeboard = y - .12 - swell(x,z,t);
      expect(freeboard).toBeGreaterThan(.13);
      expect(freeboard).toBeLessThan(.94);
    }
  }
  expect(Math.max(...heights)-Math.min(...heights)).toBeGreaterThan(.22);
});

it("rocks about each gangplank landing without separating from it", () => {
  for (const pin of [[1.1,.37,2.91],[-4.3,.65,0],[4.3,.65,0]]) {
    const motion = [0,2,4,6].map(t => floatHull({ offset, pin },t));
    for (const ship of motion) expect(gap(afloat(ship,pin),pin)).toBeLessThan(.00001);
    expect(new Set(motion.map(ship => afloat(ship,[0,.65,0])[1])).size).toBe(4);
  }
});

it.each(["greek-scylla", "greek-ship"])("keeps wind on the canvas of %s, clear of the mast and deck", id => {
  for (const berthed of [true, false]) {
    const g = geometry();
    greekWorld(g, { id, seed: 31, berthed, atSea: !berthed });
    const { vertices, strokes, moving: [v, s], sail } = g.pack();
    expect(sail.strength).toBe(berthed ? .34 : 1);
    const cloth = v + sail.vertex * 7, seams = s + sail.edge * 11;
    expect(vertices[cloth + 1]).toBeCloseTo(5.1);
    expect(strokes[seams + 1]).toBeGreaterThan(1.7);
    let lowest = Infinity;
    for (let i = cloth; i < vertices.length; i += 7) lowest = Math.min(lowest, vertices[i + 1]);
    expect(lowest).toBeCloseTo(berthed ? 2.58 : 1.82);
  }
});
