import { theban as m } from "./shore-materials.mjs";
import { sites, paths, roadHeight, roadDepth } from "./shore-escort.mjs";
import { smoothStep, quayHeight as grade } from "./landscape/surfaces.mjs";
import { cypress } from "./landscape/coast.mjs";
import { marketAwning } from "./landscape/street-sets.mjs";

// The upper town's stepped streets: from the courtyard to the palace and the sanctuary.
export const stairRise = .13;
const stairLegs = paths.slice(0, 3);
export const onStairs = x => stairLegs.some(({ points }) => x >= points[1][0] && x <= points.at(-2)[0]);

const floorTones = [[0,1.06,.99,.9],[1,.87,.92,1.05],[2,.9,.99,.9],[3,1.08,.92,.8],[4,1.04,.92,.78],
  [8,1.02,.88,.74],[9,.84,.85,.92],[10,.86,.84,.83]].map(([i,...tone]) => [sites[i].x, tone]);
function floorTone(x) {
  const n = floorTones.findIndex(([at]) => at > x);
  if (n <= 0) return floorTones[n ? floorTones.length-1 : 0][1];
  const [a, from] = floorTones[n-1], [b, to] = floorTones[n];
  const t = smoothStep((x-a-3)/(b-a-6));
  return from.map((v,i) => v+(to[i]-v)*t);
}

