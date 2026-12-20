const gold = "#f8bb61", cedar = "#713832", ink = "#372638", linen = "#ffe0a7";
const half = 5.12;
const beam = x => 1.87 * Math.sqrt(Math.max(0, 1 - Math.abs(x / half) ** 2.8));
const boards = ["#bd7750", "#cd8959", "#b96f48", "#d39560"];

function hull({ quad, stroke, triangle }, paint, gate) {
  const rim = x => .97 + .58 * (x / half) ** 4;
  const sections = 32;
  for (let i = 0; i < sections; i++) {
    const a = half * (2 * i / sections - 1), b = half * (2 * (i + 1) / sections - 1);
    const mid = (a + b) / 2;
    const plank = (x, k) => [x, .65, beam(x) * k / 7];
    for (let k = -7; k < 7; k++) {
      quad(plank(a,k), plank(b,k), plank(b,k+1), plank(a,k+1), boards[(k + 7 + Math.floor(i / 9)) % 4]);
      if ((i + k * 3) % 9 === 0) stroke([plank(a,k), plank(a,k+1)], cedar, .72);
    }
    for (const sign of [-1, 1]) {
      const open = gate === "side" && sign > 0 && Math.abs(mid + .9) < .83 ||
        gate === "bow" && mid > 3.85 || gate === "stern" && mid < -3.85;
      const edge = (x, h, width = 1) => [x * (1 - .19 * Math.max(0, .49-h)), h, sign * beam(x) * width];
      const rail = (x, dy = 0) => edge(x, (open ? .65 : rim(x)) + dy);
      const band = (lo, hi, color) => quad(lo(a), lo(b), hi(b), hi(a), color);
      band(x => [x * .77, -.53, 0], x => edge(x, .04, .83), ink);
      band(x => edge(x, .04, .83), x => edge(x, .39, .96), i % 2 ? cedar : "#823d31");
      band(x => edge(x, .39, .96), x => edge(x, .49), gold);
      band(x => edge(x, .49), x => rail(x, -.06), paint);
      band(x => rail(x, -.06), x => rail(x), gold);
      if (open) continue;
      const inner = x => edge(x, rim(x), .95);
      band(x => rail(x), inner, linen);
      band(inner, x => edge(x, .65, .95), cedar);
      stroke([rail(a), rail(b)], ink, 1.45);
      if (i % 2) triangle(rail(a, -.1), rail(b, -.1), edge(mid, rim(mid) - .25, 1.012), linen);
    }
  }
  for (let k = -6; k <= 6; k++) stroke(Array.from({ length: sections + 1 }, (_, i) => {
    const x = half * (2 * i / sections - 1);
    return [x, .654, beam(x) * k / 7];
  }), "#855039", .84);
}

function carving({ quad, stroke, triangle }, side, paint) {
  const point = (x, y, z = 0) => [side * x, y, z];
  const spine = [[4.79,1.17],[5.12,1.29],[5.39,1.69],[5.33,1.97],[5.07,2.11],[4.82,2.05],[4.68,1.88]];
  const outer = spine.map(([x,y]) => point(x,y));
  const inner = [[4.73,1.28],[4.91,1.53],[5.13,1.75],[5.12,1.86],[5,1.96],[4.83,1.95],[4.68,1.88]].map(([x,y]) => point(x,y));
  for (let i = 1; i < spine.length; i++) quad(outer[i-1],outer[i],inner[i],inner[i-1],paint);
  stroke(outer, gold, 4);
  stroke(inner, cedar, 2);
  triangle(point(5.18,2.03), point(5.32,1.86), point(5.54,2.28), gold);
  stroke([point(5.25,1.76,.02), point(5.25,1.84,.02)], linen, 5);
}

