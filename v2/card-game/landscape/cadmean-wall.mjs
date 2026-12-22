import { giantBeam, giantBlock, giantSteps, giantWall, moved, rubble, ruinTones, wallStair } from "./giant-ruins.mjs";
import { chalkFamily, hearth, humanDoor, humanWindow, jug, lampLight, pottedGreen, supper, waitingDog, washing } from "./ruin-homes.mjs";

const cities = { thebes: { day: "#b0837c", night: "#5f4a5c", deep: "#7a5c66" } };

function street(kit, night) {
  const { quad, box } = kit, tones = ruinTones(cities.thebes, night), face = -4.5;
  const top = x => 4.55 + Math.max(0, 3.1 - x) * 1.9;
  giantSteps(kit, tones, { x0: -3.8, x1: 2.9, base: 0, count: 3, z: -2.95, run: .52, under: 1.4, notch: { x0: -.1, x1: 1.15 }, seed: 3 });
  giantWall(kit, tones, { x0: -4.5, x1: 3.1, base: 1.5, courses: [1.25, 1, 1.35, 1.1, 1.4, 1.2, 1.3], z: face, depth: 1.8, top, holes: [{ x0: .1, x1: 1.05, y0: 1.5, y1: 3.4 }], seed: 11 });
  giantWall(kit, tones, { x0: -4.5, x1: -3.75, base: -1.4, courses: [1.5, 1.4], z: face + .1, depth: 1.9, seed: 14 });
  humanDoor(kit, { x: .55, y: 1.5, z: face - .05, w: .95, h: 1.85, night });
  wallStair(kit, tones, { from: [-4.4, 3.4], to: [-1.05, 1.5], z: face });
  humanWindow(kit, { x: 2.2, y: 3.02, z: face + .06, night });
  washing(kit, [-1.1, 3.95, face + .3], [1.75, 4.1, face + .35], .16, undefined, night);
  chalkFamily(kit, [1.32, 1.62, face + .1], .88, night);
  supper(kit, [1.95, 1, -3.72]);
  lampLight(kit, [1.4, 3.1, face + .4], night);
  lampLight(kit, [2.62, 1, -3.72], night, 0);
  waitingDog(kit, [1.7, .02, -2.55], -1);
  pottedGreen(kit, [2.62, .5, -3.16], .6);

  const floor = .35;
  const scorched = { ...tones, stone: night ? "#2a2231" : "#6e5560", gap: night ? "#0c0a14" : "#1c1420" };
  giantSteps(kit, tones, { x0: 3, x1: 7.2, base: 0, count: 1, z: -3.5, rise: floor + .1, run: 3.5, under: 1, seed: 8 });
  const dark = { ...scorched, stone: night ? "#1f1a28" : "#43333f" };
  giantWall(kit, dark, { x0: 3.4, x1: 6.7, base: floor, courses: [1.3, 1.1], z: -6.5, depth: .8, seed: 21 });
  for (const [x0, x1] of [[3.15, 4.05], [6.05, 6.95]]) {
    giantBlock(kit, tones, { x0, x1, y0: floor, y1: 1.68, z: -4.3, depth: 1.9, seed: x0 });
    giantBlock(kit, scorched, { x0, x1, y0: 1.72, y1: 2.72, z: -4.3, depth: 1.9, seed: x0 + 4 });
  }
  giantBeam(kit, scorched, [2.95, 2.82, -4.9], [5.06, 2.42, -4.9], { width: 1.1, height: .8, seed: 5 });
  giantBeam(kit, scorched, [5.14, 2.36, -4.9], [7.2, 2.8, -4.9], { width: 1.1, height: .8, seed: 6 });
  rubble(kit, dark, [[5.75, floor, -5.4, .5], [4.35, floor, -5.7, .6], [5.1, floor, -6, .7]]);
  const bolt = [[5.72, 2.75], [5.3, 2.12], [5.52, 1.86], [4.98, 1.3], [5.16, 1.08], [4.7, .42]];
  for (const [wide, dz, color, light] of [[.13, 0, night ? "#8c3a24" : "#93452f", 1.2], [.045, .015, night ? "#ffb159" : "#f59a4a", night ? 2.4 : 1.28]])
    for (let i = 1; i < bolt.length; i++) {
      const [[u, v], [p, q]] = [bolt[i - 1], bolt[i]], w = wide * (1.25 - .16 * i);
      quad(color, [[u - w, v, -6.36 + dz], [u + w, v, -6.36 + dz], [p + w * .8, q, -6.36 + dz], [p - w * .8, q, -6.36 + dz]], undefined, light);
    }
  for (const x of [4.02, 6]) kit.beam(hearth.oak, [x, floor, -3.9], [x, floor + .72, -3.9], .07);
  washing(kit, [4.02, floor + .68, -3.9], [6, floor + .68, -3.9], .06, [hearth.madder, "#e9c46a", hearth.linen, hearth.madder, "#8a5a86", hearth.linen, "#e9c46a", hearth.madder], night, .42);
  jug(kit, [4.35, floor + .1, -3.72], .46);
  jug(kit, [5.62, floor + .1, -3.74], .36, "#d9a066");
  for (const x of [4.72, 4.95, 5.2]) lampLight(kit, [x, floor + .1, -3.68], night, 0);
  pottedGreen(kit, [5.9, floor + .1, -3.66], .55, "#8a4f86");
  box(hearth.linen, [4.6, floor + .13, -3.62], [.24, .06, .2], undefined, 1, .2);
}

export const streetLamps = [[1.4, 3.1, -3.6, 1.15], [2.5, 1.3, -3.1, 1.1], [.4, 1.6, -3.1, .9], [4.95, .9, -3.2, 1.15], [5.1, 1.5, -5.6, .8]];
export const cadmeanWall = (kit, { x, y, z }, night) => street(moved(kit, [x, y, z]), night);
