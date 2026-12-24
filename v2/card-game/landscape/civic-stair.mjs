import { theban } from "../shore-materials.mjs";
import { stairPath } from "./stair-path.mjs";

const floor = 0.65, riser = 0.18, tread = 0.4, steps = 10, foot = -1.8, landing = 1.2;
const height = 2 * steps * riser, flight = steps * tread;

export const civicStair = {
  site: "greek-road-assembly-stair",
  top: "greek-assembly",
  run: 14.5, rise: height, depth: -11, halfSpan: 6,
  floor, riser, tread, steps, left: -4, right: 2.6, lane: -3.2,
  flights: [{ z: foot, base: floor }, { z: foot - flight - landing, base: floor + steps * riser }],
  back: foot - 2 * flight - landing,
  view: { eye: [-15.6, 1.4, 17], aim: [-15.8, -2.2, 5], at: [-15.9, -1.8, 4.5], lens: 1 },
  way: civicWay,
  build: buildCivicWay,
};

function civicWay(link, center, y, z) {
  const { run, depth, back, flights, lane } = civicStair;
  const { points, to, lay } = stairPath([-0.9, floor, -0.4]);
  to(lane, floor, -1.3);
  for (const { z: front, base } of flights) {
    const nose = front + 0.5 * tread;
    to(lane, base, nose);
    for (let s = 1; s <= steps; s++) to(lane, base + s * riser, nose - s * tread, true);
  }
  const top = floor + height;
  to(lane + 0.3, top, back - 0.6);
  to(3, top, back - 1);
  to(9, top, depth - 1);
  to(run - 0.9, top, depth + 0.05);
  const { ends, decks } = lay(([u, h, d]) => [center - run / 2 + u, y - height / 2 - floor + h, z - depth / 2 + d]);
  return { center, y, z, ends, decks };
}

function buildCivicWay({ box }, link) {
  const { run, depth, back } = civicStair;
  const top = floor + height;
  const at = (u, h, d) => [link.center - run / 2 + u, link.y - height / 2 - floor + h, link.z - depth / 2 + d];
  for (let u = 2.6, i = 0; u < run - 5.1; u += 1.9, i++) {
    const wide = Math.min(1.9, run - 5.1 - u);
    box("#8f6d62", at(u + wide / 2, (top - 9) / 2 - 0.1, back - 1), [wide - 0.02, top + 9 - 0.2, 3.6]);
    box(i % 2 ? theban.paving : "#d9bc9c", at(u + wide / 2, top - 0.05, back - 1), [wide - 0.02, 0.1, 3.6]);
  }
}
