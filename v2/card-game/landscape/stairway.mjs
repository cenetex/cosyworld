import { scroll } from "./rain-court.mjs";
import { crossingWater } from "../shore-materials.mjs";
import { hillside } from "./hillside.mjs";
import { lookingGlass } from "./looking-glass.mjs";
import { wings } from "./street-sets.mjs";

const teal = "#2b5058", iron = "#283342", brass = "#ca8444", oak = "#613a32";

function ladder({ beam, box, quad }, a, b) {
  const top = b[1] - a[1];
  const rung = (v, side) => [a[0] + 0.22 + v * 0.32, a[1] + v, a[2] + side * 0.46];
  for (const side of [-1, 1]) {
    beam(oak, rung(-0.11, side), rung(top + 0.7, side), 0.1);
    for (const v of [0, top, top + 0.58]) box(brass, rung(v, side), [0.13, 0.075, 0.13]);
  }
  box(oak, [a[0] + .17, a[1] - .15, a[2]], [.36, .29, 2.64]);
  for (let i = 1; i <= 8; i++) {
    const h = top * i / 8;
    const [x, y, z] = rung(h, 0);
    const edge = [[-.43, .1], [-.09, .1], [-.032, .256], [.032, .256], [.09, .1], [.43, .1]];
    for (let j = 1; j < edge.length; j++) {
      const [l, u] = edge[j - 1], [r, v] = edge[j];
      const plank = [[x, y, z + l], [x - u, y, z + l], [x - v, y, z + r], [x, y, z + r]];
      const base = plank.map(([a, b, c]) => [a, b - .033, c]);
      quad("#b77349", plank);
      quad("#924f37", [plank[1], base[1], base[2], plank[2]]);
      if (j === 1) quad(oak, [plank[0], base[0], base[1], plank[1]]);
      if (j === edge.length - 1) quad(oak, [plank[2], base[2], base[3], plank[3]]);
      quad(oak, base.reverse());
    }
    beam("#cd8b56", rung(h, -1), rung(h, 1), 0.067);
  }
}

function threshold({ box }, { center: x, y, z }, night) {
  const block = (color, v, d, w, h, depth) => box(color, [x, y + v, z + d], [w, h, depth]);
  block(iron, -4.12, 0, 1.32, 8, 7.16);
  block(oak, -.065, 0, 1.32, .13, 7.16);
  block(brass, .006, 0, .12, .012, 2.18);
  block(teal, 2.4, -2.12, 1.32, 4.8, 2.36);
  block(oak, 3.79, .31, 1.32, 2.06, 2.72);
  block(oak, 1.4, -.94, 1.31, 2.8, .14);
  block(brass, 2.76, .3, 1.32, .06, 2.6);
  block(night ? "#ecac62" : "#63879a", 1.81, -.855, .99, 1.17, .04);
  for (const h of [1.45, 1.84, 2.23]) block(iron, h, -.82, 1, .043, .04);
  box(brass, [x + .47, y + 1, z - .8], [.12, .19, .14]);
}

