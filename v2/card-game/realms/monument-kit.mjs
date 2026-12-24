const ink = "#241b2a";
const sides = [-1, 1];
const range = n => Array.from({ length: n }, (_, i) => i);

const giant = { faces: ["#55464f", "#594a51", "#51434d"], lit: "#83706c", side: "#382d3b", dark: "#1d1724", face: "#5f4f56", worn: "#77635f", stain: "#3c303b" };
export const human = {
  brick: "#cf8a50", brickDark: "#a9653f", plaster: "#eec48c", timber: "#a5603a", timberDark: "#6f3d30", timberLit: "#d99456",
  cloth: "#b9432f", linen: "#f2d6a0", stone: "#c59c78", rope: "#d8b274", flame: "#ffd57a",
};

function slab({ quad, triangle, stroke }, outline, z, depth, tones, bevel = .09, line = 2.4) {
  const [cx, cy] = [0, 1].map(k => outline.reduce((s, p) => s + p[k], 0) / outline.length);
  const inner = outline.map(([x, y]) => [x + Math.max(-bevel, Math.min(bevel, cx - x)), y + Math.max(-bevel, Math.min(bevel, cy - y)), z]);
  const outer = outline.map(([x, y]) => [x, y, z - bevel]);
  outline.forEach((a, i) => {
    const j = (i + 1) % outline.length, b = outline[j];
    const up = (a[1] + b[1]) / 2 - cy, across = (a[0] + b[0]) / 2 - cx;
    const flat = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    triangle([cx, cy, z], inner[i], inner[j], tones.face);
    quad(inner[i], outer[i], outer[j], inner[j], flat ? (up > 0 ? tones.lit : tones.dark) : across < 0 ? tones.worn : tones.side);
    quad(outer[i], [a[0], a[1], z - depth], [b[0], b[1], z - depth], outer[j], flat && up > 0 ? tones.lit : tones.side);
  });
  stroke([...outer, outer[0]].map(([x, y, w]) => [x, y, w + .006]), ink, line);
}

function chipped(roll, x0, x1, y0, y1, chip) {
  const c = () => chip * (.25 + roll() * roll() * 1.7);
  return [[x0 + c(), y0], [x1 - c(), y0], [x1, y0 + c()], [x1, y1 - c()], [x1 - c(), y1], [x0 + c(), y1], [x0, y1 - c()], [x0, y0 + c()]];
}

function scars({ roll, stroke }, x0, x1, y0, y1, z) {
  for (let i = 0; i < 6; i++) {
    const x = x0 + .15 + roll() * Math.max(.1, x1 - x0 - .4), y = y0 + .12 + roll() * (y1 - y0 - .24);
    stroke([[x, y, z + .005], [x + .05 + roll() * .12, y + (roll() - .5) * .06, z + .005]], i % 2 ? giant.stain : giant.lit, 1.5 + roll() * 3);
  }
}

function greatBlock(art, { x0, x1, y0, y1, z, depth, tones = giant }) {
  const face = tones.faces[Math.floor(art.roll() * tones.faces.length)];
  const front = z + (art.roll() - .5) * .08;
  slab(art, chipped(art.roll, x0 + .025, x1 - .025, y0 + .02, y1 - .02, .11), front, depth, { ...tones, face });
  scars(art, x0, x1, y0, y1, front);
}

export function blockCourses(art, { x0, x1, base, heights, z, depth = 1.15, turn = 0, tones = giant }) {
  let y = base;
  heights.forEach((h, row) => {
    art.quad([x0 + .02, y, z - .16], [x1 - .02, y, z - .16], [x1 - .02, y + h, z - .16], [x0 + .02, y + h, z - .16], tones.dark);
    const span = x1 - x0;
    const cuts = span > 3.2 ? [x0, x0 + span * (((row + turn) % 2 ? .36 : .64) + (art.roll() - .5) * .12), x1] : [x0, x1];
    for (let i = 1; i < cuts.length; i++) greatBlock(art, { x0: cuts[i - 1], x1: cuts[i], y0: y, y1: y + h, z, depth, tones });
    y += h;
  });
  art.quad([x0, y, z - .16], [x1, y, z - .16], [x1, y, z - depth], [x0, y, z - depth], tones.side);
}

