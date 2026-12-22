import { samples } from "../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";
import { gladeWood } from "./glade-wood.mjs";

const tau = 2 * Math.PI,
  sides = [-1, 1];
const sun = "#ffeaae",
  gold = "#e8a247",
  brass = "#8f4f2f",
  ink = "#29213b";
const oak = "#714033",
  wood = "#a76342",
  linen = "#fae3ae",
  jade = "#2c7671";
const peach = "#f5bb8e",
  sandstone = "#e8a477",
  grape = "#745396",
  violet = "#553870",
  lapis = "#2c4f93";
const leaf = ["#42694b", "#6b873e", "#a1a753", "#527349", "#295148", "#203d41"];
const solarCourts = {
  "sun-gate": { stone: peach, wall: sandstone, ring: ["#c4412f", "#e2912f"], pave: [peach, "#ffd3a1", "#ffdbb5", "#efb18e"] },
  "ledger-arcade": { stone: "#8fc0a8", wall: "#a9c79c", ring: [jade, "#1f5550"], pave: ["#cfe0c4", "#e4ecd2", "#bcd4bc", "#dbe3c2"] },
  "practice-court": { stone: "#d86a4c", wall: "#c9664e", ring: ["#a8382f", linen], pave: ["#e8a684", "#e29c7c", "#f0b790", "#e6a282"], edge: "#e09a80" },
  "cloud-landing": { stone: "#dde6f6", wall: "#b9c8e8", ring: [lapis, "#8fb4e6"], pave: ["#dfe7f5", "#eef2fa", "#cbd8ee", "#d6def0"] },
  "bell-court": { stone: "#b795cc", wall: "#a983bc", ring: [violet, grape], pave: ["#d9c3e2", "#e8d5ea", "#c9b0d8", "#d3bbdc"] },
};
const chain = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));

