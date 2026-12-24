import { blockCourses, greatFrame, greatSteps, smallDoor, ladder, emberCurtain, greatJarHome, washLine, brokenPillar } from "./monument-kit.mjs";

const sides = [-1, 1];
const floor = .65, height = 5.2, width = 3.1, z = -7, cx = .6, jamb = .9, lintel = 1.35;
const half = width / 2, crown = floor + height + lintel;
const left = cx - half - jamb, right = cx + half + jamb;
const rows = [1.45, 1.75, 1.3, 1.7, 1.45, 1.6];
const reach = [[13, 13.4, 12.2, 11.4, 4.6, 3.1], [13.2, 12.4, 12.8, 10.6, 4.9, 2.4]];
const ochre = { faces: ["#8d6050", "#9a6c4e", "#7f574f"], lit: "#d9a46a", side: "#553636", dark: "#2a1a22", face: "#8d6050", worn: "#c48a5c", stain: "#5a3a36" };

function lions(art, seam, y, s, z) {
  const { triangle, quad, stroke } = art;
  const at = (u, v, d = 0) => [seam + u * s, y + v * s, z + d];
  const peak = [at(-1.22, 0), at(1.22, 0), at(0, 1.55)];
  triangle(...peak, "#4d3d48");
  stroke([...peak, peak[0]], "#241b2a", 4); stroke([at(-1.02, .09, .004), at(0, 1.39, .004), at(1.02, .09, .004)], "#c2a88c", 2.4);
  quad(at(-.22, .07, .01), at(.22, .07, .01), at(.18, .17, .01), at(-.18, .17, .01), "#d9bd94");
  quad(at(-.07, .17, .012), at(.07, .17, .012), at(.1, .98, .012), at(-.1, .98, .012), "#c96a45");
  quad(at(-.18, .98, .014), at(.18, .98, .014), at(.18, 1.1, .014), at(-.18, 1.1, .014), "#d9bd94");
  for (const side of sides) {
    const p = (u, v, d = .02) => at(side * u, v, d);
    const hide = (pts, color = "#f0cf98") => {
      for (let i = 1; i < pts.length - 1; i++) triangle(p(...pts[0]), p(...pts[i]), p(...pts[i + 1]), color);
      stroke([...pts, pts[0]].map(q => p(q[0], q[1], .026)), "#4a2c30", 1.5);
    };
    hide([[.95, .1], [.8, .14], [.58, .5], [.72, .56]], "#d9a870");
    hide([[.96, .2], [.72, .4], [.45, .72], [.25, .88], [.34, .98], [.58, .9], [.86, .62], [1.02, .34]]);
    hide([[.27, .85], [.14, .2], [.25, .18], [.42, .75]]);
    hide([[.2, .84], [.18, 1.02], [.3, 1.12], [.45, 1.05], [.46, .9], [.34, .8]], "#e2a868");
    stroke([p(.99, .3, .03), p(1.08, .2, .03), p(.97, .1, .03), p(.7, .12, .03)], "#e2a868", 5);
  }
}

function walls(art) {
  for (const [side, edge] of [[-1, left + .06], [1, right - .06]]) {
    let y = floor;
    rows.forEach((h, row) => {
      const long = reach[(side + 1) / 2][row], count = Math.max(1, Math.ceil(long / 3.1));
      for (let i = 0; i < count; i++) {
        const a = edge + side * long * i / count, b = edge + side * long * (i + 1) / count;
        const stagger = i && i < count ? side * (row % 2 ? .45 : -.45) : 0;
        const next = i + 1 < count ? side * (row % 2 ? .45 : -.45) : 0;
        blockCourses(art, { x0: Math.min(a + stagger, b + next), x1: Math.max(a + stagger, b + next),
          base: y, heights: [h], z, depth: 1.2, turn: i + row, tones: row < 3 ? ochre : undefined });
      }
      y += h;
    });
  }
}

function brazier({ block, quad, stroke }, x, at) {
  block(x, floor, at, .34, .72, .34, "#4d3540", "#8a6258", "#35222c");
  block(x, floor + .72, at, .62, .2, .62, "#5c3c34", "#c9853f", "#3d2626");
  for (const [dx, w, h, color] of [[-.13, .15, .5, "#ff8a2e"], [.1, .17, .66, "#ffb447"], [-.01, .11, .42, "#ffe08a"]]) {
    const y = floor + .92;
    quad([x + dx - w, y, at + .02], [x + dx + w, y, at + .02], [x + dx + w * .2, y + h, at], [x + dx - w * .1, y + h * .8, at], color, 4);
  }
  stroke([[x - .31, floor + .92, at + .32], [x + .31, floor + .92, at + .32]], "#ffd07a", 3);
}

