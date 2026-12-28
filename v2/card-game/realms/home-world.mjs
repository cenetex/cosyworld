import { samples } from "../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";
import { lookingGlass, atticFrame } from "./looking-glass.mjs";

const ink = "#291c2b",
  edge = "#48242e",
  brass = "#d58b43",
  gold = "#ffe8a6";
const board = ["#995237", "#985336", "#713c2f", "#87462e", "#a86139"];
const bronze = ["#865034", "#ca7839", "#e29543", "#eeae60", "#ae5829", "#623739"];
const steel = ["#314257", "#455676", "#788492", "#263245"];
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

export function homeWorld(g, { id, seed, painting = "", night, doors, exitSide, waterGlass, portal, exterior }) {
  const { block, stroke, quad, triangle, turn, roll, stone, tree } = atelier(g, samples(seed, id)("home"));
  const attic = id === "attic",
    cottage = id === "forest-cottage",
    glass = id === "glasshouse";
  const station = id === "station",
    rear = id === "behind-station",
    belfry = id === "belfry";
  const lit = painting.includes("attic-lit");
  const indoor = cottage || attic;
  const plank = (x, y, z, w, h, d) => block(x, y, z, w, h, d, board[Math.floor(5 * roll())], brass, edge, 1);
  const bright = (x, y, z, w, h, d, c) => block(x, y, z, w, h, d, c, c, c, 4);
  const rearWall = station ? -4.26 : -3.14;
  function post(x, z) {
    plank(x, 0.55, z, 0.27, 5, 0.34);
    for (const y of [0.66, 1.11, 3.79, 4.14]) block(x, y, z, 0.39, 0.087, 0.46, edge, brass, ink);
    for (const s of [-1, 1])
      quad([x, 3.36, z], [x, 3.64, z], [x + s * 0.84, 4.45, z], [x + s * 1.17, 4.45, z], edge);
    for (let i = 0; i < 7; i++) {
      const a = x + roll() * 0.22 - 0.11,
        y = 0.67 + roll() * 2.1;
      stroke(
        [
          [a, y, z + 0.172],
          [a + 0.024, y + 0.64, z + 0.172],
          [a, y + 1.77, z + 0.172],
        ],
        i % 2 ? brass : edge,
        1.45,
      );
    }
  }
  function lantern(x, y, z) {
    g.light(x, y + 0.25, z + 0.23, 0.76);
    stroke(
      [
        [x, y + 0.53, z],
        [x, 4.65, z],
      ],
      ink,
      2.8,
    );
    bright(x, y, z, 0.32, 0.5, 0.32, "#ec913e");
    const pane = (a, b) => [x + a, y + b, z + 0.164];
    const glass = [pane(0, 0), pane(0.15, 0.25), pane(0, 0.5), pane(-0.15, 0.25)];
    quad(...glass, "#ffea96", 4);
    stroke([...glass, glass[0]], edge, 2.7);
    stroke([pane(-0.11, 0.25), pane(0, 0.44), pane(0.11, 0.25)], gold, 2);
    for (const d of [-0.16, 0.16]) block(x + d, y, z, 0.033, 0.5, 0.34, "#563339");
    for (const d of [-0.07, 0.49]) block(x, y + d, z, 0.47, 0.079, 0.42, edge, brass);
    turn(
      x,
      y + 0.565,
      z,
      [
        [0, 0.26],
        [0.14, 0.03],
      ],
      bronze,
      8,
    );
  }
  function kettle(x, y, z) {
    const copper = ["#8fa3ad", "#7b909c", "#b7c7cb", "#667b89"];
    turn(x, y, z, [[0, 0.12], [0.04, 0.17], [0.12, 0.18], [0.19, 0.14], [0.23, 0.07]], copper, 12);
    turn(x, y + 0.23, z, [[0, 0.075], [0.025, 0.06], [0.03, 0.02], [0.07, 0.035], [0.09, 0]], [ink, "#4a2c30"], 8);
    rib([x - 0.13, y + 0.08, z + 0.1], [x - 0.27, y + 0.18, z + 0.1], 0.04, "#7b909c");
    rib([x - 0.26, y + 0.17, z + 0.1], [x - 0.31, y + 0.25, z + 0.1], 0.026, "#b7c7cb");
    stroke(arc(14, (t) => [x + 0.14 * Math.cos(t * Math.PI), y + 0.18 + 0.19 * Math.sin(t * Math.PI), z]), ink, 3);
  }
  function rib(a, b, radius, color, tag = 0) {
    const [x, y, z] = a,
      [u, v, w] = b;
    const scale = radius / Math.hypot(u - x, v - y);
    const dx = (v - y) * scale,
      dy = (x - u) * scale;
    quad([x - dx, y - dy, z], [x + dx, y + dy, z], [u + dx, v + dy, w], [u - dx, v - dy, w], color, tag);
  }
  function fan(x, y, z, w, h) {
    const at = (t, r = 1, d = 0) => [
      x + w * r * Math.cos(Math.PI * t),
      y + h * r * Math.sin(Math.PI * t),
      z + d,
    ];
    for (let i = 0; i < 36; i++) {
      const a = i / 36,
        b = (i + 1) / 36;
      quad(at(a), at(b), at(b, 1.13), at(a, 1.13), edge);
      quad(at(a), at(b), at(b, 1, -0.24), at(a, 1, -0.24), brass);
      if (i % 4 === 0) rib(at(a, 0.07), at(a), 0.026, edge);
    }
    for (const r of [0.39, 1.07])
      stroke(
        arc(36, (t) => at(t, r, 0.01)),
        gold,
        2.1,
      );
    plank(x, y - 0.072, z, 2.16 * w, 0.114, 0.26);
  }
  function platformClock() {
    const x = 0.71,
      y = 3.57,
      z = -3.21;
    const tick = (a, r, d = 0) => [x + Math.sin(a) * r, y + Math.cos(a) * r, z + d];
    fan(1.41, 4.16, -3.42, 1.91, 1.24);
    block(x, 4, z - 0.09, 0.079, 0.42, 0.083, ink);
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30,
        b = ((i + 1) * Math.PI) / 30;
      quad(tick(a, 0.48), tick(b, 0.48), tick(b, 0.48, -0.26), tick(a, 0.48, -0.26), bronze[i % 6]);
      quad(tick(a, 0.48), tick(b, 0.48), tick(b, 0.412), tick(a, 0.412), edge);
      triangle([x, y, z - 0.012], tick(a, 0.415, -0.012), tick(b, 0.415, -0.012), gold, 6);
      if (i % 5 === 0) rib(tick(a, 0.326), tick(a, 0.397), 0.014, ink, 6);
      else stroke([tick(a, 0.372), tick(a, 0.398)], edge, 1.28);
    }
    rib(tick(0, 0, 0.02), tick(-1.14, 0.213, 0.02), 0.021, ink, 6);
    rib(tick(0, 0, 0.022), tick(0.34, 0.31, 0.022), 0.013, ink, 6);
    stroke(
      arc(48, (t) => tick(2 * Math.PI * t, 0.456, 0.01)),
      brass,
      2.4,
    );
  }
  function window(x, y, z, w, h) {
    const dusk = night || attic;
    const center = x * 1.36;
    if (exterior) block(x, y, z - .46, w, h, .13, "#243963");
    else block(center, 0.1, -7.68, 8, 7, 0.19, dusk ? "#243963" : "#7cc6dc");
    for (let j = 0; !exterior && j < 3; j++) {
      const depth = -6.84 + j * 0.85;
      for (let i = 0; i < 15; i++) {
        const px = center + (i - 7) * 0.48;
        const top = 2.89 + roll() * (cottage ? .44 : .91) - 0.48 * j;
        const tint = (dusk ? ["#635377", "#3e4761", "#183753"] : cottage ? ["#b4a882", "#69928b", "#3f5b55"] : ["#e2c9a0", "#76a69e", "#456051"])[j];
        triangle([px - 1.17, 0.34, depth], [px, top, depth], [px + 1.17, 0.34, depth], tint, 6);
        if (j === 2) bright(px, 1.76 + roll() * 0.44, depth + 0.02, 0.062, 0.117, 0.013, gold);
      }
    }
    for (const d of [-1, 1]) {
      plank(x + d * w * 0.5, y, z - 0.19, 0.132, h, 0.99);
      plank(x, y + (h * (d + 1)) / 2 - 0.036, z - 0.22, w, 0.155, 0.94);
      for (let j = 0; j < 3; j++) {
        const px = x + d * (w * 0.5 - 0.067 * j);
        const fold = (t, s) => [
          px + s + d * 0.183 * Math.sin(t * Math.PI),
          y - 0.08 + t * (h + 0.24),
          z + 0.34 + 0.08 * Math.cos(j * 2 + t * 4),
        ];
        for (let i = 0; i < 10; i++) {
          const a = i / 10,
            b = (i + 1) / 10;
          quad(
            fold(a, -0.057),
            fold(a, 0.057),
            fold(b, 0.057),
            fold(b, -0.057),
            cottage ? ["#ad5938", "#883b36", "#bf6841"][j] : steel[j],
          );
        }
        stroke(
          arc(20, (t) => fold(t, 0.05)),
          j === 2 ? gold : ink,
          1.71,
        );
      }
    }
    for (let j = 0; j <= 4; j += cottage ? 2 : 1) plank(x + w * (j / 4 - 0.5), y, z + 0.12, 0.082, h, 0.18);
    for (let j = 0; j < 4; j++) plank(x, y + (h * j) / 3, z + 0.13, w + 0.29, 0.092, 0.18);
    plank(x, y - 0.082, z + 0.32, w + 0.33, 0.137, 0.61);
    for (let i = 0; i < 64; i++) {
      const a = x + w * (roll() - 0.5),
        b = y + h * roll();
      stroke(
        [
          [a, b, z + 0.065],
          [a - 0.063, b - 0.14 * roll(), z + 0.065],
        ],
        "#ade4e5",
        1.4,
      );
    }
  }
  for (let i = 0; i < 24; i++) {
    const z = 3.81 - i * 0.38;
    block(0, 0.47, z, 20, 0.18, 0.371, edge, belfry || rear ? steel[i % 3] : board[i % 5], ink);
    for (let j = 0; j < 19; j++) {
      const x = roll() * 10 - 5,
        a = z + roll() * 0.31 - 0.16;
      if (cottage && Math.abs(z) < 1.5 && Math.abs(x) < 3) continue;
      stroke(
        [
          [x, 0.654, a],
          [x + 0.27, 0.657, a - 0.018],
          [x + roll() * 1.5, 0.655, a],
        ],
        i % 4 ? edge : brass,
        1.05,
      );
    }
  }
  if (indoor) block(0, .47, 0, 9.4, .17, 7.6, edge);
  if (indoor || station || rear) {
    const x = station ? -5.33 : 0;
    const jamb = attic ? [0.73, 2.37] : [-2.71, -0.57];
    for (let i = 0; i < 24; i++) {
      const y = 0.61 + i * 0.247;
      const split = indoor && y > (attic ? 1.56 : 1.82) && y < (attic ? 3.56 : 3.81);
      const spans = split
        ? [
            [-11, jamb[0]],
            [jamb[1], 11],
          ]
        : [[x - (station ? 4.5 : 11), x + (station ? 4.5 : 11)]];
      if (attic && portal && y < 4.27) {
        spans[0][1] = -2.41;
        if (split) spans.splice(1, 0, [.61, jamb[0]]);
        else spans.push([.61, 11]);
      }
      for (const [l, r] of spans)
        block(
          (l + r) * 0.5,
          y,
          rearWall,
          r - l,
          0.243,
          0.28,
          cottage ? ["#496773", "#456173", "#385368"][i % 3] : board[i % 5],
          edge,
          ink,
          1,
        );
    }
    if (indoor) {
      for (const side of [-1, 1]) {
        quad([0, 6.2, -3.26], [side * 4.9, 3.82, -3.26], [side * 4.9, 3.82, 2], [0, 6.2, 2], edge);
        if (cottage || side === exitSide) {
          block(side * 4.76, 0.65, -2.31, 0.28, 3.25, 2.52, edge, edge, board[2]);
          block(side * 4.76, 3.58, 0, 0.38, 0.36, 3.1, edge, board[1]);
        } else block(side * 4.76, 0.65, -0.42, 0.28, 3.25, 6.3, edge, edge, board[2]);
      }
    }
    for (let i = -3; i <= 3; i++)
      if (!(attic && portal && i === 0) && (!station || i < 0) && !(cottage && i === -1)) post(i * 2.55, rearWall + 0.29);
    for (let j = 0; j < 4; j++) {
      const z = rearWall + j * 1.43;
      if (station && j > 1) break;
      plank(0, 4.35, z, 20, 0.32, 0.36);
      for (const s of [-1, 1]) {
        const p = s * 3.52;
        if ((!cottage && s !== exitSide) || z < -0.5) post(p, z);
        quad([0, 5.8, z], [p, 3.8, z], [p, 4.09, z], [0, 6.16, z], edge);
      }
    }
  }
  if (station) {
    platformClock();
    for (const d of [-1, 1]) {
      const x = 1.38 + d * 1.28;
      for (let i = 0; i < 12; i++) {
        const z = -5.8 - i * 1.45;
        block(x, 0.36, z, 0.076, 0.42, 0.076, steel[1]);
        if (i % 3 === 0) {
          block(x + d * 0.39, 0.36, z, 0.11, 3.84, 0.11, ink);
          block(x + d * 0.39, 3.72, z, 0.93, 0.088, 0.1, steel[0]);
          stroke(
            arc(16, (t) => [x + d * 0.53, 3.83 - 0.45 * Math.sin(Math.PI * t), z - 4.35 * t]),
            ink,
            2.05,
          );
          bright(x + d * 0.39, 3.48, z, 0.16, 0.24, 0.16, gold);
        }
      }
    }
    for (let i = 0; i < 11; i++) {
      const x = -3.28 - 0.28 * i,
        y = 0.65 + 0.297 * i;
      plank(x, y, -2.98, 0.35, 0.17, 1.41);
      block(x, y + 0.13, -2.32, 0.052, 1.07, 0.052, edge);
    }
    rib([-3.28, 1.84, -2.32], [-6.1, 4.83, -2.32], 0.062, edge);
    for (let j = 0; j < 4; j++) plank(-2.86, 1.16 + j * 0.134, -2.17, 3.15, 0.115, 0.081);
    for (const x of [-4, -1.72]) plank(x, 0.8, -2.21, 0.14, 0.91, 0.13);
    for (let j = 0; j < 12; j++) {
      const x = -3.38 + j * 0.246;
      stroke(
        [
          [x, 1.08, -2.13],
          [x, 1.096, -1.57],
        ],
        gold,
        1.1,
      );
    }
    for (let i = 0; i < 28; i++) block(1.41 + (i - 14) * 0.364, 0.652, -4.14, 0.281, 0.015, 0.077, brass);
    plank(-2.86, 0.91, -1.86, 3.17, 0.17, 0.77);
    for (const x of [-4, -1.72]) plank(x, 0.65, -1.86, 0.17, 0.37, 0.47);
    block(-2.45, 1.48, -3.74, 2.69, 2.25, 0.21, ink);
    block(-2.45, 1.59, -3.61, 2.48, 2.01, 0.08, "#e5a561");
    for (let j = 0; j <= 12; j++) {
      const y = 1.65 + j * 0.15;
      stroke(
        [
          [-3.67, y, -3.55],
          [-1.21, y, -3.55],
        ],
        edge,
        1.24,
      );
      for (let k = 0; k < 9; k++) {
        const x = -3.51 + k * 0.246;
        stroke(
          [
            [x, y + 0.054, -3.55],
            [x + 0.041 + roll() * 0.103, y + 0.066, -3.55],
          ],
          edge,
          3.26,
        );
      }
    }
    for (let j = 0; j < 27; j++) {
      const z = -4.45 - j * 0.71;
      block(1.38, 0.3, z, 3.1, 0.2, 0.38, edge, "#643e3c");
      if (j % 4 === 0) tree(j % 8 ? -3.55 : 5.97, 0, z, 1.38);
    }
    for (const x of [0.53, 2.23]) block(x, 0.45, -14, 0.127, 0.14, 20, ink, "#aca0b5");
    block(0, 0, -14, 35, 0.36, 24, "#28273b");
    for (const x of [-0.48, 3.44]) post(x, -3.55);
    plank(0, 4.14, -3.46, 20, 0.22, 0.47);
    lantern(-1.11, 2.94, -2.02);
    lantern(2.86, 2.92, -2.64);
  }
  if (rear) {
    const x = 0.52;
    for (let j = 0; j < 4; j++)
      for (let i = -12; i < 12; i++)
        block(i * 0.66 + (j % 2) * 0.33, 0.65 + j * 0.31, -2.91, 0.64, 0.295, 0.27, steel[(i + 12 + j) % 4]);
    for (const d of [-1, 1]) {
      const a = x + d * 3.09;
      block(a, 2.19, -2.82, 1.4, 1.29, 0.12, ink);
      for (let j = -2; j <= 2; j++)
        for (let i = 0; i < 4; i++)
          bright(a + j * 0.244, 2.29 + i * 0.26, -2.73, 0.211, 0.229, 0.083, i === 3 ? "#ffcb67" : "#cd773c");
      plank(a, 2.08, -2.61, 1.66, 0.143, 0.53);
      fan(a, 3.48, -2.71, 0.75, 0.52);
      for (let j = 0; j < 6; j++) {
        const px = a + roll() * 1.38 - 0.69;
        stone(
          px,
          0.66,
          -2.23 + roll() * 0.74,
          0.32,
          0.27 + roll() * 0.42,
          0.27,
          ["#244737", "#5e772e", "#44704a"],
          2,
        );
      }
    }
    function entrance(center, side, open) {
      const parlour = side < 0;
      const paint = parlour ? board : ["#315654", "#466664", "#2c504c"];
      const point = (u, y, trim = 0) => [
        center + side * (0.77 - u * (open ? 0.436 : 1.54) - (open ? trim : 0)),
        y, -2.29 + (open ? 1.477 * u : trim),
      ];
      for (const sign of [-1, 1]) plank(center + sign * 0.86, 0.64, -2.54, 0.18, 2.11, 0.46);
      block(center, 2.66, -2.55, 1.86, 0.13, 0.47, edge, brass);
      if (parlour) {
        fan(center, 2.79, -2.43, 0.81, 0.55);
        const pane = t => [center + 0.8 * Math.cos(t), 2.79 + 0.55 * Math.sin(t), -2.54];
        for (let i = 0; i < 24; i++)
          triangle([center, 2.79, -2.54], pane(Math.PI * i / 24), pane(Math.PI * (i + 1) / 24), brass, 4);
      } else {
        for (let i = -1; i <= 1; i++) bright(center + i * 0.5, 2.79, -2.53, 0.45, 0.41, 0.09, "#ffc165");
        block(center, 3.21, -2.56, 1.85, 0.14, 0.43, edge, brass);
      }
      if (open) {
        g.light(center, 1.52, -2.17, 1.06);
        bright(center, 0.65, -2.73, 1.54, 2.01, 0.04, parlour ? "#ab6435" : "#647876");
        if (parlour) {
          for (const y of [1.06, 1.56, 2.06]) {
            plank(center, y, -2.61, 1.54, 0.08, 0.18);
            for (let i = 0; i < 6; i++)
              block(center - 0.59 + i * 0.22, y + 0.08, -2.64, 0.18, 0.32, 0.11, bronze[i], gold);
          }
        } else {
          block(center, 0.65, -2.62, 1.53, 0.72, 0.17, "#297679", gold);
          block(center + 0.42, 0.65, -2.54, 0.57, 1.77, 0.22, "#dbb575", gold);
          block(center + 0.24, 1.53, -2.4, 0.05, 0.31, 0.06, steel[0]);
        }
        quad([center - 0.74, 0.661, -2.65], [center + 0.74, 0.661, -2.65],
          [center + 0.94, 0.661, 0.4], [center - 0.94, 0.661, 0.4], "#edaa52", 6);
      }
      for (let i = 0; i < 6; i++) {
        const l = i / 6, r = (i + 1) / 6;
        quad(point(l, 0.65), point(r, 0.65), point(r, 2.66), point(l, 2.66), paint[i % paint.length], 1);
        stroke([point(l, 0.68, 0.004), point(l, 2.64, 0.004)], edge, 1.7);
      }
      for (const y of [0.85, 1.45, 2.48])
        quad(point(0, y, 0.01), point(1, y, 0.01), point(1, y+0.1, 0.01), point(0, y+0.1, 0.01), paint[2]);
      if (parlour) {
        for (const u of [0.42, 0.58]) bright(...point(u, 2.13, 0.03), 0.063, 0.087, 0.06, gold);
        stroke(arc(20, t => point(0.35 + t*0.3, 2.04 - 0.12*Math.sin(Math.PI*t), 0.03)), gold, 4);
      }
      block(...point(0.89, 1.51, 0.06), 0.117, 0.117, 0.112, brass, gold);
    }
    entrance(x - 1, -1, doors?.parlour);
    entrance(x + 1, 1, doors?.kitchen ?? painting.includes("staff-open"));
    lantern(x, 2.65, -2.21);
  }
  if (attic) {
    if (!portal) g.model(lookingGlass(!waterGlass), atticFrame.origin, atticFrame.scale);
    window(1.55, 1.62, -2.69, 1.65, 1.94);
    for (const [i, k] of ["#7c3a46", "#d09a55", "#3f6468", "#dcbc80", "#7c3a46", "#3f6468"].entries()) {
      const r = 1 - i * .16, at = (t) => [.15 + 1.9 * r * Math.cos(t * 2 * Math.PI), .658 + i * .002, -.2 + 1.2 * r * Math.sin(t * 2 * Math.PI)];
      for (let j = 0; j < 28; j++) triangle([.15, .658 + i * .002, -.2], at(j / 28), at((j + 1) / 28), k, 17);
      stroke(arc(36, at), edge, 1.8);
    }
    turn(1.62, .65, -1.75, [[0, .5], [.12, .5, "#c98a4b"], [.14, .3, "#713c2f"], [.16, .36, "#3f6468"], [.86, .36, "#4d8288"], [.88, .3, "#3f6468"], [.9, .5, "#713c2f"], [1.02, .5, "#e0a862"], [1.03, 0, "#c98a4b"]], [], 16);
    for (let j = 0; j < 8; j++)
      stroke(arc(12, (t) => [1.62 + .365 * Math.sin((t - .5) * 3), .86 + j * .084 + .03 * t, -1.75 + .365 * Math.cos((t - .5) * 3)]), "#9cc4bd", 1.4);
    stroke([[1.92, 1.3, -1.52], [2.18, .9, -1.2], [1.94, .67, -.9], [1.4, .67, -.95]], "#4d8288", 2.6);
    for (const [i, k] of ["#7c3a46", "#3f6468", "#a86139"].entries()) {
      const x = .72 + .05 * Math.sin(3 * i), y = .65 + i * .2;
      block(x, y, -2.45, .84 - i * .11, .2, .6, k, gold, k);
      block(x, y + .04, -2.13, .76 - i * .11, .11, .03, "#eee3bc");
    }
    turn(.72, 1.25, -2.45, [[0, .17], [.34, .2, "#8f9bb0"], [.4, .15, "#c3ccd8"], [.41, 0, "#c3ccd8"]], [], 12);
    turn(.72, 1.66, -2.45, [[0, .02], [.07, .06, "#ffbe64"], [.2, 0, "#fff4bf"]], [], 8);
    g.light(.72, 1.9, -2.3, .7);
    for (const [i, x] of [.55, 1.05, 2.1].entries()) {
      const y = 3.7 + .14 * (i % 2);
      stroke([[x, 4.36, -1.62], [x, y, -1.62]], ink, 2);
      for (let j = -3; j <= 3; j++) {
        const tip = [x + j * .085, y - .5 + .04 * Math.abs(j), -1.62 + .03 * (j % 2)];
        triangle([x - .03, y, -1.62], [x + .03, y, -1.62], tip, ["#6f7d45", "#8a6f8e", "#a8833f"][i]);
        stroke([[x, y, -1.6], tip], edge, 1.1);
      }
    }
    for (const d of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const a = d * (2.18 + 0.23 * j);
        const t = 2.37 + 0.32 * Math.sin(j);
        plank(a, 0.65, -2.42, 0.174, t - 0.65, 0.22);
        rib([a, t, -2.42], [a + d * 0.39, t + 0.68, -2.44], 0.1, edge);
      }
    }
    for (let k = 0; k < 4; k++) {
      const a = 2.54 + k * 0.43;
      turn(
        a,
        0.65,
        -1.62,
        [
          [0, 0.288],
          [0.13, 0.3],
          [0.24, 0.32, ink],
          [1.03, 0.29],
          [1.12, 0.31, ink],
          [1.16, 0.02],
        ],
        board,
        12,
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = -3.48 + 0.21 * i;
      plank(a, 0.65, -0.49, 0.11, 0.72, 0.115);
      block(a, 1.42, -0.49, 0.14, 0.13, 0.14, brass);
    }
    plank(-2.85, 1.35, -0.49, 1.51, 0.096, 0.14);
    if (lit) {
      lantern(-2.19, 2.52, -1.91);
      for (let j = 0; j < 6; j++) {
        const width = 1.35 - 0.137 * j;
        const at = (t) => [
          -2.22 + width * Math.cos(t * 2 * Math.PI),
          0.66 + 0.001 * j,
          -0.49 + width * 0.69 * Math.sin(t * 2 * Math.PI),
        ];
        stroke(arc(40, at), brass, 1.21);
      }
    }
    if (painting.includes("doused")) {
      for (let i = 0; i < 14; i++)
        stroke(
          arc(12, (t) => [
            1.07 + 0.11 * Math.sin(8 * t + i * 0.12) + 0.21 * t,
            1.18 + t * 0.91,
            -0.36 + 0.16 * t,
          ]),
          "#8d8496",
          1.25,
        );
    }
    for (const x of [-3.49, -2.8, 3.64, 4.33]) {
      const h = 0.46 + roll() * 0.76;
      plank(x, 0.65, -1.34, 0.78, h, 0.87);
      for (const d of [-0.28, 0.28]) block(x + d, 0.65, -1.33, 0.073, h + 0.02, 0.91, ink, brass);
    }
    if (painting.includes("cottage")) {
      block(1.91, 1.25, -4.42, 1.33, 1.15, 1.11, steel[1]);
      triangle([1.14, 2.39, -3.82], [1.91, 2.99, -3.82], [2.68, 2.39, -3.82], edge);
      for (const d of [-1, 1]) {
        quad(
          [1.91, 3.04, -3.71],
          [1.91, 3.04, -5],
          [1.91 + d * 0.82, 2.32, -5],
          [1.91 + d * 0.82, 2.32, -3.71],
          "#963d29",
        );
        bright(1.91 + d * 0.37, 1.84, -3.842, 0.27, 0.39, 0.064, gold);
      }
    }
    for (let i = 0; i < 104; i++) {
      const x = roll() * 7 - 3.5,
        y = 0.84 + roll() * 3.7,
        z = -roll() * 2;
      stroke(
        [
          [x, y, z],
          [x + 0.017, y + 0.014, z],
        ],
        lit ? gold : "#977273",
        1.36,
      );
    }
  }
  if (cottage) {
    for (const d of [-1, 1]) {
      const x = d * 3.42;
      block(x, .65, -1.99, .24, 3.36, 2.13, "#314b57", board[2], "#35495a");
      block(x, .65, -1.02, .32, 3.47, .27, edge, brass, board[1]);
      block(x, .65, -1.02, .37, .19, .34, board[2], brass);
      block(x, 3.56, -.41, .34, .35, 2.13, edge, board[2]);
      for (let i = 0; i < 4; i++) {
        block(d * 3.24, .66 + i * .246, -2, .16, .23, 1.94, board[i], edge, board[2]);
      }
      block(d * 3.21, 1.66, -2, .23, .11, 2.05, edge, brass);
    }
    for (let j = 0; j < 12; j++) {
      block(0, 3.92, -2.83 + j * .36, 7.04, .11, .35, edge, board[j % 4], board[2]);
      if (j % 4 === 0) block(0, 3.68, -2.85 + j * .36, 7, .25, .2, edge, board[1], ink);
    }
    const cloth = "#994035", piping = "#eda15c";
    {
      const x = -2.9, z = -1.48, d = -1;
      const y = 1.08;
      for (const s of [-1, 1]) {
        for (const t of [-1, 1])
          block(x + t * .365, .65, z + s * .4, .098, .46, .097, board[3], edge, ink);
        block(x, 1.17, z + s * .43, .84, .23, .12, cloth, piping, edge);
        block(x + d * .31, 1.2, z + s * .43, .16, .68, .14, board[0], brass, ink);
      }
      block(x, y - .12, z, .94, .13, .96, edge, brass, board[2]);
      block(x, y, z, .84, .16, .8, cloth, "#d35433", cloth);
      block(x + d * .37, 1.18, z, .14, .81, .85, edge, piping, cloth);
      for (let j = -2; j <= 2; j++)
        stroke([[x + d * .28, 1.3, z + j * .14], [x + d * .28, 1.91, z + j * .14]], piping, 2);
    }
    for (let j = 0; j < 5; j++) {
      const width = 2.38 - .109 * j, depth = 1.47 - .108 * j;
      const rug = arc(40, t => [width * Math.cos(t * Math.PI * 2), .662 + j * .004, depth * Math.sin(t * Math.PI * 2)]);
      const dye = [edge, cloth, brass, "#365262", "#823638"][j];
      for (let k = 1; k < rug.length; k++) triangle([0, rug[k][1], 0], rug[k-1], rug[k], dye);
      stroke(rug, j === 4 ? brass : ink, 1.5);
    }
    block(1.55, .65, -1.47, 2.26, .081, .68, "#535163", "#84736b", ink);
    block(3.05, .65, -1.91, .69, 1.12, .64, board[2], brass, ink);
    block(3.05, 1.77, -1.91, .67, 2.03, .32, edge);
    for (const side of [-1, 1]) {
      const x = -1.54 + side * .89;
      block(x, .65, -1.01, .085, .59, .093, board[2]);
    }
    if (!exterior) {
      const bough = arc(16, t => [-3.45 + 2.93*t, 2.26 + .89*t + .41*Math.sin(3*t), -3.72 + .21*t]);
      for (let i = 1; i < bough.length; i++) {
        const tip = p => [p[0], p[1] + .19 - .009 * i, p[2]];
        quad(bough[i-1], bough[i], tip(bough[i]), tip(bough[i-1]), ink);
        const [x,y,z] = bough[i];
        const end = [x + .19, y + .47 * (i%2 ? 1 : -.46), z + .01];
        stroke([bough[i],end],edge,4);
        triangle(end,[end[0]+.32,end[1]+.14,z],[end[0]+.24,end[1]-.08,z],i%3 ? "#305244" : "#8f953f",2);
      }
    }
    window(-1.64, 1.96, -2.68, 2.15, 1.85);
    block(3.06, 1.75, -1.62, 1.14, 1.85, .18, edge, brass);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        bright(3.06 + side * .235, 1.92 + j * .5, -1.51, .419, .45, .055,
          (night ? ["#88d2ed", "#427abf", "#283e85"] : ["#a6e2f3", "#64b5ef", "#3a84d9"])[j]);
      block(3.06 + side * .535, 1.79, -1.47, .102, 1.75, .19, board[1], brass);
      block(3.06, 2.59 + side * .84, -1.46, 1.28, .12, .34, edge, brass);
    }
    for (let j = 0; j < 12; j++) {
      const w = 1.71 - 0.35 * Math.min(j / 4, 1);
      for (let i = 0; i < 4; i++) {
        const l = 1.54 + (i - 1.5) * w * 0.25;
        block(
          l,
          2.81 + j * 0.206,
          -2.55,
          w * 0.25 - 0.011,
          0.199,
          0.83,
          ["#ab684c", "#844435", "#b77552"][(i + j) % 3],
          brass,
          edge,
        );
      }
    }
    for (const d of [-1, 1]) {
      for (let j = 0; j < 7; j++)
        block(1.54 + d * 0.97, 0.65 + j * 0.278, -1.98, 0.38, 0.258, 0.24, board[j % 5], brass);
      turn(
        1.54 + d * 0.9,
        2.81,
        -1.96,
        [
          [0, 0.087],
          [0.18, 0.123, brass],
          [0.22, 0.07, edge],
          [0.56, 0.06, gold],
        ],
        [],
        10,
      );
      bright(1.54 + d * 0.9, 3.37, -1.96, 0.051, 0.126, 0.048, gold);
    }
    for (let j = 0; j < 6; j++) {
      const x = 1.05 + 0.18 * j;
      block(x, 0.68, -1.73, 0.12, 0.16, 0.49, edge);
      stroke(
        [
          [x, 0.7, -1.47],
          [x, 0.82, -1.47],
        ],
        brass,
        1.6,
      );
    }
    block(1.54, 0.65, -2.47, 2.3, 2, 0.89, edge);
    block(1.54, 0.66, -1.98, 1.6, 1.64, 0.12, ink);
    g.light(1.54, 1.14, -1.47, 1.74);
    for (let j = 0; j < 6; j++) {
      const x = 1.06 + 0.19 * j;
      const h = 0.31 + 0.36 * roll() + 0.38 * Math.sin(j * 0.74) + (j % 2 ? 0.12 : -0.14);
      for (let layer = 0; layer < 3; layer++) {
        const tongue = (t, s) => [
          x + t * (0.096 * Math.sin(9 * t + j * 3.7) + 0.08 * Math.cos(j)) +
            s * (0.19 - layer * 0.031) * (1 - t) * (1 + 0.3 * Math.sin(9 * t + j)),
          0.7 + h * t * (1 - layer * (0.23 + 0.07 * Math.cos(2 * j))),
          -1.85 + 0.093 * layer + j * 0.009 + 0.054 * Math.sin(6 * t),
        ];
        for (let i = 0; i < 10; i++) {
          const a = i / 10, b = (i + 1) / 10;
          quad(tongue(a, -1), tongue(a, 1), tongue(b, 1), tongue(b, -1),
            ["#ef651b", "#ffa42c", "#ffeda2"][layer], 4);
        }
      }
      stroke([[x-0.08,0.83,-1.47],[x,0.84,-1.47],[x+0.03,0.76,-1.47]], "#ff9b39", 2.9);
    }
    const ember = samples(seed, id)("embers");
    for (let i = 0; i < 44; i++) {
      const x = 0.93 + 1.22 * ember(i, 0), y = 0.82 + 1.39 * ember(i, 1);
      stroke([[x, y, -1.59], [x + 0.013, y + 0.047 * ember(i, 2), -1.59]],
        i % 3 ? "#ff922c" : gold, 0.91 + 2.2 * ember(i, 3));
    }
    block(1.54, 2.63, -2.39, 2.63, 0.18, 1.31, "#963d29", brass);
    for (let i = 0; i < 4; i++) plank(-2.52 + i * 0.5, 0.64, -1.27, 0.075, 0.6, 0.19);
    plank(-1.72, 1.19, -1.28, 2.1, 0.091, 0.82);
    for (let j = 0; j < 3; j++)
      turn(
        -1.71 + j * 0.36,
        1.27,
        -1.18,
        [
          [0, 0.097],
          [0.21, 0.14],
          [0.21, 0.1],
          [0.15, 0.1],
        ],
        ["#e2e7d6", "#f9cb86", "#b1d2d6"],
      );
    kettle(-2.2, 1.27, -1.14);
    turn(
      0.17,
      0.65,
      -1,
      [
        [0, 0.27],
        [0.48, 0.44],
        [0.53, 0.38],
      ],
      board,
    );
    for (let j = 0; j < 7; j++)
      stone(0.16 + 0.53 * (roll() - 0.5), 1.06, -0.98 + roll() * 0.2, 0.23, 0.23, 0.22, steel);
    for (let j = 0; j < 6; j++) {
      const x = -0.04 + j * 0.063;
      quad(
        [x, 1.29, -1.15],
        [x + 0.063, 1.29, -1.15],
        [x + 0.063, 1.23, -0.56],
        [x, 1.23, -0.56],
        j % 2 ? "#a32939" : "#d74439",
      );
      quad(
        [x, 1.23, -0.56],
        [x + 0.063, 1.23, -0.56],
        [x + 0.063, 0.82, -0.49],
        [x, 0.82, -0.49],
        j % 2 ? "#a32939" : "#d74439",
      );
      stroke(
        [
          [x, 0.87, -0.48],
          [x, 0.76, -0.46],
        ],
        gold,
        2,
      );
    }
    lantern(-0.26, 3.11, -1.71);
  }
  if (glass || belfry) {
    for (let i = -6; i <= 6; i++) {
      const x = i * 1.61;
      block(x, 0.64, -3.27, 0.12, 5.4, 0.12, steel[0], brass, ink);
      quad([x, 3.7, -3.24], [x + 0.08, 3.7, -3.24], [x * 0.86 + 0.08, 5.8, -0.34], [x * 0.86, 5.8, -0.34], ink);
      for (const y of [1.1, 3.73, 4.18]) block(x, y, -3.27, 1.64, 0.081, 0.14, steel[1], brass);
      for (let j = 0; j < 3; j++) {
        const a = x + roll(),
          b = roll() * 3.7 + 1;
        stroke(
          [
            [a, b, -3.29],
            [a + 0.37, b + 0.39, -3.29],
            [a + 0.5, b + 0.543, -3.29],
          ],
          "#ebfaff",
          1.3,
        );
      }
    }
    for (let i = -4; i < 4; i++) {
      const x = i * 1.61 + 0.805;
      fan(x, 3.73, -3.11, 0.783, glass ? 0.59 : 1.16);
      if (!glass) {
        for (const d of [-1, 1]) block(x + d * 0.756, 0.65, -3.09, 0.132, 3.19, 0.28, steel[0], brass, ink);
        stroke(
          arc(32, (t) => [x + 0.8 * (2 * t - 1), 1.32 - 0.32 * Math.sin(t * Math.PI), -2.99]),
          brass,
          3.23,
        );
      }
    }
    if (glass) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = s * (2.34 + i * 0.67),
            y = 2.65 + i * 0.24,
            z = -1.67;
          turn(
            x,
            y,
            z,
            [
              [0, 0.17],
              [0.31, 0.29, board[0]],
              [0.39, 0.31, brass],
              [0.41, 0.04, edge],
            ],
            [],
            9,
          );
          for (let j = 0; j < 10; j++) {
            const a = 2.4 * j,
              t = x + 0.51 * Math.sin(a);
            triangle(
              [x, y + 0.42, z],
              [x + 0.29 * Math.sin(a), y + 0.73, z + 0.16],
              [t, y + 0.29 + roll() * 0.39, z + 0.48 * Math.cos(a)],
              ["#6a933b", "#356451", "#46704b"][j % 3],
              2,
            );
          }
          for (const side of [-1, 1])
            stroke(
              [
                [x + 0.23 * side, y + 0.31, z],
                [x, 4.56, z],
              ],
              edge,
              2.6,
            );
        }
      }
      for (let j = 0; j < 8; j++) tree(2.19 * j - 9, 0.4, -7.56, 1.39);
      tree(-1.22, 0.71, -2.04, 1.2);
      for (let j = 0; j < 9; j++)
        for (let i = 0; i < 3; i++) {
          const x = (j - 3.4) * 0.61;
          plank(x, 0.65 + i * 0.242, -2.14, 0.596, 0.221, 0.79);
          block(x, 0.71 + i * 0.242, -1.69, 0.18, 0.052, 0.09, brass, gold);
        }
      for (let i = 0; i < 37; i++) {
        const x = roll() * 2.44 + 0.74,
          y = roll() * 0.64 + 1.51,
          z = -1.91 + roll() * 0.33;
        stroke(
          [
            [x - 0.058, 1.37, z],
            [x, y, z],
          ],
          "#446538",
          2,
        );
        stone(x, y, z, 0.111, 0.14, 0.12, ["#834ea3", "#bc72c9", "#eccdff", "#674c95"]);
      }
    } else {
      for (let i = 0; i < 26; i++)
        block(
          0,
          i * 0.41,
          -7.6,
          30,
          0.42,
          0.22,
          ["#132a55", "#184269", "#16557c", "#245e82", "#287898", "#338c9b", "#5faeaf"][Math.floor(i / 4)],
        );
      for (let i = 0; i < 28; i++) {
        const x = roll() * 15 - 7.5,
          y = 1 + roll() * 4.32,
          z = -4 - roll() * 3;
        const k = i % 4 ? "#0e1731" : "#ef9f48";
        stone(x, y, z, 0.29, 0.2, 0.12, [k, k, k], 6);
        triangle([x - 0.123, y + 0.11, z], [x - 0.41, y + 0.23, z], [x - 0.41, y - 0.018, z], k, 6);
        stroke(
          [
            [x + 0.069, y + 0.13, z + 0.11],
            [x + 0.108, y + 0.13, z + 0.11],
          ],
          gold,
          2.4,
        );
      }
      const x = -0.81;
      turn(
        x,
        2.31,
        -1.94,
        [
          [0, 0.94],
          [0.08, 0.96],
          [0.15, 0.93],
          [0.33, 0.78],
          [0.58, 0.65],
          [1.29, 0.55],
          [1.55, 0.39],
          [1.66, 0.15],
          [2.17, 0.11],
        ],
        bronze,
        32,
      );
      stone(x, 2.02, -1.94, 0.18, 0.38, 0.18, bronze);
      plank(x, 4.15, -1.94, 3.88, 0.29, 0.73);
      for (const [y, r] of [
        [2.39, 0.96],
        [2.58, 0.83],
        [3.44, 0.59],
        [3.52, 0.58],
        [3.6, 0.57],
      ])
        stroke(
          arc(24, (t) => [x + r * Math.cos(t * Math.PI), y, -1.94 + r * Math.sin(t * Math.PI)]),
          gold,
          2.43,
        );
      for (const s of [-1, 1]) post(x + s * 1.73, -1.94);
    }
  }
  if (!indoor && night && !station && !rear) lantern(1.93, 2.51, -2.89);
}
