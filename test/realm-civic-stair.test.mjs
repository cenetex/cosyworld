import { expect, it } from "vitest";
import { civicStair } from "../v2/card-game/landscape/civic-stair.mjs";
import { authoredLink } from "../v2/card-game/landscape/terraces.mjs";
import { worldOrigin } from "../v2/card-game/landscape/bearings.mjs";

const at = id => worldOrigin({ id, region: { streamed: true } });
const walk = civicStair.way(authoredLink(civicStair.site, civicStair.top), 0, 0, 0);

it("stands the Assembly on a hill the stair climbs, with Demos beside it", () => {
  const stair = at(civicStair.site), assembly = at(civicStair.top);
  expect(assembly[1] - stair[1]).toBeCloseTo(civicStair.rise);
  expect(assembly[0] - stair[0]).toBeCloseTo(civicStair.run);
  expect(assembly[2] - stair[2]).toBeCloseTo(civicStair.depth);
  expect(at("greek-demos-house")[1]).toBeCloseTo(assembly[1]);
});

it("climbs broad easy steps that many people could use abreast", () => {
  const steps = walk.decks.filter(deck => deck.stepped);
  expect(steps).toHaveLength(civicStair.flights.length * civicStair.steps);
  for (const { a, b } of steps) {
    expect(b[1] - a[1]).toBeCloseTo(civicStair.riser);
    expect(a[2] - b[2]).toBeCloseTo(civicStair.tread);
  }
  expect(civicStair.right - civicStair.left).toBeGreaterThan(6);
  expect(civicStair.riser).toBeLessThan(0.2);
});
