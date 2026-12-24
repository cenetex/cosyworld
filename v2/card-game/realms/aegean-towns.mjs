import { blockCourses, greatFrame, greatSteps, smallDoor, ladder, greatJarHome, washLine, brokenPillar } from "./monument-kit.mjs";
import { grounds, ground } from "./aegean-ground.mjs";
import { landmark } from "./aegean-marks.mjs";
import { court } from "./aegean-courts.mjs";
import { columnTown } from "../landscape/column-town.mjs";
const sides = [-1, 1];
const lime = "#ffebc4", gold = "#efb755", ink = "#352a3e", clay = "#b0553e", cedar = "#78423b";
const ochre = "#d68833", lapis = "#20558b", copper = "#509285", fig = "#763d60", plum = "#4e344e";

function roof({ block, quad, triangle, stroke }, x, y, z, width, depth, rise, tile, plaster) {
  const peak = d => [x, y + rise, z + d];
  const corner = (s,d) => [x + s * width / 2, y, z + d];
  const f = depth / 2;
  for (const s of sides) {
    triangle(corner(-1, s*f), peak(s*f), corner(1, s*f), plaster);
    quad(corner(s,-f), corner(s,f), peak(f), peak(-f), s > 0 ? tile : cedar);
    for (let i = 0; i < 10; i++) {
      const d = f - i * depth / 10;
      stroke([corner(s,d), peak(d)], i % 3 ? cedar : gold, 1.3);
    }
    block(x, y-.11, z+s*f, width+.1, .11, .13, tile, gold);
  }
  stroke([corner(-1,f), peak(f), corner(1,f)], lime, 3.8);
  for (const s of [-1, 0, 1]) {
    const [a, b, c] = s ? corner(s,f) : peak(f);
    triangle([a-.12,b,c+.08], [a+.12,b,c+.08], [a,b+.32,c+.08], "#e2995a");
  }
  for (const s of sides) for (let i = 1; i < 7; i++) {
    const t = i / 7, a = x + s * width / 2 * (1-t), b = y + rise * t, c = z + f + .03;
    stroke([[a, b - .03, c], [a, b + .09, c]], i % 2 ? "#e2995a" : "#8e3f39", 5);
  }
  stroke([corner(-1,f), peak(f), corner(1,f)].map(([a,b,c]) => [a, b - .09, c + .02]), ink, 2.4);
}

function seat({ block }, x, z, paint, width = 1.82) {
  for (const s of sides) block(x+s*width*.34,.65,z,.19,.36,.43,cedar);
  block(x,1,z,width,.17,.54,paint,lime);
  block(x,1.06,z+.27,width,.025,.018,gold);
}

function gate({ block, stroke }, z, closed, paint, metal) {
  for (const s of sides) {
    block(1.18*s,.65,z,.32,2.63,.76,paint,lime,ink);
    for (const h of [1.06,2.64]) block(1.18*s,h,z,.36,.13,.83,metal);
  }
  block(0,3.23,z,3.41,.36,1.08,paint,lime,ink);
  if (!closed) return;
  for (let i=0;i<12;i++) block((i-5.5)*.17,.65,z,.165,2.58,.14,i%2 ? paint : cedar);
  for (const s of sides) for (const h of [1.06,2.64]) {
    block(.52*s,h,z+.09,.98,.14,.06,metal,gold);
    for (let i=0;i<4;i++) {
      const x = s*(.16+.24*i);
      stroke([[x,h+.04,z+.123],[x,h+.1,z+.123]],lime,3.1);
    }
  }
}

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

function mycenae(art, closed, night, vessel) {
  const { block, quad, stroke } = art;
  const F = .65, H = 5.2, W = 3.1, z = -3.12, cx = -.75, jamb = .9, half = W / 2, lintel = 1.35, crown = F + H + lintel;
  const left = cx - half - jamb, right = cx + half + jamb;
  const heights = [1.45, 1.75, 1.3, 1.7, 1.45, 1.6];
  const ends = [[-5.25, -5.25, -4.7, -5.0, -4.0, -3.6], [5.25, 4.9, 5.05, 4.2, 4.45, 3.3]];
  for (const [side, inner] of [[0, left + .06], [1, right - .06]]) {
    let y = F;
    heights.forEach((h, i) => {
      const end = ends[side][i];
      blockCourses(art, { x0: side ? inner : end, x1: side ? end : inner, base: y, heights: [h], z, depth: 1.2, turn: i + side });
      y += h;
    });
  }
  greatFrame(art, { x: cx, width: W, height: H, jamb, lintel, reach: .4, z: z + .17, depth: 1.35, base: F });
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
    const back = -3.5, door = 1.34, lift = 2.3;
    for (const s of sides)
      block(cx + s * (half + door / 2) / 2, F, back - .1, half - door / 2 + .02, lift, .14, bronze, bronzeLit, bronzeSide);
    block(cx, F + lift, back - .1, W, H - lift, .14, bronze, bronzeLit, bronzeSide);
    for (let i = -3; i <= 3; i++) {
      const x = cx + i * half / 4;
      stroke([[x, Math.abs(x - cx) < door / 2 ? F + lift : F, back - .024], [x, F + H, back - .024]], i ? "#172422" : "#101a1a", i ? 2.2 : 5);
    }
    for (const y of [2.3, H - .5]) {
      for (const s of sides) block(cx + s * (half + door / 2) / 2, F + y - .11, back - .02, half - door / 2, .22, .03, "#3f4a3a", "#7d8a5c");
      for (let x = door / 2 + .22; x < half - .12; x += .34)
        for (const s of sides) block(cx + s * x, F + y - .07, back - .005, .14, .14, .05, "#7a7048", "#b3a066", "#3f3d35");
    }
    smallDoor(art, { x: cx, base: F, z: back + .14, width: door - .2, height: 2.02, open: false, night });
  } else {
    for (const s of sides) {
      const hinge = cx + s * (half - .06), edge = cx + s * (half - .34);
      const at = (t, y) => [hinge + (edge - hinge) * t, y, -3.75 - 1.25 * t];
      quad(at(0, F), at(1, F), at(1, F + H - .06), at(0, F + H - .06), s < 0 ? bronzeLit : bronze);
      for (const y of [F + 1.1, F + H - .9]) stroke([at(0, y), at(1, y)], "#7a7048", 6);
      stroke([at(1, F), at(1, F + H - .06)], "#101a1a", 3);
    }
    quad([cx - .55, .657, -4.6], [cx + .55, .657, -4.6], [cx + .95, .657, -2.05], [cx - 1.0, .657, -2.05], "#c47a45");
    quad([cx - .34, .66, -4.6], [cx + .34, .66, -4.6], [cx + .52, .66, -2.5], [cx - .55, .66, -2.5], "#ee9c50");
  }
  greatSteps(art, { x: cx + half - .36, side: 1, base: F, rise: .5, run: .54, count: 7, end: 5.0, back: z - .2, front: -2.02,
    flight: { rise: .5 / 3, width: .28, from: .62 } });
  for (const [x, r] of [[5, .28], [4.75, .18]]) block(x, F, -1.55, r * 1.6, r, r, "#51434d", "#83706c", "#382d3b");
  greatJarHome(art, { x: left - .92, base: F, z: -2.62, radius: .8, height: 1.9, night });
  washLine(art, [left - .02, F + 2.86, z + .24], [left - 1.9, F + 2.62, -2.6]);
  washLine(art, [right - .1, F + 3.16, z + .24], [3.55, F + 3.42, -2.05], .36);
  const ledge = left - .55;
  ladder(art, { x: ledge + .2, base: F + 2.0, z: z + .3, height: 1.95, lean: .1 });
  block(ledge - .05, F + 3.88, z + .1, 1.0, .09, .3, "#a5603a", "#d99456", "#6f3d30");
  for (const [x, y, v, size] of [[cx - .9, 0, -2.5, .46], [cx - 1.18, 0, -2.8, .28], [left - 1.95, 0, -2.3, .62], [cx + half + .5, 1, -2.3, .36],
    [ledge - .36, 3.97, z + .12, .34], [ledge - .06, 3.97, z + .14, .24], [-3.7, 3.7, z + .14, .3], [3.1, 4, z + .14, .24]]) vessel(x, F + y, v, size);
  brokenPillar(art, { x: -4.5, base: F, z: -.7, radius: .3, height: 4.6 });
  for (let row = 0; row < 5; row++) for (let i = -4; i < 4; i++) {
    const x = i * 1.6 + (row % 2) * .8;
    block(x + .8, .4, 4.05 + row * 1.3, 1.59, .25, 1.29, "#4c3f4a", (i + row) % 3 ? "#8a6a68" : "#7c5f62", "#382d3b");
  }
  quad([-4.9, .655, .75], [-1.0, .655, 1.3], [-.4, .655, 3.4], [-5.2, .655, 3.4], "#66505a");
  quad([-1.0, .655, 1.3], [1.1, .655, 1.05], [2.0, .655, 3.4], [-.4, .655, 3.4], "#715a5c");
  quad([1.1, .655, 1.05], [5.2, .655, .5], [5.2, .655, 3.4], [2.0, .655, 3.4], "#66505a");
}

