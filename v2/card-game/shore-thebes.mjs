import { samples } from "./landscape/relief.mjs";
import { coastline, cypress } from "./landscape/coast.mjs";
import { quayHeight as grade } from "./landscape/surfaces.mjs";
import { theban as m, effects } from "./shore-materials.mjs";
import { roadHeight } from "./shore-escort.mjs";
import { buildCadmea } from "./shore-cadmea.mjs";

function facing(kit) {
  const shades = [1, .83, .91, .74, 1.08, .58];
  const faces = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[4,5,1,0],[3,2,6,7]];
  const corners = [[-1,1,1],[1,1,1],[1,-1,1],[-1,-1,1],[-1,1,-1],[1,1,-1],[1,-1,-1],[-1,-1,-1]];
  return { ...kit, box(material, center, size, uv, light = 1, yaw = 0) {
    if (Math.abs(yaw) > .8) return kit.box(material, center, size, uv, light, yaw);
    const [x,y,z] = center, [w,h,d] = size, c = Math.cos(yaw), s = Math.sin(yaw);
    const v = corners.map(([i,j,k]) => [x+(i*w*c+k*d*s)/2, y+j*h/2, z+(k*d*c-i*w*s)/2]);
    const low = y-h/2 < roadHeight(x)+.9;
    faces.forEach((face, n) => {
      if (n !== 1 && !(n === 5 && low)) kit.quad(material, face.map(i => v[i]), uv, light*shades[n]);
    });
  } };
}

