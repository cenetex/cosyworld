import { theban } from "../shore-materials.mjs";
import { heightField, noise, samples, scatter } from "./relief.mjs";
import { marketTerraces } from "./terraces.mjs";
import { quayHeight, smoothStep } from "./surfaces.mjs";

const { crag, meadow, paving } = theban;

export function promontory(seed) {
  const layer = samples(seed, "theban-coast");
  const reef = layer("reef"),
    rock = layer("outcrops");
  const field = heightField(
    { left: 9, right: 56, back: -10, front: 5, step: 0.5 },
    (x, z) => {
      const bend = noise(reef, x / 3.8, z / 2.4);
      const ridge = 1 - Math.hypot((x - 15.2) / 8.5, (z + 2.18) / 2.25);
      const relief = noise(rock, x / 1.26, z / 1.36);
      return (
        -0.35 +
        smoothStep((ridge + 0.25 * (bend - 0.5)) / 0.68) *
          (1.22 + 2.32 * bend + 1.04 * relief)
      );
    },
  );
  return { field, layer };
}

function bollard({ cylinder, beam }, x, z) {
  const y = quayHeight(z);
  const at = (u, h, d = 0) => [x + u, y + h, z + d];
  cylinder(theban.masonry, at(0, 0), .12, .34, .31, undefined, .87, 8);
  cylinder(theban.marble, at(0, .12), .07, .31, .24, undefined, 1, 8);
  cylinder(theban.masonry, at(0, .19), .4, .22, .177, undefined, .93, 8);
  cylinder(theban.marble, at(0, .59), .108, .26, .238, undefined, 1, 8);
  const bronze = (a, b, w) => beam(theban.bronze, a, b, w, [.24, .24, .76, .76]);
  bronze(at(0, .49, .16), at(0, .49, .28), .068);
  const ring = a => at(.116 * Math.sin(a), .372 + .116 * Math.cos(a), .259 - .017 * Math.cos(a));
  for (let i = 0; i < 12; i++) bronze(ring(i * Math.PI / 6), ring((i + 1) * Math.PI / 6), .032);
}

export function jointAt(x, z, [eyeX, eyeZ], along) {
  const near = Math.max(1, Math.abs(eyeZ - z)), rise = .62, focal = 720;
  const across = along ? near : Math.hypot(rise, x - eyeX);
  const width = Math.min(.09, Math.max(.009, 1.3 * near * across / (rise * focal)));
  return { width, strength: (.009 / width) ** .62 };
}

const profile = [[0, 0], [.08, .066], [.25, .095], [.48, .086], [.71, .056], [.9, .026], [1, 0]];

export function cypress({ quad, cylinder }, x, y, z, h) {
  const phase = x * 1.9 + z * 3.7;
  const lean = .033 + .026 * Math.cos(phase);
  const breadth = .95 + .13 * Math.sin(phase);
  const radius = Math.min(.13, h * .045);
  cylinder(theban.oak, [x, y - .6, z], 1.65, radius, radius * .62, undefined, .72, 6);
  let last;
  for (const [t, width] of profile) {
    const ring = Array.from({ length: 7 }, (_, i) => {
      const angle = i * 2 * Math.PI / 7 + phase + .37 * t;
      const r = width * h * breadth * (1 + .13 * Math.sin(3 * angle + 11 * t));
      const point = [
        x + h * lean * t * t + r * Math.cos(angle),
        y + .38 + h * t + r * .36 * Math.cos(2 * angle + z),
        z + r * Math.sin(angle),
      ];
      const sun = .69 + .46 * t + width * (1.8 * Math.cos(angle - 2.2) + .65 * Math.sin(phase + i));
      return { point, sun };
    });
    if (last) for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const face = [ring[i], ring[j], last[j], last[i]];
      quad(theban.needles, face.map(v => v.point), undefined, face.map(v => v.sun));
    }
    last = ring;
  }
}

