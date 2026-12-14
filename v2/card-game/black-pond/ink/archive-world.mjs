import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const tau = 2 * Math.PI, sides = [-1, 1];
const sun = "#ffeaae", gold = "#e8a247", brass = "#8f4f2f", ink = "#29213b";
const oak = "#714033", wood = "#a76342", linen = "#fae3ae", jade = "#2c7671";
const peach = "#f5bb8e", sandstone = "#e8a477", grape = "#745396", violet = "#553870";
const leaf = ["#42694b", "#6b873e", "#a1a753", "#527349", "#295148", "#203d41"];
const chain = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));

export function archiveWorld(g, { id, seed, night, painting = "" }) {
  const { block, stroke, tree, turn, roll, quad, stone, triangle } =
    atelier(g, samples(seed, id)("archive"));
  const solar = id.startsWith("solar-");
  const name = id.replace(/^(solar|hoppycat)-/, "");
  const timber = (x, y, z, w, h, d) => block(x, y, z, w, h, d, oak, wood, "#52313b");
  function hoop(x, y, z, r, color, width, tilt = 0) {
    stroke(chain(64, t => [x + r * Math.cos(tau * t), y + r * Math.sin(tau * t) * Math.cos(tilt),
      z + r * Math.sin(tau * t) * Math.sin(tilt)]), color, width);
  }
  function arch(x, y, z, r, h, material) {
    const dark = solar ? "#ad6f69" : "#402638";
    for (const s of sides) {
      const p = x + s * (r + .16);
      block(p, y, z, .34, h, .54, material, material, dark);
      for (const a of [y, y + h - .1])
        block(p, a, z, .48, .14, .71, material, sun, dark);
    }
    const arc = (i, radius, depth) => [x + radius * Math.cos(i * Math.PI / 22),
      y + h + radius * Math.sin(i * Math.PI / 22), z + depth];
    for (let i = 0; i < 22; i++) {
      const a = arc(i, r, .28), b = arc(i + 1, r, .28);
      quad(a, b, arc(i + 1, r + .34, .28), arc(i, r + .34, .28), material);
      quad(a, b, arc(i + 1, r, -.28), arc(i, r, -.28), dark);
      stroke([a, arc(i, r + .34, .28)], dark, .85);
    }
    stroke(chain(22, (_, i) => arc(i, r + .27, .29)), solar ? linen : gold, 2.2);
  }
  function bell(x, y, z, s) {
    turn(x, y, z, [[0,.63],[.13,.6,gold],[.19,.53],[.25,.51,brass],[.38,.42],
      [.87,.33],[.93,.31,gold],[1.03,.2],[1.1,.075],[1.42,.061,ink]].map(
      ([h,r,k]) => [s*h,s*r,k]), [brass,"#bc7533",gold,"#cb8739","#b6793c",brass], 24);
    for (const [h,r] of [[0,.632],[.25,.52],[.83,.35]])
      hoop(x, y + s*h, z, s*r, sun, 1.46, Math.PI / 2);
    stroke([[x-.12*s,y+.24*s,z+.47*s],[x-.072*s,y+.71*s,z+.34*s],[x-.04*s,y+.99*s,z+.28*s]],sun,3.2);
  }
  function desk(x, z, w, h = .79) {
    for (const a of sides) for (const b of sides)
      timber(x + a*(w/2-.12), .65, z + b*.32, .123, h, .12);
    timber(x, .65+h, z, w, .095, .91);
    block(x, .745+h, z, .77, .066, .54, wood, linen);
    for (let j = 0; j < 6; j++)
      stroke([[x-.29, .812+h, z+j*.064-.19],[x+.22+roll()*.095,.812+h,z+j*.064-.19]],ink,1.14);
  }
  function bed(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const a = x+(roll()-.5)*1.14, b = z+.46*(roll()-.5), t = y+.32+roll()*.4;
      stroke([[a-.1,y,b],[a,t,b]],jade,2.1);
      stone(a, t-.28, b, .26, .39, .23, leaf, 2);
      stone(a, t, b+.115, .1, .18, .084, [gold, "#ec6756", "#ff9a79"], 6);
    }
  }
  if (solar) {
    for (let j = 0; j < 10; j++) for (let i = -6; i <= 6; i++)
      block((i + .5*(j%2))*1.2, .45, 3-j*.8, 1.196, .2, .795, sandstone,
        [peach,"#ffd3a1","#ffdbb5","#efb18e"][Math.floor(roll()*4)], "#a96562");
    for (let i = 0; i < 128; i++) {
      const a = i * Math.PI / 64;
      const ray = (r) => [Math.cos(a)*r, .655, Math.sin(a)*r-1.26];
      stroke([ray(1.67),ray(1.71),ray(i%8 ? 1.82 : 2.04)], i%8 ? brass : linen, 1.61);
    }
    for (let i = -14; i <= 14; i++) {
      if (Math.abs(i) < 3 && name === "sun-gate") continue;
      block(i*.53,.65,-3.85,.16,.62,.21,sandstone);
      block(i*.53,1.27,-3.85,.53,.124,.34,peach,linen);
    }
    if (name === "bell-court") {
      for (const s of sides) {
        const x = 1.89*s;
        arch(x,.65,-3.12,1.46,2.58,peach);
        timber(x,3.65,-3.12,2.9,.12,.125);
        if (s < 0) bell(x,2.28,-3.12,1);
        else if (painting.includes("returned")) {
          block(x,3.16,-3.08,.125,.49,.125,sun,linen,gold,4);
          for(const r of [.28,.35])hoop(x,3.19,-3.03,r,gold,3.41);
        }
        else stroke([[x,3.73,-3.04],[x+.06,3.4,-3.07],[x,3.13,-3.01]],violet,5.3);
      }
      desk(-2.13,-1.87,1.87,.38);
      block(-2.13,.85,-1.43,.76,.32,.09,grape);
    }
    if (name === "sun-gate" || name === "ledger-arcade") {
      const gate = name === "sun-gate";
      for (let j = -1; j <= 1; j++)
        arch(j*3.26, .65, gate ? -5 : -3.14, 1.31, gate ? 3.04 : 2.47, peach);
      if (gate) {
        for (let i = 0; i < 3; i++)
          block(0,.65+i*.17,-3-i*.46,3.41,.17,1.18,sandstone,linen);
        block(0,5,-5.04,3.86,1.84,1.02,sandstone,peach);
        for (const s of sides) block(s*.87,5.21,-4.48,.237,.66,.17,brass);
        turn(-1.92,.65,-1.24,[[0,.6],[.18,.57],[.29,.42],[.7,.37],[.75,.58],[.82,.6],[.84,0]], [brass,gold,wood]);
        triangle([-2.18,1.49,-1.21],[-1.72,1.49,-1.21],[-2.09,1.86,-1.23],ink);
        hoop(-1.92,1.5,-1.24,.47,sun,2.1,Math.PI/2);
      } else {
        desk(-1.79,-1.69,2.24);
        for (let i = 0; i < 5; i++)
          block(-2.48,1.54+i*.089,-1.67,.63,.082,.46,i%2?grape:oak,linen);
        for (const x of [-3.38,-.63]) timber(x,.65,-1.45,.074,2.71,.08);
        for (let j = 0; j < 10; j++) {
          const x = -3.6+j*.31;
          quad([x,3.94,-3.4],[x+.31,3.94,-3.4],[x+.31,3.3,-1.11],[x,3.3,-1.11],j%2?grape:violet);
          triangle([x,3.3,-1.11],[x+.31,3.3,-1.11],[x+.155,3.14,-1.13],grape);
        }
      }
    }
    if (name === "practice-court") {
      for (const s of sides) for (const r of [1.27,1.32]) hoop(s*1.63,.664,-1,r,brass,2.27,Math.PI/2);
      for (let j = 0; j < 6; j++) block(-5,.65,-2-j*.53,3.78,.32*j+.18,1,sandstone,peach);
      arch(-4.04,2.42,-5.44,1.15,1.88,peach);
    }
    if (name === "cloud-landing" || name === "practice-court") {
      const x = name === "cloud-landing" ? -1.87 : 3.14;
      timber(x,.65,-2.55,.078,3.52,.087);
      for (let j = 0; j < 24; j++) {
        const flag = (i, s) => [x+i*.064,4+.102*Math.sin(i*.36)-i*.009-s*(1-i/24)*.37,-2.5+.089*Math.cos(i*.36)];
        quad(flag(j,0),flag(j,1),flag(j+1,1),flag(j+1,0),j%8?grape:violet);
      }
      if (x < 0) arch(-4.84,.65,-1.19,1.41,2.53,peach);
    }
    const x = name === "ledger-arcade" ? 2.62 : -2.95;
    turn(x,.65,-1.45,[[0,.3],[.5,.42],[.64,.34],[.72,.41]], [sandstone,peach,brass]);
    bed(x,1.31,-1.45,22);
    return;
  }

  function mosaic(x, y, z, r, tank = false) {
    const tiles = tank ? ["#3c85a1","#306891","#387b9a","#378297"] :
      ["#f2d179","#8ee9e2","#52ada8","#e97882","#bb89cd","#ffffdf"];
    const globe = (u, v) => [x+Math.sin(u*tau)*Math.cos(v)*r, y+Math.sin(v)*r*(tank ? .87 : 1),
      z+Math.cos(u*tau)*Math.cos(v)*r];
    for (let i = 0; i < 24; i++) for (let j = -6; j < 6; j++) {
      const p = (a,b) => globe((i+a)/24,(j+b)*tau/24);
      quad(p(0,0),p(1,0),p(1,1),p(0,1),tiles[Math.floor(roll()*tiles.length)],6);
    }
    for (let i = -3; i <= 3; i++)
      stroke(chain(36,t=>globe(t, i*.32)), i%3 ? "#8bd4df" : gold,1.65);
    stroke(chain(18,t => globe(-.089, .16+.9*t)),sun,4.62);
  }

  const clearing = name === "clearing", tea = name === "halfway-tea-garden";
  if (clearing || tea) {
    block(0,.41,-3,28,.24,16,leaf[3],"#ae834a");
    for (const s of sides) {
      for (let i = 0; i < 2; i++) tree(s*(4.44-i*1.74),.65,-.71-i*3.23,1.41+i*.31);
      for (let j = 0; j < 13; j++) {
        const x=s*(3.46+roll()*7),z=-roll()*8;
        turn(x,.61,z,[[0,.54],[.88,.31],[4.01,.246],[7,.13]],[ink,"#523932","#846546","#3a3439"],8);
        stone(x,.5,z,.81,.21+roll()*.66,.62,leaf,2);
      }
    }
    for(let j=0;j<22;j++){
      const x=j*.84-9;
      stone(x,.44,-8.35,1.8,2.71+roll()*3.12,1.22,leaf,2);
      if(j%2===0) bed(x*.37,.61,-4.42,9);
    }
    for (let i = 0; i < 530; i++) {
      const x=(roll()-.5)*10, z=3-roll()*10, l=.046+roll()*.175;
      triangle([x-l,.666,z],[x,.667,z+.061],[x+l,.666,z-.05],i%3?leaf[i%5]:gold);
    }
    if (clearing) {
      const x = -1.22;
      for (let i = 0; i < 35; i++) stone(x+(roll()-.5)*2.24,.49,-2-roll(),.56,.38+roll()*.56,.47,leaf,2);
      timber(x,1.04,-2.68,1.09,2,.91);
      for(let j=0;j<5;j++)block(x,1.18+j*.091,-2.62,1.4-j*.078,.084,1.09,oak,brass);
      hoop(x,2,-2.14,.29,gold,3.42);
      block(x,1.9,-2.08,.39,.25,.06,brass,gold);
      for(let j=0;j<4;j++)stroke([[x-.15,1.94+j*.05,-2.04],[x+.15,1.94+j*.05,-2.04]],ink,1.1);
      for (const s of sides) {
        block(x+s*.48,1.23,-2.19,.12,1.55,.1,brass,gold);
        stroke([[x+s*.5,2.16,-2.16],[x+s*.87,2.23,-2.16],[x+s*.87,2.94,-2.16]],gold,4);
      }
      const dial=(t,r,z) => [x+Math.sin(t*tau)*r,3.28+Math.cos(t*tau)*r,z];
      for (let i=0;i<72;i++) {
        const a=i/72,b=(i+1)/72;
        triangle(dial(a,.72,-2.09),dial(b,.72,-2.09),[x,3.28,-2.09],linen);
        quad(dial(a,.76,-2.1),dial(b,.76,-2.1),dial(b,.76,-2.92),dial(a,.76,-2.92),brass);
        if(i%6===0)stroke([dial(a,.49,-2.084),dial(a,.63,-2.084)],ink,3.4);
      }
      hoop(x,3.28,-2.089,.719,gold,6.2);
      hoop(x,3.28,-2.072,.628,brass,2.22);
      hoop(x,3.28,-2.071,.409,brass,1.22);
      stroke([dial(-.18,.42,-2.08),dial(0,0,-2.08),dial(.05,.55,-2.08)],ink,5.6);
      bell(x,3.93,-2.49,.36);
      for(let j=0;j<5;j++)stroke(chain(24,t=>[x+.79+.08*Math.sin(j+t*8),2.93+t*1.5,-2.18]),linen,1.32);
    } else {
      desk(1.67,-2.34,2.42,.77);
      timber(2.36,.65,-3.1,.85,1.56,.19);
      turn(1.14,1.52,-2.37,[[0,.19],[.24,.31],[.45,.21],[.48,.05],[.56,.012]],[brass,gold,wood]);
      hoop(1.14,2,-2.36,.21,ink,3.2);
      for(const s of sides) mosaic(s*2.28,3.32,-2.94,.33);
    }
    return;
  }

  const jetty = name === "signal-jetty", pools = name === "concordance-tidelands";
  const theatre = name === "settled-light-theatre", tower = name === "red-thread-belfry";
  const tank = name === "goldfish-tank", loft = name === "meraki-atelier";
  const cathedral = name === "open-record-cathedral", prism = name === "prism-foundry";
  const sea = jetty || pools;
  const garden = prism || name === "context-greenhouse";
  const flare = night ? "#ffb852" : "#fff09e";
  function lantern(x,y,z,r) {
    timber(x,y+r,z,.028,4,.028);
    block(x,y-r,z,r*1.48,r*2,r*1.48,flare,sun,gold,4);
    for(const s of sides) timber(x,y+s*r,z,r*1.86,.06,r*1.86);
  }
  if (sea) {
    block(0,0,-12,42,.23,28,ink,night?"#113865":"#1b8596");
    for(let i=0;i<520;i++){
      const x=roll()*30-15,z=-2-roll()*20;
      stroke([[x,.24,z],[x+.32,.24,z+.031],[x+.49,.24,z]],i%5?"#80cddd":gold,1.74);
    }
    for (let j=0;j<7;j++) {
      const x=(j%2?1:-1)*(1.71+roll()*5),z=-4-roll()*6;
      if (pools) {
        turn(x,.26,z,[[0,1.31],[.11,1.42],[.13,0,j%2?jade:brass]],[ink,gold]);
        for(let i=0;i<5;i++)hoop(x,.41,z,.2+i*.23,i%2?gold:sun,1.39,Math.PI/2);
      } else {
        triangle([x,.39,z],[x+.61,.39,z],[x,.87,z],linen);
        timber(x+.27,.27,z,.9,.14,.28);
      }
    }
    if(jetty) {
      for(let j=0;j<24;j++) timber(0,.46,-2.65-j*.38,1.49,.17,.37);
      hoop(0,2.12,-11.05,1.5,gold,11);
      if (painting.includes("ship-at-berth")) {
        timber(3.03,.29,-5.15,4.33,.94,1.55);
        block(3.03,1.21,-5.15,4.48,.11,1.63,gold);
        timber(3.03,1.32,-5.15,.15,4.11,.15);
        timber(3.03,4.75,-5.15,4.25,.14,.13);
        for(let j=0;j<12;j++) {
          const sail = (u,v) => [1.05+u*.33,4.75-v*2.51+.21*v*Math.cos(u*.52),-5.03+Math.sin(v*Math.PI)*.67];
          for(let i=0;i<9;i++) quad(sail(j,i/9),sail(j+1,i/9),sail(j+1,(i+1)/9),sail(j,(i+1)/9),j%3 ? linen : "#b22d40");
          hoop(1.17+j*.336,.79,-4.37,.118,gold,2.81);
        }
        for(const s of sides) stroke([[3.03,5.24,-5.15],[3.03+s*2.14,1.27,-4.38]],ink,2.8);
      }
      block(-2.49,.65,-2.93,.58,.64,.59,jade);
      block(-2.49,1.28,-2.93,.61,.58,.047,linen);
      stroke([[-2.71,1.4,-2.9],[-2.38,1.47,-2.9],[-2.61,1.68,-2.9],[-2.29,1.81,-2.9]],brass,2.21);
    } else {
      mosaic(0,3.54,-7,.94);
      for(const s of sides)mosaic(3.35*s,.34,-6.94,.32);
    }
  } else {
    for(const s of sides) {
      for(let j=0;j<4;j++) {
        const x=s*(3.13+j*.54), z=-.97-j*2.1;
        timber(x,.65,z,.34,6,.49);
        timber(x,1.66,z-1,.16,.18,2.28);
        lantern(x,2.85+.4*(j%2),z+.35,.143);
      }
      if(garden) tree(s*3.73,.57,-2.9,1.28);
    }
    if(!tower) block(0,.12,-9,24,12,.29, garden?"#489298":theatre?"#29223d":"#5a3b41");
    for(const z of [-2,-5,-7.4]) arch(0,.65,z,3.44,2.16,oak);
  }
  for(let i=0;i<35;i++){
    const z=3-.367*i;
    if(sea && z< -2.52)break;
    block(0,.39,z,20,.26,.367,oak,i%4?"#995737":"#a96842",ink);
    stroke([[-6,.661,z-.18],[0,.661,z-.18],[6,.661,z-.18]],brass,1.4);
  }
  for(const s of sides) {
    for(let i=0;i<4;i++){
      const x=s*(1.81+1.28*i);
      if(sea){
        timber(x,.63,-2.33,.16,.82,.16);
        block(x,1.45,-2.33,.183,.25,.182,flare,sun,gold,4);
      }
      if(!sea) stroke(chain(30,t=>[x*t,4.37+i*.35-1.04*Math.sin(t*2.6),-4+t]),i%2?"#be4142":gold,1.85);
    }
    if(garden){
      for(let j=0;j<3;j++){
        const x=s*(2.24+.13*j),z=-.49-j*1.58;
        timber(x,.65,z,1.57,.41,1.31);
        bed(x,1.04,z,18);
        block(x,1.36,z+.58,.39,.22,.072,linen);
        stroke([[x-.12,1.43,z+.62],[x+.09,1.51,z+.62]],jade,1.45);
      }
    }
    if(loft||cathedral) {
      for(let i=0;i<4;i++) for(let j=0;j<4;j++) {
        const x=s*(1.57+j*.68),y=1.12+.85*i,z=-5.71-j*.07;
        timber(x,y,z,.76,.91,.56);
        block(x,y+.072,z+.32,.6,.7,.13,cathedral?linen:[jade,brass,violet][(i+j)%3]);
        hoop(x,y+.39,z+.39,.115,gold,2.9);
        if(cathedral)for(let k=0;k<3;k++)stroke([[x-.21,y+.15+k*.06,z+.399],[x+.14,y+.15+k*.06,z+.399]],ink,1.4);
      }
      desk(s*2.29,-1.93,2.18);
    }
    if(theatre){
      for(let i=0;i<11;i++) {
        const x=s*(1.63+i*.237);
        block(x,.65,-3.39+.11*Math.cos(i*3.14),.243,5,.25,i%2?"#9a3538":"#612443");
        stroke([[x,.65,-3.13],[x,3.19,-3.13],[x,5.4,-3.13]],brass,1.5);
      }
      for(let j=0;j<5;j++)timber(s*(2.06+j*.49),.65,-1.14,.45,.76,.31);
    }
  }
  if(!sea) {
    const tone = garden ? jade : loft ? brass : theatre ? "#362349" : "#831d37";
    block(0,.648,-1.36,2.61,.008,9.17,tone);
    for(const a of sides){
      for(const w of [1.21,1.27]) stroke([[a*w,.665,3.19],[a*w,.665,-5.88]],gold,2.36);
      for(let j=0;j<22;j++)stroke([[1.17*a,.67,j*.41-5.8],[1.04*a,.67,j*.41-5.62],[1.17*a,.67,j*.41-5.44]],gold,1.5);
      for(let j=0;j<4;j++) {
        const x=a*(3.77+j*1.1);
        timber(x,.65,-4,.67,7.51,.51);
        for(let k=0;k<5;k++)timber(x,1.02+k*.81,-3.94,1.19,.1,.53);
      }
    }
  }
  if(tower || theatre) {
    const x=theatre?1.2:0;
    timber(x,4.45,-5.56,7.36,.23,.29);
    if(tower) {
      for(let j=0;j<6;j++)hoop(0,3.26,-5.86,1.69+.056*j,j%2?"#cb4441":gold,2.41);
      for(let j=0;j<5;j++)mosaic(1.78*Math.sin(tau*j/5),3.26+1.78*Math.cos(tau*j/5),-5.48,.24);
      for(let j=0;j<5;j++)block(0,.65,-3.1-.45*j,3.3,.19+j*.18,.49,oak,wood);
    } else {
      mosaic(0,3.58,-4.76,.66);
      desk(-1.08,-3.18,.92,.43);
      block(-1.08,1.18,-3.53,.91,.89,.16,"#78203d",brass);
    }
    bell(x,tower?2.45:3.43,-5.56,tower?1.51:.78);
  }
  if(garden && !prism) {
    for(const s of sides)tree(s*1.45,.65,-6.16,1.21);
    for(let j=0;j<5;j++)lantern((j-2)*.86,2.31+.34*Math.abs(j-2),-4.78,.115);
  }
  if(prism) {
    desk(0,-4.14,2.86);
    for(let j=0;j<7;j++) {
      const x=(j-3)*.37;
      turn(x,1.54,-4,[[0,.19],[.63+roll()*.95,.13],[1.75,.014]],["#80c5ef","#6d5bac","#eedbd6"],6);
      stroke([[x,2.22,-3.86],[1,3.4,-3.64],[4,4.3+j*.13,-3.58]],j%2?gold:"#b2e8fe",2.68);
    }
  }
  if(tank) {
    mosaic(0,2.99,-5.25,2.47,true);
    for(let i=0;i<15;i++){
      const x=roll()*2.81-1.4,y=roll()*2.37+1.7;
      const z=-5.21+Math.sqrt(Math.max(.2,2.47**2-x*x-((y-2.99)/.87)**2));
      stone(x,y,z,.32,.22,.21,[gold,brass,sun],4);
      triangle([x+.12,y+.1,z+.11],[x+.39,y+.23,z+.11],[x+.39,y-.04,z+.11],gold,4);
    }
  }
  if(loft){
    block(0,1.61,-5.33,2.5,2.85,.18,linen);
    for(let j=0;j<14;j++)stroke(chain(10,t=>[t*1.84-.92,1.93+j*.166+roll()*.047,-5.21]),brass,1.52);
  }
  if(cathedral || garden) {
    hoop(0,3.7,-6.21,1.14,gold,5);
    for(let j=0;j<14;j++){
      const a=j*tau/14;
      const edge=k=>[Math.sin(k*tau/14)*1.11,3.7+Math.cos(k*tau/14)*1.11,-6.25];
      triangle([0,3.7,-6.25],edge(j),edge(j+1),[jade,grape,gold][j%3],4);
      stroke([[0,3.7,-6.21],[Math.sin(a)*1.14,3.7+Math.cos(a)*1.14,-6.21]],sun,2);
    }
  }
}