export function lionGate(art, closed, night, vessel) {
  const { block, quad, stroke } = art;
  walls(art);
  greatFrame(art, { x: cx, width, height, jamb, lintel, reach: .4, z: z + .17, depth: 1.35, base: floor, tones: ochre });
  const scale = 1.75, courses = [.95, .9, .85];
  courses.reduce((y, h, row) => {
    const gap = 1.22 * scale * (1 - (y + h / 2 - crown) / (1.55 * scale)) + .12;
    for (const s of sides) {
      const edge = cx + s * (half + jamb), tip = cx + s * gap;
      blockCourses(art, { x0: Math.min(edge, tip), x1: Math.max(edge, tip), base: y, heights: [h], z: z - .02, depth: 1.1, turn: row });
    }
    return y + h;
  }, crown);
  lions(art, cx, crown + .03, scale, z - .04);
  const bronze = "#2c3d38", bronzeLit = "#4c6256", bronzeSide = "#1f2b2b";
  if (closed) {
    const back = z - .38, door = 1.34, lift = 2.3;
    for (const s of sides)
      block(cx + s * (half + door / 2) / 2, floor, back - .1, half - door / 2 + .02, lift, .14, bronze, bronzeLit, bronzeSide);
    block(cx, floor + lift, back - .1, width, height - lift, .14, bronze, bronzeLit, bronzeSide);
    for (let i = -3; i <= 3; i++) {
      const x = cx + i * half / 4;
      stroke([[x, Math.abs(x - cx) < door / 2 ? floor + lift : floor, back - .024], [x, floor + height, back - .024]], i ? "#172422" : "#101a1a", i ? 2.2 : 5);
    }
    for (const y of [2.3, height - .5]) {
      for (const s of sides) block(cx + s * (half + door / 2) / 2, floor + y - .11, back - .02, half - door / 2, .22, .03, "#3f4a3a", "#7d8a5c");
      for (let x = door / 2 + .22; x < half - .12; x += .34)
        for (const s of sides) block(cx + s * x, floor + y - .07, back - .005, .14, .14, .05, "#7a7048", "#b3a066", "#3f3d35");
    }
    smallDoor(art, { x: cx, base: floor, z: back + .14, width: door - .2, height: 2.02, open: false, night });
  } else {
    for (const s of sides) {
      const hinge = cx + s * (half - .06), edge = cx + s * (half - .34);
      const at = (t, y) => [hinge + (edge - hinge) * t, y, z - .63 - 1.25 * t];
      quad(at(0, floor), at(1, floor), at(1, floor + height - .06), at(0, floor + height - .06), s < 0 ? bronzeLit : bronze);
      for (const y of [floor + 1.1, floor + height - .9]) stroke([at(0, y), at(1, y)], "#7a7048", 6);
      stroke([at(1, floor), at(1, floor + height - .06)], "#101a1a", 3);
    }
    emberCurtain(art, { x: cx, base: floor, z: z - .5, height: 3.3, width: half - .04, left: [1.02, 1.16, 1.24, 1.28, 1.3, 1.32, 1.33, 1.34, 1.36], right: [1.0, 1.14, 1.2, 1.27, 1.31, 1.33, 1.34, 1.35, 1.37] });
  }
  quad([cx - 1.3, .657, z - 1.4], [cx + 1.3, .657, z - 1.4], [cx + 2.3, .657, z + 2.4], [cx - 2.3, .657, z + 2.4], "#c47a45");
  quad([cx - .8, .66, z - 1.4], [cx + .8, .66, z - 1.4], [cx + 1.3, .66, z + 1.6], [cx - 1.3, .66, z + 1.6], "#ee9c50");
  for (const s of sides) brazier(art, cx + s * (half + .42), z + .95);
  greatSteps(art, { x: right - .9, side: 1, base: floor, rise: .5, run: .54, count: 7, end: right + 2.9, back: z - .2, front: z + 1.1,
    flight: { rise: .5 / 3, width: .28, from: .62 } });
  greatJarHome(art, { x: left - .92, base: floor, z: z + .5, radius: .8, height: 1.9, night });
  washLine(art, [left - .02, floor + 2.86, z + .24], [left - 1.9, floor + 2.62, z + .52]);
  const ledge = left - .55;
  ladder(art, { x: ledge + .2, base: floor + 2.0, z: z + .3, height: 1.95, lean: .1 });
  block(ledge - .05, floor + 3.88, z + .1, 1.0, .09, .3, "#a5603a", "#d99456", "#6f3d30");
  for (const [x, y, v, size] of [[left - 1.95, 0, z + .82, .62], [right + .5, 1, z + .82, .36], [ledge - .36, 3.97, z + .12, .34],
    [ledge - .06, 3.97, z + .14, .24], [left - 1.6, 3.7, z + .14, .3], [right + .9, 4, z + .14, .24]]) vessel(x, floor + y, v, size);
  brokenPillar(art, { x: -4.4, base: floor, z: -4, radius: .3, height: 4.6 });
}