export function greatFrame(art, { x: cx, width, height, jamb, lintel, reach, z, depth, base, tones = giant }) {
  const half = width / 2, out = half + jamb, top = base + height, l = out + reach;
  for (const s of sides) {
    const pts = [[s * half, base], [s * out, base], [s * (out - .08), base + height], [s * (half - .08), base + height]]
      .map(([u, v]) => [cx + u, v]);
    slab(art, s > 0 ? pts : [pts[1], pts[0], pts[3], pts[2]], z, depth, tones, .12, 3);
    for (let i = 0; i < 22; i++) {
      const u = cx + s * (half + .05 + art.roll() * .16), y = base + .7 + art.roll() * .8;
      art.stroke([[u, y, z + .01], [u + s * .015, y + .2, z + .01]], tones.worn, 3 + art.roll() * 4);
    }
  }
  slab(art, chipped(art.roll, cx - l, cx + l, top + .02, top + lintel, .2), z + .12, depth + .2, tones, .14, 3.4);
  art.stroke([[cx - l + .25, top + lintel * .34, z + .13], [cx + l - .25, top + lintel * .34, z + .13]], ink, 2);
}

export function greatSteps(art, { x, side, base, rise, run, count, end, back, front, flight }) {
  const { quad, stroke, roll } = art;
  for (let i = 0; i < count; i++) {
    const a = x + i * run, y = base + i * rise;
    const x0 = Math.min(side * a, side * end), x1 = Math.max(side * a, side * end);
    quad([x0 + .03, y, front - .14], [x1, y, front - .14], [x1, y + rise, front - .14], [x0 + .03, y + rise, front - .14], giant.dark);
    slab(art, chipped(roll, x0, x1 - .03, y + .012, y + rise - .012, .09), front - i * .004, front - back,
      { ...giant, face: i % 2 ? "#6e5a5c" : "#4c3f4a", lit: "#b89c88" }, .09, 3.2);
    stroke([[side * a, y + rise - .015, front + .02], [side * Math.min(end, a + run), y + rise - .015, front + .02]], "#e2bd98", 5.5);
    stroke([[side * a + .015, y, front + .02], [side * a + .015, y + rise - .02, front + .02]], "#c49a7c", 4.5);
  }
  const start = x + flight.from, climb = flight.rise;
  slab(art, chipped(roll, x, start, base + .012, base + rise, .07), front + flight.width, flight.width + .1, { ...giant, face: "#574852", lit: "#b89c88" }, .07, 3);
  carvedFlight(art, { start, end, side, base, climb, tread: climb * run / rise, back: front, width: flight.width, course: rise });
}

export function carvedFlight({ quad, stroke, roll }, { start, end, side, base, climb, tread, back, width, course, shade = 1.1 }) {
  const at = (u, v, lift = 0) => [side * u, v, back + width + lift], cut = (u, v, lift = 0) => [side * u, v, back + lift];
  const body = (a, b, top) => {
    for (let i = 0; base + i * course < top - .01; i++) {
      const y = base + i * course, h = Math.min(top, y + course);
      quad(at(a, y), at(b, y), at(b, h), at(a, h), i % 2 ? "#6e5a5c" : "#574852");
      if (i) stroke([at(a, y, .005), at(b, y, .005)], ink, 2.6);
    }
  };
  const steps = Math.floor((end - start) / tread + .01);
  for (let k = 0; k < steps; k++) {
    const a = start + k * tread, b = k === steps - 1 ? end : a + tread, top = base + (k + 1) * climb, mid = (a + b) / 2;
    const dip = climb * (.26 + roll() * .12), low = top - dip;
    body(a, b, low);
    quad(at(a, low), at(b, low), cut(b, top - dip * .4), cut(a, top - dip * .4), "#dcb894");
    quad(at(a + tread * .22, low, .003), at(b - tread * .16, low, .003), cut(b - tread * .2, low + .02), cut(a + tread * .26, low + .02), "#f0d0a4");
    quad(cut(a, low - climb), at(a, low - climb), at(a, low), cut(a, top - dip * .4), "#8b6d64");
    quad(cut(a, top - dip * .4, .006), cut(b, top - dip * .4, .006), cut(b, top + climb * shade, .006), cut(a, top + climb * (shade - .6), .006), "#30252f");
    stroke([at(a, low, .006), at(mid, low - .02, .006), at(b, low, .006)], "#ffdfa8", 3);
    stroke([at(a, low - climb, .006), at(a, low, .006)], "#3a2830", 1.8);
    if (roll() > .45) stroke([at(mid, low - .07, .006), at(mid + (roll() - .5) * .12, low - .2, .006)], giant.stain, 2.2);
    if (k % 4 === 3) stroke([at(b, base, .006), at(b, Math.min(low, base + course * Math.floor((k + 1) * climb / course)), .006)], ink, 2.4);
  }
}