function floorboards(kit, link) {
  const { quad, beam, cylinder } = kit;
  const { ends, decks, form } = link;
  const helix = form === "spiral", timber = ["ladder", "garret", "stair"].includes(form);
  const stone = (link.campus || link.wing) && !timber;
  const width = helix ? 0.92 : stone ? 1.45 : timber ? 1.32 : 1.11;
  const rail = !stone && !["mirror", "ladder"].includes(form);
  const tint = stone ? ["#bc967d", "#d0b295", "#ac8574"] : timber ?
    ["#ba754a", "#9e583b", "#b36a4b"] : ["#557076", "#486670", "#5e7e7e"];
  const edges = ends.map(([x, y, z], i) => {
    const a = ends[i - 1], b = ends[i + 1];
    let angle = !a || !b ? 0 : Math.atan2(b[2] - a[2], b[0] - a[0]);
    if (form === "mirror" && !b) angle = Math.PI / 2;
    if (form === "garret" && (!a || !b)) angle = a ? -Math.PI / 2 : Math.PI / 2;
    if (form === "stair") angle *= .71;
    if (helix && a && b) angle = (0.43 - (i - 1) * 0.86 / 14) * Math.PI;
    if (link.wing && (!a || !b)) angle = (a ? 1 : -1) * link.wing > 0 ? Math.PI : 0;
    const dx = -Math.sin(angle), dz = Math.cos(angle);
    if (form === "ladder" && i === 2) x += .22;
    return (lane, v = 0) => [x + dx * width * lane, y + v, z + dz * width * lane];
  });
  for (const [i, { a, b, stepped }] of decks.entries()) {
    if (form === "ladder" && i === 1) {
      ladder(kit, a, b);
      continue;
    }
    const start = edges[i], end = edges[i + 1];
    const dy = stepped ? (b[1] - a[1]) * 0.5 : 0;
    const A = (t, v = 0) => start(t, dy + v), B = (t, v = 0) => end(t, -dy + v);
    if (form === "mirror") {
      const u = (i / decks.length - .5) * 2, v = ((i + 1) / decks.length - .5) * 2;
      quad(crossingWater, [A(-1), B(-1), B(1), A(1)], [[-1, u], [-1, v], [1, v], [1, u]]);
      continue;
    }
    const w = stone ? 5 : helix ? 2 : 4;
    for (let j = 0; j < w; j++) {
      const l = -1 + 2 * j / w, r = -1 + 2 * (j + 1) / w;
      quad(tint[(i + j * 2) % 3], [A(l), B(l), B(r), A(r)]);
      if (j) beam(stone ? "#86624e" : iron, A(l), B(l), .011);
    }
    const fascia = timber ? oak : stone ? "#8a5140" : teal;
    quad(fascia, [A(-1), A(1), A(1, -0.31), A(-1, -0.31)]);
    quad(fascia, [B(-1), B(1), B(1, -0.31), B(-1, -0.31)]);
    for (const side of [-1, 1]) {
      quad(fascia, [A(side), B(side), B(side, -0.31), A(side, -0.31)]);
      beam(stepped || timber ? brass : iron, A(side, -0.05), B(side, -0.05), 0.05);
      if (rail) beam(timber ? oak : iron, start(side * .88, -.35), end(side * .88, -.35), form === "stair" ? .22 : .13);
      if (link.wing && !link.campus) {
        const sill = .93 * side;
        quad(teal, [A(sill, -.28), B(sill, -.28), B(sill, -6), A(sill, -6)]);
        beam(iron, A(sill, -.37), B(sill, -.37), .16);
        beam(brass, A(sill, -.51), B(sill, -.51), .045);
        if (i % 2 === 0) {
          beam(oak, A(sill, -.3), A(sill, -6), .23);
          beam(oak, A(sill, -1.42), B(sill, -.4), .14);
          kit.box(brass, A(sill, -.67), [.27, .09, .27]);
        }
      }
      if (form === "stair" && [9, 15, 19, 26].includes(i)) {
        const [x, y, z] = start(side * .88, -.35), foot = ends[0][1] - .12;
        beam(oak, [x, foot, z], [x, y, z], .23);
        cylinder("#a55a47", [x, foot, z], .36, .31, .26, undefined, 1, 8);
        cylinder("#ebbc80", [x, foot + .34, z], .09, .275, .275, undefined, 1, 8);
        cylinder(brass, [x, y - .17, z], .11, .181, .181, undefined, 1, 8);
      }
    }
    if (stepped) beam(brass, A(-1), A(1), 0.028);
    if (!rail) continue;
    const back = (p, h) => p(-.93, h);
    for (const h of [.23, .72, .91]) beam(h > .8 ? brass : iron, back(start, h), back(end, h), h > .8 ? .064 : .03);
    if (helix && (i === 0 || i === decks.length - 1)) {
      for (const t of [.25,.75]) scroll(kit, (u,v) => {
        const p = back(start, .47 + v * .36), q = back(end, .47 + v * .36);
        return p.map((a, j) => a + (q[j] - a) * (t + u * .2));
      }, .035);
    }
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / .51));
    const p = back(start, 0), q = back(end, 0);
    for (let j = 0; j < n; j++) {
      const base = p.map((v, k) => v + (q[k] - v) * j / n);
      cylinder(timber ? oak : iron, base, .94, .033, .027, undefined, 1, 6);
    }
    if (!helix && !timber && (i % 5 === 2 || i === decks.length - 1)) {
      for (const t of [-.8, .71]) {
        beam(iron, start(t, -.33), start(t, -9), .21);
        beam(teal, start(t, -1.34), end(t, -.37), .14);
      }
    }
  }
}