export function coastline(kit, { seed, night }) {
  const { field, layer } = promontory(seed);
  field.draw(kit, { material: crag, uv: [0, 0, 1, 1], light: 0.92, follow: true });
  scatter(
    field,
    layer("scrub"),
    { left: 10, right: 38, back: -8, front: 0, spacing: 0.61 },
    ({ x, y, z, slope }, r) => {
      if (y < 0.16 || r < 0.29 || slope > 1.65) return;
      const w = 0.35 + 0.54 * r;
      kit.rock(
        meadow,
        [x, y + 0.08, z],
        [1.36 * w, 0.88 * w, w],
        undefined,
        0.68 + 0.5 * r,
        4 * r,
      );
    },
  );
  scatter(
    field,
    layer("headland"),
    { left: 5, right: 21, back: -4, front: 2, spacing: 1.22 },
    ({ x, y, z, slope }, r) => {
      if (y > 0.63 && slope < 0.94 && r > 0.37) {
        cypress(kit, x, y, z, 1.26 + 2.32 * r);
      } else {
        const w = 0.34 + 0.76 * r;
        kit.rock(
          crag,
          [x, y, z],
          [1.85 * w, w, 1.25 * w],
          undefined,
          0.78 + 0.26 * r,
          r * 5,
        );
      }
    },
  );
  const patina = layer("limestone");
  const grout = night ? [.17, .24, .47] : [.6, .54, .53];
  function pave(left, right, back, front, rows, eye) {
    const point = (x, z, dy = 0) => [x, quayHeight(z) + dy, z];
    const slab = (a, b, c, d, dy) => [
      point(a, c, dy),
      point(b, c, dy),
      point(b, d, dy),
      point(a, d, dy),
    ];
    for (let j = 0; j < rows; j++) {
      const z = back + ((front - back) * j) / rows;
      const end = back + ((front - back) * (j + 1)) / rows;
      const row = Math.round(z * 100);
      const width = 1.18 + 0.43 * patina(0, row);
      for (let i = 0; ; i++) {
        const x = left + (i - (j % 2) * 0.5) * width;
        if (x >= right) break;
        const a = Math.max(x, left),
          b = Math.min(x + width, right);
        const worn = 1 - .12 * smoothStep((Math.abs(z - 6.6) - 1) / 4);
        const sheen = (0.86 + 0.22 * patina(i + 1, row)) * worn;
        kit.quad(paving, slab(a, b, z, end, 0), undefined, sheen, undefined,
          Array(4).fill([[1,1,1],[1.03,.975,.92],[.95,.975,1.02]][Math.floor(patina(row, i) * 7) % 3]));
        const joint = (l, r, c, d, { strength }) => kit.quad(paving, slab(l, r, c, d, .002), undefined, sheen, undefined,
          Array(4).fill(grout.map(tone => 1 + (tone - 1) * strength)));
        const course = jointAt(b, end, eye, true), side = jointAt(b, (z + end) / 2, eye);
        joint(a, b, end - course.width, end, course);
        if (b < right) joint(Math.max(a, b - side.width), b, z, end - course.width, side);
      }
    }
  }
  pave(-16, 16, 4.2, 14.45, 14, [2, 10.5]);
  pave(-16, -4.4, -2, 4.2, 9, [2, 10.5]);
  pave(-16, -4.4, -9.6, -2, 11, [-6.5, -7.8]);
  const lay = (a, b, c, d, colour) => kit.quad(colour,
    [a, b, c, d].map(([x, z]) => [x, quayHeight(z) + .004, z]), undefined, night ? .9 : 1);
  lay([-3.6, 5.95], [9, 5.95], [9, 6.03], [-3.6, 6.03], "#6d2a3c");
  lay([-3.6, 6.55], [9, 6.55], [9, 6.63], [-3.6, 6.63], "#6d2a3c");
  for (let x = -3.55; x < 8.6; x += .46) {
    lay([x, 6.5], [x + .23, 6.08], [x + .36, 6.08], [x + .13, 6.5], "#315a72");
    lay([x + .23, 6.08], [x + .36, 6.08], [x + .59, 6.5], [x + .46, 6.5], "#315a72");
  }
  const rack = night ? "#3c302a" : "#77543a", cord = night ? "#6f6250" : "#b89a6b";
  for (const x of [6.3, 8.5]) kit.beam(rack, [x, .34, 4.75], [x, 1.62, 4.75], .1);
  kit.beam(rack, [6.2, 1.57, 4.75], [8.6, 1.57, 4.75], .08);
  for (let i = 0; i <= 10; i++) {
    const x = 6.4 + i * .2, low = .62 + .16 * Math.sin(i * 1.3);
    for (const from of [x, x + .2])
      kit.quad(cord, [[from - .012, 1.55, 4.76], [from + .012, 1.55, 4.76], [x + .112, low, 4.8], [x + .088, low, 4.8]]);
    if (i % 3 === 1) kit.rock("#b5603a", [x, low + .12, 4.82], [.09, .12, .09], undefined, 1, i);
  }
  for (const x of [-.83, 4.6, 7.93]) bollard(kit, x, 4.59);
  marketTerraces(kit, layer);
}
