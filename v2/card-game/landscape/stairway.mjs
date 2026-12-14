import { hillside } from "./hillside.mjs";
import { lookingGlass } from "./looking-glass.mjs";
import { wings } from "./street-sets.mjs";

const teal = "#2b5058", iron = "#283342", brass = "#ca8444", oak = "#613a32";

function ladder({ beam, box }, a, b) {
  const top = b[1] - a[1];
  const rung = (v, side) => [a[0] + 0.22 + v * 0.32, a[1] + v, a[2] + side * 0.46];
  for (const side of [-1, 1]) {
    beam(oak, rung(-0.11, side), rung(top + 0.7, side), 0.1);
    for (const v of [0, top, top + 0.58]) box(brass, rung(v, side), [0.13, 0.075, 0.13]);
  }
  box(oak, [a[0] + .17, a[1] - .15, a[2]], [.36, .29, 2.64]);
  for (let i = 1; i <= 8; i++) {
    const h = top * i / 8;
    beam("#cd8b56", rung(h, -1), rung(h, 1), 0.067);
  }
}

function lane({ quad, beam, cylinder, box, rock }, { ends, form }, night) {
  const slope = form === "bend";
  const last = ends.length - 1;
  const sections = ends.map(([x, y, z], i) => {
    const a = ends[i - 1], b = ends[i + 1];
    const angle = !a || !b ? 0 : Math.atan2(b[2] - a[2], b[0] - a[0]);
    const width = slope ? 1.07 + .14 * Math.cos(i * .34) : 1.32;
    return (side, h = 0) => [x - width * side * Math.sin(angle), y + h, z + width * side * Math.cos(angle)];
  });
  const stone = slope ? "#b68f70" : "#c09c82";
  for (let i = 0; i < last; i++) {
    const a = sections[i], b = sections[i + 1];
    const join = (color, u, v, h, k, light = 1) =>
      quad(color, [a(u, h), b(u, h), b(v, k), a(v, k)], undefined, light);
    const shade = slope ? .95 : [.96, 1, .94, .91, .98][Math.floor(i / 2) % 5];
    for (const [u, v, tone] of [[-.84, -.43, .83], [-.43, .42, 1], [.42, .82, .93]])
      join(stone, u, v, 0, 0, tone * shade);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? -.84 : .82;
      join("#886b60", edge, side, 0, 0);
      join("#554d52", side, side, 0, slope ? -3.6 : -.35, [1, 1, .55, .55]);
      join("#c58961", side * .95, side * 1.04, .011, .011);
      join("#995b48", side * 1.04, side * 1.04, .011, -.14);
      join("#433948", side, side, -.14, -.25);
    }
    if (slope) {
      for (const [row, color] of ["#87695d", "#786664", "#5f595e", "#665863"].entries()) {
        const h = -.24 - row * .29;
        const side = 1.03 + .04 * row;
        join(color, side, side + .02, h, h - .28, .87 + .12 * Math.sin(i * 2.25 + row));
      }
      if (i % 3 !== 0) {
        const [x, y, z] = a(1.18, -1.14);
        rock(i % 2 ? "#546459" : "#716661", [x, y - .07 * (i % 5), z], [1.18, 1.32, 1.27], undefined, 1, i);
      }
      if (i % 8 === 2 || i % 8 === 3) {
        const [x, y, z] = a(1.19, -.34);
        for (let j = 0; j < 8; j++) {
          const u = j * 2.4, w = .11 * Math.cos(u), h = .076 * j;
          const leaf = [x + w, y - h, z + .28 * h];
          quad(j % 2 ? "#859448" : "#496849", [leaf, [x - w, y - h - .09, z + .04 + .28 * h],
            [x + w, y - h - .24, z + .14 + .28 * h], [x + 2 * w, y - h - .09, z + .09 + .28 * h]]);
        }
      }
      join("#6b4544", -.94, -.94, 0, .35);
      join("#eda46a", -1.04, -.93, .35, .35);
      join("#554653", -1.04, -1.04, .35, 0);
      if (i % 8 === 5) {
        cylinder(teal, a(-.98, .34), .13, .12, .094);
        cylinder("#ffbd6a", a(-.98, .47), .19, .069, .069, undefined, night ? 2.4 : 1.35);
        cylinder(iron, a(-.98, .66), .07, .103, .064);
      }
    }
  }
  for (const s of [-1, 1]) {
    const [x, y, z] = s > 0 ? ends[0] : ends.at(-1);
    const at = (u, v, d) => [x + s * u, y + v, z + d];
    const timber = "#754036";
    box(timber, at(.14, 1.36, -1), [.24, 2.72, .22]);
    beam(timber, at(.14, 2.05, -1), at(.14, 2.67, -.42), .11);
    box(timber, at(.14, 2.72, .03), [.25, .18, 2.42]);
    box(brass, at(.14, 2.62, .03), [.26, .035, 2.3]);
    beam(brass, at(.04, .014, -1.01), at(.04, .014, 1.05), .032);
    box(teal, at(.73, 1.26, -.98), [1.15, 2.52, .113]);
    for (const h of [.13, 1.05, 2.39]) box(timber, at(.73, h, -.91), [1.15, .1, .085]);
    for (const d of [.28, 1.18]) box(timber, at(d, 1.26, -.91), [.09, 2.52, .08]);
    box("#597e85", at(.73, 1.73, -.91), [.79, 1.23, .04]);
    for (const h of [1.52, 1.95]) box(iron, at(.73, h, -.87), [.87, .039, .041]);
    box(brass, at(1.16, 1.15, -.81), [.082, .24, .09]);
  }
}

function floorboards(kit, link) {
  const { quad, beam, cylinder } = kit;
  const { ends, decks, form } = link;
  const helix = form === "spiral", timber = ["ladder", "garret", "stair"].includes(form);
  const stone = link.campus && !timber;
  const width = helix ? 0.92 : stone ? 1.45 : timber ? 1.32 : 1.11;
  const rail = !stone && !["mirror", "ladder"].includes(form);
  const tint = stone ? ["#bc967d", "#d0b295", "#ac8574"] : timber ?
    ["#ba754a", "#9e583b", "#b36a4b"] : ["#557076", "#486670", "#5e7e7e"];
  const edges = ends.map(([x, y, z], i) => {
    const a = ends[i - 1], b = ends[i + 1];
    let angle = !a || !b ? 0 : Math.atan2(b[2] - a[2], b[0] - a[0]);
    if (form === "stair") angle *= .71;
    if (helix && a && b) angle = (0.43 - (i - 1) * 0.86 / 14) * Math.PI;
    if (link.wing && (!a || !b)) angle = (a ? 1 : -1) * link.wing > 0 ? Math.PI : 0;
    const dx = -Math.sin(angle), dz = Math.cos(angle);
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
      quad("#ffffff", [A(-1), B(-1), B(1), A(1)], [[-1, u], [-1, v], [1, v], [1, u]], 1, 30);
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
  const skyline = ["alley", "bend", "spiral"].indexOf(form);
  if (skyline !== -1) hillside(kit, { x, y, z: z - Math.abs(link.depth) / 2, night, index: skyline });
  if (form === "mirror") lookingGlass(kit, { x, y, z: z + 1.68, night, open: true });
  if (form === "alley" || form === "bend") lane(kit, link, night);
  else floorboards(kit, link);
  wings(kit, link, night);
}