function argos(art, name, closed) {
  const { block, column, tree, stroke } = art;
  const palace = name === "argos-palace", shore = name === "argos-sanctuary";
  const h = palace ? 3.88 : 3.32;
  if (shore) gate(art,-3.91,closed,cedar,ochre);
  if (palace) {
    art.room(0,.62,-4.5,8.62,h-.38,2,[[0,.03,2.1,2.69],...sides.flatMap(s => art.panes(s*2.88,2.85,3).map(([u,v,a,b]) => [u,v+.03,a,b]))],{ wall: "#eab583", side: "#a8674a", top: clay, inside: () => art.hearth(0,.656,-5.85,1.2) });
    for (const s of sides) art.facade(s*2.88, .65, -4.5, 2.85, 3.0, { pier: "#ffdcae", band: "#bd4f38", open: true });
    gate(art,-4.12,false,"#e8a878",gold);
    roof(art,0,h+.21,-4.28,9.26,2.3,.69,clay,ochre);
  }
  if (!shore) tree(1.68,.65,-6.72,1.36);
  block(0,h,-3.98,9.12,.22,1.75,ochre,lime,cedar);
  for (const s of sides) {
    block(3.73*s,h,-2.24,1.66,.22,2.01,ochre,lime,cedar);
    for (const x of [1.65,3.16,4.33]) column(s*x,.65,-3.24,h-.65,.15);
    for (const x of [3.16,4.33]) column(s*x,.65,-1.49,h-.65,.15);
    for (let i=0;i<2;i++) {
      const x=s*(2.36+i*.37), z=-2.74+i*.65;
      seat(art,x,z,ochre,1.41);
      block(x+s*.69,.65,z,.14,.82,.57,clay,lime);
      stroke([[x-.46,1.169,z],[x,1.175,z+.05],[x+.35,1.17,z]],gold,2.4);
    }
  }
}

function vine({ triangle, roll }, x, y, i) {
  const fan = (u, v, z, r, color) => {
    const at = k => [u+r*Math.cos(k*Math.PI/4), v+r*.82*Math.sin(k*Math.PI/4), z];
    for (let k=0;k<8;k++) triangle([u,v,z+.02], at(k), at(k+1), color, 2);
  };
  for (let j=0;j<4;j++)
    fan(x+(roll()-.5)*.42, y-roll()*.24, -2.2+j*.014, .1+.07*roll(), ["#14281f","#1d3527","#27442d","#20392a"][j]);
  if (i%3) return;
  const u = x+(roll()-.5)*.2;
  for (let row=0;row<4;row++) for (let k=0;k<4-row;k++)
    fan(u+(k-(3-row)/2)*.075, y-.3-row*.07, -2.13+row*.004, .047, (row+k)%2 ? "#5c2f5e" : "#7b4174");
}

function ashlar({ block, quad }, x, y, z, w, h, d, paint, lit, shade) {
  block(x, y, z, w, h - .07, d, paint, paint, shade);
  const at = (u, v, c) => [x + u * (w / 2 - c), y + h - .07 + v, z + d / 2 - c];
  quad(at(-1,0,0), at(1,0,0), at(1,.07,.07), at(-1,.07,.07), lit);
  quad(at(-1,.07,.07), at(1,.07,.07), [x+w/2-.07,y+h,z-d/2], [x-w/2+.07,y+h,z-d/2], lit);
}

function eleusis(art, lower, closed) {
  const { block, turn, stroke, triangle, facade } = art;
  const bronze = "#b57341";
  for (const s of sides) {
    block(s*3.16,.61,-3.52,3.7,2.84,1.39,plum,"#8c5460",ink);
    block(s*3.72,.61,-2.3,1.9,.52,1.3,"#724351",bronze,plum);
    block(s*3.38,.61,-1.94,2.57,.3,.5,plum,bronze);
    const paint = { pier: "#c08a6c", band: "#8e3a3e" };
    facade(s*3.66, .65, -2.82, 2.68, 2.72, paint);
    block(s*3.38,.91,-1.94,2.64,.07,.54,"#c08a6c","#f1c99a",bronze);
    const x = s*1.99;
    block(x,1.21,-2.79,.81,1.8,.12,ink);
    for (const u of [-.45,.45]) block(x+u,1.17,-2.68,.083,1.85,.24,bronze);
    turn(x,1.19,-2.53,[[0,.23],[.15,.25],[.26,.07],[.84,.1],[.96,.36],[1,.32],[1,0]], [bronze,gold],12);
    for (let i=-3;i<=3;i++) {
      const u=x+i*.064;
      triangle([u-.084,2.19,-2.47],[u+.049,2.51+.22*Math.cos(i),-2.47],[u+.084,2.19,-2.47],i%2 ? "#ff8e31" : "#ffe79c",4);
    }
  }
  block(0,3.37,-3.52,10.1,.22,1.69,bronze,gold);
  roof(art,0,3.69,-3.54,10.14,1.99,lower ? .39 : 1.14,plum,ink);
  if (!lower) for (let i=0;i<16;i++) {
    const at = (k, r) => [r*Math.sin(k*Math.PI/8), 4.17+r*Math.cos(k*Math.PI/8), -2.52];
    triangle([0,4.17,-2.52], at(i,.34), at(i+1,.34), i%2 ? gold : "#8e3a3e");
    stroke([at(i,.4), at(i+1,.4)], "#f8d09a", 2.4);
  }
  if (lower) gate(art,-3.24,closed,bronze,"#476361");
  else {
    art.room(0,.9,-3.33,2.7,2.48,2,[[0,0,1.3,2.05]],{ wall: "#8e3a3e", side: "#6b3440", inside: () => art.hearth(0,.91,-4.55,.95) });
    for (let i=0;i<3;i++) block(0,.65+i*.16,-2.95,3.31-i*.21,.16,1.59-i*.45,plum,gold);
  }
  for (let i=-6;i<6;i++) {
    const p = (u,v) => [(i+u)*.41,.658,-1.53+.46*v];
    const edge = [p(0,.08),p(.79,.08),p(.79,.68),p(.42,.68),p(.42,.42),p(.19,.42),p(.19,.92),p(1,.92),p(1,.08)];
    stroke(edge,ink,5.3);
    stroke(edge.map(([x,y,z])=>[x,y+.004,z+.006]),gold,2.4);
  }
}