export function stairway(kit, link, night) {
  const { center: x, y, z, form } = link;
  if (form === "threshold" && !link.wing) return threshold(kit, link, night);
  if (form === "spiral") hillside(kit, { x, y, z: z - Math.abs(link.depth) / 2, night, index: 2 });
  if (form === "mirror") {
    const [u, v, d] = link.ends.at(-1);
    kit.box(oak, [u + .9, v - 2.18, d + 3.51], [10.29, 4.12, 7.08]);
    lookingGlass(kit, { x: u, y: v, z: d + 3.37, night, open: true });
  }
  if (form === "garret") {
    for (const [u, v, d] of [link.ends[0], link.ends.at(-1)]) {
      const base = u + .9;
      kit.box("#59434a", [base, v - 4.1, d - 3.6], [10.29, 7.92, 7.3]);
      kit.box(oak, [base, v - .28, d - 3.6], [10.65, .42, 7.58]);
      for (let i = 1; i < 13; i++) {
        kit.box(i % 2 ? "#85624f" : "#755345", [base, v - .34 - .36 * i, d - 3.6], [10.41, .34, 7.45]);
      }
      for (const side of [-1, 1]) {
        for (const k of [0, 1, 2, 3]) {
          const t = base + side * 5.15, z = d - 2.36 * k;
          kit.box(oak, [t, v - 3.53, z], [.44, 6.94, .51]);
          kit.box(brass, [t, v - .51, z], [.46, .1, .54]);
          kit.box("#735950", [t, v - 4.27, z], [.72, 5.89, .81]);
        }
        kit.beam(oak, [base + side * 4.12, v - 2.3, d], [base + side * 4.12, v - .28, d + .82], .27);
      }
      for (const s of [-1, 1]) {
        const post = u + s * 1.67;
        kit.box(oak, [post, v + 1.52, d], [.28, 3.22, .33]);
        for (const h of [.18, 2.59, 2.87]) kit.box(brass, [post, v + h, d], [.34, .11, .37]);
        kit.beam(oak, [post, v + 2.54, d], [u + s * .97, v + 3.17, d], .19);
        kit.box(iron, [post, v + 2, d + .19], [.33, .57, .19]);
        kit.box("#ffd588", [post, v + 2, d + .29], [.24, .44, .18], undefined, 1.68);
        scroll(kit, (a, b) => [u + s * (.79 + .61 * a), v + 3.47 + b * .49, d], .063);
      }
      kit.box(oak, [u, v + 3.16, d], [3.81, .32, .41]);
    }
  }
  if (link.wing && !link.campus) {
    for (const [u, h, d] of [link.ends[0], link.ends.at(-1)]) {
      kit.box(teal, [u - 5.15, h - 3.1, d], [10.3, 6, 7.28]);
      kit.box(oak, [u - 5.15, h - .16, d], [10.3, .3, 7.4]);
    }
  }
  floorboards(kit, link);
  if (!["mirror", "garret"].includes(form) && (!link.wing || link.campus)) wings(kit, link, night);
}