export function terrace(art, { from, to, base, heights, z, depth, notch }) {
  const { quad, stroke, roll } = art, top = base + heights.reduce((s, h) => s + h, 0);
  const wall = (x0, x1, front) => {
    const n = Math.max(1, Math.round((x1 - x0) / 3.4)), wide = (x1 - x0) / n;
    for (let i = 0; i < n; i++) blockCourses(art, { x0: x0 + i * wide, x1: x0 + (i + 1) * wide, base, heights, z: front, depth, turn: i });
  };
  if (!notch) return wall(from, to, z);
  const { left, right, side, width, from: low, to: high, steps } = notch, back = z - width;
  wall(from, left, z);
  wall(right, to, z);
  wall(left, right, back);
  for (const [x, s] of [[left, 1], [right, -1]]) {
    quad([x, base, back], [x, base, z], [x, top, z], [x, top, back], s * side > 0 ? "#83706c" : "#30252f");
    stroke([[x, base, z + .01], [x, top, z + .01]], ink, 3);
  }
  const start = side > 0 ? low : -high, end = side > 0 ? high : -low;
  carvedFlight(art, { start, end, side, base, climb: (top - base) / steps, tread: (end - start) / steps, back, width, course: heights[0], shade: 3 + roll() });
}

export function smallDoor(art, { x = 0, base, z, width, height, open, night }) {
  const { block, stroke } = art;
  for (const s of sides) {
    block(x + s * (width / 2 + .09), base, z, .18, height, .34, human.timber, human.timberLit, human.timberDark);
    block(x + s * (width / 2 + .3), base, z - .06, .24, height + .05, .2, human.brick, human.plaster, human.brickDark);
    for (let y = base + .14; y < base + height; y += .16)
      stroke([[x + s * (width / 2 + .19), y, z + .05], [x + s * (width / 2 + .41), y, z + .05]], human.brickDark, 1.8);
  }
  block(x, base + height, z, width + .9, .2, .42, human.timber, human.timberLit, human.timberDark);
  block(x, base + height + .2, z + .07, width + 1.15, .07, .58, human.cloth, "#dc7048", human.timberDark);
  if (!open) {
    for (let i = 0; i < 6; i++)
      block(x + (i - 2.5) * width / 6, base, z - .06, width / 6 - .012, height, .1, i % 2 ? human.timber : human.timberDark, human.timberLit);
    for (const y of [.5, 1.65]) block(x, base + y, z, width - .06, .1, .06, human.timberDark, human.timberLit);
    block(x + width * .3, base + 1.05, z + .03, .1, .1, .05, human.flame);
  }
  lamp(art, x + width / 2 + .42, base + height - .42, z + .14, night);
}

export function lamp({ block, stroke, triangle }, x, y, z, night) {
  stroke([[x, y + .42, z - .05], [x, y + .18, z]], ink, 2.2);
  block(x, y, z, .2, .06, .16, human.timberDark, human.timberLit);
  block(x, y + .06, z, .13, .13, .12, human.flame, human.linen, human.flame, night ? 4 : 0);
  triangle([x - .11, y + .19, z + .08], [x + .11, y + .19, z + .08], [x, y + .29, z + .02], human.timberDark);
}

export function ladder({ stroke }, { x, base, z, height, lean = .35, width = .46 }) {
  const rail = (s, t) => [x + s * width / 2 * (1 - t * .15) - lean * t, base + height * t, z - .3 * t];
  for (const s of sides) stroke([rail(s, 0), rail(s, 1)], human.timberDark, 11);
  for (let t = .3 / height; t < .98; t += .3 / height) stroke([rail(-1, t), rail(1, t)], human.timberLit, 6);
}

