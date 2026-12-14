import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";
import { lookingGlass } from "./looking-glass.mjs";

const ink = "#291c2b",
  edge = "#48242e",
  brass = "#d58b43",
  gold = "#ffe8a6";
const board = ["#995237", "#985336", "#713c2f", "#87462e", "#a86139"];
const bronze = ["#865034", "#ca7839", "#e29543", "#eeae60", "#ae5829", "#623739"];
const steel = ["#314257", "#455676", "#788492", "#263245"];
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

export function homeWorld(g, { id, seed, painting = "", night }) {
  const { block, stroke, quad, triangle, turn, roll, stone, tree } = atelier(g, samples(seed, id)("home"));
  const attic = id === "attic",
    cottage = id === "forest-cottage",
    glass = id === "glasshouse";
  const station = id === "station",
    rear = id === "behind-station",
    belfry = id === "belfry";
  const open = painting.includes("staff-open"),
    lit = painting.includes("attic-lit");
  const indoor = cottage || attic;
  const plank = (x, y, z, w, h, d) =>
    block(x, y, z, w, h, d, board[Math.floor(5 * roll())], brass, edge, 1);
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
    stroke(
      [
        [x, y + 0.53, z],
        [x, 4.65, z],
      ],
      ink,
      2.8,
    );
    bright(x, y, z, 0.32, 0.5, 0.32, "#ffdb79");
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
  function rib(a, b, radius, color, tag = 0) {
    const [x, y, z] = a, [u, v, w] = b;
    const scale = radius / Math.hypot(u - x, v - y);
    const dx = (v - y) * scale, dy = (x - u) * scale;
    quad([x-dx,y-dy,z], [x+dx,y+dy,z], [u+dx,v+dy,w], [u-dx,v-dy,w], color, tag);
  }
  function fan(x, y, z, w, h) {
    const at = (t, r = 1, d = 0) => [x+w*r*Math.cos(Math.PI*t), y+h*r*Math.sin(Math.PI*t), z+d];
    for(let i=0;i<36;i++){
      const a=i/36,b=(i+1)/36;
      quad(at(a),at(b),at(b,1.13),at(a,1.13),edge);
      quad(at(a),at(b),at(b,1,-.24),at(a,1,-.24),brass);
      if(i%4===0)rib(at(a,.07),at(a),.026,edge);
    }
    for (const r of [.39,1.07])stroke(arc(36,t=>at(t,r,.01)),gold,2.1);
    plank(x,y-.072,z,2.16*w,.114,.26);
  }
  function platformClock(){
    const x=.71, y=3.57, z=-3.21;
    const tick=(a,r,d=0)=>[x+Math.sin(a)*r,y+Math.cos(a)*r,z+d];
    fan(1.41,4.16,-3.42,1.91,1.24);
    block(x,4,z-.09,.079,.42,.083,ink);
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30,b=(i+1)*Math.PI/30;
      quad(tick(a,.48),tick(b,.48),tick(b,.48,-.26),tick(a,.48,-.26),bronze[i%6]);
      quad(tick(a,.48),tick(b,.48),tick(b,.412),tick(a,.412),edge);
      triangle([x,y,z-.012],tick(a,.415,-.012),tick(b,.415,-.012),gold,6);
      if(i%5===0)rib(tick(a,.326),tick(a,.397),.014,ink,6);
      else stroke([tick(a,.372),tick(a,.398)],edge,1.28);
    }
    rib(tick(0,0,.02),tick(-1.14,.213,.02),.021,ink,6);
    rib(tick(0,0,.022),tick(.34,.31,.022),.013,ink,6);
    stroke(arc(48,t=>tick(2*Math.PI*t,.456,.01)),brass,2.4);
  }
  function window(x, y, z, w, h) {
    block(x, y, z, w, h, 0.11, "#456b80");
    for (let j = 0; j <= 4; j++) plank(x + w * (j / 4 - 0.5), y, z + 0.12, 0.082, h, 0.18);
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
  for (let i = 0; i < 21; i++) {
    const z = 2.82 - i * 0.38;
    block(0, 0.47, z, 20, 0.18, 0.371, edge, belfry || rear ? steel[i % 3] : board[i % 5], ink);
    for (let j = 0; j < 19; j++) {
      const x = roll() * 10 - 5,
        a = z + roll() * 0.31 - 0.16;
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
  if (indoor || station || rear) {
    const x = station ? -5.33 : 0;
    for (let i = 0; i < 24; i++)
      block(
        x,
        0.61 + i * 0.247,
        rearWall,
        station ? 9 : 23,
        0.243,
        0.28,
        cottage ? ["#496773", "#456173", "#385368"][i % 3] : board[i % 5],
        edge,
        ink,
        1,
      );
    for (let i = -3; i <= 3; i++) if (!station || i < 0) post(i * 2.55, rearWall + 0.29);
    for (let j = 0; j < 4; j++) {
      const z = rearWall + j * 1.43;
      if (station && j > 1) break;
      plank(0, 4.35, z, 20, 0.32, 0.36);
      for (const s of [-1, 1]) {
        const p = s * 3.52;
        post(p, z);
        quad([0, 5.8, z], [p, 3.8, z], [p, 4.09, z], [0, 6.16, z], edge);
      }
    }
  }
  if (station) {
    platformClock();
    for(const d of [-1,1]){
      const x=1.38+d*1.28;
      for(let i=0;i<12;i++){
        const z=-5.8-i*1.45;
        block(x,.36,z,.076,.42,.076,steel[1]);
        if(i%3===0){
          block(x+d*.39,.36,z,.11,3.84,.11,ink);
          block(x+d*.39,3.72,z,.93,.088,.1,steel[0]);
          stroke(arc(16,t=>[x+d*.53,3.83-.45*Math.sin(Math.PI*t),z-4.35*t]),ink,2.05);
          bright(x+d*.39,3.48,z,.16,.24,.16,gold);
        }
      }
    }
    for(let i=0;i<11;i++){
      const x=-3.28-.28*i, y=.65+.297*i;
      plank(x,y,-2.98,.35,.17,1.41);
      block(x,y+.13,-2.32,.052,1.07,.052,edge);
    }
    rib([-3.28,1.84,-2.32],[-6.1,4.83,-2.32],.062,edge);
    for(let j=0;j<4;j++)plank(-2.86,1.16+j*.134,-2.17,3.15,.115,.081);
    for(const x of [-4,-1.72])plank(x,.8,-2.21,.14,.91,.13);
    for(let j=0;j<12;j++){
      const x=-3.38+j*.246;
      stroke([[x,1.08,-2.13],[x,1.096,-1.57]],gold,1.1);
    }
    for(let i=0;i<28;i++)block(1.41+(i-14)*.364,.652,-4.14,.281,.015,.077,brass);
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
        block(
          i * 0.66 + (j % 2) * 0.33,
          0.65 + j * 0.31,
          -2.91,
          0.64,
          0.295,
          0.27,
          steel[(i + 12 + j) % 4],
        );
    const door = open ? "#ffd275" : "#226480";
    block(x, 0.64, -2.54, 2.14, 1.99, 0.32, door, door, door, open ? 4 : 0);
    const rim = (t, r) => [x + Math.cos(Math.PI * t) * r, 2.63 + Math.sin(Math.PI * t) * r, -2.38];
    for (let j = 0; j < 24; j++) {
      triangle([x, 2.62, -2.38], rim(j / 24, 1.07), rim((j + 1) / 24, 1.07), door, open ? 4 : 0);
      quad(
        rim(j / 24, 1.07),
        rim((j + 1) / 24, 1.07),
        rim((j + 1) / 24, 1.26),
        rim(j / 24, 1.26),
        bronze[j % 6],
      );
    }
    for (const s of [-1, 1]) {
      plank(x + s * 1.15, 0.65, -2.52, 0.19, 2, 0.32);
      bright(x + s * 0.23, 2.61, -2.35, 0.079, 0.137, 0.075, "#65eafa");
    }
    stroke(
      arc(20, (t) => [x + (t - 0.5) * 0.83, 2.34 - 0.21 * Math.sin(Math.PI * t), -2.34]),
      "#68e5ff",
      6,
    );
    block(-1.36, 1.87, -2.32, 0.45, 0.51, 0.22, brass, gold);
    stroke(
      arc(24, (t) => [-1.36 + 0.15 * Math.cos(t * Math.PI), 2.37 + 0.246 * Math.sin(t * Math.PI), -2.31]),
      gold,
      6.7,
    );
    stroke(
      [
        [-1.61, 1.87, -2.39],
        [-1.94, 4.15, -2.39],
      ],
      ink,
      3,
    );
    lantern(2.78, 2.65, -2.33);
  }
  if (attic) {
    g.model(lookingGlass(), [-5.23, 0.41, -1.86], 1.08);
    window(1.55, 1.62, -2.69, 1.65, 1.94);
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
      bright(1.5, 1.76, -2.53, 0.79, 0.43, 0.06, "#ffc772");
      triangle([0.91, 2.21, -2.49], [1.5, 2.71, -2.49], [2.1, 2.21, -2.49], "#963d29");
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
    window(-1.64, 1.96, -2.68, 2.15, 1.85);
    block(1.54, 0.65, -2.47, 2.3, 2, 0.89, edge);
    block(1.54, 0.66, -1.98, 1.6, 1.64, 0.12, ink);
    for (let j = 0; j < 6; j++) {
      const x = 1.04 + 0.17 * j;
      triangle(
        [x, 0.66, -1.87],
        [x + 0.34, 0.66, -1.87],
        [x + 0.21, 0.97 + roll() * 0.87, -1.04],
        j % 2 ? "#ff7b36" : gold,
        4,
      );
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
    turn(
      -2.32,
      1.27,
      -1.21,
      [
        [0, 0.23],
        [0.18, 0.36],
        [0.35, 0.3],
        [0.47, 0.11],
        [0.52, 0.01],
      ],
      steel,
    );
    stroke(
      arc(21, (t) => [-2.32 + 0.31 * Math.cos(t * Math.PI), 1.48 + 0.64 * Math.sin(t * Math.PI), -1.21]),
      ink,
      4,
    );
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
    lantern(-0.26, 3.11, -1.71);
  }
  if (glass || belfry) {
    for (let i = -6; i <= 6; i++) {
      const x = i * 1.61;
      block(x, 0.64, -3.27, 0.12, 5.4, 0.12, steel[0], brass, ink);
      quad(
        [x, 3.7, -3.24],
        [x + 0.08, 3.7, -3.24],
        [x * 0.86 + 0.08, 5.8, -0.34],
        [x * 0.86, 5.8, -0.34],
        ink,
      );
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
    if (glass) {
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
        const k = i % 6 ? "#142e49" : "#eb9c48";
        stone(x, y, z, 0.29, 0.2, 0.12, [k, k, k]);
        triangle([x - 0.123, y + 0.11, z], [x - 0.41, y + 0.23, z], [x - 0.41, y - 0.018, z], k);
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