export function buildCadmea({quad, box, beam, cylinder, rock, grid}, {cityOpen, seventhOpen, night, doors}) {
  const openCourt = !!doors?.jocasta;
  const {x: courtX,y: courtY,z: courtZ} = sites.at(-1);
  const cx = courtX+1;
  const iron = night ? "#271e21" : "#503532";
  function wall(mat, x, y, z, w, h, light = 1) {
    const a = x - w / 2, b = x + w / 2;
    quad(mat, [[a,y+h,z],[b,y+h,z],[b,y,z],[a,y,z]], undefined, light);
  }
  const kerb = { ...m.paving, color: "#c6a988" };
  function pave(a, b, rural) {
    const [x,y,z] = a, [X,Y,Z] = b;
    const cross = (far, near, from, to) =>
      quad(m.paving, [[x,y,z+far],[X,Y,Z+far],[X,Y,Z+near],[x,y,z+near]], undefined, [from,from,to,to],
        undefined, [floorTone(x),floorTone(X),floorTone(X),floorTone(x)]);
    const scar = x >= 5 && x < 16;

    if (rural) {
      const clay = u => {
        const t = smoothStep((u-12)/8);
        return [(165+46*t)/255, (112+43*t)/255, (80+18*t)/255];
      };
      quad({ ...m.trail, color: "#ffffff" }, [[x,y,z-2.18],[X,Y,Z-2.18],[X,Y,Z+2.22],[x,y,z+2.22]],
        undefined, 1, undefined, [clay(x),clay(X),clay(X),clay(x)]);
      function bank([u,h,w], side) {
        const shore = smoothStep((u-4)/4)*smoothStep((17-u)/5);
        const swell = Math.sin(1.47*u)+.58*Math.cos(2.86*u);
        const edge = side < 0 ? -2.18 : 2.22;
        const length = side < 0 ? 10+shore*(6+1.3*swell) : 6.6;
        const rows = side < 0 ? 8 : 4;
        const drop = side > 0 ? smoothStep((u-12)/1.5)*smoothStep((16-u)/2.2) : 0;
        const points = [[u,h,w+edge]];
        if (side > 0) points.push([u,h-.26*drop,w+2.5]);
        const cut = side < 0 ? shore : smoothStep((u-5)/2)*smoothStep((16-u)/3);
        for (let j=0; j<=rows; j++) {
          const t = j/rows;
          const slope = h-.02-.16*t*t;
          const beach = .47-.5*t+.062*swell*t;
          const depth = 3.4+(length-3.4)*t;
          const y = slope+(beach-slope)*cut;
          points.push([u,y,w+side*depth]);
        }
        points.push([u,-.3,w+side*(length+.9+.2*swell)]);
        return points;
      }
      for (const side of [-1,1]) {
        const left = bank(a,side), right = bank(b,side);
        for (let j=1; j<left.length; j++) {
          const rim = j === left.length-1;
          quad(rim ? m.crag : m.meadow,[left[j-1], right[j-1], right[j], left[j]],
            undefined, rim ? .72 : 1);
        }
      }
    } else {
      cross(-10,-3.5,.9,.66);
      cross(-3.5,-1.9,.66,.98);
      cross(-1.9,.2,.98,1.06);
      cross(.2,2.22,1.06,.9);
      cross(2.22,6.6,.9,.78);
      quad(m.masonry, [[x,y,z+6.6],[X,Y,Z+6.6],[X,-.2,Z+6.6],[x,-.2,z+6.6]], undefined, .72);
    }
    if (!rural && (x < 39 || x >= 46)) for (const dz of [-2.12,2.18]) {
      beam(dz < 0 ? m.marble : kerb, [x,y,z+dz], [X,Y,Z+dz], .096);
      if (dz < 0) beam(iron, [x,y,z+dz-.08], [X,Y,Z+dz-.08], .036);
    }
    if (!rural) return;
    const count = Math.ceil((scar ? 6 : 16) * (X - x));
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count;
      const u = x + t * (X - x), v = y + t * (Y - y);
      const seed = Math.sin(u * 373);
      const side = i % 3 ? -1 : 1;
      if (scar && u > 7.5 && u < 13.5) continue;
      const patch = Math.sin(3.6 * u + side) + .48 * Math.cos(7.8 * u);
      if (patch + seed < -.78) continue;
      const w = z + t * (Z - z) + side * (1.38 + seed * seed * (side > 0 ? .95 : 1.79));
      const h = .148 + .036 * patch + .092 * Math.cos(u * 41) ** 2;
      const lean = .28 * Math.sin(2.1 * u + side);
      for (let j = 0; j < 5; j++) {
        const angle = 2.4 * j + seed * 5;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        const spread = .35 + .29 * Math.cos(j + u);
        const base = [u + .036 * dx, v - .035, w + .036 * dz];
        const tip = [u + h * (lean + spread * dx), v + h * (1.2 - spread), w + h * spread * dz];
        const bend = sign => [
          base[0] + h * .22 * (lean + spread * dx) + sign * .021 * dz,
          v + h * .29, base[2] + spread * h * .22 * dz - sign * .021 * dx,
        ];
        quad(m.reed, [base, bend(1), tip, bend(-1)], [[0,1],[0,.59],[1,0],[1,.59]], .83 + .16 * dx);
      }
      if (seed > .63 && patch > -.12) {
        const top = v + h * 1.28, head = u + lean * h;
        quad("#68813d", [[u-.009,v-.02,w],[u+.009,v-.02,w],[head+.009,top,w],[head-.009,top,w]]);
        const petals = Math.sin(u*21) > 0 ? "#ef4921" : "#fff1bc";
        for (let k = 0; k < 5; k++) {
          const petal = (a, r) => [head + r * Math.sin(a), top + r * Math.cos(a), w + .48 * r];
          const a = k * 1.257 + seed;
          quad(petals, [[head,top,w], petal(a-.64,.041), petal(a,.065), petal(a+.64,.041)]);
        }
      }
    }
  }
  // The upper town climbs from the courtyard to the palace and the sanctuary
  // in stepped streets: level treads at even rises, each with a marble nosing,
  // so the walk's slope never sits more than half a step off the stone.
  const rise = stairRise;
  function stairs(points) {
    const left = points[1][0], right = points.at(-2)[0];
    const along = x => {
      const i = Math.max(1, points.findIndex(p => p[0] >= x));
      const a = points[i-1], b = points[i], t = (x-a[0])/((b[0]-a[0]) || 1);
      return [a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
    };
    const base = Math.min(points[0][1], points.at(-1)[1]);
    const level = y => base + Math.round((y-base)/rise)*rise;
    const treads = [];
    for (let x = left; x < right - 1e-6; x += .02) {
      const y = level(along(x + .01)[0]);
      if (treads.at(-1)?.y === y) treads.at(-1).b = x + .02;
      else treads.push({ a: x, b: x + .02, y });
    }
    treads.at(-1).b = right;
    for (const [k, { a, b, y }] of treads.entries()) {
      const z = along((a+b)/2)[1];
      const flat = (far, near, from, to) =>
        quad(m.paving, [[a,y,z+far],[b,y,z+far],[b,y,z+near],[a,y,z+near]], undefined, [from,from,to,to],
          undefined, [floorTone(a),floorTone(b),floorTone(b),floorTone(a)]);
      flat(-10,-2.18,.72,.96);
      flat(-2.18,2.22,k % 2 ? 1.02 : 1.08,k % 2 ? .96 : 1.02);
      flat(2.22,6.6,.9,.78);
      quad(m.masonry, [[a,y,z+6.6],[b,y,z+6.6],[b,-.2,z+6.6],[a,-.2,z+6.6]], undefined, .72);
      const next = treads[k+1];
      if (!next) continue;
      // The riser up to the next tread, and the nosing along its edge.
      const [low, high] = [Math.min(y, next.y), Math.max(y, next.y)];
      const w = along(b)[1];
      quad(m.masonry, [[b,high,w-10],[b,high,w+6.6],[b,low,w+6.6],[b,low,w-10]], undefined, .84);
      beam(m.marble, [b,high-.02,w-2.18], [b,high-.02,w+2.22], .06);
    }
    for (const dz of [-2.12,2.18]) for (const { a, b, y } of treads) {
      const z = along((a+b)/2)[1];
      beam(dz < 0 ? m.marble : kerb, [a,y,z+dz], [b,y,z+dz], .096);
    }
  }
  for (const [n, { points }] of paths.entries()) {
    if (n < 3) {
      // Level stretches beside the stair, at each end.
      for (let j = 1; j < points.length; j++) {
        const x = points[j-1][0];
        if (x >= -14 && x < -2) continue;
        if (j === 1 || j === points.length - 1) pave(points[j-1], points[j], false);
      }
      stairs(points);
      continue;
    }
    for (let i=1; i<points.length; i++) {
      const x = points[i-1][0];
      if (x >= -14 && x < -2) continue; // the original courtyard floor
      if (x < 13 && points[i][0] > 13) {
        const lip = [13,roadHeight(13)-.003,roadDepth(13)];
        pave(points[i-1], lip, true);
        pave(lip, points[i], true);
      } else pave(points[i-1], points[i], x >= 4 && x < 39);
    }
  }
  pave([-53,sites[0].y,sites[0].z], paths[0].points[0], false);
  const last = paths.at(-1).points.at(-1);
  pave(last, [74,last[1],last[2]], false);
  const bronzeUV = [.24,.24,.76,.76];
  function pitched(x,y,z,w,d,rise) {
    for (const side of [-1,1]) {
      const end=z+side*d, a=x+side*w, tip=[a,y+rise,z];
      quad(m.lime,[tip,tip,[a,y,z+d],[a,y,z-d]]);
      const lo=x-w-.16, hi=x+w+.16, edge=end+side*.17;
      quad(m.roof,[[lo,y+rise,z],[hi,y+rise,z],[hi,y-.08,edge],[lo,y-.08,edge]]);
      box(m.oak,[x,y-.06,end],[2*w+.22,.14,.13]);
    }
  }
  const wear = [[-10,.9],[-3.5,.66],[-1.9,.98],[.2,1.06],[2.22,.9],[6.6,.78]];
  function shade(dz) {
    const n = Math.max(1, wear.findIndex(([at]) => at >= dz));
    const [[a,from],[b,to]] = [wear[n-1], wear[n]];
    return from+(to-from)*(dz-a)/(b-a);
  }
  function slab(wx,y,z,dz,colour) {
    const row = Math.floor((z+dz-55)*1.67), half = row & 1 ? .5 : 0;
    const col = Math.floor((wx-15)*1.08+half);
    const a = (col-half)/1.08+15, b = a+1/1.08, c = row/1.67+55, d = c+1/1.67;
    quad({ ...m.paving, color: colour },[[a,y+.002,c],[b,y+.002,c],[b,y+.002,d],[a,y+.002,d]],
      undefined,[shade(c-z),shade(c-z),shade(d-z),shade(d-z)],undefined,Array(4).fill(floorTone(wx)));
  }
  for (const [i,repair] of [[0,"#dac29e"],[1,"#cec1ad"],[2,"#c5b492"],[4,"#cfaf89"],[8,"#c9a889"],[9,"#c3b0a0"],[10,"#c6b59f"]]) {
    const {x,y,z} = sites[i];
    for (let k=0;k<15;k++) {
      const u = Math.sin(k*91.7+i)*4375.3, v = Math.sin(k*47.3+i*3)*2873.1;
      slab(x+(u-Math.floor(u))*2.1-1.05,y,z,(v-Math.floor(v))*4.4-2.2,repair);
    }
  }
  const paints = ["#2f6f7c","#8c3b2c","#5d7446","#3f5a86"];
  function inlay(cx,y,cz,r0,r1,colour,steps=24,light=1) {
    for (let k=0;k<steps;k++) {
      const p = (i,r) => [cx+r*Math.cos(i*2*Math.PI/steps),y+.005,cz+r*.82*Math.sin(i*2*Math.PI/steps)];
      quad(colour,[p(k,r0),p(k,r1),p(k+1,r1),p(k+1,r0)],undefined,light*(night ? .9 : 1));
    }
  }
  const lanes = [-27,-39];
  for (let j=0; j<37; j++) {
    const rear = j>=16 && j<26;
    if (rear && j < 21) continue;
    const x = rear ? 46 + (j-21)*3.6 : j<16 ? -47+j*3.1 : 41+(j-26)*3.2;
    if (openCourt && Math.abs(x-cx) < 7.5 || lanes.some(at => Math.abs(x-at) < 3.3)) continue;
    const z = rear ? -31+.72*Math.cos(j*23) : roadDepth(x)-10.4-1.8*Math.cos(j*23);
    const h = roadHeight(x) + (rear ? 5.6 : 2.1) + 2.5*Math.sin(j*37)**2;
    const variant = j%4;
    const rail = (mat,y,w,height,dz) => box(mat,[x,y,z+dz],[w,height,.14]);
    box(variant===2 ? m.masonry : m.lime,[x,h/2,z],[3.07,h,2.4],undefined,.88);
    if (variant===0) pitched(x,h,z,1.535,1.2,.72);
    if (variant===1) {
      for (const s of [-1,1]) {
        rail(m.lime,h+.15,3.07,.31,s*1.13);
        box(m.lime,[x+s*1.46,h+.15,z],[.15,.31,2.14]);
        for (const t of [-1,1]) box(m.oak,[x+s*1.15,h+.56,z+t*.8],[.09,1.12,.09]);
        rail(m.oak,h+1.1,2.56,.11,s*.8);
      }
      for (let k=-2;k<=2;k++) box(m.oak,[x+k*.54,h+1.2,z],[.13,.1,2.22]);
    }
    if (variant===2) {
      box(m.masonry,[x,.62,z],[3.27,1.24,2.6],undefined,.72);
      box(m.marble,[x,h,z],[3.18,.16,2.53]);
      box(m.masonry,[x+.62,h+.53,z+.22],[1.68,1.06,1.82]);
      box(m.marble,[x+.62,h+1.05,z+.22],[1.84,.1,1.98]);
      wall(iron,x+.62,h+.27,z+1.14,.24,.53);
    }
    if (variant===3) {
      box(m.lime,[x-.76,h*.5+.22,z+.12],[1.52,h+.44,2.46]);
      box(m.roof,[x-.76,h+.45,z+.12],[1.68,.14,2.68]);
      box(m.roof,[x+.78,h,z],[1.6,.14,2.6]);
      box(m.oak,[x,h-1.44,z+1.53],[2.59,.16,.78]);
      rail(m.oak,h-.94,2.59,.08,1.87);
      for (const dx of [-1.2,-.6,0,.6,1.2]) box(m.oak,[x+dx,h-1.18,z+1.87],[.065,.51,.065]);
    }
    for (const s of [-1,1]) {
      const lit = night && Math.sin(j*23.87+s*(2.87+j*.79)) > -.18;
      const wx = x+s*.71, wz = z+(variant===3 && s<0 ? 1.36 : 1.21);
      wall(lit ? "#f2b05c" : iron,wx,h-1.34,wz,.55,.86,lit ? 1.45 : 1);
      box(m.oak,[wx,h-.45,wz+.02],[.65,.09,.06]);
      if (lit) {
        box(m.oak,[wx,h-.91,wz+.02],[.045,.86,.03]);
        box(m.oak,[wx,h-.91,wz+.02],[.55,.045,.03]);
      }
      for (const t of [-1,1]) wall(paints[j%paints.length],wx+t*.36,h-1.34,wz+.03,.15,.86,night ? .9 : 1);
      wall(m.marble,wx,h-1.44,wz+.035,.74,.09,.9);
    }
    if (!rear && (x<4 || x>42)) frontage(x,roadHeight(x),z+1.22,h,j);
  }
  function frontage(x,y,z,h,j) {
    const paint = paints[(j+2)%paints.length];
    wall(j%3 ? "#a86a45" : "#8f4b39",x,y,z+(j%4===3 ? .15 : .02),3.07,.34,night ? .9 : 1);
    wall(m.marble,x,y,z+.18,.62,1.32,.82);
    wall(paint,x,y,z+.2,.46,1.22,night ? .9 : 1);
    wall(iron,x+.13,y+.62,z+.22,.06,.09);
    if (j%3) return;
    const rise = Math.min(1.62,h-y-1.42);
    for (let k=0;k<4;k++) {
      const a = x-.66+k*.33;
      quad(k%2 ? "#e9d3a0" : paint,[[a,y+rise+.2,z+.02],[a+.33,y+rise+.2,z+.02],[a+.33,y+rise-.08,z+.55],[a,y+rise-.08,z+.55]],undefined,night ? .9 : 1);
    }
  }
  function column(x,y,z,h) {
    cylinder(m.pillar,[x,y,z],h,.197,.149,undefined,1.03,12);
    for (const band of [.37,h-.37]) cylinder(m.frieze,[x,y+band,z],.11,.209,.21);
    for (const d of [.13,h-.115]) {
      box(m.marble,[x,y+d,z],[.55,.23,.55]);
      cylinder(m.marble,[x,y+d-.16,z],.32,.255,.251,undefined,.86,10);
    }
  }
  function jar(x,y,z,size) {
    for (const [lift,h,base,top] of [[0,.52,.14,.3],[.52,.22,.3,.13],[.74,.19,.13,.15],[.93,.07,.18,.18]])
      cylinder(m.clay,[x,y+lift*size,z],h*size,base*size,top*size,undefined,1,8);
    cylinder(iron,[x,y+size,z],.015,.13*size,.13*size,undefined,1,8);
  }
  function tree(x,z,h) {
    cypress({ quad, cylinder }, x, roadHeight(x), z, h);
  }
  function door(x,y,z,open) {
    if (!open) box(iron,[x,y+1.5,z-.18],[3,3,.2]);
    for (const side of [-1,1]) {
      const hinge = x+side*1.44, angle = open ? -side*1.24 : 0;
      for (let i=0; i<6; i++) {
        const d = side*(i+.5)*.24;
        box(m.oak,[hinge-d*Math.cos(angle),y+1.45,z+d*Math.sin(angle)],
          [.231,2.9,.12],undefined,.79+.09*(i%2),angle);
      }
      if(!open) {
        wall(m.bronze,x+side*.34,y+1.12,z+.081,.4,.4);
        for (const dx of [.19,.72,1.24]) for (const dy of [.32,1.56,2.51])
          wall(m.bronze,x+side*dx,y+dy,z+.115,.1,.1);
      }
      for (const at of [.38,1.61,2.56]) {
        box(iron,[hinge-side*.72*Math.cos(angle),y+at,z+side*.72*Math.sin(angle)+.072],
          [1.4,.092,.051],undefined,1,angle);
      }
    }
  }
  function facade(i,open) {
    const site=sites[i], x=site.x+.94, z=site.z-3.34, y=site.y;
    const gate=i===4 || i===8;
    const h=gate?4.43:3.72;
    box(m.masonry,[x,y-.72,z-.76],[8.94,1.44,gate ? 2.1 : 4.36],undefined,.87);
    for (const s of [-1,1]) {
      const a=x+s*2.94;
      const trim = i===1 && s>0 ? .46 : 0;
      box(gate ? m.masonry : m.lime,[a-trim/2,y+h/2-.21,z-.95],[2.91-trim,h+.42,1.68],undefined,.94);
      box(m.marble,[a-trim/2,y+.27,z-.096],[2.95-trim,.62,.36],undefined,.83);
      if (gate) {
        box(m.masonry,[a,y+h+.64,z-.94],[2.92,1.41,1.74]);
        box(m.roof,[a,y+h+1.34,z-.94],[3.07,.16,1.89]);
        for(let j=-1;j<2;j++) {
          box(m.masonry,[a+j*.97,y+h+1.62,z-.94],[.54,.49,1.48]);
          wall(iron,a+j*.78,y+h+.39,z-.04,.14,.69);
        }
        for(const at of [1.08,1.33]) box(m.frieze,[a,y+at,z-.01],[2.91,.11,.29]);
        box(m.frieze,[a-s*1.31,y+1.47,z],[.22,2.96,.29]);
        box(m.banner,[a,y+2.31,z],[.78,2.8,.065]);
        box(m.roof,[a,y+1.11,z+.04],[.84,.11,.097]);
      } else {
        for(const dx of [1.83,3.75]) column(x+s*dx,y-.05,z+1,h-.22);
        jar(x+s*2.52,y,z+1.04,1.09);
      }
    }
    if(gate) {
      for(let j=0;j<5;j++) {
        const h=.186*(j+1);
        box(m.masonry,[x+2.04+j*.26,y+h/2,z+1.62],[.28,h,1.83]);
        box(m.marble,[x+2.04+j*.26,y+h,z+1.62],[.28,.072,1.9]);
      }
      box(m.masonry,[x+3.61,y+1.48,z+1.46],[.78,3.12,2.02]);
      box(m.frieze,[x+3.61,y+3.06,z+1.46],[.93,.26,2.14]);
    } else {
      for(let j=0;j<28;j++) {
        const a=j*Math.PI/14;
        const p=(v,r)=>[x+Math.cos(a+v)*r,y+.0035,z+3.11+Math.sin(a+v)*r];
        quad(j%2?m.banner:m.frieze,[p(0,.98),p(0,1.2),p(.2244,1.2),p(.2244,.98)]);
      }
    }
    door(x,y,z-.2,open);
    box(m.marble,[x,y+3.16,z-.36],[3.64,.55,1.1],undefined,.94);
    box(m.frieze,[x,y+h-.03,z-.37],[9.06,.31,gate?2.32:3.86]);
    box(m.marble,[x,y+h+.15,z-.37],[9.17,.08,gate?2.41:4.01]);
    if (gate) {
      box(m.bronze,[x,y+3.36,z+.2],[3.68,.09,.08],bronzeUV);
      for(let j=-5;j<=5;j++) {
        const p = x+j*.29;
        const tips = [[p-.145,y+3.11,z+.205],[p,y+3.28,z+.205],[p+.145,y+3.11,z+.205]];
        for(let k=0;k<2;k++) beam(m.banner,tips[k],tips[k+1],.061);
      }
      if (open && night) {
        const near = [1.85,1.23,.71], far = [.8,.8,.8];
        quad(m.paving,[[x-1.15,y+.018,z-.57],[x+1.15,y+.018,z-.57],[x+1.53,y+.018,z+1.11],[x-1.53,y+.018,z+1.11]],
          undefined,1,undefined,[near,near,far,far]);
      }
    }
    if(!gate) {
      const a = [x-4.62,y+h+.09,z+1.6], b = [x+4.62,y+h+.09,z+1.6], tip = [x,y+h+1.22,z+1.6];
      quad(m.lime,[tip,tip,b,a]);
      for(const end of [a,b]) beam(m.roof,end,tip,.2);
    }
    if(night) for (const s of [-1,1]) {
      const p=x+1.64*s;
      beam(iron,[p,y+1.72,z-.06],[p,y+1.94,z+.22],.05);
      cylinder(iron,[p,y+1.88,z+.22],.22,.06,.21,undefined,.9,10);
      cylinder(m.bronze,[p,y+2.08,z+.22],.05,.21,.24,bronzeUV,1.1,10);
      cylinder("#e8742a",[p,y+2.11,z+.22],.12,.14,.11,undefined,1.8,8);
      cylinder("#ffbb4e",[p,y+2.21,z+.22],.21,.105,.04,undefined,2.7,8);
      cylinder("#fff0b5",[p,y+2.16,z+.22],.19,.055,0,undefined,3.6,8);
    }
  }
  facade(1,false);
  facade(4,cityOpen);
  facade(8,seventhOpen);
  box(m.masonry,[cx,courtY-.94,courtZ-4.63],[11.4,1.88,3.8]);
  if (openCourt) {
    box(m.lime,[cx,courtY+4.49,courtZ-5.31],[11.2,2.28,1.72]);
    box(m.marble,[cx,courtY+.215,courtZ-6.185],[9.2,.47,4.09]);
    for (const s of [-1,1]) {
      box(m.lime,[cx+s*3.52,courtY+1.34,courtZ-5.31],[4.16,4.02,1.72]);
      box(m.masonry,[cx+s*4.6,courtY+2.52,courtZ-8.06],[1.3,4.18,3.8]);
    }
  } else box(m.lime,[cx,courtY+2.48,courtZ-5.31],[11.2,6.3,1.72]);
  door(cx,courtY+.45,courtZ-4.16,openCourt);
  for(const side of [-1,1]) {
    box(m.banner,[cx+side*3.12,courtY+2.24,courtZ-4.33],[1.09,3.73,.16]);
    box(m.masonry,[cx+side*4.75,courtY+.36,courtZ-3.91],[1.81,.86,1.32]);
  }
  for(const dx of [-3.7,-2.41,2.41,3.7]) column(cx+dx,courtY-.3,courtZ-3.5,4.36);
  box(m.frieze,[cx,courtY+3.92,courtZ-3.5],[8.76,.49,1.03]);
  for(let i=0;i<3;i++)
    box(m.marble,[cx,courtY+.02+i*.158,courtZ-3.56],[4.3-i*.3,.228,1.92-i*.38]);
  jar(cx+3,courtY,courtZ-2.71,1.16);
  jar(cx+2.4,courtY,courtZ-2.59,.79);
  for(const i of [0,6,7]) {
    const {x,y,z: depth}=sites[i];
    const shrine = i === 7;
    const p = shrine ? x-1.3 : x+1.1;
    const z = shrine ? depth-3.6 : depth;
    if(i===0) sanctuary(x,y,depth);
    if(i===0) {
      for (const s of [-1,1]) column(p+s*2.18,y-.1,z-3.25,3.32);
      box(m.frieze,[p,y+3.24,z-3.2],[5.28,.38,1.2]);
      box(m.marble,[p,y+3.48,z-3.2],[5.4,.1,1.3]);
    }
    if(i!==6) {
      if(i!==0) {
      box(m.masonry,[p,y-.59,z-3.31],[5.14,1.18,1.58]);
      for (const s of [-1,1]) column(p+s*2.18,y-.1,z-3.25,3.32);
      box(m.frieze,[p,y+3.24,z-3.2],[5.28,.38,1.2]);
      for(let j=0;j<3;j++)box(m.marble,[p,y+.118+j*.237,z-3.21],[2.43-j*.31,.24,1.44-j*.19],undefined,.88);
      jar(p,y+.711,z-3.12,.85);
      if (shrine) {
        const tip=[p,y+4.18,z-2.54];
        const end=s=>[p+s*2.75,y+3.42,z-2.54];
        quad(m.lime,[tip,tip,end(1),end(-1)]);
        for (const side of [-1,1]) beam(m.roof,end(side),tip,.15);
        box(m.marble,[p,y+3.46,z-3.19],[5.45,.11,1.31]);
      }
      }
    }
    for(let j=0;j<16;j++) {
      const a = x-4+j*.6+.35*Math.sin(j*13);
      if (shrine ? a > 31 : i !== 6 && Math.abs(a-p)<1.83) continue;
      const b=roadDepth(a)-2.65-Math.sin(j)**2*1.4;
      rock(m.crag,[a,roadHeight(a),b],
        [.3+.74*Math.sin(j)**2,.19+Math.cos(j)**2*.55,.7],undefined,.8,j);
      if(i!==6)rock(m.needles,[a,roadHeight(a)+.17,b-.54],
        [1.34,.49+.59*Math.cos(j*.82)**2,1.19],undefined,1,j);
    }
  }
  function olive(x,y,z) {
    cylinder(m.marble,[x,y,z],.26,.82,.76,undefined,.9,12);
    cylinder("#6b5138",[x,y+.26,z],.04,.66,.66,undefined,1,12);
    const bark = night ? "#3b2f2a" : "#7d6048";
    const fork = [x+.14,y+1.15,z+.02];
    beam(bark,[x,y+.25,z],fork,.3);
    for (const [dx,dy,dz] of [[-.85,1.05,.15],[.1,1.45,-.3],[.8,.9,.2]]) {
      const end = [fork[0]+dx,fork[1]+dy,fork[2]+dz];
      beam(bark,fork,end,.14);
      for (const [u,v,w,k] of [[0,.12,0,1],[-.34,-.08,.2,.8],[.36,0,.16,.76],[.02,.42,-.05,.7]]) 
        rock({ ...m.needles, color: "#6f8a6c" },[end[0]+u,end[1]+v,end[2]+w],[.5*k,.62*k,.46*k],undefined,.9+.3*v,dx*5+u*7);
    }
  }
  function sanctuary(x,y,z) {
    const altar = x+1.1, back = z-3.25;
    inlay(altar-.5,y,z-1.05,1.5,1.72,"#a9553a");
    inlay(altar-.5,y,z-1.05,1.22,1.34,"#2f6470");
    inlay(altar-.5,y,z-1.05,.34,.52,"#a9553a",12);
    for (let k=0;k<8;k++) {
      const a = k*Math.PI/4, dx = Math.cos(a), dz = .82*Math.sin(a);
      const at = (r,t) => [altar-.5+dx*r-dz*t,y+.007,z-1.05+dz*r+dx*t];
      quad("#b98a55",[at(.55,0),at(.88,-.14),at(1.19,0),at(.88,.14)],undefined,night ? .9 : 1);
    }
    for (let k=0;k<2;k++)
      box(m.marble,[altar,y+.12+k*.2,back],[2.3-k*.45,.22,1.35-k*.28],undefined,.86);
    box(m.marble,[altar,y+.77,back],[1.15,.62,.66]);
    box(m.frieze,[altar,y+.99,back],[1.18,.14,.69]);
    box(m.marble,[altar,y+1.14,back],[1.36,.12,.82]);
    for (const s of [-1,1]) {
      box(m.marble,[altar+s*.56,y+1.3,back],[.22,.22,.72]);
      const stele = altar+s*1.48;
      box(m.masonry,[stele,y+.6,back-.1],[.48,1.2,.22]);
      box(m.banner,[stele,y+1.02,back+.02],[.5,.12,.04]);
      cylinder(m.marble,[stele,y+1.2,back-.1],.18,.3,.02,undefined,1,4);
    }
    cylinder(m.bronze,[altar,y+1.2,back],.18,.17,.34,undefined,1,10);
    for (const [dx,h,r,colour,light] of [[0,.46,.17,"#ff7a22",1.5],[-.13,.3,.1,"#ff7a22",1.5],[.14,.26,.09,"#ff9d2e",1.6],[0,.24,.09,"#ffd35c",1.7]])
      cylinder(colour,[altar+dx,y+1.36,back+(colour==="#ffd35c" ? .1 : 0)],h,r,0,undefined,night ? light+1.1 : light,6);
    olive(x-2.5,y,z-3.1);
    const edge = x-8;
    const parapet = (ax,az,bx,bz,level=y) => {
      const dx = bx-ax, dz = bz-az, w = Math.hypot(dx,dz), yaw = -Math.atan2(dz,dx);
      box(m.masonry,[(ax+bx)/2,level+.29,(az+bz)/2],[w,.58,.34],undefined,.9,yaw);
      box(m.marble,[(ax+bx)/2,level+.63,(az+bz)/2],[w+.08,.12,.5],undefined,1,yaw);
    };
    parapet(edge,z+6.6,edge,z-.3);
    parapet(edge,z-2.1,edge,z-5.2);
    parapet(edge,z-5.2,x-3.55,z-5.2);
    for (const dz of [-5.2,-2.1,-.3,2.9,6.4]) {
      box(m.masonry,[edge,y+.46,z+dz],[.56,.92,.56]);
      cylinder(m.marble,[edge,y+.92,z+dz],.2,.36,.06,undefined,1,4);
    }
    for (let k=0;k<6;k++)
      box(m.marble,[edge-.25-k*.34,y-.16-k*.24,z-1.2],[.38,.26,1.78],undefined,.86);
    quad(m.masonry,[[edge,y,z-10],[edge,y,z+6.6],[edge,-.2,z+6.6],[edge,-.2,z-10]],undefined,.66);
    quad(m.marble,[[edge-.04,y-.3,z-10],[edge-.04,y-.3,z+6.6],[edge-.04,y-.48,z+6.6],[edge-.04,y-.48,z-10]],undefined,.72);
    for (let k=0;k<5;k++) box(m.masonry,[edge-.3,y*.42,z-6.4+k*3.05],[.62,y*.84,.7],undefined,.74);
    for (let k=0;k<11;k++) {
      const h = .9+1.7*Math.sin(k*2.3)**2;
      rock(m.crag,[edge-.8-1.1*Math.cos(k*1.7)**2,.1+h*.3,z-9+k*1.55],[1.7,h,1.3],undefined,.82,k);
    }
    for (let k=0;k<6;k++) {
      const bx = edge+.55, bz = z+5.6-k*1.02;
      if (bz<z+.2 && bz>z-2.2) continue;
      rock(m.needles,[bx,y+.08,bz],[.34,.3+.14*Math.sin(k*4)**2,.34],undefined,1,k);
      if (k%2) cylinder(k%4===1 ? "#d5482e" : "#f4dfa0",[bx+.2,y+.24,bz+.1],.09,.07,.1,undefined,1.1,5);
    }
    jar(edge+.75,y,z-4.5,.95);
  }
  const flat = (x0,z0,x1,z1,y,colour,light=1) =>
    quad(colour,[[x0,y+.004,z0],[x1,y+.004,z0],[x1,y+.004,z1],[x0,y+.004,z1]],undefined,light*(night ? .9 : 1));
  function brazier(x,y,z,size) {
    for (let k=0;k<3;k++) {
      const a = k*2.1+.5;
      beam(iron,[x+.3*size*Math.cos(a),y,z+.3*size*Math.sin(a)],[x,y+.8*size,z],.055*size);
    }
    cylinder(m.bronze,[x,y+.74*size,z],.2*size,.2*size,.36*size,undefined,1,6);
    for (const [dx,h,r,colour] of [[0,.46,.14,"#e8521c"],[-.14,.28,.09,"#ff8a26"],[.05,.2,.08,"#ffc04a"]])
      cylinder(colour,[x+dx*size,y+.93*size,z+(colour==="#ffc04a" ? .09 : 0)],h*size,r*size,0,undefined,night ? 2.6 : 1.05,6);
  }
  {
    const {x,y,z} = sites[4];
    for (const s of [-1,1]) brazier(x+.94+s*2.05,y,z-2.55,1.1);
  }
  {
    const {x,y,z} = sites[8];
    for (let k=0;k<7;k++) {
      const a = Math.PI*(k+.5)/7, cx = x+.3-1.75*Math.cos(a), cz = z-.4-1.25*Math.sin(a);
      inlay(cx,y,cz,.24,.33,"#5a3d28",8);
      inlay(cx,y,cz,.1,.24,k===6 ? "#9e2f24" : "#b98743",8);
    }
    for (const s of [-1,1]) for (let k=0;k<6;k++) {
      const px = x+.94+s*(2.5+k*.3), pz = z-2.3+.1*Math.sin(k*5);
      const tip = [px-s*.38,y+1.05+.12*Math.cos(k*3),pz+.2];
      beam(m.oak,[px,y,pz],tip,.11);
      cylinder("#e2cfa4",[tip[0],tip[1]-.03,tip[2]],.3,.075,0,undefined,night ? .9 : 1,5);
    }
    brazier(x-2.4,y,z-1.9,1);
  }
  {
    const {x,y,z} = sites[9];
    const px = x+2.3, pz = z-2.3;
    box(m.marble,[px,y+.14,pz],[.95,.28,.8],undefined,.85);
    box(m.masonry,[px,y+1.05,pz],[.46,1.6,.4]);
    box(m.frieze,[px,y+1.66,pz],[.5,.16,.44]);
    box(m.marble,[px,y+1.98,pz],[.56,.14,.48]);
    cylinder(m.bronze,[px,y+2.05,pz],.34,.16,.02,undefined,1.1,6);
    for (const [s,h] of [[-1,1.3],[1,.98]])
      quad(iron,[[px-s*.14,y+h+.07,pz+.205],[px+s*.06,y+h+.07,pz+.205],[px+s*.18,y+h,pz+.205],[px-s*.14,y+h-.07,pz+.205]]);
  }
  {
    const {x,y,z} = sites[10];
    for (const [r0,r1,colour] of [[1.62,1.82,"#7b2f2a"],[1.36,1.46,"#2f5560"]]) inlay(x+1,y,z-1.45,r0,r1,colour);
    for (const s of [-1,1]) brazier(x+1+s*2.05,y,z-2.9,1.25);
    const ax = x-1.75, az = z-2.45;
    box(m.marble,[ax,y+.12,az],[1.5,.24,.9],undefined,.85);
    box(m.masonry,[ax,y+.55,az],[1.05,.64,.6]);
    box(m.marble,[ax,y+.93,az],[1.26,.13,.76]);
    for (let k=0;k<5;k++) {
      const from = [ax-.45+k*.2,y+1.02,az+.3-k*.04], to = [from[0]-.55+k*.25,y+1.3+.14*Math.sin(k*2),az-.1];
      beam("#6b5138",from,to,.035);
      for (const [t,colour,r] of [[.24,"#f3ead2",.07],[.55,"#5f7657",.13],[.8,"#6d8562",.14],[1,"#5f7657",.12]]) {
        const [u,v,w] = from.map((q,i)=>q+(to[i]-q)*t);
        quad(colour,[[u-r,v,w+.02],[u,v+r*.6,w+.02],[u+r,v,w+.02],[u,v-r*.6,w+.02]],undefined,night ? .9 : 1);
      }
    }
  }
  const side = (x,z0,z1,y0,y1,mat,light=1) =>
    quad(mat,[[x,y1,z0],[x,y1,z1],[x,y0,z1],[x,y0,z0]],undefined,light);
  {
    const {x,y,z} = sites[1];
    flat(x+.46,z-3.1,x+1.42,z-1.45,y+.001,"#8e2c2a");
    for (const at of [.54,1.34]) flat(x+at-.04,z-3.1,x+at+.04,z-1.45,y+.002,"#d9a94e");
    for (const s of [-1,1]) {
      const cx = x+.94+s*1.17, cz = z-2.6;
      box(m.marble,[cx,y+.18,cz],[.7,.36,.85],undefined,.82);
      box(m.masonry,[cx,y+.6,cz-.14],[.46,.5,.5]);
      for (const e of [-1,1]) box(m.masonry,[cx+e*.13,y+.55,cz+.27],[.14,.38,.2]);
      rock({ ...m.masonry, color: "#b9823f" },[cx,y+1.02,cz+.02],[.68,.68,.42],undefined,1,.4);
      box(m.masonry,[cx,y+1.04,cz+.24],[.34,.34,.16]);
      for (const e of [-1,1]) {
        wall("#2b1d18",cx+e*.08,y+1.08,cz+.33,.055,.05);
        box(m.masonry,[cx+e*.18,y+1.3,cz+.16],[.11,.13,.09]);
      }
      wall("#8a5a44",cx,y+.95,cz+.33,.11,.07);
    }
  }
  {
    const y = grade(-10), ox = -9.95, oz = -12.78;
    box(m.masonry,[ox,y+.3,oz],[1.3,.6,1.05]);
    const dome = { ...m.clay, color: "#c98a5c" };
    for (const [h,lift,r0,r1] of [[.34,.6,.62,.56],[.28,.94,.56,.4],[.2,1.22,.4,.14]])
      cylinder(dome,[ox,y+lift,oz],h,r0,r1,undefined,1,9);
    box(m.masonry,[ox-.18,y+1.6,oz-.2],[.22,.5,.22],undefined,.8);
    for (const [w,h,colour,light,dz] of [[.27,.44,"#2a1712",1,.615],[.2,.24,"#e2561c",1.5,.62],[.11,.14,"#ffb13c",1.6,.625]]) {
      const at = (u,v) => [ox+u,y+.62+v,oz+dz];
      quad(colour,[at(-w*.6,h*.7),at(0,h),at(w*.6,h*.7),at(-w,0)],undefined,light);
      quad(colour,[at(w*.6,h*.7),at(w,0),at(w*.4,0),at(-w,0)],undefined,light);
    }
    for (let k=0;k<6;k++)
      beam(m.oak,[ox-.45+(k%3)*.26+(k>2?.13:0),y+.09+(k>2?.16:0),oz+.55],[ox-.45+(k%3)*.26+(k>2?.13:0),y+.09+(k>2?.16:0),oz+.92],.15);
    const wx = -14.4, base = grade(-10);
    side(wx,-16.76,-13.28,base,base+1.2,"#a4553c",night ? .9 : 1);
    side(wx-.005,-16.76,-13.28,base+1.2,base+1.42,m.frieze);
    for (const at of [-15.9,-14.2]) {
      side(wx-.01,at-.34,at+.34,base+1.66,base+2.55,"#3a2620");
      for (const e of [-1,1]) side(wx-.015,at+e*.36,at+e*.56,base+1.66,base+2.55,"#2f6f7c");
      box(m.marble,[wx-.06,base+1.62,at],[.16,.1,1.2]);
    }
    for (let k=0;k<52;k++) {
      const u = -16.75+k*.068, h = base+3.04-.1*Math.sin(k*2.7);
      const leaf = (at,down,r,colour) => quad(colour,[[wx-.04,at+r,down],[wx-.04,at,down+r*1.1],
        [wx-.04,at-r,down],[wx-.04,at,down-r*1.1]],undefined,night ? .9 : 1);
      leaf(h+(k%2)*.07,u,.11,k%3 ? "#4f6b3c" : "#678548");
      if (k%11===4) for (let j=1;j<6;j++) leaf(h-j*.19,u+.05*Math.sin(j*2+k),.085-.006*j,j%2 ? "#678548" : "#4f6b3c");
    }
    const fz = -15.05;
    box(m.marble,[wx-.28,base+.28,fz],[.56,.56,1.1]);
    side(wx-.02,fz-.2,fz+.2,base+.84,base+1.24,m.bronze);
    beam("#8fc7d6",[wx-.08,base+.98,fz],[wx-.26,base+.57,fz],.028);
  }
  {
    const {x,z} = sites[5];
    const ground = u => roadHeight(u);
    const cx = x-2.1, cz = z-2.9, cy = ground(cx)+.5;
    const wood = night ? "#4a352b" : "#7a4f35";
    const rim = (k,r) => [cx+r*Math.cos(k*Math.PI/6),cy+r*Math.sin(k*Math.PI/6),cz];
    for (let k=0;k<12;k++) if (k!==1) beam(wood,rim(k,.82),rim(k+1,.82),.13);
    for (let k=0;k<12;k+=2) beam(wood,[cx,cy,cz],rim(k,.8),.07);
    cylinder(m.bronze,[cx,cy-.1,cz],.2,.14,.14,undefined,1,7);
    beam(wood,[cx+.1,cy,cz-.1],[cx+2.3,ground(cx+2.3)+.12,cz+.3],.12);
    box(wood,[cx-.8,ground(cx-.8)+.3,cz+.1],[1.05,.5,.7],undefined,1,.5);
    for (const [u,h,w] of [[1.9,1.15,.3],[2.5,.8,-.35],[3.1,1.35,.15],[-3.3,.9,-.2]]) {
      const bx = x+u, bz = z-2.7-.3*Math.cos(u*3);
      beam(wood,[bx,ground(bx)-.1,bz],[bx+w,ground(bx)+h,bz+.1],.07);
    }
    for (const [bx,by,bz] of [[cx-.05,cy+.86,cz],[cx+1.5,ground(cx+1.5)+.42,cz+.22],[x+1.4,ground(x+1.4)+.05,z-2]]) {
      const part = points => quad("#1b1a22",points.map(([u,v]) => [bx+u,by+v,bz]),undefined,.8);
      part([[-.13,.14],[.02,.24],[.14,.17],[-.02,.08]]);
      part([[.1,.2],[.15,.3],[.23,.27],[.29,.24]]);
      part([[-.08,.17],[-.3,.08],[-.24,.06],[-.04,.1]]);
      part([[0,.09],[.02,.09],[.02,0],[0,0]]);
    }
  }
  {
    const {x,y,z} = sites[6];
    const bx = x-2.5, bz = z-3.2;
    const bark = night ? "#3b2a26" : "#6f4634";
    const spine = [[bx,y-.4,bz],[bx-.15,y+1.1,bz],[bx+.3,y+2.2,bz],[bx+1.05,y+2.95,bz]];
    cylinder(bark,[bx-.05,y-.4,bz],1.6,.3,.17,undefined,1,7);
    for (let k=2;k<spine.length;k++) beam(bark,spine[k-1],spine[k],.34-.07*k);
    const limb = (from,u,h) => beam(bark,from,[bx+u,y+h,bz+.12*Math.sin(u*5)],.11);
    limb(spine[2],.55,3.3);
    for (const [u,h] of [[1.35,3.15],[2.05,2.85],[1.05,3.5]]) limb(spine[3],u,h);
    for (const [u,h,w,d] of [[1.35,3.15,1.3,.55],[.55,3.3,1.15,.55],[-.6,2.55,1,.45],[2.05,2.85,.95,.45],[1.05,3.5,.95,.5]])
      rock({ ...m.needles, color: "#3f6148" },[bx+u,y+h,bz+.12*Math.sin(u*5)],[w*.62,d*1.2,w*.5],undefined,.8+.14*(h-2.5),u*3);
    beam(bark,spine[1],[bx-.65,y+2.4,bz],.12);
    limb([bx-.65,y+2.4,bz],-.6,2.55);
    const px = x+2.1, pz = z-2.8;
    for (const [h,w,turn] of [[.2,.95,.3],[.55,.7,1.4],[.86,.52,2.2],[1.12,.34,.9]])
      rock(m.crag,[px,y+h,pz],[w*.6,.42,w*.55],undefined,1,turn);
  }
  {
    const {x,y,z} = sites[7];
    const p = x-1.3, front = z-6.15;
    const bark = night ? "#3b2a26" : "#6f4634";
    for (const s of [-1,1]) {
      for (let k=0;k<=8;k++) {
        const u = p+s*(2.18-k*.27), h = y+3-.62*Math.sin(k*Math.PI/8);
        rock({ ...m.needles, color: "#587743" },[u,h,front-.5],[.22,.3,.18],undefined,1,k*2);
        if (k%3===2) for (const [du,dh] of [[-.07,-.3],[.07,-.3],[0,-.42]])
          quad("#6d3a72",[[u+du-.07,h+dh,front-.28],[u+du,h+dh+.08,front-.28],[u+du+.07,h+dh,front-.28],[u+du,h+dh-.08,front-.28]],undefined,night ? .9 : 1);
      }
      const tx = p+s*2.75, tz = z-5.4;
      beam(bark,[tx,y-.1,tz],[tx,y+1.6,tz],.1);
      for (const [h,r,colour] of [[.46,.15,"#ff6a1e"],[.26,.09,"#ffc04a"]])
        cylinder(colour,[tx,y+1.58,tz+(r<.1 ? .1 : 0)],h,r,0,undefined,night ? 2.6 : 1.1,6);
    }
    const mask = (du,dh,w,h,colour,dz) => quad(colour,[[p+du-w,y+2.34+dh,front+dz],[p+du,y+2.34+dh+h,front+dz],
      [p+du+w,y+2.34+dh,front+dz],[p+du,y+2.34+dh-h,front+dz]],undefined,night ? .9 : 1);
    beam(bark,[p,y+2.6,front-.45],[p,y+3.3,front-.45],.05);
    mask(0,0,.34,.46,"#f0d9a8",-.3);
    for (const s of [-1,1]) {
      mask(s*.12,.07,.075,.05,"#3a1f1a",-.29);
      for (let k=0;k<3;k++) mask(s*(.1+k*.11),.38-k*.11,.09,.1,k%2 ? "#587743" : "#76924f",-.28);
    }
    mask(0,-.19,.1,.07,"#8e2c2a",-.29);
  }
  for (let i=0;i<9;i++) {
    const x = 38+i*2.63, z = -23.68+.34*i;
    const h = 6.4+.42*Math.sin(i*2.41);
    const tower = i===2 || i===6;
    const top = h+(tower?2.73:0);
    box(m.masonry,[x,top/2,z],[2.81,top,2.04],undefined,.83);
    box(m.frieze,[x,top-.46,z],[2.83,.21,2.25]);
    for (const d of [-.89,0,.89]) box(m.lime,[x+d,top+.26,z],[.46,.54,1.9]);
    if (tower) {
      box(m.banner,[x,h+.87,z+1.05],[.92,2.16,.081]);
      for (const d of [-.69,.69]) wall(iron,x+d,h+1.34,z+1.07,.18,.67);
    }
  }
  for (const i of [1,2,8,9]) {
    const site=sites[i], x=site.x, y=site.y, z=site.z;
    for (const side of [-1,1]) {
      const a=x+side*3.72+.69, b=z-1.76;
      box(m.masonry,[a,y-.08,b],[1.15,.46,.69]);
      for(let j=0;j<3;j++) jar(a+(j-1)*.32,y+.15,b+.12*Math.sin(j),.64+.29*Math.sin(i+j)**2);
    }
  }
  const hill = (x, v) => {
    const z = -32 + v * (roadDepth(x) + 29);
    const roll = 1.52 + .43 * Math.cos(.64 * x - .9 * v) + .16 * Math.sin(1.34 * x + .32 * z);
    const taper = Math.min(1, (x - 13) * .36, (33 - x) * .35);
    return [x, roadHeight(x) - .46 + roll * Math.sin(Math.PI * v) * taper, z];
  };
  grid({ ...m.meadow, color: "#8196a1" }, 40, 6, (u, v) => {
    const x = 13 + 19 * u;
    const rise = 4.48 + 1.16 * Math.cos(x * .45) + .32 * Math.sin(x * .96 + v);
    return [x, -.4 + rise * Math.sin(Math.PI * v) * Math.sin(Math.PI * u), -42 + 16 * v];
  }, [-2,0,-1,1]);
  grid(m.meadow, 50, 16, (u, v) => hill(13 + 20 * u, v));
  for (const v of [.36,.68]) for (let j=0;j<17;j++) {
    const x=15+j*.91;
    const [u,h,w]=hill(x,v);
    if (j===7 || j===8) continue;
    const k=.69+.12*Math.sin(j*3.51);
    box(m.crag,[u,h-.21,w],[.97,.82,.43],undefined,.86);
    box(m.crag,[u,h+.19,w],[.9,.16,.46]);
    for (const s of [-.22,.22]) rock(m.needles,[u+s,h+.3,w-.29],[1.07,k,1],undefined,1,j);
  }
  for (const [x, v, h] of [
    [15.4,.48,1.6], [17.4,.44,2.3], [19.45,.49,1.56], [20.45,.41,2.12],
    [22.15,.49,1.51], [24.6,.49,2.06], [26.8,.43,1.98],
    [28.8,.51,1.65], [30,.42,2.2],
  ]) cypress({ quad, cylinder }, ...hill(x, v), h);
  for (const [x,d,h] of [
    [16,4.8,2.3], [17.8,4.2,4.7], [18.6,5.2,3.2],
    [22.7,4.2,3.96], [23.7,4.7,2.43], [25.8,4.4,4.7], [28.4,5.1,3.3],
  ]) tree(x,roadDepth(x)-d,h);
  for (const i of [0,1,5,6]) {
    const x=4.96+i*1.63, height=4.9-.37*i;
    const z=-16.36-.49*i;
    const h=height+.52*Math.sin(i*4.12);
    box(m.masonry,[x,h*.5,z],[1.71,h,1.72],undefined,.76,-.29);
    for(const dx of [-.52,.34]) {
      if (i>3 && dx<0) continue;
      box(m.masonry,[x+dx,h+.26,z-dx*.29],[.47,.53,1.53],undefined,.83,-.29);
    }
  }
  for (const x of [6.1,7.18,12.8,14.3]) {
    const y=roadHeight(x), z=roadDepth(x)-3.6+Math.cos(x*4)*.46;
    box(m.masonry,[x,y-.47,z],[.91,1.56,.89],undefined,.79,x);
    cylinder(m.pillar,[x,y+.28,z],.51+1.17*Math.cos(x)**2,.32,.29);
  }
  for (let j=0; j<27; j++) {
    const x=6+j*.38, y=roadHeight(x), z=roadDepth(x);
    if (x>7.55 && x<13.45) continue;
    const d=2.68+.94*Math.cos(j*13)**2;
    rock(m.crag,[x,y+.07,z-d],[.62,.34+.63*Math.sin(j)**2,.62],undefined,.52,j);
    if(j%3===0) rock(m.crag,[x,y+.02,z+1.74],[.54,.26,.48],undefined,.69,j);
  }
  for (const x of [7.54,13.72]) {
    const y=roadHeight(x), z=roadDepth(x)-2.81;
    const h=x<10 ? 3.2 : 2.52;
    beam(m.oak,[x,y,z],[x+.33,y+h,z],.089);
    const at=(j,t)=>[x+.31-j*.18,y+h-.12-.06*j-t*(1.06-.14*(j%3)),z+.12*Math.sin(j)];
    for(let i=0;i<7;i++) {
      quad(m.banner,[at(i,0),at(i+1,0),at(i+1,1),at(i,1)], [i/7,0,(i+1)/7,1],.7+.21*Math.sin(i));
    }
  }
  for (const n of [-49,-48,-47,-41,-40,-39,-28,-27,-25,-15,-12,-4,4,48,50,51,59,61,69,70]) {
    if (openCourt && Math.abs(n-cx) < 5.6 || lanes.some(at => Math.abs(n-at) < 2.4)) continue;
    tree(n,roadDepth(n)-6.24-Math.cos(n)*.8,3.2+2.4*Math.sin(n)**2);
  }
  const well=sites[2], p=well.x+.94, z=well.z-3.5;
  for (const [d,h,r] of [[0,.23,1.38],[.23,.81,.97],[1.04,.15,1.12]])
    cylinder(m.marble,[p,well.y+d,z],h,r,r,undefined,1,14);
  for (const d of [.39,.76]) {
    cylinder(m.frieze,[p,well.y+d,z],.136,1.005,1.005,undefined,1,14);
    cylinder(m.bronze,[p,well.y+d+.128,z],.046,1.009,1.009,bronzeUV,1,14);
  }
  cylinder("#23607a",[p,well.y+1.19,z],.01,.88,.88);
  for (const s of [-1,1]) {
    column(p+s*1.04,well.y,z,2.65);
    jar(p+s*1.67,well.y,z+.27,.85);
  }
  for(let j=0;j<4;j++) {
    const x=p-2.33+j*.47;
    box(m.masonry,[x,well.y+.18,z+1.9],[.47,.38,.61]);
    box(m.marble,[x,well.y+.41,z+1.9],[.48,.09,.65]);
    if(j<2) jar(x,well.y+.46,z+1.9,.52+.21*j);
  }
  box(m.roof,[p,well.y+2.72,z],[3.14,.22,1.32]);
  beam(iron,[p,well.y+2.64,z],[p,well.y+1.21,z],.037);
  for (const side of [-1,1]) {
    const anchor = p+side*3.62, base=roadHeight(anchor);
    box(m.masonry,[anchor,base-.39,z-.06],[2.78,1.21,2.2]);
    marketAwning({quad,beam},[anchor,base+.215,z-1],2.51,1.94,2.47,side>0?"#2d7884":"#a23a28");
    for (let j=-1; j<=1; j++) jar(anchor+j*.61,base+.215,z+.31,.62+.25*Math.cos(j*2));
  }
  const street=sites[9], sx=street.x+1, sy=street.y, sz=street.z;
  box(m.masonry,[sx,sy-.66,sz-4.98],[9.66,1.32,3.77]);
  box(m.lime,[sx,sy+2.37,sz-6],[9.5,5.56,1.6]);
  for (let i=0;i<4;i++) {
    const x=sx-2.57+1.76*i;
    box(m.oak,[x,sy+1.23,sz-5.17],[1.17,2.63,.14],undefined,.64);
    box(m.banner,[x,sy+2.63,sz-5.06],[1.25,.39,.11]);
  }
  for(let i=0;i<5;i++) {
    const x=sx-3.45+1.76*i;
    column(x,street.y-.28,sz-3.56,3.47);
    if(i%2) jar(x+.44,roadHeight(x),sz-2.82,.83);
  }
  const eave=street.y+3.31;
  pitched(sx,eave,sz-4.24,4.29,1.11,.64);
  box(m.oak,[sx,eave-.04,sz-3.56],[8.62,.36,.3]);
  if (night) for (let i=0;i<4;i++) {
    const x=sx-2.57+1.76*i;
    beam(iron,[x,eave-.19,sz-3.56],[x,eave-.62,sz-3.56],.035);
    cylinder(m.bronze,[x,eave-.69,sz-3.56],.12,.17,.042,bronzeUV,1,6);
    cylinder("#ffc563",[x,eave-.96,sz-3.56],.28,.105,.14,undefined,2.6,6);
    cylinder(m.bronze,[x,eave-1,sz-3.56],.06,.13,.13,bronzeUV,1,6);
  }
}