function susa({ block, turn, quad, stroke }) {
  const glaze = "#1494a9", blue = "#183e69";
  for (let i=0;i<5;i++) block(0,.65+.13*i,-3.28,8.95-.3*i,.13,3.5-.46*i,ochre,lime);
  for (const s of sides) for (const x of [s*1.84,s*3.73]) {
    turn(x,1.29,-2.86,[[0,.49],[.24,.43],[.37,.27],[4.4,.21],[4.51,.36],[4.64,.29]], [glaze,"#67c1bc",blue],14);
    for (const h of [1.48,1.65,5.6]) block(x,h,-2.86,.73,.11,.73,gold);
    for (const d of sides) {
      block(x+.23*d,5.93,-2.86,.46,.36,.67,blue,glaze);
      block(x+.43*d,6.16,-2.86,.27,.32,.58,gold);
    }
  }
  block(0,6.31,-3.49,9.18,.42,2.66,blue,gold);
  block(0,1.26,-4.53,9,4.97,.26,glaze);
  for (const h of [1.51,2.52,4.44,5.54]) {
    block(0,h,-4.36,9,.62,.14,blue);
    for (let i=-9;i<=9;i++) {
      const p = (u,v)=>[i*.46+u,h+v,-4.28];
      quad(p(0,.02),p(.21,.31),p(0,.6),p(-.21,.31),glaze);
      stroke([p(0,.15),p(.12,.31),p(0,.47),p(-.12,.31),p(0,.15)],gold,3.7);
    }
  }
}

function athens(art, name, closed, vessel) {
  const { block, column, temple, tree, stroke } = art;
  const high = name === "acropolis", market = name === "athens";
  if (high) {
    temple(0,.65,-2.93,8.1,2.6,8);
    block(0,3.39,-2.59,8.16,.21,.09,lapis);
  } else {
    block(.83,0,-7.49,6.4,3.48,2.9,"#ab8983",lime);
    for (let j=0;j<3;j++) block(.83,.97+j*.72,-6.01,6.43,.16,.17,"#99696c",lime);
    for (const x of [-1.68,-.34,1.1,2.85]) art.cypress(x,.65,-5.51,2.55+art.roll());
    temple(.83,3.48,-7.45,5.03,1.91,6);
    for (let i=-4;i<=4;i++) {
      const x = i*1.14;
      if (!i || (name==="thinkery" && i===-1)) continue;
      column(x,.65,-2.81,2.46,.134);
      if (!market) {
        block(x,.65,-3.41,1.14,2.51,.21,lime);
        block(x,.65,-3.28,1.14,.66,.1,lapis);
        for (let j=0;j<3;j++) block(x,1.45+j*.43,-3.16,.96,.072,.33,cedar,gold);
        for (let j=0;j<11;j++) {
          const u=x+(art.roll()-.5)*.79;
          block(u,1.52+j%3*.43,-3.16,.074,.19+.16*art.roll(),.16,j%2 ? ochre : clay);
        }
      }
    }
    block(0,3.11,-3.21,10.12,.27,1.44,lapis,gold);
    for (let i=-11;i<=11;i++) block(i*.44,2.99,-2.53,.13,.13,.16,cedar,gold);
    roof(art,0,3.49,-3.21,10,1.45,.49,clay,lime);
    if (market) {
      for (const s of sides) {
        art.room(s*2.85,.65,-3.34,3.42,2.46,1.8,art.panes(s*2.85,3.42,2.46),{ wall: "#2a7580", side: "#174f5a" });
        art.facade(s*2.85,.65,-3.34,3.42,2.46,{ pier: "#f0b880", band: "#a8301f", open: true });
      }
      for (let i=0;i<32;i++) {
        const x = -5.12+i*.32;
        art.quad([x,3.36,-2.34],[x+.32,3.36,-2.34],[x+.32,3.9,-2.9],[x,3.9,-2.9],i%2 ? "#c65b3a" : "#a2432f");
        art.triangle([x+.04,3.37,-2.32],[x+.16,3.25,-2.32],[x+.28,3.37,-2.32],"#e2995a");
        stroke([[x,3.37,-2.32],[x,3.91,-2.89]],"#f4b47a",2.2);
      }
      stroke([[-5.12,3.91,-2.89],[5.12,3.91,-2.89]],lime,3);
    }
    for (let i=-18;i<=18;i++) stroke([[i*.26,3.14,-2.48],[i*.26,3.33,-2.48]],lime,2.6);
    if (!market) tree(-3.83,.65,-2.19,1.08);
    if (name === "demos-house") {
      art.room(0,.65,-3.3,2.4,2.46,2,[[0,0,1.5,2.2]],{ wall: "#a8574a", side: "#7a3f40", inside: () => art.hearth(0,.656,-4.6,1) });
    } else if (market) {
      for (const s of sides) {
        const x = s*2.71;
        block(x,2.51,-2.41,2.1,.09,1.24,ochre,gold);
        for (let i=-4;i<=4;i++) block(x+i*.23,2.24,-1.82,.22,.29,.08,i%2 ? ochre : lapis,lime);
      }
    }
  }
  for (const s of sides) {
    seat(art,s*2.71,-1.69,lapis);
    if (market) {
      for (const u of [-.94,.94]) block(s*2.71+u,1.06,-1.92,.082,1.48,.082,cedar);
      for (let i=0;i<4;i++) vessel(s*1.95+i*.32-.49,1.17,-2.28,.37+art.roll()*.38);
    }
  }
}

function house(art, name) {
  const { block, stroke, tree, quad, column } = art;
  const hearth = name==="trachis";
  const paint = hearth ? "#463439" : "#c46b61";
  const timber = hearth ? ink : cedar, h = hearth ? 3.47 : 3.81;
  const span = hearth ? .74 : 1;
  const low = hearth ? .65 : 1.5, tall = h - (hearth ? .7 : 1.55), wide = 3.1*span, half = 4.2*span;
  art.room(0,.65,-3.28,8.4*span,h-.65,2,[[0,0,1.4,2.28],...sides.flatMap(s => art.panes(s*2.62*span,wide,tall).map(([u,v,a,b]) => [u,low-.65+v,a,b]))],
    { wall: hearth ? "#e8b486" : lime, side: "#b0745f", top: "#b7764e", inside: () => art.hearth(0,.656,-4.6,1) });
  for (const s of sides) block(s*(half+.84)/2,.65,-3.23,half-.84,hearth ? .3 : .85,.16,paint,gold);
  roof(art,0,h,-3.08,9.17*span,4.17,hearth ? 1.8 : .89,hearth ? cedar : clay,paint);
  if (hearth) {
    art.triangle([-4.45*span,h+.05,-1.1],[4.45*span,h+.05,-1.1],[0,h+1.76,-1.1],"#d9855a");
    for (let y=.28; y<1.6; y+=.24) {
      const w = 4.45*span*(1-y/1.76);
      stroke([[-w,h+y,-1.09],[w,h+y,-1.09]],"#7f3433",4.5);
      stroke([[-w,h+y+.05,-1.08],[w,h+y+.05,-1.08]],"#f4b884",2);
    }
    stroke([[-4.5*span,h+.05,-1.07],[0,h+1.8,-1.07],[4.5*span,h+.05,-1.07],[-4.5*span,h+.05,-1.07]],lime,5);
  }
  for (const s of sides) block(s*.78,.65,-3.2,.16,2.28,.22,timber,gold);
  block(0,2.93,-3.19,2.16,.2,.36,timber,gold);
  for (const s of sides) {
    const x = s*2.32*span;
    art.facade(s*2.62*span, hearth ? .65 : 1.5, -3.2, 3.1*span, h - (hearth ? .7 : 1.55), { open: true, ...(hearth ? { pier: "#ffdcae", band: "#b9452f" }
      : { pier: cedar, band: paint, field: "#20558b" }) });
    for (const i of [-1,1]) {
      const u=x+i*1.16*span;
      if (hearth) block(u,.65,-1.41,.24,h-.65,.26,timber);
      else column(u,.65,-1.45,h-.65,.2);
    }
    if (hearth) {
      seat(art,x,-2.6,"#8e4a3c",1.5*span);
      block(x,3.17,-2.1,2.81*span,.23,2.24,timber);
    } else {
      seat(art,x,-2.35,paint);
      for (let j=0;j<8;j++) {
        const p = (k,v) => [x+(k-4)*.21,h-.11-v*(1.01+.24*Math.sin(.41*k)),-1.61+.09*Math.sin(k*1.23)];
        quad(p(j,0),p(j+1,0),p(j+1,1),p(j,1),j%3 ? lime : paint);
      }
    }
  }
  if (hearth) block(2.72*span,3.11,-3.13,1.18,2.79,.96,ink);
  else tree(4.31,.65,-1.96,.94,true);
}