function rig({ quad, triangle, block, stroke, turn }, scylla, paint, moored) {
  const x = -1.98, z = -1.06, height = moored ? 1.62 : 2.38;
  turn(x, .65, z, [[0,.18],[.16,.18,gold],[.2,.12],[4.36,.068],[4.47,.096,gold]], [cedar, ink, "#9a593a"], 9);
  block(x, 4.35, z, 5.65, .11, .14, cedar, gold);
  for (const side of [-1, 1])
    stroke([[x + side * 2.67, 4.4, z], [x, 5, z], [side * 3.74, 1.03, -.96]], ink, 2.3);
  for (const h of [1.02, 1.15, 3.81, 4.04, 4.46])
    stroke([[x-.12,h,z+.09],[x+.12,h+.04,z+.09]], gold, 2.4);
  for (const s of scylla ? [0, .19] : [0]) {
    const pennant = (u, v) => [x + 1.54*u, 5.1 - s - v + .13*Math.sin(u*5), z+.12*u];
    triangle(pennant(0,0), pennant(.53,.08), pennant(0,scylla ? .17 : .35), paint);
    triangle(pennant(0,scylla ? .17 : .35), pennant(.53,.08), pennant(1,.18), paint);
  }
  const cloth = (u, v) => [
    x + (u - .5) * (5.28 - v * .42) + v * .24,
    4.36 - height * v - .16 * Math.sin(u * Math.PI) * v,
    z + .18 + (.48 + .04*Math.cos(u * Math.PI * 16)) * Math.sin(v * Math.PI) + .21*v,
  ];
  for (let i = 0; i < 16; i++) {
    const a = i / 16, b = (i + 1) / 16;
    for (let j = 0; j < 10; j++) {
      const c = j / 10, d = (j+1) / 10;
      const edge = i === 0 || i === 15 || j === 9;
      quad(cloth(a,c), cloth(b,c), cloth(b,d), cloth(a,d), edge ? gold : i % 2 ? paint : scylla ? "#c64734" : "#24747b", 9);
    }
    stroke([cloth(a,1),cloth(b,1)], linen, 2);
    if (i % 2 === 0) stroke(Array.from({ length: 11 }, (_, j) => cloth(a,j/10)), ink, 1);
  }
  const motif = (u, v) => {
    const p = cloth(u, v);
    p[2] += .055;
    return p;
  };
  if (scylla) {
    for (let i = 0; i < 6; i++) {
      const u = .15 + .12*i, v = i === 2 || i === 3 ? .8 : .66;
      const tip = motif(u+.084,v);
      triangle(motif(u,.22), motif(u+.1,.22), motif(u+.018,.47), linen);
      triangle(motif(u+.018,.47), motif(u+.1,.22), tip, linen);
    }
  } else {
    const spiral = (i, width) => {
      const a = i * Math.PI / 16, r = .027 + i * .0039 + width;
      return motif(.5 + r * Math.cos(a) * height / 5, .46 + r * Math.sin(a));
    };
    for (let i = 0; i < 75; i++)
      quad(spiral(i,0), spiral(i+1,0), spiral(i+1,.066), spiral(i,.066), linen);
  }
}

export function twinShip(art, g, { id, night, berth }) {
  const scylla = id === "greek-scylla", paint = scylla ? "#9e2d36" : "#12465a";
  const gate = berth?.[0] < 0 ? "stern" : berth?.[0] > 0 ? "bow" : berth ? "side" : null;
  hull(art, paint, gate);
  if (gate !== "stern") carving(art, -1, paint);
  if (gate !== "bow") carving(art, 1, paint);
  rig(art, scylla, paint, !!berth);
  for (const x of [-3.58, 3.58]) {
    const z = -1.09;
    art.turn(x, .65, z, [[0,.1],[.75,.07],[.79,.16,gold],[1.07,.13,night ? "#fff399" : "#db9047"],[1.19,.04,ink]], [cedar], 8);
    if (night) g.light(x, 1.58, z, .87);
  }
  if (berth) return;
  art.quad([-24,.12,10], [24,.12,10], [24,.12,-24], [-24,.12,-24], night ? "#163243" : "#22586a");
  for (let i = 0; i < 92; i++) {
    const x = art.roll() * 30 - 15, z = art.roll() * 22 - 17;
    art.stroke([[x,.14,z], [x+.56,.14,z+.05], [x+1.4,.14,z]], night ? "#3d6476" : "#7fb3b8", 1.3);
  }
}
