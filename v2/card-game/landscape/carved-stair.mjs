import { theban } from "../shore-materials.mjs";
import { stairPath } from "./stair-path.mjs";

const floor = 0.65, rise = 2, width = 0.85, steps = 12, tread = 0.32, foot = -0.2, bulge = 0.55, head = foot + steps * tread;
const stand = [-0.9, floor, 0];

export const carvedStair = {
  site: "greek-road-theban-stair",
  top: "greek-heracles-altar",
  run: 17, rise: 6, depth: -4, width, steps, head, foot,
  approach: [[0.2, 0], [1.3, 0], [1.3, -1.2], [-0.6, -2.2], [-1, -2.8]],
  arrival: [[-3.6, 0.8], [-2.6, 2.2]],
  flights: [
    { z: -2.95, side: 1, left: -1.5, right: head, depth: 1.8 },
    { z: -4.1, side: -1, left: foot, right: 5.1, depth: 2 },
    { z: -5.25, side: 1, left: -1.3, right: head, depth: 2 },
  ].map((flight, i) => ({ ...flight, base: floor + i * rise })),
};

const view = { eye: [-12.2, 0, 7.3], aim: [-13, -1.45, -3.9], at: [-12.7, -1, -3.9], lens: 1.2 };

export function carvedLink(a, b) {
  const { site, top, rise, depth } = carvedStair;
  const sign = a === site && b === top ? 1 : b === site && a === top ? -1 : 0;
  if (sign) return { form: "cliff", carved: true, key: site + "/" + top, sign, halfSpan: 6, rise: rise * sign, depth: depth * sign, view };
}

const at = h => ([u, d]) => [u, h, d];

export function carvedWay(link, center, y, z) {
  const { run, depth, flights } = carvedStair;
  const { points, to, lay } = stairPath(at(floor)(carvedStair.approach[0]));
  const top = floor + carvedStair.rise;
  for (const [i, flight] of flights.entries()) {
    const lane = flight.z - width / 2 - 0.03;
    const [from, way] = flight.side > 0 ? [foot, 1] : [head, -1];
    if (i) {
      const [u, h, d] = points.at(-1);
      for (let s = 1; s <= 7; s++) {
        const angle = Math.PI * s / 7;
        to(u - way * bulge * Math.sin(angle), h, (d + lane) / 2 + (d - lane) / 2 * Math.cos(angle));
      }
    } else {
      for (const point of carvedStair.approach.slice(1)) to(...at(floor)(point));
      to(foot - 0.45, floor, lane);
    }
    const nose = from - way * 0.3 * tread;
    to(nose, flight.base, lane);
    for (let s = 1; s <= steps; s++) to(nose + way * s * tread, flight.base + s * rise / steps, lane, true);
    to(from + way * (steps * tread + 0.45), flight.base + rise, lane - 0.07);
  }
  to(6.4, top, -6.1);
  to(run - 5.1, top, depth - 1.6);
  for (const [u, d] of carvedStair.arrival) to(run + u, top, depth + d);
  const { ends, decks } = lay(([u, h, d]) => [center - run / 2 + u, y - carvedStair.rise / 2 - floor + h, z - depth / 2 + d]);
  return { center, y, z, ends, decks, stand };
}

const courses = ["#4f434c", "#594a51", "#463b46"];

export function buildCarvedWay({ box }, link) {
  const { run, rise: climb, depth } = carvedStair;
  const at = (u, h, d) => [link.center - run / 2 + u, link.y - climb / 2 - floor + h, link.z - depth / 2 + d];
  const top = floor + climb;
  const pier = (u0, u1, d0, d1, high, top = "#8a7266") => {
    for (let i = 0; high - 1.2 * i > -4; i++)
      box(courses[i % 3], at((u0 + u1) / 2, high - 0.6 - 1.2 * i, (d0 + d1) / 2), [u1 - u0 - 0.04, 1.18, d1 - d0 - 0.04 * (i % 2)]);
    box(top, at((u0 + u1) / 2, high - 0.025, (d0 + d1) / 2), [u1 - u0 - 0.02, 0.05, d1 - d0]);
  };
  for (const [i, [u, d]] of [[7.7, -6.2], [9.4, -5.8], [11.1, -5.4]].entries())
    pier(u - 0.87, u + 0.87, d - 1.2, d + 1.2, top - 0.004 * (i + 1));
  for (let u = run - 5.25; u < run + 5.2; u += 2.1) {
    pier(u, u + 2.1, depth - 5.4, depth + 3.36, floor + climb - 0.21);
    pier(u, u + 2.1, depth + 3.36, depth + 6.2, floor + climb - 0.03, theban.paving);
  }
}