function tauris({block,temple}) {
  const x=3.9, back=-10.7;
  for (let tier=0;tier<3;tier++) {
    const front=-4.4-tier*.36, y=.65+tier*.36;
    for (const s of sides) for (let i=0;i<2;i++) {
      const w=(2.35-tier*.12)/2;
      block(x+s*(.72+w*(i+.5)),y-(tier ? 0 : .65),(front+back)/2,w-.03,.36+(tier ? 0 : .65),front-back,i%2 ? "#807689" : "#8d8192","#c9bdb8","#665c74");
    }
    for (let k=0;k<2;k++)
      block(x,y-(tier ? 0 : .65),(front-.18*k+back)/2,1.42,.18*(k+1)+(tier ? 0 : .65),front-.18*k-back,"#b29d95",lime,"#8a5f58");
  }
  temple(x,1.73,-6.3,5,3.5,4,3.9);
  block(.2,.65,-3.3,1.2,.62,.7,plum);
  block(.2,1.27,-3.3,1.42,.14,.86,lime);
}

const limestone = ["#c7a27a", "#d8b78c", "#b99272", "#e3c89c", "#a88468"];
function bastion({ block, quad, stroke }, x, h, z, banner) {
  for (let i = 0; i < 7; i++) {
    const inset = i % 2 ? .04 : 0;
    block(x, .12 + i * h / 7, z, 1.71 - inset, h / 7 + .006, 1.56 - inset, limestone[(i + 5 + Math.round(x) % 5) % 5], lime, limestone[(i + 2) % 5]);
  }
  block(x, h + .12, z, 1.81, .12, 1.66, ochre, lime);
  for (let j = -1; j <= 1; j++) for (const d of [-.62, .62]) block(x + j * .6, h + .24, z + d, .36, .42, .3, limestone[(j + 4) % 5], lime);
  if (!banner) return;
  const f = z + .79, top = h - .25, low = h - 2.35;
  quad([x - .36, low, f], [x + .36, low, f], [x + .36, top, f], [x - .36, top, f], "#8e2f2c");
  quad([x - .36, low - .22, f], [x, low, f], [x + .36, low - .22, f], [x + .36, low, f], "#8e2f2c");
  block(x, top, z + .8, .92, .07, .07, cedar);
  stroke([[x - .2, low + .9, f + .01], [x, low + 1.25, f + .01], [x + .2, low + .9, f + .01], [x - .2, low + .9, f + .01]], gold, 2.4);
}
function tent({ quad, triangle, stroke, block }, x, z, w, d, h, canvas, shade) {
  const y = .65, f = z + d / 2, b = z - d / 2, eave = y + .38, ridge = y + h, r = w / 2;
  const at = (u, v, c) => [x + u, v, c];
  for (const s of sides) {
    quad(at(s * r, y, f), at(s * r, y, b), at(s * r, eave, b), at(s * r, eave, f), shade);
    quad(at(s * r, eave, f), at(s * r, eave, b), at(0, ridge, b), at(0, ridge, f), s > 0 ? canvas : shade);
    const hem = t => [x + s * r * (1 - t), eave + (ridge - eave) * t, 0];
    const [u0, v0] = hem(.04), [u1, v1] = hem(.16);
    quad([u0, v0 + .01, f + .005], [u0, v0 + .01, b - .005], [u1, v1 + .01, b - .005], [u1, v1 + .01, f + .005], "#9b3a32");
    stroke([[x, ridge, f], [x + s * (r + .55), y, f + .45]], "#d9c7a4", 1.1);
  }
  for (const [c, door] of [[f, true], [b, false]]) {
    quad(at(-r, y, c), at(r, y, c), at(r, eave, c), at(-r, eave, c), canvas);
    triangle(at(-r, eave, c), at(r, eave, c), at(0, ridge, c), canvas);
    quad(at(-r, y, c + .004), at(r, y, c + .004), at(r, y + .13, c + .004), at(-r, y + .13, c + .004), "#9b3a32");
    if (door) {
      triangle(at(-w * .14, y, c + .01), at(w * .14, y, c + .01), at(0, y + h * .6, c + .01), "#2b1f2e");
      for (const s of sides) triangle(at(s * w * .14, y, c + .02), at(s * w * .22, y + .16, c + .02), at(s * w * .04, y + h * .5, c + .02), shade);
    }
  }
  block(x, y, f + .02, .06, h + .22, .06, cedar);
  block(x, y, b - .02, .06, h + .22, .06, cedar);
  stroke([at(0, ridge + .01, f), at(0, ridge + .01, b)], cedar, 2.2);
}

function camp(art, name, closed) {
  const { block, quad, stroke, roll } = art;
  const troy=name==="troy", trojan=name==="trojan-camp";
  const canvas = ["#ead6ad", "#dcbc8e", "#c98e63", "#e4caa0"];
  for (const s of sides) {
    for (let i=0;i<4;i++) {
      const x=s*(1.99+i*1.68), h=(troy ? 4.72 : 3.67)-.19*i, z=troy ? -3.82 : trojan ? -5.92 : -7.84;
      if (troy) bastion(art, x, h, z, i % 2 === 0);
      else {
        const c = canvas[(i + (s > 0 ? 1 : 0)) % 4];
        tent(art, x + (roll() - .5) * .2, z - .35 * (i % 2), 1.5, 2.3, 1.55 + .35 * roll(), c, i % 2 ? "#b79068" : "#c4a173");
        if (i === 1) {
          block(x + s * .85, .65, z + 1, .07, 3.1, .07, cedar);
          quad([x + s * .88, 2.2, z + 1], [x + s * 1.6, 2.3, z + 1], [x + s * 1.6, 3.6, z + 1], [x + s * .88, 3.7, z + 1], trojan ? fig : "#8e2f2c");
        }
      }
    }
    if (!troy) for (let i=0;i<2;i++) {
      const x=s*(2.67-i*.83+(trojan ? roll()*.8 : 0)), z=-1.66-i*2.58;
      const h=(trojan ? 2.62+roll()*.78 : 2.86)+i*.28;
      roof(art,x,h-1.08,z-1.12,2.69,2.57,1.08,trojan ? fig : lime,trojan ? "#a15757" : "#404e76");
      for (const d of sides) {
        block(x+d*.98,.65,z-1.13,.12,h-1.71,2.35,trojan ? fig : lime);
        if (trojan) block(x+d*.71,h-.98,z+.19,.41,.21,.02,clay);
      }
      block(x,.65,z-2.24,2.08,h-1.71,.14,trojan ? fig : lime);
    }
  }
  if (troy) {
    gate(art,-3.06,closed,clay,cedar);
    for (const s of sides) {
      block(s*2.32,1.62,-2.28,.71,2.72,.079,fig,ochre);
      for (let i=0;i<3;i++) block(s*2.32,1.72+i*.15,-2.22,.71,.071,.059,gold);
    }
  }
}