export function buildThebes(whole, state) {
  const kit = facing(whole);
  const { quad, box, beam, cylinder } = kit;
  const { docked, night } = state;
  const rope = night ? "#907050" : "#ba8a55";
  const iron = night ? "#281f24" : "#473326";

  function ground(material, left, right, far, near, slope) {
    const top = slope ? grade(far) : 0.34;
    const base = slope ? grade(near) : 0.34;
    quad(material, [[left, top, far], [right, top, far], [right, base, near], [left, base, near]]);
  }
  function waterfront() {
    coastline(kit, state);
    for (const side of [-1,1]) {
      const x=side*5.2, z=-3.91;
      const h=side>0?5.42:4.68;
      cylinder(m.oak,[x,.34,z],h,.12,.08,undefined,1,8);
      beam(m.oak,[x-1.09,h-.58,z],[x+1.09,h-.58,z],.081);
      for (const s of [-1,1]) beam(rope,[x+s*1.07,h-.58,z],[x,h+.24,z],.025);
      for (let j=0;j<7;j++) {
        const p=(k,y)=>[x+.17*k,h+y-.24*Math.sin(.48*k),z+.16*Math.sin(k)];
        quad(m.banner,[p(j,.22),p(j+1,.22),p(j+1,-.33),p(j,-.33)]);
      }
    }
    const top = (x, z) => [x,roadHeight(x),z];
    quad(m.masonry,[top(-2,-9.6),top(-2,-4.86),[-2,-.12,-4.86],[-2,-.12,-9.6]],undefined,.74);
    for(const [a,b] of [[-2,2],[2,6]])
      quad(m.masonry,[top(a,-4.86),top(b,-4.86),[b,-.12,-4.86],[a,-.12,-4.86]],undefined,.81);
    box(m.masonry, [0, 0.12, 4.31], [32, 0.42, 0.22]);
    for (let i = 0; i < 5; i++) {
      const z = 4.2 - 3.1 * i;
      const far=Math.max(-9.6, z-3.1);
      for (let k = 0; k < 3; k++) {
        const at = z - (k + 0.5) * (z-far) / 3;
        const h = grade(at) + 0.24;
        box(m.masonry, [-4.285, h / 2 - 0.13, at], [0.38, h + 0.26, 1.025], undefined, 0.86 + 0.09 * (k % 2));
        box(m.marble, [-4.285, h + 0.058, at], [0.46, 0.116, 1.02]);
      }
    }
  }

  function hillside() {
    quad(m.hills, [[-100, 52, -35], [108, 52, -35], [108, -1, -35], [-100, -1, -35]]);
    const ends = [[-320, -12], ...[-122, -68, -14, 40, 94, 148].map(x => [x, -34]), [350, -12]];
    for (let i = -3; i <= 3; i++) {
      const [[left, near], [right, far]] = ends.slice(i + 3, i + 5);
      const panel = (top, bottom) => [
        [left, top, near], [right, top, far], [right, bottom, far], [left, bottom, near],
      ];
      const flip = i % 2;
      const lo = night && i > 0 ? .91 : .43;
      const hi = night && i < 0 ? .77 : .97;
      quad("skyline", panel(18, -.01), flip ? [hi, .01, lo, .43] : [lo, .01, hi, .43], 1, effects.sky);
      quad(night ? "#011a50" : "#1861be", panel(52, 18), undefined,
        flip ? [.56, .5, 1, 1.14] : [.5, .56, 1.14, 1], effects.sky);
    }
    for (let i = 4; i < 11; i++) {
      const x = 8.3 + i * 1.75;
      box(m.masonry, [x, 0.26, -5.74], [1.74, 0.8, 1.45]);
      box(m.marble, [x, 0.71, -5.74], [1.75, 0.12, 1.54]);
    }
    for (const x of [20.8, 16.6]) {
      cylinder(m.masonry, [x, 0.76, -5.74], 1.37, 0.53, 0.26, undefined, 1, 7);
      cylinder(iron, [x, 2.13, -5.74], 0.29, 0.24, 0.42);
      if (night) cylinder("#ffbc52", [x, 2.41, -5.74], 0.47, 0.21, 0);
    }
  }
  function upperCity() {
    const x = -3.7, z = -20.7;
    const relief = samples(state.seed, "thebes")("upper city");
    for (const i of [-3,-2,2]) {
      const px = x + 3.73 * i;
      const h = 4.65 + relief(i) * 1.88;
      const pz = z - 1.24 - relief(i,1);
      box(m.lime,[px,h/2,pz],[3.86,h,2.82]);
      box(m.masonry,[px,1.09,pz],[3.94,2.72,3.01]);
      box(m.oak,[px,h-1.65,pz+1.43],[3.8,.12,.19]);
      const terrace = Math.abs(i)===3;
      if (terrace) box(m.marble,[px,h,pz],[4,.18,3.03]);
      else {
        box(m.oak,[px,h-1.62,pz+1.78],[3.46,.17,.83]);
        box(m.oak,[px,h-.99,pz+2.12],[3.46,.09,.09]);
        for (let k=-3;k<=3;k++) box(m.oak,[px+k*.55,h-1.29,pz+2.12],[.07,.63,.07]);
      }
      for (const s of [-1,1]) {
        const end = pz+1.76*s;
        if (terrace) {
          box(m.lime,[px,h+.24,pz+s*1.32],[3.86,.42,.18]);
          box(m.lime,[px+s*1.836,h+.244,pz],[.18,.42,2.47]);
        } else {
          const edge=px+s*1.93, peak=[edge,h+.76,pz];
          quad(m.lime,[peak,peak,[edge,h,pz+1.41],[edge,h,pz-1.41]]);
          quad(m.roof,[[px-2,h+.76,pz],[px+2,h+.76,pz],[px+2,h-.18,end],[px-2,h-.18,end]]);
        }
        const a = px + .9*s, b = pz + 1.43;
        quad(m.banner,[[a-.52,h-.16,b],[a+.52,h-.16,b],[a+.52,h-.57,b+.41],[a-.52,h-.57,b+.41]]);
        box(m.oak,[a,h-.87,b+.025],[.058,1.14,.04]);
        box(m.oak,[a,h-.79,b+.029],[.63,.062,.04]);
        quad(night ? "#ffcf7e" : iron,[[a-.31,h-.31,b],[a+.31,h-.31,b],[a+.31,h-1.43,b],[a-.31,h-1.43,b]],undefined,night ? 2 : 1);
      }
    }
    box(m.masonry,[x,3.02,z-1.69],[10.77,6.36,3.68],undefined,.87);
    box(m.marble,[x,6.29,z-1.66],[11.18,.21,3.88]);
    box(m.lime,[x,7.71,z-2.46],[9.16,2.94,2.37],undefined,.53);
    const door = z-1.26;
    quad(night ? "#ffc478" : iron,[[x-1,8.56,door],[x+1,8.56,door],[x+1,6.39,door],[x-1,6.39,door]],
      undefined,night ? [.7,.7,1.7,1.7] : [.38,.38,1,1]);
    for (let j = 0; j < 8; j++) {
      const col = x + 1.36 * (j-3.5);
      cylinder(m.pillar,[col,6.36,z-.24],2.67,.238,.18,undefined,1.1,7);
      box(m.marble,[col,8.99,z-.24],[.68,.29,.69]);
    }
    box(m.frieze,[x,9.32,z-1.61],[10.67,.39,3.78]);
    box(m.marble,[x,9.61,z-1.61],[10.93,.19,4.01]);
    const ridge = [x,11.15,z+.48], base = (s) => [x+s*5.6,9.68,z+.48];
    quad(m.lime,[ridge,ridge,base(1),base(-1)]);
    for(const s of [-1,1]) {
      const a = base(s);
      quad(m.roof,[a,ridge,[x,11.15,z-3.83],[a[0],a[1],z-3.83]]);
      beam(m.roof,a,ridge,.21);
      box(m.marble,[a[0],9.79,a[2]],[.44,.22,.46]);
      for (const t of [-1,0,1])
        beam(m.bronze,[a[0],9.88,a[2]],[a[0]+t*.24,10.39-.16*Math.abs(t),a[2]],.11,[.24,.24,.76,.76]);
    }
    const seal = z+.51;
    quad(m.bronze,[[x-.49,10.8,seal],[x+.49,10.8,seal],[x+.49,9.82,seal],[x-.49,9.82,seal]]);
  }

  function taper(material,x,y,z,h,r,s,light,sides) {
    const point = (i,r,lift) => {
      const a = (i % sides) * 2 * Math.PI / sides;
      return [x+r*Math.sin(a),y+lift,z+r*Math.cos(a)];
    };
    for (let i=0; i<sides; i++) {
      quad(material, [point(i,s,h),point(i+1,s,h),point(i+1,r,0),point(i,r,0)],
        undefined, light * (.84 + .19 * Math.cos(i*2*Math.PI/sides+.6)));
    }
  }
  function amphora(x, y, z, h) {
    const pot = (at, height, base, top, light) =>
      taper(m.clay, x, y + h * at, z, h * height, h * base, h * top, light, 9);
    pot(0, 0.53, 0.14, 0.31, 0.84);
    pot(0.53, 0.21, 0.31, 0.14, 1.05);
    pot(0.74, 0.17, 0.14, 0.13, 0.76);
    cylinder(m.clay, [x,y+.91*h,z], .06*h, .13*h, .19*h, undefined, 1.21, 9);
    cylinder(iron, [x, y + h * 0.97, z], h * 0.008, h * 0.14, h * 0.14);
    for (const s of [-1, 1]) {
      const handle = [x + s * h * 0.34, y + h * 0.82, z];
      beam(m.clay, [x + s * h * 0.12, y + h * 0.89, z], handle, h * 0.047);
      beam(m.clay, handle, [x + s * h * 0.27, y + h * 0.53, z], h * 0.05);
    }
  }
  function quayLantern([x, y, z]) {
    const at = (dx, dy, dz = 0) => [x + dx, y + dy, z + dz];
    const ring = (material, dy, h, r, top = r, light = 1) =>
      cylinder(material, at(0, dy), h, r, top, undefined, light, 10);
    ring(m.oak, -.475, .35, .18, .166, .67);
    ring(m.oak, -.131, .017, .17, .165, 1.5);
    ring(iron, -.466, .024, .182);
    ring(rope, -.319, .024, .184, .188, .78);
    ring(rope, -.285, .025, .187, .182, 1.05);
    line(at(-.04, -.305, .177), at(-.28, -.456, .281), .02, .035);
    line(at(-.28, -.456, .281), at(-.38, -.456, .15), 0, .035);
    ring(iron, -.114, .03, .11, .102);
    ring(m.bronze, -.084, .013, .089);
    ring(night ? "#ffb736" : "#ad7643", -.071, .145, .068, .068, night ? 2.78 : 1);
    ring(m.bronze, .074, .015, .092);
    ring(iron, .089, .058, .118, .027);
    ring(m.bronze, .147, .021, .026, .017);
    for (const sign of [-1, 1]) {
      for (const side of [-1, 1])
        beam(iron, at(sign * .062, -.085, side * .066), at(sign * .062, .09, side * .066), .011);
      const mid = at(sign * .058, .005, .074);
      for (const edge of [-.07, .08])
        beam(iron, mid, at(0, edge, .074), .006);
    }
    const handle = a => at(.073 * Math.cos(a), .09 + .144 * Math.sin(a));
    for (let i = 0; i < 10; i++)
      beam(iron, handle(i * Math.PI / 10), handle((i + 1) * Math.PI / 10), .009);
  }
  function moorings() {
    if (state.quayLamp) quayLantern(state.quayLamp);
    for (const x of [-3.14, -1.77, 3.39, 5.78]) {
      cylinder(m.oak, [x, 0.34, 4.61], 0.43, 0.236, 0.196, undefined, 1, 8);
      for (let i = 0; i < 3; i++) {
        const r = 0.31 - 0.024 * i;
        cylinder(rope, [x, 0.34 + 0.057 * i, 4.61], 0.052, r, r - 0.015, undefined, 0.81 + 0.1 * i);
      }
    }
    line([-3.14, 0.62, 4.61], [-1.77, 0.62, 4.61], 0.235, 0.041);
    line([3.39, 0.64, 4.61], [5.78, 0.64, 4.61], 0.26, 0.04);
    amphora(3.65, 0.34, 5.53, 0.79);
    amphora(3.13, 0.34, 5.66, 0.53);
    for (const [x, z, angle] of [[5.26, 5.47, 0.16], [5.63, 6.38, -0.23]]) {
      box(m.oak, [x, 0.68, z], [0.82, 0.68, 0.78], undefined, 1.04, angle);
      for (const y of [0.41, 0.94])
        box(m.oak, [x, y, z], [0.85, 0.08, 0.81], undefined, 0.92, angle);
    }
  }
  function line(a, b, sag, width = 0.022) {
    let previous = a;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      const p = a.map((v, k) => v + t * (b[k] - v));
      p[1] -= 4 * sag * t * (1 - t);
      beam(rope, previous, p, width);
      previous = p;
    }
  }
  function ship() {
    const brass = night ? "#c89450" : "#d9a958";
    const sail = night ? "#b7a38b" : "#fff1ce";
    const bow = (t, y, w) => [0.17 + 4.76 * t - 0.86 * w, y, -4.77 + 8.04 * t + 0.51 * w];
    const deck = (t, side, dy = 0) => {
      const arch = Math.sin(t * Math.PI);
      return bow(t, 1.4 - 0.49 * arch + dy, side * (0.07 + 1.03 * arch));
    };
    for (let i = 0; i < 10; i++) {
      const a = i / 10, b = a + 0.1;
      quad(m.oak, [deck(a, 1), deck(a, -1), deck(b, -1), deck(b, 1)], undefined, 1.22);
      for (const side of [-1, 1]) {
        const low = t => bow(0.046 + t * 0.897, -0.1, side * (0.03 + 0.69 * Math.sin(Math.PI * t)));
        const rail = t => deck(t, side, 0.28);
        quad(m.oak, [deck(a, side), deck(b, side), low(b), low(a)]);
        beam(m.oak, deck(a, side), deck(b, side), 0.105, undefined, 1.2);
        beam(brass, deck(a, side, -0.09), deck(b, side, -0.09), 0.025);
        beam(m.oak, deck(a, side), rail(a), 0.063);
        beam(m.oak, rail(a), rail(b), 0.052);
      }
    }
    quad(m.bronze, [deck(0.79, 1.1, -0.08), deck(0.96, 1.11, -0.08), deck(0.96, 1.11, -0.48), deck(0.79, 1.1, -0.48)]);
    for (const end of [0, 1]) {
      const stem = bow(end ? 1.028 : -0.028, end ? 2.34 : 1.98, 0);
      beam(m.oak, bow(end ? 0.942 : 0.046, -0.06, 0), stem, 0.18);
      cylinder(brass, stem, 0.095, 0.146, 0.11);
    }
    const peak = bow(0.49, 5.42, 0);
    cylinder(m.oak, bow(0.49, 0.89, 0), 4.64, 0.104, 0.058, undefined, 1.35);
    const spar = (w, h = 0) => bow(0.49, 4.41 + 0.06 * w + h, w);
    beam(m.oak, spar(-2.19), spar(2.19), 0.093);
    for (let i = -3; i < 3; i++) {
      const w = i * 0.655;
      cylinder(sail, spar(w + 0.328, -0.235), 0.235, 0.19, 0.26);
      beam(sail, spar(w, -0.076), spar(w + 0.33, -0.18), 0.23, undefined, 0.94);
      beam(sail, spar(w + 0.33, -0.18), spar(w + 0.655, -0.076), 0.23, undefined, 0.88);
      beam(rope, spar(w, 0.068), spar(w, -0.22), 0.043);
    }
    for (const side of [-1, 1]) {
      line(peak, spar(1.93 * side), 0.066);
      line(peak, deck(side === 1 ? 1 : 0, 0, 0.58), 0.08);
      line(spar(2 * side), deck(0.77, side, 0.27), 0.13);
      line(peak, deck(0.31, side, 0.27), 0.05);
      box(m.oak, bow(0.49 + side * 0.16, 1.17, 0), [0.81, 0.42, 0.78], undefined, 1.15, 0.54);
    }
    line(deck(0.95, 1, 0.26), [5.78, 0.64, 4.61], 0.17, 0.035);
    line(deck(0.05, 1), [-4.51, 0.94, -3.55], 0.44, 0.033);
  }

  function harbourRoad() {
    const x = -9, z = -2.05, y = grade(z)+.34;
    box(m.oak,[x,y+.56,z],[.95,.12,1.45]);
    for (const s of [-1,1]) {
      box(m.oak,[x+s*.45,y+.76,z],[.07,.3,1.45],undefined,.9);
      const hub = [x+s*.58,y+.44,z+.15];
      const rim = k => [hub[0],hub[1]+.43*Math.sin(k*Math.PI/5),hub[2]+.43*Math.cos(k*Math.PI/5)];
      for (let k=0;k<10;k++) beam(m.oak,rim(k),rim(k+1),.085,undefined,.75);
      for (let k=0;k<5;k++) beam(m.oak,rim(k),rim(k+5),.05);
      beam(m.oak,[x+s*.3,y+.56,z+.7],[x+s*.3,y+.08,z+1.55],.07);
    }
    for (const [dx,dz,h] of [[-.2,-.42,.62],[.22,-.2,.52],[-.16,.12,.5]]) amphora(x+dx,y+.62,z+dz,h);
    const hx = -4.95, hz = -1.7, hy = grade(hz)+.34;
    box(m.marble,[hx,hy+.12,hz],[.6,.24,.55],undefined,.85);
    box(m.masonry,[hx,hy+.95,hz],[.3,1.45,.26]);
    box(m.marble,[hx,hy+1.45,hz],[.66,.13,.2]);
    box(m.marble,[hx,hy+1.86,hz],[.34,.4,.3]);
    box(m.roof,[hx,hy+2.09,hz],[.42,.08,.36]);
    for (const s of [-1,1]) quad(iron,[[hx+s*.08-.03,hy+1.91,hz+.155],[hx+s*.08+.03,hy+1.91,hz+.155],[hx+s*.08+.03,hy+1.87,hz+.155],[hx+s*.08-.03,hy+1.87,hz+.155]]);
  }

  function arcade(x, z, width, rise) {
    const y = grade(z);
    const front = z + 1.27;
    const h = y + rise;
    box(m.lime, [x, y + rise / 2 - 0.24, z - 0.48], [width, rise + 0.43, 2.45], undefined, 0.86);
    const wall = x + width / 2;
    for (const post of [z - 1.62, z - 0.41, z + 0.65])
      box(m.oak, [wall, y + rise / 2 - 0.27, post], [0.17, rise + 0.3, 0.164]);
    for (const level of [y + 0.24, h - 0.5])
      box(m.oak, [wall, level, z - 0.48], [0.18, 0.13, 2.46], undefined, 0.88);
    box(m.oak, [wall, y + 1.31, z - 0.96], [0.065, 1.21, 0.8]);
    box(m.marble, [wall, y + 0.68, z - 0.96], [0.28, 0.11, 1.03]);
    const awning = (i,dx,dy) => [wall+dx,y+dy,z-1.62+i*.205];
    for(let i=0;i<7;i++){
      const cloth = i%2 ? "#f7d28c" : "#b94328";
      quad(cloth,[awning(i,0,2.17),awning(i+1,0,2.17),awning(i+1,.82,1.88),awning(i,.82,1.88)]);
      quad(cloth,[awning(i,.82,1.88),awning(i+1,.82,1.88),awning(i+1,.83,1.74),awning(i,.83,1.74)],undefined,.83);
    }
    const edge = width / 2 + 0.25;
    quad(m.roof, [[x - edge, h + 0.79, z - 0.31], [x + edge, h + 0.79, z - 0.31], [x + edge, h, front + 0.33], [x - edge, h, front + 0.33]]);
    quad(m.roof, [[x - edge, h, z - 2], [x + edge, h, z - 2], [x + edge, h + 0.79, z - 0.31], [x - edge, h + 0.79, z - 0.31]]);
    beam(m.roof, [x - edge, h, front + 0.33], [x + edge, h, front + 0.33], 0.17);
    for (const side of [-1, 1]) {
      const end = x + side * (edge - 0.26);
      beam(m.oak, [end, h + 0.76, z - 0.31], [end, h, front + 0.33], 0.15);
      beam(m.oak, [end, h + 0.76, z - 0.31], [end, h, z - 2], 0.15);
      const gable = [end, h + 0.76, z - 0.31];
      quad(m.lime, [gable, gable, [end, h - 0.04, front + 0.33], [end, h - 0.04, z - 2]]);
      box(m.oak, [end, h - 0.19, z - 0.15], [0.14, 0.24, 3.26]);
    }
    const bays = Math.max(1, Math.round(width / 3.4));
    for (let i = 0; i <= bays; i++) {
      const col = x - width / 2 + 0.19 + i * (width - 0.38) / bays;
      cylinder(m.masonry, [col, y - 0.22, front], rise, 0.18, 0.138, undefined, 1.08, 8);
      box(m.marble, [col, h - 0.18, front], [0.43, 0.29, 0.43]);
      box(m.masonry, [col, y + 0.01, front], [0.46, 0.47, 0.46]);
      if (i === bays) break;
      const next = col + (width - 0.38) / bays;
      const face = z + 0.756;
      quad(m.oak, [[col, h - 0.22, face], [next, h - 0.22, face], [next, y, face], [col, y, face]]);
      if (night) {
        const a = col + 0.45;
        beam(iron, [a, h, front], [a, h - 0.35, front], 0.03);
        cylinder("#ffbd66", [a, h - 0.57, front], 0.24, 0.109, 0.09, undefined, 1.2, 6);
      }
    }
  }
  function courtyard() {
    const y=grade(-10);
    ground(m.paving, -14, -2, -18, -9.6, true);
    for (let j=0;j<4;j++)
      box(m.marble,[-3.11,y-.18-j*.36,-9.48+j*.29],[2.26,.36,.48], undefined,.92);
    box(m.lime, [-12.36,y+2.48,-17.02],[4.33,4.96,.5]);
    box(m.oak, [-12.11,y+1.55,-16.74],[2.08,3.1,.21]);
    box(m.frieze, [-12.11,y+3.45,-16.73],[3.74,.39,.2]);
    box(m.masonry, [-6.44,y+1.15,-17.04],[7.53,2.31,.54]);
    box(m.oak,[-6.43,y+2.32,-16.75],[7.61,.14,.41]);
    for(const x of [-9.69,-8.27,-5.76,-3.49]){
      box(m.banner,[x,y+1.18,-16.58],[.192,2.42,.21]);
      box(m.marble,[x,y+2.38,-16.58],[.27,.14,.33]);
    }
    for(let i=0;i<17;i++){
      const p=[-10.09+i*.46,y+2.32+.082*Math.sin(i*1.6),-16.44];
      cylinder(m.needles,p,.21+.24*Math.sin(i*2.2)**2,.41,.27, undefined,.92+.14*Math.cos(i),6);
    }
    for(const x of [-3.49,-13.82]){
      for(const z of [-13.36,-15.34]){
        box(m.banner,[x,y+1.372,z],[.29,2.76,.29], undefined,.97);
        box(m.marble,[x,y+2.754,z],[.42,.18,.42]);
      }
    }
    for(const x of [-13.61,-10.41]){
      cylinder(m.pillar,[x,y,-15.49],3.82,.206,.159, undefined,1,9);
      for(const t of [.12,3.67])
        box(m.marble,[x,y+t,-15.49],[.55,.28,.54]);
    }
    box(m.oak,[-12.11,y+3.88,-16.2],[4.75,.32,2.15]);
    box(m.lime,[-14.24,y+1.51,-15.02],[.31,3.02,3.48]);
    box(m.lime,[-3.21,y+1.33,-15.02],[.26,2.67,3.48]);
    box(m.oak,[-3.19,y+2.66,-13.34],[.42,.13,6.9]);
    for(const x of [-3.28,-13.48]){
      for(let i=0;i<3;i++){
        const width= .47+.31*(3-i);
        box(m.marble,[x, y+.123+.236*i,-14.53],[width,.244,2.2], undefined,.87);
      }
    }
    const well=[-6.92,y,-15.11];
    for(const [lift,h,r,top] of [[0,.14,1.23,.97],[.14,.11,.97,.95],[.25,.51,.95,.99],[.76,.14,.99,1],[.9,.15,1,1.12]])
      taper(lift===.25?m.frieze:m.marble,well[0],y+lift,well[2],h,r,top,1,14);
    cylinder(m.marble,[well[0],y+1.04,well[2]],.02,1.12,1.12,undefined,1,14);
    cylinder(iron,[well[0],y+1.06,well[2]],.019,.81,.81, undefined,1,14);
    for(const x of [-7.76,-6.08])
      beam(m.oak,[x,y+.97,-15.11],[x,y+2.51,-15.11],.096);
    beam(m.oak,[-8.04,y+2.49,-15.11],[-5.81,y+2.49,-15.11],.14);
    beam(rope,[-6.93,y+2.41,-15.11],[-6.93,y+1.55,-15.11],.029);
    const canopy = [well[0],y+3.38,well[2]];
    const rim = (s,b) => [well[0]+s*1.39,y+2.62,well[2]+b*.94];
    for (const s of [-1,1]) {
      const a = rim(s,-1), b = rim(s,1), c = rim(-s,s);
      quad(m.roof,[a,b,canopy,canopy]);
      quad(m.roof,[rim(s,s),c,canopy,canopy]);
      beam(m.oak,b,canopy,.072);
      beam(m.frieze,a,b,.16);
      beam(m.oak,rim(s,s),c,.16);
      beam(m.oak,[-6.92+s*.84,y+2.08,-15.11],[-6.92+s*1.29,y+2.56,-14.31],.073);
      box(m.marble,[-6.92+s*.84,y+2.41,-15.11],[.24,.17,.24]);
    }
    quad(m.frieze,[[-8.31,y+2.71,-14.08],[-5.53,y+2.71,-14.08],[-5.53,y+2.53,-14.08],[-8.31,y+2.53,-14.08]]);
    cylinder(m.clay,canopy,.21,.138,.048,undefined,1,7);
    box(rope,[-6.93,y+2.44,-15.11],[.33,.22,.21]);
    for (let j=-3;j<=3;j++) {
      const x=-6.93+.041*j;
      quad(iron,[[x,y+2.56,-15],[x+.012,y+2.56,-15],[x+.012,y+2.33,-15],[x,y+2.33,-15]]);
    }
    cylinder(m.oak,[-6.93,y+1.18,-15.11],.38,.143,.2,undefined,1,8);
    for(const [h,r] of [[1.23,.164],[1.49,.201]])
      cylinder(iron,[-6.93,y+h,-15.11],.037,r,r+.006,undefined,1,8);
    for(const [x,z,h] of [[-8.56,-15,1.05],[-8.08,-14.84,.54],[-5.56,-14.61,.89],[-4.2,-13.12,1.08],[-9.96,-14.64,.76]])
      amphora(x,y,z,h);
    for(let i=0;i<12;i++) {
      const u=-13.34+i*.35;
      const at=(dx,t)=>[u+dx,y+3.67-.83*t-.24*Math.sin(Math.PI*t),-15.58+2.63*t];
      for(let j=0;j<4;j++)
        quad(i%3?m.banner:m.lime,[at(0,j/4),at(.35,j/4),at(.35,(j+1)/4),at(0,(j+1)/4)]);
      box(i%3?m.banner:m.lime,[u+.175,y+2.69,-12.95],[.348,.33,.046]);
    }
    for(const x of [-13.29,-9.21])
      cylinder(m.oak,[x,y,-12.95],2.91,.093,.089,undefined,1,8);
    box(m.oak,[-11.24,y+2.81,-12.96],[4.38,.14,.16]);
    quad(m.paving,[[-13,y+.0035,-14.42],[-9.31,y+.0035,-14.42],
      [-8.77,y+.0035,-11.23],[-12.47,y+.0035,-11.23]],undefined,.58);
    box(m.oak,[-9.59,y+.97,-13.56],[.73,.113,1.05]);
    for(const z of [-13.96,-13.17]) box(m.oak,[-9.31,y+.48,z],[.108,.96,.108]);
    amphora(-9.64,y+1.026,-13.47,.52);
    const table=[-11.19,y+.97,-13.56];
    box(m.oak,table,[2.52,.113,1.05]);
    for(const x of [-12.23,-10.13])
      for(const z of [-13.96,-13.17])
        box(m.oak,[x,y+.48,z],[.109,.96,.109]);
    box(m.banner,[-10.84,y+.72,-13.025],[.73,.68,.038]);
    amphora(-11.65,y+1.026,-13.62,.61);
    if(night){
      beam(iron,[-10.12,y+3.75,-15.42],[-10.12,y+2.64,-15.42],.034);
      cylinder("#ffc276",[-10.12,y+2.27,-15.42],.39,.16,.11,undefined,1.3,6);
    }
  }
  hillside();
  upperCity();
  waterfront();
  moorings();
  arcade(-12.18, -0.46, 5.02, 2.44);
  arcade(-12.11, -4.12, 5.13, 3.54);
  courtyard();
  buildCadmea(kit, state);
  for (const [x, z, h] of [
    [-9.95, 1.21, 5.25], [-10.71, 1.76, 4.02], [-9.39, -3.02, 5.94],
    [-12.98, -18.31, 6.4], [-9.33, -17.86, 4.11], [-5.05, -4.58, 4.44],
    [-4.96, -3.55, 3.82], [-4.41, -17.42, 5.32], [-4.82, -17.63, 4.9],
  ]) cypress(kit, x, grade(z), z, h);
  amphora(-9.41, 0.34, -0.92, 0.93);
  amphora(-9.04, 0.34, -1.13, 0.5);
  amphora(-4.97, 0.34, 0.42, 0.64);
  box(m.marble, [-9.48, 0.711, 2.75], [0.62, 0.143, 1.54]);
  for (const z of [2.24, 3.23])
    box(m.masonry, [-9.48, 0.49, z], [0.47, 0.31, 0.25]);
  harbourRoad();
  if (docked) ship();
}
