import { woodlandFigure } from "./woodland-figures.mjs";
import { figureMesh } from "./figure-mesh.mjs";
import { samples } from "../../landscape/relief.mjs";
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

export function woodlandWorld(g, { id, seed, painting = "", oak }) {
  const { block, triangle, quad, turn, stroke, stone, roll, tree } = atelier(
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
    camp = id === "willows-camp";
  const trail = /forest-(trail|garden)/.test(id);
  const land = snow ? "#e4eced" : willow ? "#daa56b" : alpine ? "#ab724b" : "#869843";
  const rock = snow ? ice : alpine ? granite : moss;
  const rim = bank ? -2 : river ? -2.8 : hill ? -3.5 : -23;
  const water = bank ? 0.09 : 0.37;
  block(0, 0, rim / 2 + 2.5, 37, 0.65, 5 - rim, "#8e644a", land);
  if (river) {
    for(let i=0;i<136;i++){
      const x=(i-68)*.126,b=rim+.05;
      const point=a=>[a,.654,b+.16*Math.sin(a*3)+trace(i,11)*.078];
      triangle(point(x),point(x+.18),[x+.04,.654,b+.19+trace(i,12)*.37],snow?"#abc4cc":"#90794b");
      if(i%3===0){
        const pos=[x,.653,b+.39];
        for(let j=0;j<4;j++){
          const tip=[x+.11*(j-2),.67+trace(i,j+14)*.39,b+.33];
          triangle(pos,[x+.042,.653,b+.42],tip,snow?ice[j]:leaf[j],2);
          stroke([pos,tip],j%2 ? "#c8bc61" : shade,1.21);
        }
      }
    }
    block(0, 0, -13, 42, water, 26, "#418c91", bank ? "#39637b" : "#4ba397");
    for (let i = 0; i < 350; i++) {
      const x = roll() * 20 - 10,
        z = rim - roll() * 10;
      const k = roll() * 0.89;
      triangle(
        [x, water + 0.002, z],
        [x + k, water + 0.002, z + 0.05],
        [x - 0.2, water + 0.002, z + 0.06],
        i % 4 ? "#78b8b0" : "#ffdfa3",
      );
      stroke(
        [
          [x, water + 0.01, z],
          [x + k, water + 0.01, z - 0.025],
        ],
        i % 3 ? "#aff3cd" : "#216077",
        1.56,
      );
    }
  }
  for (let i=0;i<1150;i++) {
    const z=trace(i,1)*7.4-4.42, x=(trace(i,2)-.5)*11;
    if(z<rim+.14)continue;
    const d = Math.abs(x - .79*Math.sin(z*.72));
    const len=.025+trace(i,3)*.17;
    const c = snow ? ice[i%4] : d < 1.25 || willow ? ["#cc995d","#9c683f","#e2bc79"][i%3]
      : alpine ? ["#925f48","#df9855","#965644"][i%3] : ["#97a347","#b5aa4a","#5a773a"][i%3];
    triangle([x,.654,z],[x+len,.654,z+.076],[x+len*1.9,.654,z+.048], c);
    if(i%4===0)stroke([[x,.657,z],[x+len,.657,z+.052],[x+len*1.89,.657,z+.041]], c,1.26);
  }
  if (!hill && !river) {
    const strip = (j,s) => {
      const z=2-j*.18, w=.78+.34*trace(j,5)+z*.032;
      return [.79*Math.sin(z*.72)+s*w,.653,z];
    };
    for(let j=0;j<77;j++){
      quad(strip(j,-1),strip(j,1),strip(j+1,1),strip(j+1,-1),snow?"#c9d6db":alpine?"#916047":"#b38b51");
      if (j%2===0) {
        const edge=trace(j,4)>.5?1:-1;
        stroke([strip(j,edge),strip(j+1,edge),strip(j+2,edge)],snow?"#96aac3":"#957542",2.1);
      }
    }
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
    stone(x, 0.03, z - 6, 5, h, 5, alpine ? ice : moss,0,true);
    if (alpine || river) pine(x, z, h * 0.9);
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
  function willowTree(x, z, h) {
    tree(x, 0.43, z, h * 0.39);
    for (let i = 0; i < 54; i++) {
      const a = tau * roll(),
        dx = Math.sin(a) * h * 0.57,
        dz = Math.cos(a) * h * 0.39;
      const len = h * (0.26 + roll() * 0.58);
      const point = (t) => [
        x + dx * (0.76 + 0.22 * Math.sin(t * 2)) + 0.084 * Math.sin(7 * t),
        0.4 + h * (1 + roll() * 0.025) - len * t,
        z + dz,
      ];
      const path = curve(14, point);
      stroke([[x, .8+h*.63,z], [x+dx*.51, .45+h*.97,z+dz*.73],path[0]],shade,1.68);
      stroke(path, i % 2 ? "#4e742c" : "#bdb245", 2.5);
      for (let j = 1; j < path.length; j++) {
        const [a, b, c] = path[j];
        triangle(
          path[j - 1],
          [a + (j % 2 ? 0.048 : -0.051), b - 0.093, c + 0.056],
          path[j],
          leaf[(i + j) % 4],
          2,
        );
      }
    }
    for (let i = 0; i < 10; i++) {
      const side = (roll() - 0.5) * 3.8;
      const width=.78+roll()*.76, height=.62+roll()*.47;
      const path = curve(16,t=>[
        x+side*t+.091*Math.sin(t*8+i),.637+height*(1-t)**4+.072*(1-t),z+.11+t*width]);
      for(let j=1;j<path.length;j++)for(const sign of [-1,1]){
        const edge = n=>{
          const [a,b,c]=path[n], r=.169*(1-n/17);
          return [a+r*sign, b-.047-r*.65,c-r*side*sign];
        };
        quad(path[j-1],path[j],edge(j),edge(j-1),sign<0 ? shade : bark[i%5]);
      }
      stroke(path, i%3 ? "#c88450" : "#482d34", 2.46);
    }
  }
  if (willow || tarn || id.endsWith("bridge")) {
    willowTree(bank ? 1.89 : -3.12, -2, 4.36);
    if (id === "willows-thicket") {
      for (let i = 0; i < 5; i++) willowTree(1.95 + i * 0.86, -2.1 - i * 0.84, 3 + roll());
    } else if (!bank) willowTree(5.6, -3.8, 5);
  }
  if (hill || meadow) {
    tree(-1.86, 0.65, -2.29, 1.53, meadow);
    if (hill) ribbons(-1.54, 3.78, -1.17);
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
  if (/glade|monolith|tarn|camp/.test(id)) {
    for (let i = 0; i < 15; i++) {
      const a = (tau * i) / 15;
      stone(1.47 + Math.cos(a) * 0.58, 0.6, -1.24 + Math.sin(a) * 0.46, 0.17, 0.25, 0.17, granite);
      if (camp)
        triangle(
          [1.34, 0.68, -1.18],
          [1.67, 0.68, -1.23],
          [1.36 + roll() * 0.38, 0.95 + roll() * 0.36, -1.2 + roll() * 0.4],
          i % 2 ? "#ff5728" : "#ffcd5e",
          4,
        );
    }
  }
  if (camp) {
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
          [-0.65 + 2.23 * s, 0.65, -1.32],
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
    turn(
      1.47,
      1,
      -1.24,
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
    block(1.47, 1.42, -1.24, 0.43, 0.04, 0.35, "#bf5029");
    stroke(
      [
        [1.35, 1.43, -1.24],
        [0.87, 2.01, -1.24],
      ],
      "#c88247",
      9,
    );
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
        quad(
          keel(a, s, 0),
          keel(b, s, 0),
          keel(b, s, 1),
          keel(a, s, 1),
          mended || tarn ? "#83432f" : "#a87243",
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
    if ((snow && i%2) || i % 11 === 0) stone(x, 0.42, z, 0.51, 0.39, 0.39, rock);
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