function farmhouse(art, name, closed, vessel) {
  const { block, cypress, roll } = art;
  for (const x of [-2.59,2.59]) cypress(x,.65,-4.83,3.87+roll());
  art.room(0,.56,-3.67,4.64,2.72,2,[[-.62,.09,1.2,2.2],[1.11,1.13,.86,.93]],{ wall: "#efb879", top: lime, side: "#a8674a", inside: () => art.hearth(-.62,.656,-5,.8) });
  roof(art,0,3.33,-4.26,5.27,3.09,.91,clay,ochre);
  block(-.62,2.87,-3.58,1.54,.17,.28,cedar,gold);
  for (const side of sides) {
    block(1.11+side*.64,1.69,-3.56,.41,.93,.14,"#637045");
    block(side*2.18,.65,-2.92,.17,2.68,.17,cedar,ochre);
  }
  seat(art,1.12,-2.86,ochre,1.48);
  for (let i=0;i<3;i++) vessel(-2.44+i*.43,.65,-2.41,.57+.32*roll());
}

const towns = {
  "argive-farm": farmhouse,
  marathon,
  "argos-palace": argos, "argos-sanctuary": argos,
  "mycenae-palace": (art, name, closed, vessel, night) => mycenae(art, closed, night, vessel),
  eleusis: art => eleusis(art,false,false),
  "eleusis-lower-precinct": (art, name, closed) => eleusis(art,true,closed),
  susa, troezen: () => {}, delphi: sanctuary, "ion-court": ionCourt, tauris, "road-sacred-way": sacredWay,
  corinth: (art, name, closed, vessel, night) => columnTown(art, night),
  trachis: house, pherae: house,
  athens, acropolis: athens, "demos-house": athens, thinkery: athens,
  "greek-camp": camp, "trojan-camp": camp, "trojan-camp-lane": camp, "ajax-household": camp, troy: camp,
};

export const hasTown = name => Object.hasOwn(towns,name);
export function buildTown(art, name, painting, vessel, night) {
  towns[name](art,name,painting.includes("closed"),vessel,night);
  court(art,name);
}

function marathon(art) {
  const {block, stone, stroke, triangle, roll} = art;
  for (let j=0;j<2;j++) for (let i=0;i<9;i++)
    stone((i-4)*.71,.61+j*.37,-3.14,.53,.54,.55,["#7a6767","#ba9983","#b48563","#9b7963"],0,true);
  block(0,1.41,-3.14,6.7,.19,1.22,"#674037",gold);
  block(0,1.59,-3.14,6.84,.06,1.34,"#926347",lime);
  for (let j=0;j<86;j++) {
    const x=(j%2 ? -1 : 1)*(2.61+roll()*1.21), z=-2.29-roll()*.32;
    const tip=[x+.13,.79+roll()*.58,z];
    triangle([x-.035,.65,z],[x+.035,.65,z],tip,ochre,2);
    stroke([[x,.65,z],tip],gold,1.41);
  }
}

export function workYard(art, name) {
  const {block, stroke, quad, tree, column} = art;
  if (name==="colonus") {
    tree(-2.65,.65,-4.32,1.36);
    tree(1.79,.65,-5.68,1.17);
    for (const x of [-3.62,-1.49,1.02,2.62]) column(x,.65,-2.63,2.74,.16);
    for (const s of sides) {
      block(s*2.26,3.39,-2.63,2.77,.2,.41,"#497767",lime);
      for (let i=-3;i<=3;i++) {
        const x = s*2.26 + i*.4;
        block(x,3.59,-2.72,.12,.13,.96,cedar,gold);
        vine(art, x, 3.64, i);
      }
      seat(art,s*1.93,-3.32,"#577768");
    }
    return;
  }
  if (name==="wine-press" || name==="olive-press") presses(art,name==="wine-press");
  const green = "#536739", berry = "#833858";
  for (const s of sides) {
    const x = 2.67*s;
    for (const u of [-.94,.94]) block(x+u,.65,-4.43,.13,2.59,.16,cedar);
    block(x,.51,-5.76,2.17,1.81,.43,clay,lime);
    roof(art,x,3.27,-5.09,2.36,1.98,.45,clay,lime);
    for (let i=0;i<7;i++) {
      const u = x-.81+i*.27;
      const p=(w,h)=>[u+w,3.22-h,-4.42+h*.19];
      quad(p(0,0),p(.255,0),p(.255,1.24),p(0,1.24),i%2?green:"#80964d");
      stroke([p(.07,.04),p(.07,1.17)],gold,1.76);
    }
    for (let j=0;j<2;j++) {
      const z=-3.67+j*.38;
      block(x,.66,z,1.97,.48,.11,clay,lime);
      block(x,1.02,z+.062,1.83,.09,.035,name==="olive-press" ? green : berry);
    }
  }
}

export function dock(art, name, berthed = false) {
  const {block, stroke, quad, temple} = art;
  // The ship sheds give way while the Charybdis lies moored in front of them.
  if (name==="piraeus" && !berthed) {
    for (let i=-1;i<=1;i++) {
      const x=i*1.91;
      block(x,0,-5.86,1.87,.57,3.55,ink,cedar);
      for (const d of [-.45,0,.45]) block(x+d,2.67,-3.91,.066,.72-Math.abs(d)*.9,.14,ink);
      for (const s of sides) {
        block(x+s*.84,.56,-4.21,.14,2.05,.16,ink);
        for (const h of [.72,.8,2.42]) block(x+s*.84,h,-4.21,.16,.045,.18,lime);
        const p=(u,d)=>[x+s*u,.72-.52*d,-4.21+2.01*d];
        quad(p(.61,0),p(.48,0),p(.48,1),p(.61,1),copper);
      }
      roof(art,x,2.68,-5.71,1.87,3.55,.76,copper,"#77b59d");
    }
  } else if (name==="aulis") {
    for (const x of [-3.21,-1.36]) {
      block(x,.51,-1.79,.11,1.14,.11,cedar);
      for (let j=0;j<4;j++) block(x,1.23+j*.071,-1.79,.14,.047,.14,lime);
      stroke([[x,1.54,-1.79],[-3.21,3.24,-2.48]],gold,2.7);
    }
  } else if (name==="thrace") {
    for (let i=0;i<6;i++) {
      const x=-5.2+i*.89, z=-12.24-i*.45, h=2.62+1.92*Math.sin(i)**2;
      const p=(u,y)=>[x+u+.16*y,y,z];
      quad(p(-.11,0),p(.11,0),p(.11,h),p(-.11,h),"#74636a");
      quad(p(0,h),p(.86,h-.41),p(.64,h-.69),p(0,h-.42),clay);
      stroke([p(-.12,0),p(-.12,h)],lime,2);
    }
  }
}

