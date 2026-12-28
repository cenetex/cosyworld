import { woodlandFigure } from "../render/woodland-figures.mjs";
import { figureMesh } from "../render/figure-mesh.mjs";
import { samples } from "../landscape/relief.mjs";
import { willowLane } from "../landscape/road-sets.mjs";
import { atelier } from "./aegean-art.mjs";

const tau = 2 * Math.PI;
const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const bark = ["#764632", "#9a5938", "#693732", "#483039", "#623c31"];
const granite = ["#64546a", "#807579", "#beb8a0", "#545669"];
const moss = ["#485352", "#606b51", "#9ba653", "#41454a"];
const ice = ["#8696b6", "#c6d5da", "#fffcef", "#62738e"];
const leaf = ["#446548", "#748645", "#c1bf52", "#284e42"];
const blush = ["#e28383", "#ed96a1", "#ffe7bf", "#a3576f"];
const gold = "#ffcd71",
  timber = "#833e2d",
  shade = "#381f33";
const soft = 17, water6 = 6;
const pebbles = ["#77706a", "#938a78", "#645c63"];
const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(
  parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t,
).toString(16).padStart(2, "0")).join("");

export function woodlandWorld(g, { id, seed, painting = "", oak, night, tent }) {
  const { block, triangle, quad, turn, stroke, stone, roll, tree, light } = atelier(
    g,
    samples(seed, id)("woodland"),
  );
  const trace = samples(seed,id)("land");
  const snow = /snow|frost/.test(id),
    hill = id === "hill";
  const alpine = snow || /highland|heather|cairn/.test(id);
  const willow = id.startsWith("willows-"),
    tarn = id.endsWith("tarn");
  const bridge = /bridge|snow-brook/.test(id),
    meadow = id.endsWith("meadow");
  const hollow = /oak|hollow/.test(id),
    river = willow || tarn || bridge || id.endsWith("archway");
  const bank = id === "willows-bank",
    camp = id === "willows-camp",
    lane = id === "willows-lane";
  const drear = willow && !night;
  const trail = /forest-(trail|garden)/.test(id);
  const land = snow ? "#e4eced" : drear ? "#8d7a62" : willow ? "#daa56b" : alpine ? "#ab724b" : "#869843";
  const rock = snow ? ice : alpine ? granite : moss;
  const rim = lane ? -4.2 : bank ? -2 : river ? -2.8 : hill ? -3.5 : -23;
  const water = (bank ? 0.09 : 0.37) + (willow ? .04 : 0);
  const [west, columns, front] = lane ? [-17.1, 76, 4.2] : [-5.4, 24, 5];
  block(0, 0, (rim + front) / 2, 37, 0.65, front - rim, "#6e4f3b", land, "#6e4f3b", soft);
  const [moss1, grass, earth] = snow ? ["#d3e0e6", "#e9eeee", "#bdbfc2"]
    : drear ? ["#445246", "#626953", "#766957"] : alpine ? ["#706c42", "#8a7c48", "#9c7254"] : ["#506238", "#737f3e", "#94724c"];
  const corner = (i, j) => {
    const n = i * 41 + j;
    return [west + i * .45 + (trace(n, 51) - .5) * .25, .6508,
      j ? Math.min(front, rim + j * .45 + (trace(n, 52) - .5) * .25) : rim];
  };
  const glow = night && {
    "willows-landing": [.3, -2.8, 5.4, "#a8d0ff", .56],
    "willows-thicket": [1.4, -1.2, 4.6, "#55f0a0", .56],
    "willows-bank": [1, -2.2, 4.8, "#9fe0d6", .42],
  }[id];
  function face(a, b, c, k, tag) {
    const near = glow ? Math.max(0, 1 - Math.hypot((a[0] + b[0] + c[0]) / 3 - glow[0],
      (a[2] + b[2] + c[2]) / 3 - glow[1]) / glow[2]) : 0;
    if (near < .04) return triangle(a, b, c, k, tag);
    triangle(a, b, c, mix("#171a2e", mix(k, glow[3], glow[4]), Math.min(.85, near * 1.1)), 4);
  }
  function panel(a, b, c, d, k, tag) {
    face(a, b, c, k, tag);
    face(a, c, d, k, tag);
  }
  const ground = (a, b, c, n) => {
    const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3;
    const patch = .5 + .3 * Math.sin(x * 1.7 + 2 * Math.sin(z * .9)) + .2 * Math.sin(z * 2.3 - x * .8);
    const worn = Math.max(0, Math.min(1, (1.75 + .4 * Math.sin(z * 2.1 + x) - (lane ? 1.2 * Math.abs(z - willowLane(x)) : Math.abs(x - .79 * Math.sin(z * .72)))) * .9));
    const tone = mix(mix(moss1, grass, patch), earth, worn);
    face(a, b, c, mix(tone, trace(n, 53) > .5 ? "#000000" : "#ffffff", trace(n, 54) * .045), soft);
  };
  for (let i = 0; i < columns && !hill; i++)
    for (let j = 0; rim + j * .45 < front && j < 19; j++) {
      const a = corner(i, j), b = corner(i + 1, j), c = corner(i + 1, j + 1), d = corner(i, j + 1);
      ground(a, b, c, i * 41 + j);
      ground(a, c, d, i * 41 + j + 997);
    }
  function pebble(x, z, r, k = 0) {
    const ring = (size, y) => curve(7, (t) => {
      const i = Math.round(t * 7) % 7, s = size * r * (.8 + .4 * trace(i + k, 55));
      return [x + Math.cos(t * tau + k) * s, y, z + Math.sin(t * tau + k) * s * .75];
    });
    const foot = ring(1, .63), hip = ring(.74, .65 + Math.min(.07, r * .5)), top = [x, .65 + Math.min(.095, r * .7), z];
    for (let i = 0; i < 7; i++) {
      quad(foot[i], foot[i + 1], hip[i + 1], hip[i], pebbles[(k + (i > 3)) % 3], soft);
      triangle(hip[i], hip[i + 1], top, snow ? ice[1] : mix(pebbles[k % 3], "#c9c0a4", .45), soft);
    }
  }
  if (lane) return willowRow();
  if (river) {
    const far = water - .02;
    const lip = (i) => [
      [i * .36 - 5.4, .652, rim + .07 + .1 * Math.sin(i * 1.3) + .06 * trace(i, 11)],
      [i * .36 - 5.4, far, rim - .34 - .15 * trace(i, 12)],
    ];
    for (let i = 0; i < 30; i++) {
      const [a, b] = lip(i), [c, d] = lip(i + 1);
      quad(a, c, d, b, snow ? "#abc4cc" : i % 2 ? "#6c5238" : "#75593b", soft);
      stroke([b, d], snow ? "#c6d5da" : "#a9c9a8", 1.3);
      if (i % 3 !== 1)
        pebble(a[0] + trace(i, 13) * .3, rim + .02 + trace(i, 14) * .16, .08 + trace(i, 15) ** 2 * .15, i);
    }
    const boat = tarn || id === "willows-landing";
    for (let c = 0; c < 12; c++) {
      const x = c * .92 - 5.1 + trace(c, 16) * .4;
      if (boat && x > -3 && x < 2.8) continue;
      for (let i = 0; i < 9; i++) {
        const n = c * 9 + i, u = x + (trace(n, 17) - .5) * .5, z = rim - .12 + trace(n, 18) * .24;
        const h = .24 + trace(n, 19) * (c % 3 ? .34 : .62), bend = (trace(n, 20) - .5) * .36;
        const mid = [u + bend * .35, .6 + h * .65, z], tip = [u + bend, .6 + h, z + .04];
        const tone = snow ? ice[i % 3] : ["#4f7040", "#6f8a42", "#8f9c4c"][i % 3];
        quad([u - .025, .6, z], [u + .025, .6, z], [mid[0] + .018, mid[1], z], [mid[0] - .018, mid[1], z], tone, 2);
        triangle([mid[0] - .018, mid[1], z], [mid[0] + .018, mid[1], z], tip, tone, 5);
        if (i === 4 && c % 3 === 0) stroke([mid, [mid[0] + bend * .3, mid[1] + .2, z]], "#6d4430", 5);
      }
    }
    const [deep, face2, glint, foam, spark, trough] = drear
      ? ["#24404c", bank ? "#1f3844" : "#2b4a54", "#567682", "#d8d6c0", "#e4ead8", "#0f252e"]
      : ["#418c91", bank ? "#39637b" : "#4ba397", "#78b8b0", "#ffdfa3", "#aff3cd", "#216077"];
    block(0, 0, -13, 42, water, 26, deep, face2, deep, water6);
    for (let i = 0; i < 16 && !snow; i++) {
      const x = trace(i, 21) * 9 - 4.5, z = rim - .65 - trace(i, 22) * 1.3, r = .09 + trace(i, 23) * .13;
      if (boat && x > -3 && x < 2.8) continue;
      const rimAt = (j) => [x + Math.cos(j * .82 + i) * r, water + .006, z + Math.sin(j * .82 + i) * r * .7];
      for (let j = 0; j < 7; j++) triangle([x, water + .006, z], rimAt(j), rimAt(j + 1), j % 2 ? "#54804a" : "#6a9355", water6);
    }
    for (let i = 0; i < 350; i++) {
      const x = roll() * 20 - 10,
        z = rim - roll() * 10;
      const k = roll() * 0.89;
      triangle(
        [x, water + 0.002, z],
        [x + k, water + 0.002, z + 0.05],
        [x - 0.2, water + 0.002, z + 0.06],
        i % 4 ? glint : foam,
        water6,
      );
      stroke(
        [
          [x, water + 0.01, z],
          [x + k, water + 0.01, z - 0.025],
        ],
        i % 3 ? spark : trough,
        1.56,
      );
    }
  }
  for (let i=0;i<1150;i+=3) {
    const z=trace(i,1)*7.4-4.42, x=(trace(i,2)-.5)*11;
    if(z<rim+.14)continue;
    const d = Math.abs(x - .79*Math.sin(z*.72));
    const len=.02+trace(i,3)*.075;
    const c = snow ? ice[i%4] : d < 1.25 ? ["#b08c5e","#8f6c4a","#a8905c"][i%3]
      : ["#8c9a4f","#a39a4e","#5f7238","#9a6b3e"][i%4];
    triangle([x,.6535,z],[x+len,.6535,z+.045],[x+len*1.7,.6535,z-.01], c, soft);
  }
  const grain = samples(seed,id)("ground");
  let mark = 0;
  const fleck = () => grain(mark++);
  function pine(x, z, h) {
    const near = z > -9;
    const leaf = ["#123943", "#215558", "#347067", "#407863", "#175054"];
    turn(x,.31,z,[[0,.057*h],[.35*h,.023*h],[h,.018]],bark,7);
    for (let j=0;j<7;j++) {
      const n = near ? 18 : 10;
      const angle = fleck() * tau;
      const radius = h * (.164 - .018*j);
      const height = .48 + h*(.085 + j*.125);
      const tip = [x, height+h*.32,z];
      const branch = Array.from({ length:n }, (_,i)=>{
        const a=angle+i*tau/n, r=radius*(.79+.41*fleck());
        return [x+Math.cos(a)*r,height+radius*(.16*fleck()+(i%2)*.26),z+Math.sin(a)*r];
      });
      for(let i=0;i<n;i++) {
        const a=branch[i], b=branch[(i+1)%n];
        const cap = p=>p.map((v,k)=>v*.67+tip[k]*.33);
        triangle([x,height+.07,z], a, b, leaf[0], 2);
        quad(a,b,cap(b),cap(a),leaf[i%5],2);
        triangle(cap(a),cap(b),tip,snow ? ice[(i+j)%3] : leaf[(i+1)%5],snow?0:2);
        if(near || i%3===0) stroke([tip,cap(a),a],snow?"#bce1eb":"#95a25e",1.48);
      }
    }
  }
  for (let i = 0; i < 26 && !hill; i++) {
    const x = (i - 13) * 1.73,
      z = -15 + roll() * 4;
    const h = (alpine ? 5 : 2) + roll() * 3.4;
    if (!willow) stone(x, 0.03, z - 6, 5, h, 5, alpine ? ice : moss,0,true);
    if (willow) osiers(x, z, h * (id === "willows-landing" && i === 14 ? .46 : .24), i);
    else if (alpine || river) pine(x, z, h * 0.9);
    else if (i % 2) tree(x, 0.52, z, h * 0.51);
    else stone(x, 0.36, z, 2, h * 0.55, 1.8, leaf, 2);
  }
  if (hill) {
    for(let j = 0; j < 4; j++){
      const ridge = curve(108,t=>[32*t-16,.51+j*.32+fleck()*.18+.45*Math.sin(15*t+j*3),-7-j*3]);
      for(let i=1;i<ridge.length;i++){
        const [x,,z]=ridge[i-1];
        quad([x,0,z],[ridge[i][0],0,z],ridge[i],ridge[i-1],["#5d8849","#3b7160","#476567","#4f6383"][j]);
      }
      stroke(ridge,"#dfe5ac",1.2);
    }
  }
  function ribbons(x, y, z) {
    for (let i = 0; i < 12; i++) {
      const q = x + roll() * 3.3 - 1.65,
        s = roll() * 0.57,
        sign = i % 3 ? 1 : -1;
      const line = curve(12, (t) => [
        q + sign * t * (0.35 + s) + 0.09 * Math.sin(12 * t),
        y + s - 1.18 * t,
        z + 0.14 * Math.sin(6 * t),
      ]);
      for (let n = 1; n < line.length; n++) {
        const flap = ([a, b, c]) => [a + 0.09, b - 0.03, c + 0.05];
        quad(
          line[n - 1],
          line[n],
          flap(line[n]),
          flap(line[n - 1]),
          ["#d63445", gold, "#36b6b4", "#fff3cf"][i % 4],
        );
      }
      stroke(line, gold, 1.3);
    }
  }
  function osiers(x, z, r, n) {
    const toward = x > 0 ? -1 : 1, top = water + r * 2.4, head = x + toward * r * .8;
    limb([[x, water, z, r * .16], [x + toward * r * .2, water + r * 1.2, z, r * .12], [head, top, z, r * .06]], 5);
    clump(head, top, z, r, n);
    clump(head - toward * r * .7, top - r * .55, z - .2, r * .62, n + 1);
    for (let i = 0; i < 13; i++) {
      const u = head + r * (i / 6 - 1), v = top - r * .15, end = v - r * (1.1 + .09 * (i % 5));
      stroke([[u, v, z + r * .7], [u + toward * r * .25, (v + end) / 2, z + r * .75], [u + toward * r * .55, end, z + r * .7]],
        (drear ? ["#5c6b50", "#3f4d3c"] : ["#54733a", "#426038"])[i % 2], 2.4);
    }
  }
  function tuft(x, z, h, verge) {
    for (let j = 0; j < 9; j++) {
      const a = x + (roll() - .5) * .34, b = z + roll() * .18, lift = .08 + h * (.5 + .7 * roll());
      const lean = (j - 4) * .032 * verge + (roll() - .5) * .08, tone = ["#4e6b36", "#66803a", "#829043"][j % 3];
      const mid = [a + lean * .4, .65 + lift * .7, b - .02], tip = [a + lean * 1.5, .65 + lift, b - .08];
      quad([a - .02, .65, b], [a + .02, .65, b], [mid[0] + .017, mid[1], mid[2]], [mid[0] - .017, mid[1], mid[2]], tone, 2);
      triangle([mid[0] - .017, mid[1], mid[2]], [mid[0] + .017, mid[1], mid[2]], tip, mix(tone, "#b9ac5c", .3), 5);
    }
  }
  function willowRow() {
    block(0, 0, 0, 44, water, 34, ...(drear ? ["#24404c", "#2b4a54", "#24404c"] : ["#418c91", "#4ba397", "#418c91"]), water6);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * 3.5 + side * .85 + roll() * .5;
        willowTree(x, willowLane(x) + side * (1.95 + .3 * roll()), 3.7 + .7 * roll());
      }
      for (let i = 0; i < 15; i++) if ((i + side) % 3) {
        const x = (i - 7) * 2.1 + side * .5, y = 3.75 + .4 * roll(), z = willowLane(x) + side * (.45 + .4 * roll()), r = 1 + .25 * roll();
        clump(x, y, z, r, i);
        for (let j = 0; j < 7; j++) tress([x + (roll() - .5) * 2 * r, y - r * .3, z + side * roll() * r], .5 + .7 * roll(), side * .1, j);
      }
      for (let i = 0; i < 10; i++) osiers((i - 4.5) * 3.4 + roll(), side * (4.4 + 1.2 * roll()), .85 + .3 * roll(), i);
      for (let i = 0; i < 9; i++) osiers((i - 4) * 3.6 + roll(), side * (8.5 + 4 * roll()), .95 + .3 * roll(), i + 3);
      for (let i = 0; i < 56; i++) {
        const x = roll() * 30 - 15, off = 1.1 + 2.6 * roll() ** 1.5;
        tuft(x, willowLane(x) + side * off, .2 + .5 * roll(), Math.min(1, off - .5));
      }
    }
  }
  function clump(cx, cy, cz, r, n) {
    const rows = [[-.36, .68], [-.02, 1], [.36, .72]].map(([up, out], j) => {
      const ring = Array.from({ length: 8 }, (_, i) => {
        const a = i * tau / 8 + j * .4 + n, d = r * out * (.8 + .4 * trace(n * 8 + i, 61 + j));
        return [cx + Math.cos(a) * d, cy + r * (up + .2 * (trace(n * 8 + i, 64 + j) - .5)), cz + Math.sin(a) * d * .8];
      });
      return [...ring, ring[0]];
    });
    const tones = drear ? n % 2 ? ["#35453f", "#4b5d50", "#68766a", "#89937f"] : ["#3b4a42", "#56665a", "#76816e", "#9ba28a"] : n % 2 ? ["#29453a", "#3c5d38", "#587837", "#80933c"] : ["#304c38", "#486a39", "#6b8739", "#97a646"];
    const [low, hip, high] = rows;
    for (let i = 0; i < 8; i++) {
      triangle([cx, cy - r * .5, cz], low[i + 1], low[i], tones[0], 2);
      quad(low[i], low[i + 1], hip[i + 1], hip[i], tones[1], 2);
      quad(hip[i], hip[i + 1], high[i + 1], high[i], tones[2], 2);
      triangle(high[i], high[i + 1], [cx, cy + r * .66, cz], tones[3], 2);
      const [a, b, c] = hip[i];
      triangle(hip[i], hip[i + 1], [a + (a - cx) * .26, b - r * .34, c + (c - cz) * .26], tones[1 + i % 2], 2);
    }
  }
  function limb(spine, sides) {
    const rings = spine.map(([x, y, z, r]) => curve(sides, (t) => [x + Math.sin(t * tau) * r, y, z + Math.cos(t * tau) * r]));
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < sides; i++)
        panel(rings[j - 1][i], rings[j - 1][i + 1], rings[j][i + 1], rings[j][i], bark[(i + 2) % 5], 1);
    for (const i of [0, 1, sides - 1]) stroke(rings.map((ring) => ring[i]), i ? shade : "#c88450", 1.5);
  }
  function tress([u, v, w], length, out, n) {
    const path = curve(7, (t) => [u + out * Math.sin(t * 1.7) + .05 * Math.sin(t * 6 + n), v - length * t, w]);
    const tone = (drear ? ["#5f6e58", "#798468", "#99a085", "#4c5c4e"] : ["#54733a", "#728c38", "#97a042", "#426038"])[n % 4];
    stroke(path, tone, 1.5);
    for (let j = 1; j < path.length; j++) {
      const [a2, b2, c2] = path[j], side = j % 2 ? .052 : -.052;
      triangle(path[j - 1], [a2 + side, b2 - .03, c2 + .03], path[j], tone, 2);
      triangle(path[j - 1], [a2 - side * .5, b2 + .05, c2 - .02], path[j], mix(tone, drear ? "#c3c6b0" : "#c0bc5a", .25), 2);
    }
  }
  function willowTree(x, z, h) {
    const toward = x > 0 ? -1 : 1, shear = willow ? toward * .17 : 0;
    const s = h / 4.36, at = (a, b, c) => [x + (a + shear * Math.max(0, b - .5)) * s, .43 + b * s, z + c * s];
    const lean = (roll() - .5) * .36;
    const finish = g.plant?.(x, .43, z, .65 * s, 5 * s);
    const node = (a, b, c, r) => [...at(a, b, c), r * s];
    limb([node(0, .12, 0, .62), node(0, .52, 0, .39), node(lean, 1.25, 0, .3),
      node(lean * .5, 2.1, -.05, .25), node(0, 2.8, 0, .14)], 9);
    for (let i = 0; i < 7; i++) {
      const a = i * tau / 7 + .5, dx = Math.cos(a), dz = Math.sin(a), r = 1.05 + .45 * roll();
      const top = at(dx * .24, 1.08, dz * .24), ridge = at(dx * .6, .52, dz * .54), tip = at(dx * r, .24 / s, dz * r * .8);
      for (const side of [-.14, .14]) {
        const foot = at(dx * .52 - dz * side * 1.3, .23 / s, dz * .48 + dx * side * 1.3);
        face(top, foot, ridge, bark[side < 0 ? 3 : 1], 1);
        face(ridge, foot, tip, bark[side < 0 ? 0 : 4], 1);
      }
      stroke([top, ridge, tip], shade, 1.4);
    }
    const crown = [[-1.55, 2.95, .1, .72], [-.8, 3.65, -.25, .86], [.15, 4.02, 0, .95], [1.05, 3.62, .12, .84],
      [1.68, 2.92, -.1, .68], [-.4, 3.05, .42, .66], [.62, 3.12, -.5, .78], [-1.12, 3.2, -.55, .66]];
    crown.forEach(([a, b, c, r], i) => {
      const end = at(a, b - r * .25, c);
      limb([node(lean * .4, 2.05 + .08 * i, 0, .11), [...end, .035 * s]], 5);
      clump(...at(a, b, c), r * s, i + Math.round(h * 7));
    });
    finish?.();
    for (let i = 0; i < 84; i++) {
      const [a, b, c, r] = crown[(i * 3) % 8], turnBy = roll() * tau;
      const [u, v, w] = at(a + Math.cos(turnBy) * r * .95, b - r * .18, c + Math.sin(turnBy) * r * .72);
      const len = Math.min(v - 1.62, (.45 + roll() * 1.35) * s), out = willow ? toward * .34 : Math.sign(u - x) * .16;
      if (len < .2) continue;
      tress([u, v, w], len, out, i);
    }
  }
  if (willow || tarn || id.endsWith("bridge")) {
    willowTree(bank ? 1.89 : -3.12, -2, 4.36);
    if (id === "willows-thicket") {
      for (let i = 0; i < 5; i++) willowTree(1.95 + i * 0.86, -2.1 - i * 0.84, 3 + roll());
    } else if (!bank) willowTree(5.6, -3.8, 5);
    for (const [x, z, h] of (willow && {
      "willows-landing": [[-5.3, -4.3, 3.7], [4.1, -5, 3.4], [-2.4, -6.2, 2.9]],
      "willows-camp": [[-5.3, -4, 3.8], [-.9, -5.9, 2.9], [3.5, -5.2, 3.4]],
      "willows-thicket": [[-5, -3.6, 3.6], [-1.2, -5.8, 3.1]],
      "willows-bank": [[-4.4, -3.9, 3.8], [-1.3, -5.8, 3], [4.9, -4.1, 3.6]],
    }[id]) || []) willowTree(x, z, h);
  }
  if (hill || meadow) {
    tree(-1.86, 0.65, -2.29, 1.53, meadow);
    if (hill) {
      ribbons(-1.54, 3.78, -1.17);
      for (const [x, y, z, w] of [[-4.8, .5, -4.6, 1.7], [-1.6, .35, -5.4, 2.1], [2.2, .55, -4.9, 1.8], [5.4, .4, -4.3, 1.6], [.9, .2, -6.3, 2.4]])
        for (const [u, k] of [[0, 1], [-.7, .7], [.75, .62]])
          stone(x + u * w, y, z, w * .62 * k, .75 * k, .7, ["#cdd3e8", "#f4ecec", "#fff8ea", "#b7bfd9"]);
      for (let i = 0; i < 5; i++)
        stone(2.05, .6 + i * .27, -2.1, .52 - i * .08, .34, .4 - i * .05, granite);
      stroke([[2.05, 1.9, -2.1], [2.05, 3.15, -2.1]], "#6b4232", 6);
      for (let i = 0; i < 3; i++) {
        const y = 3.1 - i * .3;
        triangle([2.05, y, -2.08], [2.05, y - .2, -2.08], [2.85 - i * .12, y - .02, -2.02], blush[i % 3], 2);
      }
    }
    else
      for (let i = 0; i < 45; i++) {
        const a=roll()*5.2-4, b=.65+roll()*2.74, c=-1.9+roll();
        stroke([[a,b,c],[a+.065,b+.056,c+.02],[a+.164,b+.061,c+.05]],blush[i%3],2.29);
        stone(i * 0.22 - 4.8, 0.53, -3.6 + roll() * 0.3, 0.36, 0.6 + roll() * 0.23, 0.41, granite);
      }
  }
  if (!river && !hill && !meadow) {
    for (let i = 0; i < 10; i++) {
      const x = (i % 2 ? 1 : -1) * (3.5 + roll() * 3.5),
        z = -2 - roll() * 7;
      if (alpine) {
        if (snow) pine(x, z, 3 + roll() * 4);
        stone(x, 0.03, z, 1.86, 1.65 + roll() * (snow ? .65 : 2.43), 2.47, rock,0,true);
      } else if (id.endsWith("glade")) {
        turn(
          x,
          0,
          z,
          [
            [0, 0.29],
            [5, 0.14],
            [8, 0.1],
          ],
          ["#cab797", "#f8ebbe", "#efdbc1", "#948081"],
        );
        for (let j = 0; j < 19; j++) block(x, roll() * 5, z + 0.173, 0.14, 0.045, 0.068, "#493643");
        stone(x, 4 + roll(), z, 2.14, 2, 2, leaf, 2);
      } else tree(x, 0.55, z, 1.27 + roll());
    }
    for (let i = 0; i < 108; i++) {
      const z = 1 - i * 0.102;
      stone(
        Math.sin(z * 0.72) * 0.79 + roll() * 2.16 - 1.08,
        0.605,
        z,
        0.11 + roll() * 0.21,
        0.061 + roll() * 0.03,
        0.19,
        trail || !alpine ? ["#8c6848", "#b59058", "#d6b16c", "#83584b"] : granite,
      );
    }
  }
  if (hollow) {
    const x = id === "forest-oak" ? 1.03 : -1.19,
      z = -3.39;
    tree(x, 0.5, z - 1.7, 2.42);
    turn(
      x,
      0.5,
      z,
      [
        [0, 2.42],
        [0.75, 1.86],
        [3.9, 1.18],
        [6.48, 1.96],
      ],
      bark,
      28,
    );
    for (let i = 0; i < 46; i++) {
      const a = (i / 45 - 0.5) * 3;
      stroke(
        curve(16, (t) => {
          const r = t < 0.13 ? 2.48 - t * 4.26 : 1.91 - 0.72 * Math.sin((t - 0.12) * 3.65);
          return [
            x + r * Math.sin(a + 0.066 * Math.sin(t * 9)),
            0.51 + 5.7 * t,
            z + r * Math.cos(a + 0.066 * Math.sin(t * 9)),
          ];
        }),
        i % 3 ? "#392638" : "#ce854d",
        2.3,
      );
    }
    for (let i = 0; i < 34; i++) {
      const f = (t) => [
        x + 0.68 * Math.cos(t * tau),
        2.4 + 1.02 * Math.sin(t * tau),
        z + 1.94 - 0.25 * Math.sin(t * tau),
      ];
      triangle([x, 2.4, z + 1.94], f(i / 34), f((i + 1) / 34), shade);
      stroke([f(i / 34), f((i + 1) / 34)], "#f6a354", 3);
    }
    if (id === "forest-oak" && oak) {
      const point = ([u,v,w]) => [x+1.23*u, 1.18+1.23*v, z+2.08+1.23*w];
      woodlandFigure("oak", figureMesh({
        triangle: (a,b,c,k) => g.triangle(point(a), point(b), point(c), k),
        stroke: (points,k,width) => g.stroke(points.map(point), k, width),
      }), oak === "Sleep");
    }
    if (id.endsWith("hollow")) block(x, 1.77, z + 2.08, 1.49, 0.087, 0.48, timber, gold);
  }
  if (trail) {
    const z = id.endsWith("garden") ? -5.28 : -9,
      x = 1.5;
    block(x, 0.6, z, 4.6, 2.9, 2.1, "#526f77", shade, shade, 1);
    triangle([x - 2.36, 3.48, z + 1.06], [x + 2.36, 3.48, z + 1.06], [x, 5.24, z + 1.06], "#475061");
    for (const s of [-1, 1])
      quad(
        [x, 5.35, z + 1.45],
        [x + 2.8 * s, 3.27, z + 1.45],
        [x + 2.8 * s, 3.27, z - 2],
        [x, 5.35, z - 2],
        "#9d4836",
      );
    for (let j = 0; j < 16; j++) block(x, 0.62 + j * 0.175, z + 1.052, 4.6, 0.027, 0.079, "#273643");
    const attic = (t, r) => [x + r * Math.cos(t * tau), 4 + r * Math.sin(t * tau), z + 1.13];
    for (let i = 0; i < 24; i++)
      triangle(attic(0, 0), attic(i/24, 0.32), attic((i+1)/24, 0.32), "#ffb044", 4);
    for (const r of [0.32, 0.39]) stroke(curve(40,t=>attic(t,r)), shade, 4);
    for (const s of [-1,1]) {
      stroke([attic(0.125*s,0.32), attic(0,0), attic(0.5+0.125*s,0.32)], shade, 3.8);
      const eave = (t, h) => [x + s * t * 2.79, 5.34 - t * 2.08 + h, z + 1.48];
      quad(eave(0,0),eave(1,0),eave(1,-0.19),eave(0,-0.19),timber,1);
      stroke([eave(0,-0.14),eave(0.5,-0.14),eave(1,-0.14)],gold,2.6);
      block(x+s*2.19,0.57,z+1.14,0.18,2.98,0.25,shade,timber,shade,1);
      for (let i = 0; i < 42; i++) {
        const [a,b,c] = eave(0.2+trace(i,s+31)*0.72,-0.12);
        const l = trace(i,s+41)*0.36;
        triangle([a,b,c],[a+0.11,b+0.07,c+0.04],[a+0.04,b-l,c+0.08],leaf[i%4],2);
      }
    }
    for (let j = -1; j <= 1; j++) {
      const center = x + j * 1.44;
      g.light(center, 1.83, z + 1.51, 0.49);
      block(center,1.17,z+1.13,1.15,1.47,0.15,shade);
      for (const y of [1.19,2.52]) block(center,y,z+1.22,1.26,0.1,0.32,timber,gold,shade,1);
      for (let i = 0; i < 17; i++) {
        const a = center + i * 0.064 - 0.51, b = 1.28 + trace(j+5,i)*0.21;
        triangle([a-0.04,1.23,z+1.37],[a+0.06,1.23,z+1.36],[a+0.12,b,z+1.35],leaf[i%4],2);
        if (i % 2) stroke([[a,b,z+1.36],[a+0.053,b+0.042,z+1.36]],blush[i%4],4.3);
      }
      block(center, 1.29, z + 1.2, 0.95, 1.25, 0.094, "#ffb854", gold, gold, 4);
      block(center, 1.26, z + 1.26, 0.063, 1.31, 0.094, shade);
      block(center, 1.87, z + 1.26, 1, 0.08, 0.1, shade);
    }
    for (let j = 0; j < 11; j++) {
      const a = -1.8 + j * 0.26,
        b = 0.77 - j * 0.4;
      stone(a, 0.652, b, 0.108, 0.02, 0.088, bark);
      for (let i = -1; i <= 1; i++)
        stone(a + i * 0.083, 0.652, b - 0.11 + 0.022 * Math.abs(i), 0.046, 0.021, 0.043, bark);
    }
  }
  if (id.endsWith("archway")) {
    for (let j = 0; j < 18; j++) {
      const p = (t, r, z) => [1.22 + Math.cos(t * Math.PI) * r, 1.68 + Math.sin(t * Math.PI) * r, z];
      const a = j / 18,
        b = (j + 1) / 18;
      for (const z of [-4, -4.69])
        quad(p(a, 1.67, z), p(b, 1.67, z), p(b, 2.22, z), p(a, 2.22, z), rock[j % 3]);
      for (const r of [1.67, 2.22])
        quad(p(a, r, -4), p(b, r, -4), p(b, r, -4.69), p(a, r, -4.69), granite[3]);
      stroke([p(a, 1.67, -3.99), p(a, 2.22, -3.99)], shade, 2);
      stone(...p(a, 2.22, -3.92), 0.32, 0.27, 0.26, leaf, 2);
    }
    for (const x of [-0.73, 3.17]) block(x, 0.33, -4.34, 0.57, 1.36, 0.7, granite[1]);
    for (let i = 0; i < 21; i++) {
      const x = -5.8 + roll() * 4.53;
      stone(x, 0.08, -5 - roll() * 1.6, 1.53, 2 + roll() * 3.4, 1.8, moss,0,true);
      stone(x, 0.12, -2.89 - roll() * 0.86, 0.73, 0.78 + roll() * 0.35, 0.61, granite);
    }
    for (let j = 0; j < 25; j++) {
      const x = -3.8 + 0.07 * j;
      quad(
        [x, 0.38, -2.87],
        [x + 0.072, 0.38, -2.87],
        [x + 0.065, 4.63, -4.34],
        [x, 4.63, -4.34],
        ice[j % 3],
      );
      stone(x, 0.37, -2.78 + roll() * 0.2, 0.31, 0.38, 0.35, ice);
    }
  }
  if (bridge) {
    const point = (t, y, z) => [9 * t - 4.5, 0.82 + Math.sin(t * Math.PI) * 0.89 + y, z];
    for (let j = 0; j <= 34; j++) {
      block(...point(j / 34, 0, -4.28), 0.26, 0.18, 1.66, bark[j % 5], snow ? "#fbfff5" : "#d18a4c");
      if (j % 4 === 1)
        for (const z of [-3.55, -5]) block(...point(j / 34, -0.43, z), 0.13, 1.36, 0.13, shade);
    }
    for (const z of [-3.55, -5]) {
      for(let j=0;j<34;j++){
        const a=j/34,b=(j+1)/34;
        quad(point(a,.94,z),point(a,.85,z),point(b,.85,z),point(b,.94,z),timber);
        quad(point(a,0,z),point(a,-.096,z),point(b,-.096,z),point(b,0,z),shade);
      }
      stroke(curve(24,t=>point(t,.94,z)),gold,1.71);
      for (const j of [5,13,21,29]) {
        const [x,y] = point(j/34,0,z);
        block(x,.12,z,.17,y-.12,.16,shade);
      }
      for (const x of [-4.44,4.44]) stone(x,.03,z,1.46,1.02,1.53,rock,0,true);
    }
  }
  if (id.endsWith("monolith")) {
    stone(0.8, 0, -3.3, 1.36, 4.55, 1.14, granite,0,true);
    stroke(
      curve(120, (t) => [0.73 + t * 0.63 * Math.cos(t * 21), 2.84 + t * 0.73 * Math.sin(t * 21), -2.1]),
      gold,
      3.8,
    );
  }
  if (id.endsWith("pass") || id.endsWith("monolith"))
    for (let j = 0; j < 7; j++)
      stone(-1.6, 0.53 + j * 0.24, -1.59, 0.82 - j * 0.094, 0.467, 0.56 - j * 0.05, rock);
  const [fireX, fireZ] = camp ? [1.9, -2.25] : [1.47, -1.24];
  if (/glade|monolith|tarn|camp/.test(id)) {
    for (let i = 0; i < 15; i++) {
      const a = (tau * i) / 15;
      stone(fireX + Math.cos(a) * 0.58, 0.6, fireZ + Math.sin(a) * 0.46, 0.17, 0.25, 0.17, granite);
      if (camp)
        triangle(
          [fireX - .13, 0.68, fireZ + .06],
          [fireX + .2, 0.68, fireZ + .01],
          [fireX - .11 + roll() * 0.38, 0.95 + roll() * 0.36, fireZ + .04 + roll() * 0.4],
          i % 2 ? "#ff5728" : "#ffcd5e",
          4,
        );
    }
  }
  if (camp && !tent) {
    const pole = (from, to) => stroke([from, to], "#b98a54", 11);
    pole([-.65, 3.18, -1.8], [-.65, 3.18, -4.7]);
    for (const z of [-1.8, -4.7])
      for (const s of [-1, 1]) pole([-.65 + .95 * s, .6, z], [-.65 - .14 * s, 3.42, z]);
    const bedroll = (x, w, r, k) => {
      const at = (end, i) => [x + end * w / 2, .65 + r + Math.sin(i * tau / 9) * r, -1.55 + Math.cos(i * tau / 9) * r];
      for (let i = 0; i < 9; i++) {
        quad(at(-1, i), at(1, i), at(1, i + 1), at(-1, i + 1), k);
        for (const end of [-1, 1]) triangle([x + end * w / 2, .65 + r, -1.55], at(end, i), at(end, i + 1), i % 2 ? "#4c5c40" : "#8f9c70");
      }
    };
    bedroll(.3, 1.3, .21, "#76905f");
    for (const x of [-.05, .65]) bedroll(x, .13, .23, "#d9a560");
  }
  if (camp && tent) {
    for (const s of [-1, 1]) {
      quad(
        [-0.65, 3.18, -1.8],
        [-0.65, 3.18, -4.7],
        [-0.65 + 1.65 * s, 0.6, -4.7],
        [-0.65 + 1.65 * s, 0.6, -1.8],
        "#e9b267",
      );
      triangle(
        [-0.65, 3.18, -1.8],
        [-0.65 + 1.65 * s, 0.6, -1.8],
        [-0.65 + s * 0.88, 0.6, -1.67],
        "#ffce86",
      );
      stroke(
        [
          [-0.65, 3.18, -1.8],
          [-0.65 + 2.23 * s, 0.65, -1.68],
        ],
        shade,
        2,
      );
    }
    triangle(
      [-0.65, 3.17, -1.9],
      [-2.3, 0.65, -1.9],
      [1, 0.65, -1.9],
      painting.includes("pressure") ? "#6b2f32" : "#3c2531",
    );
  }
  if (camp) {
    turn(
      fireX,
      1,
      fireZ,
      [
        [0, 0.03],
        [0.02, 0.22],
        [0.22, 0.29],
        [0.36, 0.23],
        [0.42, 0.28],
        [0.43, 0.03],
      ],
      ["#34313c", "#494049", "#27243b"],
    );
    block(fireX, 1.42, fireZ, 0.43, 0.04, 0.35, "#bf5029");
    stroke(
      [
        [fireX - .12, 1.43, fireZ],
        [fireX - .6, 2.01, fireZ],
      ],
      "#c88247",
      9,
    );
  }
  if (night && camp) {
    g.light?.(fireX - .2, 2.05, fireZ + .9, 2.4);
    light(fireX - .4, 1.3, fireZ + .9, 1.5);
  }
  const cups = [[.55, -.75, .23], [1.15, -.55, .18], [1.4, -1.15, .27], [.8, -1.5, .19], [2.15, -.7, .21]];
  if (glow) willowNight();
  if (willow) unease();
  function unease() {
    const mark = (x, z, rx, rz, k, y = .657) => {
      const at = i => [x + Math.cos(i * tau / 9) * rx, y, z + Math.sin(i * tau / 9) * rz];
      for (let i = 0; i < 9; i++) face([x, y, z], at(i), at(i + 1), k, soft);
    };
    if (id === "willows-landing")
      for (let i = 0; i < 9; i++) mark(3.1 - i * .12 + (i % 2 ? .14 : -.14), -2.55 + i * .2, .085, .135, "#36322a");
    if (id === "willows-thicket")
      for (const [x, z, r] of cups) {
        mark(x, z, r * 1.1, r * .8, "#aa9a80", .654);
        mark(x, z + r * .08, r * .8, r * .56, "#5d5244", .655);
        mark(x, z + r * .14, r * .34, r * .24, "#27231f", .656);
      }
    const withy = (path, w, k) => {
      for (let n = 1; n < path.length; n++) {
        const [a, b, c] = path[n - 1], [u, v, t] = path[n], thin = w * (1 - .7 * n / path.length);
        quad([a - w, b, c], [a + w, b, c], [u + thin, v, t], [u - thin, v, t], k, soft);
        w = thin;
      }
    };
    if (id === "willows-camp")
      for (let i = 0; i < 17; i++) {
        const a = i * tau / 17, x = .45 + Math.cos(a) * 1.05, z = -1.45 + Math.sin(a) * .55;
        const h = .15 + .17 * trace(i, 81), tip = [x - Math.cos(a) * .09, .65 + h, z];
        withy([[x, .65, z], [x, .65 + h * .7, z], tip], .016, "#35402c");
        for (const side of [-.08, .08])
          triangle([x, .65 + h * .55, z], [x + side, .65 + h, z], [x + side * .3, .65 + h * .6, z], "#aab88c", soft);
      }
    if (id === "willows-bank")
      for (const [x, z, dx, dz, lift, n] of [[-.2, .5, .34, .5, .34, 0], [.12, .35, -.18, .62, .2, 1], [.38, .6, .6, .28, .46, 0],
        [.8, .42, .1, .55, .17, 1]]) {
        const at = (t, y) => [x + dx * t + .07 * Math.sin(t * 9 + lift * 20), .65 + y * lift, rim + z + dz * t];
        const tone = n ? "#8f836c" : "#bfb59a";
        withy([at(0, 0), at(.22, .8), at(.45, 1), at(.7, .45), at(1, 0)], .05, tone);
        withy([at(.45, 1), [at(.3, 0)[0] - .16, .65 + lift * 1.45, rim + z + .1]], .022, tone);
      }
  }
  function willowNight() {
    const disc = (x, y, z, rx, rz, k) => {
      const at = i => [x + Math.cos(i * tau / 10) * rx, y, z + Math.sin(i * tau / 10) * rz];
      for (let i = 0; i < 10; i++) triangle([x, y, z], at(i), at(i + 1), k, 4);
    };
    if (id === "willows-thicket") {
      for (const [x, z, r] of cups) {
        disc(x, .657, z, r * 2.1, r * 1.5, "#3f9c6a");
        disc(x, .659, z, r * 1.4, r, "#6fd99a");
        turn(x, .66, z, [[0, r * .55], [r * .45, r], [r * 1.1, r * .95]], ["#3fae74", "#5ad694"], 10, 4);
        turn(x, .66 + r * 1.1, z, [[0, r * 1.02], [r * .3, r * 1.02]], ["#8dffc0", "#b9ffd2"], 10, 4);
        turn(x, .66 + r * 1.4, z, [[0, r * 1.18], [r * .3, r * .7], [r * .45, r * .2], [r * .7, r * .16]], ["#304539", "#415a4a"], 10);
      }
      light(.1, 1.55, .9, 1.1);
      return;
    }
    for (let i = 0; i < 260; i++) {
      const spread = trace(i, 71), x = (trace(i, 72) - .5) * (4 + spread * 7) + .9,
        z = rim - .5 - spread * 2.6, w = .12 + trace(i, 73) * .36;
      disc(x, .665 + .09 * trace(i, 74), z, w, .05 + .05 * trace(i, 75), ["#8fc4c6", "#cfeee4", "#5f97b4"][i % 3]);
    }
    light(-.15, 1.6, 1, 1.15);
  }
  if (tarn || id === "willows-landing") {
    if (painting.includes("boatman")) {
      const x = 1.12,
        z = -3.83;
      turn(
        x,
        0.68,
        z,
        [
          [0, 0.35],
          [0.37, 0.27],
          [0.83, 0.21],
          [0.89, 0.08],
        ],
        ["#474052", "#332d3e", "#445369"],
      );
      stone(x, 1.51, z, 0.15, 0.35, 0.16, bark);
      turn(
        x,
        1.76,
        z,
        [
          [0, 0.33],
          [0.04, 0.33],
          [0.17, 0.14],
          [0.19, 0],
        ],
        bark,
      );
      stroke(
        [
          [x + 0.67, 0.38, z + 0.86],
          [x + 0.18, 1.31, z + 0.26],
          [x - 0.21, 2.13, z - 0.23],
        ],
        shade,
        5,
      );
      stroke(
        [
          [x - 0.17, 1.48, z + 0.09],
          [x - 0.21, 1.22, z + 0.24],
          [x + 0.26, 1.32, z + 0.35],
        ],
        "#272139",
        11,
      );
    }
    if (painting.includes("otter")) {
      const x = 1.34,
        z = -2.35;
      stone(x, 0.63, z, 0.21, 0.55, 0.19, bark);
      stone(x, 0.99, z, 0.23, 0.32, 0.21, bark);
      stone(x, 1.026, z + 0.17, 0.135, 0.145, 0.094, ["#ffd995", "#bc9155", "#fde7bc"]);
      for (const s of [-1, 1]) {
        stone(x + s * 0.136, 1.213, z, 0.064, 0.109, 0.083, bark);
        stone(x + s * 0.077, 1.149, z + 0.185, 0.03, 0.055, 0.029, [shade, shade, shade]);
        for (let i = 0; i < 3; i++)
          stroke(
            [
              [x, 1.109, z + 0.251],
              [x + s * 0.31, 1.06 + i * 0.052, z + 0.297],
            ],
            gold,
            1,
          );
      }
      stroke(
        [
          [x, 0.73, z],
          [x + 0.29, 0.681, z + 0.21],
          [x + 0.63, 0.673, z + 0.14],
        ],
        timber,
        12,
      );
    }
    const mended = painting.includes("mended");
    const keel = (t, s, r) => [
      t * 4.8 - 2.58,
      water + r * (0.46 + 0.33 * Math.pow(2 * t - 1, 4)),
      -3.85 + s * Math.sin(t * Math.PI) * (0.31 + 0.36 * r),
    ];
    for (let j = 0; j < 24; j++)
      for (const s of [-1, 1]) {
        const a = j / 24,
          b = (j + 1) / 24;
        panel(
          keel(a, s, 0),
          keel(b, s, 0),
          keel(b, s, 1),
          keel(a, s, 1),
          mended || tarn ? "#83432f" : "#a87243",
          0,
        );
        if (s === 1 && j % 3 === 0) stroke([keel(a, s, 0), keel(a, s, 1)], shade, 1.6);
        if (j % 5 === 2)
          block(...keel(a, 0, 0.91), 0.18, 0.085, Math.sin(a * Math.PI) * 1.23, timber, gold);
      }
    for (const s of [-1, 1])
      stroke(
        curve(39, (t) => keel(t, s, 1)),
        gold,
        3.41,
      );
    stroke([keel(1, 0, 1), [2.08, 0.54, -3.21], [2.45, 0.93, -2.19]], "#d09863", 3);
    block(2.45, 0.56, -2.19, 0.15, 0.51, 0.18, timber, gold);
  }
  if (bank && painting.includes("roots")) {
    for (let i = 0; i < 7; i++)
      stroke(
        [
          [2.23, 0.81, -1.33],
          [1.67, 0.71, -0.73],
          [0.32 + roll(), 0.72, -0.48 + roll() * 0.22],
        ],
        timber,
        8,
      );
  }
  if (/crossroads|glade|ridge|pass/.test(id)) {
    const x = id.endsWith("pass") ? 1.72 : -1.53;
    block(x, 0.62, -1.87, 0.16, 2.17, 0.17, timber, gold, shade);
    for (const s of [-1, 1]) {
      const y = 2.12 + s * 0.22;
      block(x + 0.22 * s, y, -1.86, 1.37, 0.26, 0.24, "#ba7442", gold, shade);
      triangle(
        [x + 0.89 * s, y - 0.07, -1.74],
        [x + 1.18 * s, y + 0.13, -1.74],
        [x + 0.89 * s, y + 0.32, -1.74],
        timber,
      );
      stroke(
        [
          [x + 0.08 * s, y + 0.13, -1.72],
          [x + 0.76 * s, y + 0.13, -1.72],
        ],
        shade,
        2.2,
      );
    }
    for (let j = 0; j < 2; j++) block(x + 0.65, 1.31 + 0.36 * j, -1.86, 0.31, 0.068, 0.31, shade, gold);
    block(x + 0.65, 1.37, -1.86, 0.231, 0.31, 0.23, "#ffd477", gold, gold, 4);
    stroke(
      [
        [x + 0.65, 1.69, -1.86],
        [x + 0.65, 1.95, -1.86],
      ],
      shade,
      3,
    );
  }
  for (let i = 0; i < 154; i++) {
    const s = i % 2 ? 1 : -1,
      z = rim * 0.31 + roll() * (2.37 - rim * 0.31);
    const x = s * (1.68 + roll() * 4.26 - 0.55 * z),
      verge = Math.min(1, .16 + Math.max(0, Math.abs(z) - .49) * .62 + Math.max(0,Math.abs(x)-3.47)),
      h = (0.19 + roll() * 0.54) * (id.endsWith("hollow") ? 1.72 : 1) * verge;
    if ((snow && i%2) || i % 11 === 0) pebble(x, z, .13 + .09 * roll(), i);
    if (snow) {
      stroke(
        [
          [x - 0.53, 0.656, z],
          [x - 0.31, 0.658, z + 0.17],
          [x + 0.25, 0.657, z + 0.27],
        ],
        "#788db3",
        1.62,
      );
      continue;
    }
    if (willow || hill) {
      if (i % 3) tuft(x, z, h, verge);
      continue;
    }
    for (let j = 0; j < 6; j++) {
      const a = x + (roll() - 0.5) * 0.52,
        b = z + roll() * 0.29;
      const end = [a + (roll()-.45)*.64*Math.sqrt(verge), .67+h*(.35+.65*roll()), b-.12];
      const mid = [a+(end[0]-a)*.34,.67+(end[1]-.65)*.7,b-.046];
      const offset = ([u,v,w])=>[u+.033,v,w+.02];
      const bottom=[a,.65,b];
      if(j%3===0)for(let k=0;k<6;k++){
        const t=.12*k+.12, dir=k%2 ? -1 : 1;
        const p=[a+t*(mid[0]-a),.65+t*(mid[1]-.65),b];
        const q=[p[0]+dir*(.193-t*.11),p[1]+.109*verge,p[2]-.018];
        triangle(p,[q[0],q[1]-.041,q[2]+.043],q,j%2 ? "#82a14f" : "#61833d",2);
        stroke([p,q],alpine? "#c1a552":"#ced061",.82);
      }
      const color = alpine ? "#75653d" : leaf[j%4];
      quad(bottom,offset(bottom),offset(mid),mid,color,2);
      triangle(mid,offset(mid),end,color,2);
      stroke([bottom,mid,end],j%2?"#d2bb57":"#395b36",1.31);
      if ((meadow || alpine || trail) && j%2) {
        const [u,v,w] = end;
        for(let k=0;k<5;k++){
          const petal = t=>[u+Math.cos(t*tau)*.071,v+.031+Math.sin(t*tau)*.062,w+.03];
          triangle(end,petal(k/5),petal((k+.81)/5),alpine ? blush[k%3] : ice[k%3],6);
        }
        stroke([[u-.024,v,w+.04],[u,v+.033,w+.041],[u+.026,v,w+.04]],gold,2.5);
      }
    }
  }
}
