import { expect, it } from "vitest";
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { atelier } from "../v2/card-game/black-pond/ink/aegean-art.mjs";
import { woodlandWorld } from "../v2/card-game/black-pond/ink/woodland-world.mjs";
import { samples } from "../v2/card-game/landscape/relief.mjs";

const source = samples(12, "grove")("branches");
function sapling(z) {
  const g = geometry();
  const {tree,roll} = atelier(g,source);
  tree(0,.65,z);
  return {...g.pack(), next:roll()};
}

it("gives near trees roots, a canopy and fewer branches in the distance", () => {
  const near = sapling(-1), far = sapling(-12);
  expect(near.next).toBe(far.next);
  expect(near.next).toBe(source(3288));
  expect(near.vertices.length).toBeLessThan(42000);
  expect(far.vertices.length).toBeLessThan(near.vertices.length/2);
  expect(near.count).toBeGreaterThan(100);
  expect(near.vertices.some((n,i)=>i%7===2 && n>-.52)).toBe(true);
});

it.each(["willows-thicket", "wilderness-blossom-meadow", "wilderness-heather-rise", "forest-garden"])(
  "keeps %s finite and bounded", id => {
    const g = geometry();
    woodlandWorld(g,{id,seed:31});
    const {vertices,strokes} = g.pack();
    expect(vertices.every(Number.isFinite)).toBe(true);
    expect(strokes.every(Number.isFinite)).toBe(true);
    expect(vertices.length/21).toBeLessThan(60000);
    expect(strokes.length/11).toBeLessThan(45000);
  }
);