const setbacks = {
  "argos-palace": [.85,0,1.17], "argos-sanctuary": [.85,-.52,1.07],
  trachis: [.85,0,1.48], pherae: [.85,-.24,1.46],
  athens: [.85,.22,.59], "demos-house": [.85,0,.71], thinkery: [.86,.12,.73],
  "greek-camp": [.85,-2.29,1.32], "trojan-camp": [.85,0,1.02],
  "trojan-camp-lane": [.85,3.29,.46], "ajax-household": [.85,.6,.81],
};

export function townSite(g,name) {
  const offset = setbacks[name];
  if (!offset) return g;
  const [width, x, back] = offset;
  const point = ([u,y,z]) => [x+u*width,y,z-back];
  return {
    triangle: (a,b,c,...paint) => g.triangle(point(a),point(b),point(c),...paint),
    stroke: (path,...paint) => g.stroke(path.map(point),...paint),
    plant: (u,y,z,r,h) => g.plant?.(...point([u,y,z]),width*r,h),
    solid: ([l,r,y,t,b,f],whole) => g.solid?.([x+l*width,x+r*width,y,t,b-back,f-back],whole),
  };
}

function scarp({ quad, triangle, roll }, x, z, span, height, tones) {
  const face = [];
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6, width = span*(.78+.29*roll());
    const corner = (r,h) => [x+width*r*Math.cos(a),h,z+width*r*.58*Math.sin(a)];
    face.push([corner(1,-1.1),corner(.79,height*(.38+.22*roll())),corner(.43,height*(.71+.18*roll()))]);
  }
  const peak = [x-.17*span,height,z];
  for (let i=0;i<12;i++) {
    const a = face[i], b = face[(i+1)%12];
    const sun = Math.cos(i*Math.PI/6) < -.23;
    quad(a[0],b[0],b[1],a[1],tones[i%2]);
    quad(a[1],b[1],b[2],a[2],tones[sun ? 2 : 1]);
    triangle(a[2],b[2],peak,tones[sun ? 3 : 2]);
  }
}

function quarter(art, side, count, z, paint, night) {
  const { block, quad, roll } = art;
  for (let i=0;i<count;i++) {
    const lane = i%3, level = Math.floor(i/3);
    const x = side*(.39+lane*.86+level*.24), depth=z-level*1.53-.12*roll();
    const h = 1.47+lane*.49+level*1.44+.58*roll();
    block(x,-1,depth,1.08,h+1,1.51,paint,lime,"#9a7867");
    const rim = depth+.77;
    if (i%3===1) {
      block(x,h,depth,1.11,.14,1.71,clay);
      block(x+side*.27,h+.12,depth,.78,.77,.88,paint);
      block(x+side*.27,h+.89,depth,.88,.12,.96,clay);
    } else roof(art,x,h,depth,1.12,1.71,.32,clay,paint);
    const lit = night && roll() < .41;
    for (const u of [-.31,.31]) {
      const p = (du,dy)=>[x+u+du,h+dy,rim];
      quad(p(-.13,-.34),p(.13,-.34),p(.13,-.85),p(-.13,-.85),lit ? gold : ink,lit ? 4 : 0);
    }
    if (i%2) block(x,h-.89,rim,1.12,.091,.35,cedar,lime);
  }
}

function orchard(art, wine, rows) {
  const { block, quad, triangle, stroke, turn, roll } = art;
  for (let j=0;j<rows;j++) {
    const z = -6.8-j*2.29, y = 1.53+j*.95;
    for (let i=-3;i<=3;i++) {
      const x = i*1.43;
      block(x,-.82,z,1.426,y+.82,2.36,"#996745",j%2 ? "#c3ac49" : "#869446");
      block(x,y-.19,z+1.21,1.41,.19,.22,"#c99660",lime);
      if (wine) {
        block(x,y,z,.076,1.27,.09,cedar);
        for (let k=0;k<5;k++) {
          const a=x-.68+.28*k, h=y+.94+roll()*.37;
          quad([a,y+.46,z+.12],[a+.31,y+.33,z+.12],[a+.35,h,z+.06],[a,h-.11,z+.06],
            k%2?"#6e893a":"#9bac35",2);
          const b=[a,y+.53,z+.16];
          triangle(b,[a+.18,b[1],b[2]],[a+.1,y+.19,b[2]],fig);
        }
      } else if ((i+j)%2===0) {
        stroke([[x,y,z],[x-.09,y+.84,z],[x+.3,y+1.48,z]],cedar,8);
        for (const s of sides)
          turn(x+.36*s,y+1.01+roll()*.43,z,[[0,0],[.21,.68],[.64,.82],[.93,0]],
            ["#496943","#798849","#a8b56a","#52704e"],7);
      }
    }
  }
}

function verge({ quad, triangle, stroke, roll }) {
  const flat = (a,b,c,d,y,color) => quad([a,y,c],[b,y,c],[b,y,d],[a,y,d],color);
  const run = (x, z, dx, dz, n) => {
    for (let i=0;i<n;i++) {
      const a = x+dx*i, c = z+dz*i, w = dx ? .56 : .34, d = dx ? .34 : .56;
      if (roll() > .12) {
        flat(a-w/2,a+w/2,c-d/2,c+d/2,.655,i%2 ? "#a9503d" : "#b9694a");
        flat(a-w/5,a+w/5,c-d/5,c+d/5,.657,i%2 ? "#f1cc94" : "#2d5f70");
      }
      stroke(dx ? [[a-.29,.659,c+d/2],[a+.29,.659,c+d/2]] : [[a-Math.sign(x)*w/2,.659,c-.29],[a-Math.sign(x)*w/2,.659,c+.29]],"#7a5348",2);
      if (dx || roll() > .55) continue;
      for (let k=0;k<3;k++) {
        const u = a+Math.sign(x)*(.26+roll()*.25), v = c+roll()*.4;
        triangle([u-.06,.65,v],[u+.06,.65,v],[u+(roll()-.5)*.15,.8+roll()*.14,v],k%2 ? "#687e3d" : "#8f9446",2);
      }
    }
  };
  for (const s of sides) run(s*3.92,-2.7,0,.57,7);
  run(-3.64,-2.98,.56,0,14);
}

