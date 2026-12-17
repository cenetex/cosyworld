import { heightField, noise, samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";
import {
  grade,
  trailDistance,
  clearance,
  valleySites,
  spans,
} from "./valley.mjs";

const palette = {
  woodland: [0.28, 0.51, 0.29],
  meadow: [0.61, 0.73, 0.31],
  tarn: [0.37, 0.62, 0.46],
  ruin: [0.38, 0.53, 0.31],
  tundra: [0.68, 0.45, 0.28],
  alpine: [0.69, 0.81, 0.93],
};
const mix = (a, b, t) => a + (b - a) * t;
function climate(layer) {
  const edges = layer("biome edges");
  return (x, z) => {
    const u = x + 3 * (noise(edges, x / 5, z / 5) - 0.5),
      v = z + 4 * (noise(edges, z / 5, -x / 5) - 0.5);
    let nearest = Infinity,
      biome;
    const color = [0, 0, 0];
    let weight = 0;
    for (const site of valleySites) {
      const d = (u - site.x) ** 2 + (v - site.z) ** 2;
      if (d < nearest) {
        nearest = d;
        biome = site.biome;
      }
      const span = 14 + d;
      const w = 1 / (span * span * Math.sqrt(span));
      weight += w;
      for (let k = 0; k < 3; k++) color[k] += palette[site.biome][k] * w;
    }
    const snow = smoothStep((-z - 25) / 8);
    return {
      biome: snow > 0.5 ? "alpine" : biome,
      color: color.map((c, k) => mix(c / weight, palette.alpine[k], snow)),
    };
  };
}

function rivers(layer) {
  const bend = layer("meanders"),
    width = layer("banks");
  const crossings = spans.filter((s) => !s.north);
  const brook = (z) =>
    11 * smoothStep((z + 12) / 11) +
    smoothStep((z - 2) / 7) +
    (noise(bend, 0, z / 5) - 0.5) *
      2.1 *
      smoothStep(
        (Math.min(...crossings.map((s) => Math.abs(s.z - z))) - 1) / 3,
      );
  const branch = (x) =>
    -7 +
    (noise(bend, x / 4, 4) - 0.5) *
      2.7 *
      smoothStep((Math.abs(x + 13) - 2) / 3);
  const bank = (x, z) => {
    const rough = (noise(width, x / 1.7, z / 1.7) - 0.5) * 0.56;
    const lake = Math.hypot((x - 9) * 0.77, z + 4) - 3.45;
    const channel = brook(z);
    const tributary =
      Math.hypot(Math.max(-19 - x, 0, x - channel), z - branch(x)) - 0.97;
    return Math.min(Math.abs(x - channel) - 1.38, tributary, lake) + rough;
  };
  return { brook, branch, bank };
}

function lots(layer, bank) {
  const pick = layer("hamlets");
  const homes = [{ x: -22, z: 20.5, size: 1, cottage: true }];
  for (const [town, [cx, cz]] of [
    [-23, 17],
    [24, 4],
  ].entries()) {
    for (
      let i = 0;
      i < 30 && homes.filter((h) => h.town === town).length < 3;
      i++
    ) {
      const x = cx + 13 * (pick(3 * i, town) - 0.5),
        z = cz + 12 * (pick(3 * i + 1, town) - 0.5);
      if (
        clearance(x, z) < 5.4 ||
        bank(x, z) < 4 ||
        homes.some((h) => Math.hypot(h.x - x, h.z - z) < 5.8)
      )
        continue;
      homes.push({ x, z, size: 0.56 + 0.19 * pick(3 * i + 2, town), town });
    }
  }
  return homes;
}

export function watershed(seed) {
  const layer = samples(seed, "wilderness");
  const relief = layer("foothills"),
    turf = layer("turf"),
    ruts = layer("footpaths");
  const climateAt = climate(layer);
  const { bank, brook, branch } = rivers(layer);
  const homes = lots(layer, bank);
  function doorDistance(x, z) {
    let d = Infinity;
    for (const h of homes) {
      const v = z - h.z,
        reach = h.cottage ? 4.5 : 3.3;
      d = Math.min(d, (x - h.x) ** 2 + Math.max(-v, v - reach, 0) ** 2);
    }
    return Math.sqrt(d);
  }
  function lotDistance(x, z) {
    let d = Infinity;
    for (const h of homes)
      d = Math.min(
        d,
        Math.sqrt((x - h.x) ** 2 + (z - h.z) ** 2) - 3.3 * h.size,
      );
    return d;
  }
  function elevation(x, z) {
    const road = trailDistance(x, z),
      lot = lotDistance(x, z);
    const rough = noise(relief, x / 1.4, z / 1.4);
    const hills = noise(relief, x / 5.1, z / 4.2);
    const amplitude =
      1.35 + 3.7 * smoothStep((-z - 2) / 13) + 7 * smoothStep((-z - 27) / 8);
    const knoll = smoothStep(1 - ((x - 8.23) / 2.51) ** 2 - ((z - 6.3) / 3.2) ** 2);
    const rise = .89 * knoll * smoothStep((road - 1.65) / 1.23) +
      amplitude *
      (0.8 * hills * hills + 0.22 * rough) *
      smoothStep(Math.min(road - 2, lot) / 3.2);
    const base = 0.38 + (grade(z) - 0.38) * smoothStep((lot - 0.4) / 0.55);
    const ground =
      base +
      (rise <= 0.46
        ? rise
        : Math.min(
            rise,
            0.46 + amplitude * smoothStep((clearance(x, z) - 1.9) / 2),
          ));
    const shore = bank(x, z);
    const ravine = (base - 0.38) * smoothStep(shore / 1.6);
    const wellApproach = smoothStep(1 - ((x + .42) / 1.65) ** 2 - ((z - 7.78) / 1.18) ** 2);
    const cottage = smoothStep(Math.min(-27 - x, z - 19, 28 - z));
    return Math.min(mix(mix(ground, .46, wellApproach), .36, cottage), shore * (0.94 + 0.42 * rough) + ravine);
  }
  const field = heightField(
    { left: -68, right: 66, back: -73, front: 76, step: 0.5 },
    elevation,
  );
  function pigment(x, z, y) {
    const { color, biome } = climateAt(x, z);
    const grain = noise(turf, x / 0.72, z / 0.72);
    const verge = noise(ruts, x / 2, z / 2);
    const trail = Math.min(trailDistance(x, z), doorDistance(x, z) * 1.5);
    const snowy = biome === "alpine";
    const crag = snowy || biome === "tundra";
    const width = crag ? 1.04 : biome === "woodland" ? 1.21 : 1.44;
    const path = smoothStep((width + 0.62 * (verge - 0.5) - trail) / 0.82);
    const gravel = crag ? [0.52, 0.46, 0.47] :
      biome === "ruin" ? [0.71, 0.67, 0.57] : [0.78, 0.59, 0.4];
    const rut =
      1 - 0.17 * smoothStep(1 - 3.2 * Math.abs(trail - 0.47 - 0.25 * verge));
    const wet = smoothStep((0.32 - y) / 0.29);
    const stone = [0.61, 0.6, 0.47];
    const light =
      (snowy ? 0.9 + grain * 0.1 + verge * 0.06 : 0.74 + grain * 0.31 + verge * 0.18) *
      (1 - 0.25 * smoothStep((1 - lotDistance(x, z)) / 2));
    return color.map(
      (c, k) => mix(mix(c, gravel[k] * rut, path), stone[k], wet) * light,
    );
  }
  return {
    layer,
    field,
    pigment,
    climateAt,
    brook,
    branch,
    bank,
    homes,
    lotDistance,
    doorDistance,
  };
}