export function greatJarHome(art, { x, base, z, radius, height, night }) {
  const { turn, block, stroke, triangle } = art;
  const shape = [[0, .55], [.18, .86], [.42, 1], [.62, .97], [.8, .74], [.9, .46], [.98, .52], [1, .5]];
  turn(x, base, z, shape.map(([h, r], i) => [h * height, r * radius, i === 4 ? "#5a2f2c" : i === 7 ? "#a8633f" : undefined]),
    ["#c0764a", "#d0895a", "#c98050", "#a8633f", "#8a4c36", "#74402f", "#6c3b2e", "#74402f", "#7d4532", "#864a34", "#94553a", "#9c5b3d", "#a35f3f", "#a8633f", "#b06a44", "#b87048"], 16);
  for (const h of [.42, .66]) stroke(range(13).map(i => {
    const a = (i / 12 - .5) * Math.PI, r = radius * (h < .5 ? 1.008 : .94);
    return [x + Math.sin(a) * r, base + h * height, z + Math.cos(a) * r + .012];
  }), "#3f2228", 4);
  const front = z + radius + .02, lid = base + height;
  block(x - .12, base, front - .06, .62, 1.3, .08, human.timberDark, human.timber);
  for (const s of sides) block(x - .12 + s * .36, base, front - .03, .12, 1.34, .14, human.timber, human.timberLit);
  block(x - .12, base + 1.32, front - .03, .92, .13, .2, human.timber, human.timberLit);
  lamp(art, x + .5, base + .92, front, night);
  const rim = range(14).map(i => {
    const a = i / 14 * Math.PI * 2;
    return [x - .1 + Math.cos(a) * radius * .88, lid + .12 + Math.cos(a) * .2 + Math.sin(a) * .09, z + Math.sin(a) * radius * .9];
  });
  rim.forEach((p, i) => triangle([x - .1, lid + .5, z], p, rim[(i + 1) % 14], i % 2 ? "#53705a" : "#48624f"));
  stroke([...rim, rim[0]], "#8fa47c", 3.4);
  block(x - .1, lid + .46, z, .2, .12, .2, "#6d8a68", "#a9bc8e");
}

export function washLine({ stroke, quad, roll }, from, to, sag = .28) {
  const at = t => from.map((v, i) => v + (to[i] - v) * t - (i === 1 ? sag * 4 * t * (1 - t) : 0));
  stroke(range(11).map(i => at(i / 10)), human.rope, 2.4);
  ["#e9d3a8", "#8f4a3a", "#cdbb8f", "#5d7560"].forEach((c, i) => {
    const a = at(.16 + i * .2), b = at(.27 + i * .2), drop = .34 + roll() * .26;
    quad([b[0], b[1] - drop, b[2] + .01], [a[0], a[1] - drop * .86, a[2] + .01], [a[0], a[1], a[2] + .01], [b[0], b[1], b[2] + .01], c);
    stroke([[a[0], a[1] - drop * .86, a[2] + .02], [b[0], b[1] - drop, b[2] + .02]], "#4a3038", 1.6);
  });
}

export function emberCurtain({ quad, stroke }, { x, base, z, height, left, right, width }) {
  const hues = ["#ff9e3c", "#f8842f", "#ea6c28", "#d05724", "#a8421f"];
  for (const [side, inner] of [[-1, left], [1, right]]) {
    const near = t => {
      const i = Math.min(inner.length - 2, Math.floor(t * (inner.length - 1))), u = t * (inner.length - 1) - i;
      return inner[i] + (inner[i + 1] - inner[i]) * u;
    };
    const edge = (t, i) => x + side * (near(t) + (width - near(t)) * i / 4);
    for (let j = 0; j < 8; j++) {
      const t0 = j / 8, t1 = (j + 1) / 8;
      for (let i = 0; i < 4; i++)
        quad([edge(t0, i), base + height * t0, z], [edge(t0, i + 1), base + height * t0, z],
          [edge(t1, i + 1), base + height * t1, z], [edge(t1, i), base + height * t1, z],
          hues[Math.min(4, Math.floor(j / 2) + i % 2)], 4);
    }
    for (let i = 0; i <= 4; i++)
      stroke(range(9).map(j => [edge(j / 8, i), base + height * j / 8, z + .01]), "#8a3a22", i ? 2 : 3.2);
  }
}

export function brokenPillar(art, { x, base, z, radius, height }) {
  const { turn, stroke, roll } = art;
  const hues = ["#5a5270", "#94705c", "#ab8262", "#6a5468", "#474066", "#3f3a5c", "#443f62", "#4b4568", "#544a6a"];
  let y = base;
  for (const [i, share] of [.17, .2, .16, .19, .15, .13].entries()) {
    const h = height * share, r = radius * (1.1 - i * .045) * (.93 + roll() * .12), shift = (roll() - .5) * .07;
    turn(x + shift, y, z, [[.01, r * .84], [.06, r], [h - .06, r * .96], [h - .01, r * .8]], hues, 9);
    for (const a of [-.7, .05, .75, 1.45])
      stroke([[x + shift + Math.sin(a) * r, y + .09, z + Math.cos(a) * r + .006],
        [x + shift + Math.sin(a) * r * .97, y + h - .09, z + Math.cos(a) * r * .97 + .006]], a > .5 ? "#d09a6c" : "#2c2844", 2.4);
    y += h;
  }
}