export function aegeanView(art, name, night, berthed = false) {
  const { block, stroke, quad, roll, cypress }=art;
  edges(art,name);
  if (!hasTown(name)) court(art,name);
  if (hasTown(name) && !grounds[name] && !/camp|troy|ajax|road|susa/.test(name)) verge(art);
  const ridge = ["#574553","#96685c","#c99166","#f4c780"];
  const islands = ["#495375","#576d86","#718c92","#afb9a4"];
  if (name==="susa") {
    for (const s of sides) {
      const x=3.16*s;
      block(x,.64,-1.55,1.19,.81,.74,"#173958",gold);
      for (let i=-2;i<=2;i++) {
        const leaf=x+.51*Math.sin(i+1);
        const tip = [leaf,2.51+.33*Math.cos(i),-1.41];
        art.triangle([x-.21,1.39,-1.49],[x+.28,1.39,-1.52],tip,i%2?"#3b8667":"#94ac5e");
      }
    }
  }
  if (name==="mycenae-palace") {
    for (const [x,w,h] of [[-4.6,1.3,6.1],[4.7,1.25,5.3]]) scarp(art,x,-5.2,w,h,["#3e3846","#544a54","#6c5d60","#8a7668"]);
  }
  if (name==="athens") {
    quarter(art,-1,3,-7.84,"#f1d4a9",night);
    for (let i=0;i<7;i++) {
      const h=.69+i*.22;
      block(.15,h,-4.03-i*.24,2.64-.13*i,.21,.31,"#ab7764",lime);
    }
  }
  if (/^(piraeus|aulis|pagasae|thrace|troy-beach|ship|scylla|ajax-landing)$/.test(name)) {
    for (const s of sides) {
      scarp(art,s*6.64,-17.67,4.42,s===1?4.12:3.28,islands);
      scarp(art,s*2.67,-19.03,2.56,1.76,islands);
    }
  }
  if (name==="piraeus") {
    quarter(art,1,3,-10.04,"#fff7d5",night);
    // The masts in the ship sheds go with the sheds while the Charybdis lies there.
    for(let i=0;!berthed && i<7;i++) {
      const x=-3.17+.83*i, z=-5.37-roll()*2, h=3.91+roll()*1.85;
      block(x,.33,z,.07,h,.067,cedar);
      stroke([[x-.78,h-.41,z],[x,h-.49,z],[x+.78,h-.57,z]],ink,2.56);
      stroke([[x-.83,.38,z],[x,h+.22,z],[x+.84,.38,z]],cedar,1.69);
      quad([x,h+.27,z],[x+.42,h+.19,z],[x+.72,h+.26,z],[x,h-.091,z],i%2 ? clay : lapis);
    }
  }
  if (/^(delphi|ion-court|trachis|oeta|road-oeta-pass)$/.test(name)) {
    for (let i=0;i<5;i++) {
      const x=-7.6+3.7*i;
      if (/oeta/.test(name) && i>2) continue;
      scarp(art,x,-11.41,3.39,5.26+3.74*roll(),["#433e55","#756277","#9e8582","#dbb58c"]);
      const high=3.26+1.97*roll();
      if (!/delphi|ion-court/.test(name) || Math.abs(x)>4.6) cypress(x,.65,-5.54,high);
    }
  }
  if (/^(wine-press|olive-press|attic-farm|acharnae|acharnae-stall|colonus)$/.test(name))
    orchard(art,/wine|acharnae/.test(name),name==="attic-farm" ? 1 : 3);
  if (!grounds[name]) return;
  ground(art, name, /beach|thrace|landing|aulis|pagasae/.test(name) ? -2.9 : /areopagus|assembly|sanctuary/.test(name) ? -6.7 : -9.3);
  landmark(art, name, night);
}

function shade({quad},x,z,w,d,paint) {
  const p=(a,b)=>[x+w*a,.654,z+d*b];
  quad(p(0,0),p(.86,0),p(1,.77),p(.08,1),paint);
}
function stairs({block},x,z,w,n,h=.16) {
  for(let i=0;i<n;i++) {
    const y=.65+i*h;
    block(x,y,z-.34*i,w,.163,.36,"#8a5f58",lime,"#614456");
    block(x,y+.111,z-.34*i+.17,w+.022,.05,.064,gold);
  }
}
function stoa({column,block,quad},x,z,n,paint) {
  for(let i=0;i<n;i++) {
    const b=z-i*1.49;
    column(x,.65,b,2.83,.21);
    block(x,3.48,b,.51,.29,1.52,paint,gold,cedar);
    const edge=(u,v)=>[x+u,3.77+Math.abs(u)*.19,b+v];
    quad(edge(-1.17,.79),edge(-1.17,-.79),edge(1.17,-.79),edge(1.17,.79),ink);
    block(x,3.74,b,2.46,.1,.19,cedar,gold);
  }
}

function sacredWay(art) {
  const {block,cypress,frieze,stone}=art;
  const stonework=["#453746","#685062","#886070","#bb8371"];
  for(let j=0;j<4;j++) {
    stone(-3.91+j*.63,.29,-4.84-j*.36,1.61,3.43+j*.29,2.14,stonework,0,true);
    block(-3.08,.65+j*.52,-2.92,3.02-j*.31,.5,.79,stonework[j],lime);
    block(1.79+.77*j,.65,-2.78,.78,.72-j*.09,.47,"#9b6854",lime);
  }
  block(-2.99,2.73,-3.24,2.64,2.04,1.31,cedar);
  frieze(-2.99,4.77,-2.72,2.79);
  cypress(.59,.65,-5.68,5.79);
  stairs(art,-.32,-2.57,1.74,5);
}
function sanctuary(art) {
  const {block,frieze,column}=art;
  art.room(0,.64,-4.714,9.43,6.04,2.4,[[-.34,.65,2.1,3.9],...sides.flatMap(s => art.panes(-.34+s*3.18,3.05,3.9).map(([u,v,a,b]) => [u,v+.65,a,b]))],
    { wall: "#a8604e", side: "#713e42", lit: true, inside: () => art.idol(-.34,.66,-6.5,3.4) });
  for (const s of sides) art.facade(-.34+s*3.18, 1.29, -4.71, 3.05, 3.9, { pier: "#c08a6c", open: true });
  for(const s of sides) {
    const x=-.34+s*1.29;
    block(x,1.29,-4.27,.21,4.56,.66,cedar,lime,ink);
    for(const y of [1.54,1.73,4.62,4.81]) block(x,y,-3.93,.09,.09,.061,gold);
    column(x+s*1.13,1.29,-3.53,4.07,.326);
    column(x+s*2.36,1.29,-3.53,4.07,.326);
  }
  block(-.34,5.19,-4.27,3.12,.39,.71,ink,gold);
  frieze(-.34,5.36,-3.53,9.4,1.67);
  block(-.34,.63,-4.39,9.42,.66,2.69,plum,lime);
  stairs(art,-.34,-1.91,7.23,4);
  stoa(art,2.53,-1.48,2,"#245661");
  shade(art,.96,-1.46,3.71,3.11,"#936857");
  seat(art,1.99,-1.61,cedar,1.06);
}
function ionCourt(art) {
  const {block,turn,stroke,triangle,roll,quad}=art;
  for(let i=0;i<4;i++) {
    const x=-3.76+i*2.26;
    scarp(art,x,-6.39,2.92,6.41+roll()*3.1,["#49344b","#624858","#8b605d","#bd8358"]);
  }
  block(-3.42,.64,-2.43,1.47,4.83,2.33,plum,clay,ink);
  art.facade(-3.42,.65,-1.26,1.47,3.7,{ pier: "#c08a6c", band: "#8e3a3e" });
  stoa(art,-2.43,-1.52,3,cedar);
  for(const s of sides) stairs(art,.34+2.17*s,-2.78,1.88,6);
  block(.2,.65,-3.51,2.72,.78,2.13,cedar,lime);
  stairs(art,.34,-1.58,2.41,3);
  block(.2,1.13,-2.39,2.72,.3,.48,plum,ochre);
  const x=-.6, z=-2.98;
  for(let i=0;i<3;i++) {
    const a=i*Math.PI*2/3;
    const leg=(w,y)=>[x+Math.sin(a)*w,y,z+Math.cos(a)*w];
    const rim=(w,y,d)=>{const [u,v,b]=leg(w,y);return [u+d,v,b];};
    quad(rim(.52,1.45,-.042),rim(.52,1.45,.042),rim(.26,2.18,.031),rim(.26,2.18,-.031),cedar);
    quad(rim(.26,2.18,-.031),rim(.26,2.18,.031),rim(.41,2.52,.054),rim(.41,2.52,-.054),ochre);
    stroke([leg(.52,1.45),leg(.26,2.18),leg(.41,2.52)],ink,12);
    stroke([leg(.54,1.45),leg(.28,2.18),leg(.43,2.52)],gold,5);
    turn(...leg(.52,1.43),[[0,.11],[.12,.072],[.15,0]],[ochre,cedar],7);
  }
  turn(x,2.39,z,[[0,.24],[.27,.53],[.31,.54,gold],[.38,.58],[.42,.52,gold],[.19,0,ink]],[ochre,clay,cedar],18);
  for(const s of sides) stroke([[x+s*.46,2.6,z],[x+s*.71,2.94,z],[x+s*.64,3.07,z],[x+s*.54,2.79,z]],gold,4);
  shade(art,-2.63,-2.63,2.26,3.14,"#925f52");
  for(let j=0;j<19;j++) {
    const a=j*.185, p=(r,b)=>[.39+r*Math.cos(a+b),.657,-1.79+r*.61*Math.sin(a+b)];
    quad(p(1,0),p(1,.21),p(1.09,.21),p(1.09,0),"#967263");
  }
  for(let i=0;i<74;i++) {
    const a=1.67+.84*roll(), b=-1.44+.69*roll();
    triangle([a,.66,b],[a+.05,.68,b+.093],[a+.16,.66,b+.14],i%2?"#476b38":"#9e9136");
  }
}