export function archiveWorld(g, { id, seed, night, painting = "", berthed = false }) {
  const { block, stroke, tree, turn, roll, quad, stone, triangle } = atelier(g, samples(seed, id)("archive"));
  const solar = id.startsWith("solar-");
  const name = id.replace(/^(solar|hoppycat)-/, "");
  const court = solarCourts[name] ?? solarCourts["sun-gate"];
  const timber = (x, y, z, w, h, d) => block(x, y, z, w, h, d, oak, wood, "#52313b");
  function hoop(x, y, z, r, color, width, tilt = 0) {
    stroke(
      chain(64, (t) => [
        x + r * Math.cos(tau * t),
        y + r * Math.sin(tau * t) * Math.cos(tilt),
        z + r * Math.sin(tau * t) * Math.sin(tilt),
      ]),
      color,
      width,
    );
  }
  function arch(x, y, z, r, h, material) {
    const dark = solar ? "#ad6f69" : "#402638";
    for (const s of sides) {
      const p = x + s * (r + 0.16);
      block(p, y, z, 0.34, h, 0.54, material, material, dark);
      for (const a of [y, y + h - 0.1]) block(p, a, z, 0.48, 0.14, 0.71, material, sun, dark);
    }
    const arc = (i, radius, depth) => [
      x + radius * Math.cos((i * Math.PI) / 22),
      y + h + radius * Math.sin((i * Math.PI) / 22),
      z + depth,
    ];
    for (let i = 0; i < 22; i++) {
      const a = arc(i, r, 0.28),
        b = arc(i + 1, r, 0.28);
      quad(a, b, arc(i + 1, r + 0.34, 0.28), arc(i, r + 0.34, 0.28), material);
      quad(a, b, arc(i + 1, r, -0.28), arc(i, r, -0.28), dark);
      stroke([a, arc(i, r + 0.34, 0.28)], dark, 0.85);
    }
    stroke(
      chain(22, (_, i) => arc(i, r + 0.27, 0.29)),
      solar ? linen : gold,
      2.2,
    );
    if (solar) {
      for (let i = 0; i < 22; i++)
        quad(arc(i, r + 0.34, 0.33), arc(i + 1, r + 0.34, 0.33), arc(i + 1, r + 0.48, 0.33), arc(i, r + 0.48, 0.33),
          i % 4 === 1 ? gold : lapis, 6);
      for (const depth of [0.34, 0.31])
        stroke(chain(22, (_, i) => arc(i, depth > 0.32 ? r + 0.48 : r + 0.06, depth)), gold, 2.4);
      block(x, y + h + r - 0.05, z + 0.3, 0.27, 0.56, 0.14, gold, sun, brass);
      for (const s of sides) {
        const p = x + s * (r + 0.16);
        block(p, y + h - 0.3, z + 0.29, 0.42, 0.16, 0.08, lapis, gold);
        for (const d of [-0.08, 0.08])
          stroke([[p + d, y + 0.3, z + 0.29], [p + d, y + h - 0.36, z + 0.29]], dark, 1.5);
      }
    }
  }
  function bell(x, y, z, s) {
    turn(
      x,
      y,
      z,
      [
        [0, 0.63],
        [0.13, 0.6, gold],
        [0.19, 0.53],
        [0.25, 0.51, brass],
        [0.38, 0.42],
        [0.87, 0.33],
        [0.93, 0.31, gold],
        [1.03, 0.2],
        [1.1, 0.075],
        [1.42, 0.061, ink],
      ].map(([h, r, k]) => [s * h, s * r, k]),
      [brass, "#bc7533", gold, "#cb8739", "#b6793c", brass],
      24,
    );
    for (const [h, r] of [
      [0, 0.632],
      [0.25, 0.52],
      [0.83, 0.35],
    ])
      hoop(x, y + s * h, z, s * r, sun, 1.46, Math.PI / 2);
    stroke(
      [
        [x - 0.12 * s, y + 0.24 * s, z + 0.47 * s],
        [x - 0.072 * s, y + 0.71 * s, z + 0.34 * s],
        [x - 0.04 * s, y + 0.99 * s, z + 0.28 * s],
      ],
      sun,
      3.2,
    );
  }
  function desk(x, z, w, h = 0.79) {
    for (const a of sides)
      for (const b of sides) timber(x + a * (w / 2 - 0.12), 0.65, z + b * 0.32, 0.123, h, 0.12);
    timber(x, 0.65 + h, z, w, 0.095, 0.91);
    block(x, 0.745 + h, z, 0.77, 0.066, 0.54, wood, linen);
    for (let j = 0; j < 6; j++)
      stroke(
        [
          [x - 0.29, 0.812 + h, z + j * 0.064 - 0.19],
          [x + 0.22 + roll() * 0.095, 0.812 + h, z + j * 0.064 - 0.19],
        ],
        ink,
        1.14,
      );
  }
  function bed(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const a = x + (roll() - 0.5) * 1.14,
        b = z + 0.46 * (roll() - 0.5),
        t = y + 0.32 + roll() * 0.4;
      stroke(
        [
          [a - 0.1, y, b],
          [a, t, b],
        ],
        jade,
        2.1,
      );
      stone(a, t - 0.28, b, 0.26, 0.39, 0.23, leaf, 2);
      stone(a, t, b + 0.115, 0.1, 0.18, 0.084, [gold, "#ec6756", "#ff9a79"], 6);
    }
  }
  function band(x, y, z, r, color, width, tag = 0) {
    const p = (i, radius, d) => [
      x + Math.sin((i * tau) / 48) * radius,
      y + Math.cos((i * tau) / 48) * radius,
      z + d,
    ];
    for (let i = 0; i < 48; i++) {
      quad(p(i, r, 0), p(i + 1, r, 0), p(i + 1, r - width, 0), p(i, r - width, 0), color, tag);
      quad(p(i, r, 0), p(i + 1, r, 0), p(i + 1, r, -0.12), p(i, r, -0.12), brass);
    }
    hoop(x, y, z + 0.008, r - width * 0.55, sun, 1.53);
  }
  function rosette(x, y, z, r) {
    const point = (i, scale, d = 0) => [
      x + r * scale * Math.sin((i * tau) / 24),
      y + r * scale * Math.cos((i * tau) / 24),
      z + d,
    ];
    for (let i = 0; i < 24; i += 2) {
      const l = point(i, 0.43),
        t = point(i + 1, 0.97),
        b = point(i + 1, 0.16),
        q = point(i + 2, 0.43);
      triangle(l, t, b, i % 6 ? gold : peach, 6);
      triangle(b, t, q, i % 6 ? brass : gold, 6);
      stroke([l, t, q], sun, 1.7);
    }
    band(x, y, z + 0.006, r * 0.29, gold, r * 0.092, 6);
    turn(
      x,
      y - 0.092 * r,
      z,
      [
        [0, 0.1 * r],
        [0.11 * r, 0.17 * r],
        [0.21 * r, 0.06 * r],
      ],
      [gold, sun],
      12,
    );
  }
  function valance(x, y, z, w, h, k) {
    const f = (t, v) => [
      x + (t - 0.5) * w,
      y - v * h * (0.96 + 0.047 * Math.cos(t * 9.4)),
      z + (solar ? 0.15 * v * Math.sin(t * 19) : 0.08 * Math.sin(t * 13)) + 0.055 * Math.sin(v * 4),
    ];
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 6; j++) {
        const a = i / 16,
          b = (i + 1) / 16,
          t = j / 6,
          u = (j + 1) / 6;
        const fold = solar && Math.sin((a + 0.03) * 19) < -0.2 ? violet : k;
        quad(f(a, t), f(b, t), f(b, u), f(a, u), i % 8 === 5 ? ink : fold);
      }
    for (const b of [0.04, 0.94])
      stroke(
        chain(32, (t) => f(t, b)),
        gold,
        2.2,
      );
    for (const j of [0.08, 0.92])
      stroke(
        chain(18, (t) => f(j, t)),
        linen,
        1.55,
      );
    timber(x, y, z, w + 0.19, 0.061, 0.13);
  }
  function lanternPost(x, z, h) {
    timber(x, 0.65, z, 0.142, h, 0.142);
    for (const dy of [0.03, 0.22, h - 0.11]) block(x, 0.65 + dy, z, 0.21, 0.063, 0.21, brass, gold);
    block(x, 0.65 + h, z, 0.25, 0.292, 0.25, gold, sun, brass, 4);
    for (const a of sides) timber(x + 0.129 * a, 0.65 + h, z, 0.029, 0.29, 0.271);
    turn(
      x,
      0.932 + h,
      z,
      [
        [0, 0.237],
        [0.052, 0.246],
        [0.204, 0.027],
      ],
      [oak, brass, wood],
      8,
    );
  }
  function skyTower(x, z, h, w) {
    const stone = "#b36d64";
    // Towers past the terrace edge rise out of the cloud sea below.
    const root = z - w * 0.42 < -5.8 ? -9 : 0.1;
    block(x, root, z, w, h - root + 0.1, w * 0.84, court.wall, court.stone, stone);
    for (const t of [0.74, 0.92, 1]) block(x, h * t, z, w + 0.21, 0.13, w * 0.84 + 0.18, peach, linen, stone);
    for (let i = -1; i <= 1; i++) {
      block(x + i * w * 0.3, 0.79 * h, z + w * 0.42, 0.13, 0.083 * h, 0.059, "#87494d");
      block(x + i * w * 0.43, h + 0.11, z + w * 0.38, w * 0.16, 0.31, 0.19, sandstone, linen, stone);
    }
    for (let i = 0; i < 18; i++) {
      const u = x + (roll() - 0.5) * w * 0.8,
        y = h * (0.12 + roll() * 0.52);
      stroke(
        [
          [u, y, z + w * 0.42 + 0.012],
          [u + w * 0.085, y, z + w * 0.42 + 0.012],
        ],
        stone,
        1.3,
      );
    }
  }
  // The terrace floor stands in the air: a masonry slab, a corbel course and a
  // tapering rock spur that sinks into the clouds.
  function terraceUnderside() {
    // The slab top sits just under the pavers, so a paver cleared for a walk
    // or a camera line still shows stone rather than a hole.
    block(0.3, -0.5, -0.6, 16.2, 1.13, 8, sandstone, "#f2b98f", "#c98a6e");
    if (name === "sun-gate") block(0.3, -0.5, -5.2, 16.2, 1.15, 1.2, sandstone, peach, "#c98a6e");
    block(0.3, -0.95, -1.2, 15.5, 0.45, 8.6, "#d49072", "#d49072", "#b97767");
    const heights = [-0.95, -2.6, -4.6, -7.2, -10.5], spread = [1, 0.84, 0.6, 0.33, 0.06];
    const tones = ["#c98a6e", "#a8766e", "#8a6a78", "#6f6688"], n = 14;
    const lumps = heights.map(() => Array.from({ length: n }, () => 0.86 + 0.24 * roll()));
    const ring = (j, i) => {
      const a = (i * tau) / n, k = spread[j] * lumps[j][i % n];
      return [0.3 + 7.6 * k * Math.cos(a), heights[j], -1.2 + 4.1 * k * Math.sin(a)];
    };
    for (let j = 0; j + 1 < heights.length; j++)
      for (let i = 0; i < n; i++) quad(ring(j, i), ring(j, i + 1), ring(j + 1, i + 1), ring(j + 1, i), tones[j]);
  }
  function sunInlay() {
    const at = (i, r, y = 0.656) => [r * Math.sin((i * tau) / 32), y, r * Math.cos((i * tau) / 32) - 0.9];
    const ringOf = (inner, outer, y, paint) => {
      for (let i = 0; i < 32; i++)
        quad(at(i, inner, y), at(i + 1, inner, y), at(i + 1, outer, y), at(i, outer, y), paint(i), 6);
      stroke(chain(32, (_, i) => at(i, outer, y + 0.004)), brass, 2);
    };
    const [first, second] = court.ring;
    ringOf(2.05, 2.4, 0.655, (i) => (i % 4 ? first : gold));
    ringOf(0.001, 0.5, 0.661, (i) => (i % 2 ? gold : second));
    if (name === "practice-court") {
      ringOf(1.45, 1.75, 0.657, () => first);
      ringOf(0.85, 1.15, 0.658, () => first);
    } else if (name === "cloud-landing") {
      for (const r of [0.75, 1.2, 1.65]) for (let i = 0; i < 40; i++) {
        const p = (n, d) => {
          const a = (n * tau) / 40, k = r + d + 0.12 * Math.sin(a * 8);
          return [k * Math.sin(a), 0.66, k * Math.cos(a) - 0.9];
        };
        quad(p(i, 0), p(i + 1, 0), p(i + 1, 0.2), p(i, 0.2), r === 1.2 ? second : first, 6);
      }
    } else if (name === "ledger-arcade") {
      for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) {
        if ((i + j) % 2) continue;
        const p = (u, v) => [u * 0.46, 0.659, v * 0.46 - 0.9];
        quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), Math.abs(i + j) % 4 ? first : second, 6);
      }
    } else {
      ringOf(0.72, 0.95, 0.657, (i) => (i % 2 ? second : gold));
      const step = name === "bell-court" ? 4 : 2;
      for (let i = 0; i < 32; i += step) {
        const long = i % (step * 2) === 0;
        triangle(at(i, 0.95, 0.659), at(i + step / 2, long ? 2.03 : 1.55, 0.659), at(i + step, 0.95, 0.659), long ? first : second, 6);
      }
    }
  }
  function urn(x, z, tall) {
    turn(x, 0.65, z, [[0, 0.26], [0.1, 0.2], [0.34, 0.37], [0.68, 0.4]], [lapis, "#3b6da8"], 7);
    hoop(x, 1.33, z, 0.4, gold, 2.6, Math.PI / 2);
    if (tall) turn(x, 1.3, z, [[0, 0.16], [0.3, 0.33], [1.7, 0.01]], [leaf[0], leaf[4], leaf[3]], 7);
    else turn(x, 1.3, z, [[0, 0.3], [0.25, 0.36], [0.45, 0.01]], [leaf[1], "#e8705a", gold], 7);
  }
  if (solar) {
    sunInlay();
    for (const d of sides) {
      urn(d * 4.5, -3.3, true);
      urn(d * 3.75, -3.45, false);
      for (let i = 0; i < 4; i++) {
        const x = d * (5.83 + i * 1.54 + (name === "cloud-landing" ? 4 : 0)), z = -4.94 - i * 1.28 + 1.06;
        quad([x - 1.25, 1.2, z], [x + 1.25, 1.2, z], [x + 1.25, 1.42, z], [x - 1.25, 1.42, z], lapis);
      }
    }
    for (const d of sides) {
      const high = name === "sun-gate" || name === "ledger-arcade" || name === "bell-court";
      const shift = name === "cloud-landing" ? 4 : 0;
      for (let i = 0; i < 4; i++) {
        const x = d * (5.83 + i * 1.54 + shift),
          z = -4.94 - i * 1.28;
        skyTower(x, z, (high ? 3.86 : 1.64) + roll() * 2.23, 2.47);
      }
      if (high) {
        const x = d * 4.21;
        block(x, 4.68, -3.04, 2.99, 0.63, 1.11, sandstone, linen, "#b46655");
        valance(x, 4.72, -2.32, 0.82, 2.41, grape);
        rosette(x, 3.81, -2.19, 0.35);
      }
    }
    terraceUnderside();
    const flat = (points, k) => quad(...points, k);
    const dome = (x, y, z, r, rise, k) => {
      for (let i = 0; i < 10; i++) {
        const at = (n) => [x - r * Math.cos((n * Math.PI) / 10), y + rise * Math.sin((n * Math.PI) / 10), z];
        triangle([x, y, z], at(i), at(i + 1), k);
        stroke([at(i), at(i + 1)], sun, 3);
      }
    };
    if (name === "sun-gate") {
      for (let i = 0; i < 16; i++) {
        const at = (n, r) => [r * Math.sin((n * tau) / 16), 5.75 + r * Math.cos((n * tau) / 16), -4.42];
        triangle(at(i - 0.4, 0.8), at(i, i % 2 ? 1.25 : 1.6), at(i + 0.4, 0.8), i % 2 ? "#e2912f" : gold, 6);
      }
      rosette(0, 5.75, -4.4, 0.95);
      block(0, 4.56, -4.46, 3.67, 0.53, 0.35, sandstone, linen);
      rosette(0, 4.96, -4.16, 0.497);
      for (const d of sides) skyTower(1.77 * d, -5.04, 5.31, 0.82);
      desk(-3.27, -2.34, 1.77);
    }
    if (name === "ledger-arcade") {
      flat([[-3.6, 4.55, -3.05], [3.6, 4.55, -3.05], [3.6, 5.6, -3.05], [-3.6, 5.6, -3.05]], oak);
      for (let i = 0; i < 26; i++) {
        const x = -3.5 + i * 0.27, h = 0.62 + 0.2 * Math.sin(i * 2.7);
        flat([[x, 4.68, -3.04], [x + 0.2, 4.68, -3.04], [x + 0.2, 4.68 + h, -3.04], [x, 4.68 + h, -3.04]], [linen, jade, "#c9604c", gold][i % 4]);
      }
      dome(0.6, 5.6, -3.03, 3.2, 0.95, jade);
      arch(1.63, 0.65, -5.63, 1.29, 2.59, court.stone);
      for (let i = 0; i < 6; i++) {
        const x = -2.93 + 0.121 * i;
        block(x, 1.545, -1.93, 0.109, 0.34 + roll() * 0.25, 0.29, i % 2 ? jade : oak, linen);
      }
      desk(-1.77, -0.79, 0.74, 0.42);
    }
    if (name === "bell-court") {
      block(0, 4.6, -3.22, 8.14, 0.69, 0.82, sandstone, peach);
      for (const y of [4.57, 4.87]) block(0, y, -3.22, 8.28, 0.093, 0.97, peach, linen);
      block(0, 0.65, -3.24, 0.73, 4.22, 0.84, sandstone, peach);
      rosette(0, 3.84, -2.79, 0.36);
      block(0, 5.29, -3.22, 2.1, 1.15, 0.7, court.wall, court.stone);
      rosette(0, 5.88, -2.84, 0.46);
      triangle([-1.3, 6.44, -2.84], [1.3, 6.44, -2.84], [0, 7.9, -2.84], violet);
      stroke([[-1.3, 6.44, -2.82], [0, 7.9, -2.82], [1.3, 6.44, -2.82]], gold, 6);
      for (const d of sides) block(d * 0.33, 0.72, -2.79, 0.066, 3.94, 0.088, peach);
    }
    if (name === "cloud-landing") {
      for (const x of [0.25, 0.95, 2.35, 3.05]) block(x, 0.65, -4.3, 0.2, 3.1, 0.2, court.stone, linen, court.wall);
      block(1.65, 3.75, -4.3, 3.3, 0.34, 0.5, court.stone, linen, court.wall);
      dome(1.65, 4.09, -4.04, 1.55, 1.5, lapis);
      stroke([[1.65, 5.59, -4.03], [1.65, 6.4, -4.03]], gold, 4);
      triangle([1.65, 6.4, -4.02], [2.5, 6.2, -4.02], [1.65, 5.98, -4.02], "#c9604c");
      for (let i = 0; i < 12; i++) {
        const x = 1.11 + 0.28 * i;
        block(x, 0.48 - i * 0.084, -5 - i * 0.28, 1.82, 0.2, 0.43, sandstone, peach);
      }
      for (let j = 0; j < 2; j++) {
        const x = -4.83 + j * 1.83;
        skyTower(x, -3.04, 4.26 - 1.19 * j, 1.36);
      }
      for (let j = 0; j < 7; j++) {
        const z = -3.53 + j * 0.53;
        block(3.32, 0.65, z, 0.23, 0.67, 0.21, sandstone);
        block(3.32, 1.31, z, 0.35, 0.124, 0.54, peach, linen);
      }
    }
    if (name === "practice-court") {
      for (const s of sides) {
        const x = s * 1.63;
        for (let j = 0; j < 48; j++) {
          const mark = (i, r) => [x + r * Math.sin((i * tau) / 48), 0.664, -1 + r * Math.cos((i * tau) / 48)];
          quad(mark(j, 1.21), mark(j + 1, 1.21), mark(j + 1, 1.33), mark(j, 1.33), j % 3 ? brass : linen, 6);
          if (j % 6 === 0) triangle(mark(j - 0.83, 1.16), mark(j + 0.83, 1.16), mark(j, 0.91), grape);
        }
      }
      valance(-3.91, 4.36, -2.34, 0.74, 2.16, violet);
      rosette(-3.91, 3.48, -2.21, 0.31);
    }

    for (let j = 0; j < 10; j++)
      for (let i = -6; i <= 6; i++)
        block(
          (i + 0.5 * (j % 2)) * 1.2,
          0.45,
          3 - j * 0.8,
          1.196,
          0.2,
          0.795,
          sandstone,
          j === 5 || Math.abs(i) === 4 ? court.edge ?? "#c9735c" : court.pave[Math.floor(roll() * 4)],
          "#a96562",
        );
    for (let i = 0; i < 128; i++) {
      const a = (i * Math.PI) / 64;
      const ray = (r) => [Math.cos(a) * r, 0.655, Math.sin(a) * r - 1.26];
      stroke([ray(1.67), ray(1.71), ray(i % 8 ? 1.82 : 2.04)], i % 8 ? brass : linen, 1.61);
    }
    for (let i = -14; i <= 14; i++) {
      if ((Math.abs(i) < 3 && name === "sun-gate") || (name === "cloud-landing" && i >= 1 && i <= 4)) continue;
      block(i * 0.53, 0.65, -3.85, 0.16, 0.62, 0.21, sandstone);
      block(i * 0.53, 1.27, -3.85, 0.53, 0.124, 0.34, peach, linen);
    }
    if (name === "bell-court") {
      for (const s of sides) {
        const x = 1.89 * s;
        arch(x, 0.65, -3.12, 1.46, 2.58, court.stone);
        timber(x, 3.65, -3.12, 2.9, 0.12, 0.125);
        if (s < 0) bell(x, 2.28, -3.12, 1);
        else if (painting.includes("returned")) {
          block(x, 3.16, -3.08, 0.125, 0.49, 0.125, sun, linen, gold, 4);
          for (const r of [0.28, 0.35]) hoop(x, 3.19, -3.03, r, gold, 3.41);
        } else
          stroke(
            [
              [x, 3.73, -3.04],
              [x + 0.06, 3.4, -3.07],
              [x, 3.13, -3.01],
            ],
            violet,
            5.3,
          );
      }
      desk(-2.13, -1.87, 1.87, 0.38);
      block(-2.13, 0.85, -1.43, 0.76, 0.32, 0.09, grape);
    }
    if (name === "sun-gate" || name === "ledger-arcade") {
      const gate = name === "sun-gate";
      for (let j = -1; j <= 1; j++) arch(j * 3.26, 0.65, gate ? -5 : -3.14, 1.31, gate ? 3.04 : 2.47, court.stone);
      if (gate) {
        for (let i = 0; i < 3; i++) block(0, 0.65 + i * 0.17, -3 - i * 0.46, 3.41, 0.17, 1.18, sandstone, linen);
        block(0, 5, -5.04, 3.86, 1.84, 1.02, sandstone, peach);
        for (const s of sides) block(s * 0.87, 5.21, -4.48, 0.237, 0.66, 0.17, brass);
        turn(
          -1.92,
          0.65,
          -1.24,
          [
            [0, 0.6],
            [0.18, 0.57],
            [0.29, 0.42],
            [0.7, 0.37],
            [0.75, 0.58],
            [0.82, 0.6],
            [0.84, 0],
          ],
          [brass, gold, wood],
        );
        triangle([-2.18, 1.49, -1.21], [-1.72, 1.49, -1.21], [-2.09, 1.86, -1.23], ink);
        hoop(-1.92, 1.5, -1.24, 0.47, sun, 2.1, Math.PI / 2);
      } else {
        desk(-1.79, -1.69, 2.24);
        for (let i = 0; i < 5; i++)
          block(-2.48, 1.54 + i * 0.089, -1.67, 0.63, 0.082, 0.46, i % 2 ? grape : oak, linen);
        for (const x of [-3.38, -0.63]) timber(x, 0.65, -1.45, 0.074, 2.71, 0.08);
        for (let j = 0; j < 10; j++) {
          const x = -3.6 + j * 0.31;
          quad(
            [x, 3.94, -3.4],
            [x + 0.31, 3.94, -3.4],
            [x + 0.31, 3.3, -1.11],
            [x, 3.3, -1.11],
            j % 2 ? grape : violet,
          );
          triangle([x, 3.3, -1.11], [x + 0.31, 3.3, -1.11], [x + 0.155, 3.14, -1.13], grape);
        }
      }
    }
    if (name === "practice-court") {
      for (let j = 0; j < 6; j++) block(-5, 0.65, -2 - j * 0.53, 3.78, 0.32 * j + 0.18, 1, sandstone, peach);
      arch(-4.04, 2.42, -5.44, 1.15, 1.88, peach);
    }
    if (name === "cloud-landing" || name === "practice-court") {
      const x = name === "cloud-landing" ? -1.87 : 3.14;
      timber(x, 0.65, -2.55, 0.078, 3.52, 0.087);
      for (let j = 0; j < 24; j++) {
        const flag = (i, s) => [
          x + i * 0.064,
          4 + 0.102 * Math.sin(i * 0.36) - i * 0.009 - s * (1 - i / 24) * 0.37,
          -2.5 + 0.089 * Math.cos(i * 0.36),
        ];
        quad(flag(j, 0), flag(j, 1), flag(j + 1, 1), flag(j + 1, 0), j % 8 ? grape : violet);
      }
      if (x < 0) arch(-4.84, 0.65, -1.19, 1.41, 2.53, peach);
    }
    const x = name === "ledger-arcade" ? 2.62 : -2.95;
    turn(
      x,
      0.65,
      -1.45,
      [
        [0, 0.3],
        [0.5, 0.42],
        [0.64, 0.34],
        [0.72, 0.41],
      ],
      [sandstone, peach, brass],
    );
    bed(x, 1.31, -1.45, 22);
    return;
  }

  function mosaic(x, y, z, r, tank = false) {
    const tiles = tank
      ? ["#3c85a1", "#306891", "#387b9a", "#378297"]
      : ["#f2d179", "#8ee9e2", "#52ada8", "#e97882", "#bb89cd", "#ffffdf"];
    const globe = (u, v) => [
      x + Math.sin(u * tau) * Math.cos(v) * r,
      y + Math.sin(v) * r * (tank ? 0.87 : 1),
      z + Math.cos(u * tau) * Math.cos(v) * r,
    ];
    for (let i = 0; i < 24; i++)
      for (let j = -6; j < 6; j++) {
        const p = (a, b) => globe((i + a) / 24, ((j + b) * tau) / 24);
        quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), tiles[Math.floor(roll() * tiles.length)], 6);
      }
    for (let i = -3; i <= 3; i++)
      stroke(
        chain(36, (t) => globe(t, i * 0.32)),
        i % 3 ? "#8bd4df" : gold,
        1.65,
      );
    stroke(
      chain(18, (t) => globe(-0.089, 0.16 + 0.9 * t)),
      sun,
      4.62,
    );
  }

  const clearing = name === "clearing",
    tea = name === "halfway-tea-garden";
  if (clearing || tea) {
    const glade = gladeWood({ triangle, quad, stroke }, samples(seed, id)("glade"));
    const skip = (count) => { for (let k = 0; k < count; k++) roll(); };
    block(0, 0.41, -3, 28, 0.24, 16, leaf[3], "#6b5c3a", leaf[3], 17);
    glade.ground(tea
      ? (x, z) => 1 - Math.hypot((x - 1.5) * .55, (z + 1.9) * .8)
      : (x, z) => 1.5 - Math.min(Math.hypot(x * .55, z * .5), Math.abs(x - .3 - .4 * Math.sin(z)) + Math.max(0, -z) * .6));
    for (const s of sides) {
      for (let i = 0; i < 2; i++) tree(s * (4.44 - i * 1.74), 0.65, -0.71 - i * 3.23, 1.41 + i * 0.31);
      for (let j = 0; j < 13; j++) {
        const x = s * (3.46 + roll() * 7),
          z = -roll() * 8;
        skip(29);
        glade.bole(x, z);
      }
    }
    for (let j = 0; j < 22; j++) {
      const x = j * 0.84 - 9;
      skip(29);
      if (j % 2 === 0) bed(x * 0.37, 0.61, -4.42, 9);
    }
    glade.behind();
    for (let i = 0; i < 180; i++) {
      const x = (roll() - 0.5) * 10,
        z = 3 - roll() * 10,
        l = 0.018 + roll() * 0.05;
      triangle([x - l, 0.666, z], [x, 0.666, z + l * .7], [x + l, 0.666, z - l * .4],
        ["#9a7a3a", "#a8943f", "#667a36", "#8d5a34", "#788a3c"][i % 5], 17);
    }
    for (const d of sides) {
      for (let j = 0; j < 4; j++) {
        const x = d * (2.82 + 0.23 * j),
          z = -1.16 - 0.77 * j;
        stroke(
          chain(14, (t) => [x + 0.26 * Math.sin(t * Math.PI), 0.71 + 0.53 * t, z]),
          jade,
          2,
        );
        for (let k = 0; k < 7; k++) {
          const a = (k * tau) / 7;
          triangle(
            [x, 1.23, z],
            [x + 0.19 * Math.sin(a), 1.23 + 0.18 * Math.cos(a), z + 0.09],
            [x + 0.088 * Math.sin(a + 0.68), 1.23 + 0.088 * Math.cos(a + 0.68), z + 0.045],
            k % 2 ? gold : linen,
          );
        }
      }
    }
    if (clearing) {
      const x = -1.22;
      glade.thicket(x, 0.55, -2.45);
      timber(x, 1.04, -2.68, 1.09, 2, 0.91);
      for (let j = 0; j < 5; j++) block(x, 1.18 + j * 0.091, -2.62, 1.4 - j * 0.078, 0.084, 1.09, oak, brass);
      hoop(x, 2, -2.14, 0.29, gold, 3.42);
      block(x, 1.9, -2.08, 0.39, 0.25, 0.06, brass, gold);
      for (let j = 0; j < 4; j++)
        stroke(
          [
            [x - 0.15, 1.94 + j * 0.05, -2.04],
            [x + 0.15, 1.94 + j * 0.05, -2.04],
          ],
          ink,
          1.1,
        );
      for (const s of sides) {
        block(x + s * 0.48, 1.23, -2.19, 0.12, 1.55, 0.1, brass, gold);
        stroke(
          [
            [x + s * 0.5, 2.16, -2.16],
            [x + s * 0.87, 2.23, -2.16],
            [x + s * 0.87, 2.94, -2.16],
          ],
          gold,
          4,
        );
      }
      const dial = (t, r, z) => [x + Math.sin(t * tau) * r, 3.28 + Math.cos(t * tau) * r, z];
      for (let i = 0; i < 72; i++) {
        const a = i / 72,
          b = (i + 1) / 72;
        triangle(dial(a, 0.72, -2.09), dial(b, 0.72, -2.09), [x, 3.28, -2.09], linen);
        quad(dial(a, 0.76, -2.1), dial(b, 0.76, -2.1), dial(b, 0.76, -2.92), dial(a, 0.76, -2.92), brass);
        if (i % 6 === 0) stroke([dial(a, 0.49, -2.084), dial(a, 0.63, -2.084)], ink, 3.4);
      }
      hoop(x, 3.28, -2.089, 0.719, gold, 6.2);
      hoop(x, 3.28, -2.072, 0.628, brass, 2.22);
      hoop(x, 3.28, -2.071, 0.409, brass, 1.22);
      stroke([dial(-0.18, 0.42, -2.08), dial(0, 0, -2.08), dial(0.05, 0.55, -2.08)], ink, 5.6);
      bell(x, 3.93, -2.49, 0.36);
      for (let j = 0; j < 5; j++)
        stroke(
          chain(24, (t) => [x + 0.79 + 0.08 * Math.sin(j + t * 8), 2.93 + t * 1.5, -2.18]),
          linen,
          1.32,
        );
    } else {
      for (const d of sides) {
        stroke(
          chain(32, (t) => [d * t * 3.69, 4.88 - 1.43 * Math.sin(t * Math.PI), -3.16 + 0.17 * t]),
          oak,
          2.7,
        );
        for (let j = 0; j < 5; j++) {
          const t = (j + 0.67) / 5,
            x = d * t * 3.69,
            y = 4.84 - 1.43 * Math.sin(t * Math.PI);
          block(x, y - 0.15, -3.16 + 0.17 * t, 0.13, 0.22, 0.13, linen, gold, brass, 4);
          timber(x, y + 0.07, -3.16 + 0.17 * t, 0.21, 0.04, 0.21);
        }
      }
      for (let j = 0; j < 4; j++) {
        const x = 1.54 + 0.21 * j;
        turn(
          x,
          1.523,
          -2.28,
          [
            [0, 0.073],
            [0.14, 0.092, linen],
            [0.15, 0.064, gold],
          ],
          [],
          9,
        );
      }
      desk(1.67, -2.34, 2.42, 0.77);
      timber(2.36, 0.65, -3.1, 0.85, 1.56, 0.19);
      turn(
        1.14,
        1.52,
        -2.37,
        [
          [0, 0.19],
          [0.24, 0.31],
          [0.45, 0.21],
          [0.48, 0.05],
          [0.56, 0.012],
        ],
        [brass, gold, wood],
      );
      hoop(1.14, 2, -2.36, 0.21, ink, 3.2);
      for (const s of sides) mosaic(s * 2.28, 3.32, -2.94, 0.33);
    }
    return;
  }

  const jetty = name === "signal-jetty",
    pools = name === "concordance-tidelands";
  const theatre = name === "settled-light-theatre",
    tower = name === "red-thread-belfry";
  const tank = name === "goldfish-tank",
    loft = name === "meraki-atelier";
  const cathedral = name === "open-record-cathedral",
    prism = name === "prism-foundry";
  const sea = jetty || pools;
  const garden = prism || name === "context-greenhouse";
  const flare = night ? "#ffb852" : "#fff09e";
  function lantern(x, y, z, r) {
    timber(x, y + r, z, 0.028, 4, 0.028);
    block(x, y - r, z, r * 1.48, r * 2, r * 1.48, flare, sun, gold, 4);
    for (const s of sides) timber(x, y + s * r, z, r * 1.86, 0.06, r * 1.86);
  }
  if (sea) {
    for (const side of sides) {
      for (let j = 0; j < 6; j++) {
        const z = -3.53 - j * 1.63,
          x = side * (jetty ? 0.68 : 1.31 + 0.34 * j);
        timber(x, 0.1, z, 0.134, 1, 0.134);
        block(x, 1.03, z, 0.146, 0.22, 0.146, gold, linen, brass, 4);
        if (j < 5)
          stroke(
            chain(12, (t) => [
              x + side * (jetty ? 0 : 0.34) * t,
              0.94 - 0.217 * Math.sin(t * Math.PI),
              z - 1.63 * t,
            ]),
            gold,
            2.45,
          );
      }
      lanternPost(2.72 * side, -1.59, 1.43);
      for (let i = 0; i < 4; i++)
        stroke(
          chain(18, (t) => [side * (1.83 + i * 1.28 + 1.28 * t), 1.36 - 0.32 * Math.sin(t * Math.PI), -2.32]),
          brass,
          3,
        );
    }
    if (jetty) {
      band(0, 2.12, -10.99, 1.54, gold, 0.141, 6);
      for (let i = 0; i < 16; i++) {
        const node = (v, r) => [r * Math.sin((v * tau) / 16), 2.12 + r * Math.cos((v * tau) / 16), -10.95];
        triangle(node(i - 0.25, 1.52), node(i + 0.25, 1.52), node(i, 1.86), i % 4 ? brass : gold);
      }
      turn(
        -3.67,
        0.65,
        -3.19,
        [
          [0, 0.91],
          [0.2, 0.94],
          [0.32, 0.73],
          [2.73, 0.52],
          [2.92, 0.72],
          [3, 0.69],
          [3.07, 0.47],
        ],
        [jade, brass, oak],
        12,
      );
      block(-3.67, 3.72, -3.19, 0.64, 0.61, 0.64, gold, linen, gold, 4);
      turn(
        -3.67,
        4.33,
        -3.19,
        [
          [0, 0.84],
          [0.52, 0.071],
          [0.81, 0.031],
        ],
        [jade, brass],
        12,
      );
      for (let j = 0; j < (berthed ? 4 : 6); j++) {
        const z = -4.7 - j * 0.63;
        timber(-3.48, 0.39, z, 1.17, 0.21, 0.62);
      }
      for (const d of sides) {
        const x = -3.67 + d * 0.47;
        timber(x, 3.56, -3.19, 0.074, 0.85, 0.074);
        stroke(
          [
            [x, 3.33, -3.07],
            [x + d * 0.82, 2.91, -3.07],
            [x + d * 1.78, 3.54, -3.07],
          ],
          ink,
          2.8,
        );
      }
    } else {
      const ring = (t, r) => [Math.cos(t * tau) * r, 3.54 + Math.sin(t * tau) * r, -6.81];
      band(0, 3.54, -6.87, 1.45, jade, 0.086);
      for (let i = 0; i < 14; i++) {
        const a = ring(i / 14, 1.64),
          b = ring(i / 14, 1.07);
        stroke([a, b], gold, 3);
        const x = 3.46 * Math.cos((i * tau) / 14),
          z = -5.9 + 2.48 * Math.sin((i * tau) / 14);
        if (i % 2 === 0) {
          stroke(
            chain(20, (t) => [x * t, 2.46 - 1.93 * t + 0.31 * Math.sin(t * Math.PI), -7 + (z + 7) * t]),
            sun,
            1.65,
          );
          mosaic(x, 0.33, z, 0.243);
        }
      }
      for (let i = 0; i < 11; i++) timber(0.48 * Math.sin(i * 0.61), 0.22, -2.66 - i * 0.564, 1.25, 0.167, 0.47);
    }

    block(0, 0, -12, 42, 0.23, 28, ink, night ? "#113865" : "#1b8596");
    for (let i = 0; i < 520; i++) {
      const x = roll() * 30 - 15,
        z = -2 - roll() * 20;
      stroke(
        [
          [x, 0.24, z],
          [x + 0.32, 0.24, z + 0.031],
          [x + 0.49, 0.24, z],
        ],
        i % 5 ? "#80cddd" : gold,
        1.74,
      );
    }
    for (let j = 0; j < 7; j++) {
      const x = (j % 2 ? 1 : -1) * (1.71 + roll() * 5),
        z = -4 - roll() * 6 - (jetty && berthed && x < 0 ? 8 : 0);
      if (pools) {
        turn(
          x,
          0.26,
          z,
          [
            [0, 1.31],
            [0.11, 1.42],
            [0.13, 0, j % 2 ? jade : brass],
          ],
          [ink, gold],
        );
        for (let i = 0; i < 5; i++) hoop(x, 0.41, z, 0.2 + i * 0.23, i % 2 ? gold : sun, 1.39, Math.PI / 2);
      } else {
        triangle([x, 0.39, z], [x + 0.61, 0.39, z], [x, 0.87, z], linen);
        timber(x + 0.27, 0.27, z, 0.9, 0.14, 0.28);
      }
    }
    if (jetty) {
      for (let j = 0; j < 24; j++) timber(0, 0.46, -2.65 - j * 0.38, 1.49, 0.17, 0.37);
      hoop(0, 2.12, -11.05, 1.5, gold, 11);
      if (painting.includes("ship-at-berth") && !berthed) {
        for (let j = 0; j < 20; j++) {
          const hull = (i, h) => [
            3.03 + (i / 10 - 1) * (1.76 + 0.53 * h),
            0.29 + h * (0.94 + 0.104 * Math.cos(i * 0.313)),
            -5.15 + (0.47 + 0.36 * h) * Math.sin(i * 0.157),
          ];
          const a = hull(j, 0),
            b = hull(j + 1, 0),
            c = hull(j + 1, 1),
            d = hull(j, 1);
          quad(a, b, c, d, j % 2 ? oak : wood);
          stroke([a, d], ink, 1.3);
        }
        block(3.03, 1.21, -5.15, 4.48, 0.11, 1.63, gold);
        timber(3.03, 1.32, -5.15, 0.15, 4.11, 0.15);
        timber(3.03, 4.75, -5.15, 4.25, 0.14, 0.13);
        for (let j = 0; j < 12; j++) {
          const sail = (u, v) => [
            1.05 + u * 0.33,
            4.75 - v * 2.51 + 0.21 * v * Math.cos(u * 0.52),
            -5.03 + Math.sin(v * Math.PI) * 0.67,
          ];
          for (let i = 0; i < 9; i++)
            quad(
              sail(j, i / 9),
              sail(j + 1, i / 9),
              sail(j + 1, (i + 1) / 9),
              sail(j, (i + 1) / 9),
              j % 3 ? linen : "#b22d40",
            );
          hoop(1.17 + j * 0.336, 0.79, -5.09 + 0.68 * Math.sin(((j + 0.5) * Math.PI) / 12), 0.091, gold, 2.81);
        }
        for (const s of sides)
          stroke(
            [
              [3.03, 5.24, -5.15],
              [3.03 + s * 2.14, 1.27, -4.38],
            ],
            ink,
            2.8,
          );
      }
      block(-2.49, 0.65, -2.93, 0.58, 0.64, 0.59, jade);
      block(-2.49, 1.28, -2.93, 0.61, 0.58, 0.047, linen);
      stroke(
        [
          [-2.71, 1.4, -2.9],
          [-2.38, 1.47, -2.9],
          [-2.61, 1.68, -2.9],
          [-2.29, 1.81, -2.9],
        ],
        brass,
        2.21,
      );
    } else {
      mosaic(0, 3.54, -7, 0.94);
      for (const s of sides) mosaic(3.35 * s, 0.34, -6.94, 0.32);
    }
  } else {
    for (const s of sides) {
      for (let j = 0; j < 4; j++) {
        const x = s * (3.13 + j * 0.54),
          z = -0.97 - j * 2.1;
        timber(x, 0.65, z, 0.34, 6, 0.49);
        timber(x, 1.66, z - 1, 0.16, 0.18, 2.28);
        lantern(x, 2.85 + 0.4 * (j % 2), z + 0.35, 0.143);
      }
      if (garden) tree(s * 3.73, 0.57, -2.9, 1.28);
    }
    if (!tower) block(0, 0.12, -9, 24, 12, 0.29, garden ? "#489298" : theatre ? "#29223d" : "#5a3b41");
    for (const z of [-2, -5, -7.4]) arch(0, 0.65, z, 3.44, 2.16, oak);
  }
  for (let i = 0; i < 35; i++) {
    const z = 3 - 0.367 * i;
    if (sea && z < -2.52) break;
    block(0, 0.39, z, 20, 0.26, 0.367, oak, i % 4 ? "#995737" : "#a96842", ink);
    stroke(
      [
        [-6, 0.661, z - 0.18],
        [0, 0.661, z - 0.18],
        [6, 0.661, z - 0.18],
      ],
      brass,
      1.4,
    );
  }
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = s * (1.81 + 1.28 * i);
      if (sea) {
        timber(x, 0.63, -2.33, 0.16, 0.82, 0.16);
        block(x, 1.45, -2.33, 0.183, 0.25, 0.182, flare, sun, gold, 4);
      }
      if (!sea)
        stroke(
          chain(30, (t) => [x * t, 4.37 + i * 0.35 - 1.04 * Math.sin(t * 2.6), -4 + t]),
          i % 2 ? "#be4142" : gold,
          1.85,
        );
    }
    if (garden) {
      for (let j = 0; j < 3; j++) {
        const x = s * (2.24 + 0.13 * j),
          z = -1.19 - j * 1.46;
        timber(x, 0.65, z, 1.57, 0.41, 1.31);
        bed(x, 1.04, z, 18);
        block(x, 1.36, z + 0.58, 0.39, 0.22, 0.072, linen);
        stroke(
          [
            [x - 0.12, 1.43, z + 0.62],
            [x + 0.09, 1.51, z + 0.62],
          ],
          jade,
          1.45,
        );
      }
    }
    if (loft || cathedral) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const x = s * (1.57 + j * 0.68),
            y = 1.12 + 0.85 * i,
            z = -5.71 - j * 0.07;
          timber(x, y, z, 0.76, 0.91, 0.56);
          block(x, y + 0.072, z + 0.32, 0.6, 0.7, 0.13, cathedral ? linen : [jade, brass, violet][(i + j) % 3]);
          hoop(x, y + 0.39, z + 0.39, 0.115, gold, 2.9);
          if (cathedral)
            for (let k = 0; k < 3; k++)
              stroke(
                [
                  [x - 0.21, y + 0.15 + k * 0.06, z + 0.399],
                  [x + 0.14, y + 0.15 + k * 0.06, z + 0.399],
                ],
                ink,
                1.4,
              );
        }
      desk(s * 2.29, -1.93, 2.18);
    }
    if (theatre) {
      for (let i = 0; i < 11; i++) {
        const x = s * (1.63 + i * 0.237);
        block(x, 0.65, -3.39 + 0.11 * Math.cos(i * 3.14), 0.243, 5, 0.25, i % 2 ? "#9a3538" : "#612443");
        stroke(
          [
            [x, 0.65, -3.13],
            [x, 3.19, -3.13],
            [x, 5.4, -3.13],
          ],
          brass,
          1.5,
        );
      }
      for (let j = 0; j < 5; j++) timber(s * (2.06 + j * 0.49), 0.65, -1.14, 0.45, 0.76, 0.31);
    }
  }
  if (!sea) {
    const tone = garden ? jade : loft ? brass : theatre ? "#362349" : "#831d37";
    block(0, 0.648, -1.36, 2.61, 0.008, 9.17, tone, tone, tone, 17);
    for (const a of sides) {
      for (const w of [1.21, 1.27])
        stroke(
          [
            [a * w, 0.665, 3.19],
            [a * w, 0.665, -5.88],
          ],
          gold,
          2.36,
        );
      for (let j = 0; j < 22; j++)
        stroke(
          [
            [1.17 * a, 0.67, j * 0.41 - 5.8],
            [1.04 * a, 0.67, j * 0.41 - 5.62],
            [1.17 * a, 0.67, j * 0.41 - 5.44],
          ],
          gold,
          1.5,
        );
      for (let j = 0; j < 4; j++) {
        const x = a * (3.77 + j * 1.1);
        timber(x, 0.65, -4, 0.67, 7.51, 0.51);
        for (let k = 0; k < 5; k++) timber(x, 1.02 + k * 0.81, -3.94, 1.19, 0.1, 0.53);
      }
    }
  }
  if (!sea) {
    const banner = tower ? "#a42544" : garden ? jade : theatre ? "#882a44" : loft ? brass : violet;
    for (const d of sides) {
      for (let j = 0; j < 2; j++) {
        const x = d * (2.96 + j * 0.31),
          z = -1.71 - j * 2.54;
        valance(x, 4.56, z, 0.74, 2.27, banner);
        rosette(x, 3.81, z + 0.14, 0.314);
        for (const y of [0.69, 1.14, 2.08, 4.32]) block(x, y, z - 0.34, 0.69, 0.115, 0.58, oak, gold);
      }
      if (loft || cathedral)
        for (let j = 0; j < 4; j++) {
          const x = d * (3.77 + j * 1.1);
          for (let k = 0; k < 5; k++) {
            for (let l = 0; l < 4; l++) {
              const px = x - 0.33 + 0.21 * l,
                h = 0.24 + 0.38 * roll();
              block(
                px,
                1.12 + k * 0.81,
                -3.82,
                0.194,
                h,
                0.279,
                [jade, violet, oak, brass, grape][(k + l + j) % 5],
                linen,
                ink,
              );
              stroke(
                [
                  [px - 0.066, 1.11 + h + k * 0.81, -3.665],
                  [px + 0.066, 1.11 + h + k * 0.81, -3.665],
                ],
                gold,
                1.64,
              );
            }
          }
        }
      if (!garden && !theatre) lanternPost(d * 2.83, -0.76, 1.14);
    }
    if (tower) {
      for (const s of sides) {
        for (let i = 0; i < 5; i++) {
          const z = -5.56 + i * 0.73;
          stroke(
            chain(24, (t) => [
              s * (0.32 + 3.24 * t),
              3.21 - 1.41 * Math.sin(t * Math.PI) + 0.28 * i,
              z + 0.64 * t,
            ]),
            "#ec4e56",
            2.44,
          );
        }
      }
      band(0, 3.26, -5.86, 2.03, "#a0173a", 0.165);
    }
    if (theatre) {
      for (const d of sides) {
        for (let j = 0; j < 3; j++) {
          const x = d * (1.95 + j * 0.75),
            z = -0.42 - 0.18 * j;
          block(x, 0.7, z, 0.68, 0.65, 0.63, oak, brass);
          block(x, 1.15, z - 0.23, 0.7, 0.82, 0.23, "#8a2941", gold);
          for (const shade of sides) block(x + shade * 0.31, 1.17, z, 0.096, 0.24, 0.73, oak, brass);
        }
        for (let j = 0; j < 7; j++) {
          const edge = (t, v) => [
            d * t * 3.26,
            5.08 - 0.92 * Math.sin(t * Math.PI) - v * 0.145,
            -2.99 + v * 0.013,
          ];
          for (let i = 0; i < 20; i++) {
            const t = i / 20,
              b = (i + 1) / 20;
            quad(
              edge(t, j),
              edge(b, j),
              edge(b, j + 1),
              edge(t, j + 1),
              j === 6 ? gold : j % 2 ? "#892432" : "#692139",
              6,
            );
          }
          stroke(
            chain(20, (t) => edge(t, j + 1)),
            brass,
            1.77,
          );
        }
      }
      for (let i = 0; i < 9; i++)
        block(i * 0.334 - 1.34, 0.67, -2.73, 0.145, 0.116, 0.088, gold, linen, gold, 4);
      for (let i = 0; i < 210; i++) {
        const px = roll() * 6 - 3,
          py = roll() * 4.3 + 0.83;
        stroke(
          [
            [px, py, -7.95],
            [px + 0.04, py + 0.027, -7.95],
          ],
          sun,
          2.23,
        );
      }
    }
    if (cathedral) {
      arch(0, 0.65, -4.97, 1.34, 3.72, peach);
      for (let j = 0; j < 4; j++) timber(0, 0.65, -3.35 - 0.41 * j, 2.41, 0.129 + j * 0.163, 0.415);
      for (const d of sides) {
        for (let j = 0; j < 3; j++) {
          const x = d * (1.77 + j * 0.46);
          const corners = [
            [x - 0.18, 4.68, -3.89],
            [x + 0.19, 4.57, -3.85],
            [x + 0.23, 4.2, -3.68],
            [x - 0.19, 4.28, -3.78],
          ];
          quad(...corners, linen);
          stroke([...corners, corners[0]], brass, 1.57);
        }
      }
      band(0, 3.71, -6.19, 1.27, brass, 0.119);
      for (let j = 0; j < 17; j++) {
        const x = (j - 8) * 0.106,
          z = -4.41;
        block(x, 1.41, z, 0.09, 0.78 + 0.07 * Math.cos(0.8 * j), 0.19, j % 2 ? grape : violet);
      }
    }
    if (loft) {
      for (const s of sides) {
        timber(s * 1.14, 0.65, -5.35, 0.143, 4.41, 0.33);
        for (let i = 0; i < 3; i++) {
          const x = s * (1.67 + 0.47 * i);
          turn(
            x,
            1.534,
            -1.89,
            [
              [0, 0.127],
              [0.22, 0.147],
              [0.26, 0.115, brass],
            ],
            [violet, jade, brass],
            9,
          );
          for (let j = 0; j < 4; j++)
            stroke(
              [
                [x, 1.78, -1.89],
                [x + 0.18 * roll() - 0.1, 2.25 + 0.21 * roll(), -1.89],
              ],
              ink,
              2.3,
            );
        }
      }
      for (let i = 0; i < 4; i++) {
        const x = -0.74 + i * 0.51;
        hoop(x, 2.31 + 0.43 * (i % 3), -5.14, 0.266, [brass, violet, oak, jade][i], 3.16);
      }
      stroke(
        chain(40, (t) => [1.86 * t - 0.93, 3.49 + 0.44 * Math.sin(t * 11), -5.12]),
        jade,
        3.24,
      );
      timber(0, 4.44, -5.21, 2.64, 0.12, 0.36);
    }
    if (tank) {
      turn(
        0,
        0.65,
        -5.25,
        [
          [0, 2.14],
          [0.23, 2.2],
          [0.34, 1.84, brass],
          [0.58, 1.63],
          [0.65, 1.68, gold],
        ],
        [ink, oak, brass],
        24,
      );
      for (let j = 0; j < 14; j++) {
        const x = (j - 6.5) * 0.25;
        const y = 1.22 + roll() * 0.47;
        stroke(
          chain(18, (t) => [x + 0.09 * Math.cos(t * 7), 1.04 + y * t, -3.42 + t * 0.34]),
          jade,
          4.12,
        );
        hoop(x, y + 0.86, -2.75, 0.034 + roll() * 0.068, linen, 1.34);
      }
      for (const h of [1.47, 4.39]) hoop(0, h, -5.19, 1.87, gold, 3.6, Math.PI / 2);
    }
    if (garden) {
      for (const d of sides) {
        for (let i = 0; i < 3; i++) {
          const x = d * (1.52 + i * 0.43),
            y = 2.62 + 0.39 * i,
            z = -2.5 + 0.4 * i;
          if (prism) {
            const top = [x, y + 0.47, z],
              bottom = [x, y - 0.46, z];
            const facets = chain(6, (t) => [x + 0.2 * Math.sin(t * tau), y, z + 0.2 * Math.cos(t * tau)]);
            for (let j = 0; j < 6; j++) {
              triangle(top, facets[j], facets[j + 1], j % 2 ? jade : grape, 6);
              triangle(bottom, facets[j], facets[j + 1], j % 2 ? gold : linen, 6);
            }
          } else {
            turn(
              x,
              y,
              z,
              [
                [0, 0.157],
                [0.25, 0.34],
                [0.33, 0.29, brass],
              ],
              [oak, brass],
              10,
            );
            for (let j = 0; j < 6; j++) {
              const a = x + roll() * 0.56 - 0.28;
              triangle([x, y + 0.31, z], [a, y + 0.47, z + 0.17], [a + 0.122, y + 0.73, z + 0.07], leaf[j], 2);
            }
          }
          stroke(
            [
              [x, y + 0.24, z],
              [x, 5.2, z],
            ],
            gold,
            2.11,
          );
        }
      }
    }
  }
  if (tower || theatre) {
    const x = theatre ? 1.2 : 0;
    timber(x, 4.45, -5.56, 7.36, 0.23, 0.29);
    if (tower) {
      for (let j = 0; j < 6; j++) hoop(0, 3.26, -5.86, 1.69 + 0.056 * j, j % 2 ? "#cb4441" : gold, 2.41);
      for (let j = 0; j < 5; j++)
        mosaic(1.78 * Math.sin((tau * j) / 5), 3.26 + 1.78 * Math.cos((tau * j) / 5), -5.48, 0.24);
      for (let j = 0; j < 5; j++) block(0, 0.65, -3.1 - 0.45 * j, 3.3, 0.19 + j * 0.18, 0.49, oak, wood);
    } else {
      mosaic(0, 3.58, -4.76, 0.66);
      desk(-1.08, -3.18, 0.92, 0.43);
      block(-1.08, 1.18, -3.53, 0.91, 0.89, 0.16, "#78203d", brass);
    }
    bell(x, tower ? 2.45 : 3.43, -5.56, tower ? 1.51 : 0.78);
  }
  if (garden && !prism) {
    for (const s of sides) tree(s * 1.45, 0.65, -6.16, 1.21);
    for (let j = 0; j < 5; j++) lantern((j - 2) * 0.86, 2.31 + 0.34 * Math.abs(j - 2), -4.78, 0.115);
  }
  if (prism) {
    desk(0, -4.14, 2.86);
    for (let j = 0; j < 7; j++) {
      const x = (j - 3) * 0.37;
      turn(
        x,
        1.54,
        -4,
        [
          [0, 0.19],
          [0.63 + roll() * 0.95, 0.13],
          [1.75, 0.014],
        ],
        ["#80c5ef", "#6d5bac", "#eedbd6"],
        6,
      );
      stroke(
        [
          [x, 2.22, -3.86],
          [1, 3.4, -3.64],
          [4, 4.3 + j * 0.13, -3.58],
        ],
        j % 2 ? gold : "#b2e8fe",
        2.68,
      );
    }
  }
  if (tank) {
    mosaic(0, 2.99, -5.25, 2.47, true);
    for (let i = 0; i < 15; i++) {
      const x = roll() * 2.81 - 1.4,
        y = roll() * 2.37 + 1.7;
      const z = -5.21 + Math.sqrt(Math.max(0.2, 2.47 ** 2 - x * x - ((y - 2.99) / 0.87) ** 2));
      stone(x, y, z, 0.32, 0.22, 0.21, [gold, brass, sun], 4);
      triangle(
        [x + 0.12, y + 0.1, z + 0.11],
        [x + 0.39, y + 0.23, z + 0.11],
        [x + 0.39, y - 0.04, z + 0.11],
        gold,
        4,
      );
    }
  }
  if (loft) {
    block(0, 1.61, -5.33, 2.5, 2.85, 0.18, linen);
    for (let j = 0; j < 14; j++)
      stroke(
        chain(10, (t) => [t * 1.84 - 0.92, 1.93 + j * 0.166 + roll() * 0.047, -5.21]),
        brass,
        1.52,
      );
  }
  if (cathedral || garden) {
    hoop(0, 3.7, -6.21, 1.14, gold, 5);
    for (let j = 0; j < 14; j++) {
      const a = (j * tau) / 14;
      const edge = (k) => [Math.sin((k * tau) / 14) * 1.11, 3.7 + Math.cos((k * tau) / 14) * 1.11, -6.25];
      triangle([0, 3.7, -6.25], edge(j), edge(j + 1), [jade, grape, gold][j % 3], 4);
      stroke(
        [
          [0, 3.7, -6.21],
          [Math.sin(a) * 1.14, 3.7 + Math.cos(a) * 1.14, -6.21],
        ],
        sun,
        2,
      );
    }
  }
}