function presses(art,wine) {
  const {block,turn,quad,stroke,triangle,roll}=art;
  if (wine) {
    for(const s of sides) {
      block(s*2.73,.65,-2.28,.29,2.88,.39,cedar,gold,ink);
      block(s*2.73,2.84,-2.28,.36,.18,.46,ink,gold);
      block(s*2.73,3.28,-3.4,.26,.23,2.64,cedar);
      quad([0,3.61,-4.52],[s*3.8,3.61,-4.52],[s*3.8,3.34,-2.01],[0,3.34,-2.01],plum);
    }
    block(0,3.01,-2.27,6.58,.38,.48,cedar,gold,ink);
    for(let j=0;j<27;j++) {
      block((j-13)*.237,2.71,-2.08,.223,.29+.077*Math.sin(.47*j),.1,j%4?fig:ochre);
    }
    block(-.16,.65,-2.37,3.79,.43,.69,plum,fig);
    for(const s of sides) block(-.16,1.05,-2.37+s*.31,3.92,.17,.14,cedar,gold);
    for(let j=0;j<23;j++) {
      const x=roll()*2.43-1.92,y=1.19+.18*roll();
      triangle([x-.11,1.13,-2.28],[x+.16,1.12,-2.28],[x,y,-2.32],j%2?"#b35769":plum);
    }
    shade(art,-3.91,-2.04,6.8,2.35,"#7c493f");
    return;
  }
  const x=.42, z=-2.43;
  for(let i=0;i<52;i++) {
    const p=(t,r)=>[x+r*Math.cos((i+t)*Math.PI/26),.656,z+r*Math.sin((i+t)*Math.PI/26)];
    const rim=2.19+.16*roll();
    quad(p(0,1.84),p(1,1.84),p(1,rim),p(0,rim),i%4?"#8f603c":"#ac7142");
    stroke([p(0,1.91),p(1,1.91)],gold,1.34);
  }
  turn(x,.65,z,[[0,1.02],[.24,1.14],[.51,1.11],[.55,.93,lime],[.46,.91],[.46,0,"#525126"]],["#684451","#7f5660","#91615b"],28);
  const stone=(a,d,r)=>[x+.63+r*Math.sin(a),1.76+r*Math.cos(a),z+d];
  for(let i=0;i<24;i++) {
    const a=i*Math.PI/12,b=a+Math.PI/12;
    quad(stone(a,.23,.65),stone(b,.23,.65),stone(b,-.23,.65),stone(a,-.23,.65),i%2?"#86716a":"#765850");
    for(const s of sides) quad(stone(a,s*.23,.65),stone(b,s*.23,.65),stone(b,s*.23,.09),stone(a,s*.23,.09),"#ab8470");
  }
  block(x,1.11,z,.16,1.39,.17,cedar);
  block(x+.63,1.68,z,.17,.17,1.01,ink);
  block(x+.47,1.67,z+.32,3.18,.17,.17,cedar,gold);
  for(let j=0;j<4;j++)
    turn(-2.67,.65+j*.26,-1.22,[[0,.28],[.27,.41],[.31,.45,gold],[.33,.39],[.16,0,"#58622f"]],[cedar,ochre],14);
}

function edges(art,name) {
  const {block,stroke,turn,quad}=art;
  if(name==="athens" || name==="thinkery") {
    const school=name==="thinkery", x=2.18;
    if(school) {
      stoa(art,x,-.49,3,lapis);
      shade(art,x-1.24,-1.96,2.77,4.58,"#a37156");
      block(.13,3.37,-2.6,4.42,.24,.24,cedar,gold);
      block(-1.96,.65,-2.6,.19,2.86,.21,cedar);
      for(const s of sides) stroke([[.57,3.46,-2.6],[.57+s*.41,2.31,-2.6]],ink,3.6);
      turn(.57,1.97,-2.6,[[0,.23],[.07,.33],[.32,.48],[.36,.52,gold],[.4,.45],[.13,0,ink]],[ochre,cedar],18);
      for(let j=0;j<4;j++) turn(.57,2.02+j*.073,-2.6,[[0,.34+j*.047],[.026,.35+j*.047]],[gold],18);
      shade(art,.19,-2.95,.88,.69,"#805957");
    }
  }
  if(name==="piraeus") {
    for(const x of [1.01,3.38]) {
      block(x,.65,-1.51,.19,2.34,.24,cedar,gold,ink);
      for(let j=0;j<4;j++) block(x,1.29+.074*j,-1.51,.23,.042,.27,ochre);
    }
    block(2.42,2.92,-1.51,3.52,.22,.34,ink,ochre);
    for(let i=0;i<12;i++) {
      const x=.79+i*.31;
      quad([x,3.09,-1.14],[x+.31,3.09,-1.14],[x+.31,3.68,-3.37],[x,3.68,-3.37],i%3?lapis:ochre);
    }
    shade(art,.83,-1.52,3.54,2.14,"#89604f");
    for(let j=0;j<7;j++) block(-2.24,.65,-1.39-j*.19,2.04,.041,.17,cedar,"#ab7954");
    for(let i=0;i<4;i++) {
      const x=i*.56+1.46,h=i%2?.51:.77;
      block(x,.65,-1.67,.52,h,.61,cedar,ochre,ink);
      block(x,.65,-1.67,.071,h+.013,.62,gold);
    }
  }
  if(name==="argive-farm" || name==="attic-farm" || name==="acharnae-stall") {
    for(let j=0;j<3;j++) for(let i=0;i<4-(j>1);i++)
      ashlar(art,.88+i*.52+j*.18,.65+j*.28,-2.67+.03*((i+j)%2),.49,.27+.02*(i%2),.49,(i+j)%3?"#aa6b43":"#96604a","#dda65a",cedar);
    for(let i=0;i<11;i++) {
      const x=.7+i*.21, h=.83+.13*Math.sin(i*2.3);
      art.triangle([x-.08,.65,-2.37],[x+.08,.65,-2.37],[x+.05*Math.sin(i),h,-2.34],i%2?"#687e3d":"#9a9a44",2);
    }
    shade(art,-3.51,-2.74,3.17,4.26,"#926044");
    if(name!=="argive-farm") {
      block(-2.29,3.24,-2.85,2.24,.14,.19,cedar);
      block(-2.29,3.38,-2.88,2.41,.16,.78,clay,ochre,ink);
      block(-1.34,.65,-2.52,.19,2.59,.19,cedar,gold);
    }
  }
}
