import { theban as m } from "./shore-materials.mjs";
import { sites, paths, roadHeight } from "./shore-escort.mjs";

export function buildCadmea({quad, box, beam, cylinder, rock, grid}, {cityOpen, seventhOpen, night}) {
  const iron = night ? "#271e21" : "#503532";
  function wall(mat, x, y, z, w, h, light = 1) {
    const a = x - w / 2, b = x + w / 2;
    quad(mat, [[a,y+h,z],[b,y+h,z],[b,y,z],[a,y,z]], undefined, light);
  }
  function pave(a, b, rural) {
    const [x,y,z] = a, [X,Y,Z] = b;
    const cross = (near, far, mat, light = 1) =>
      quad(mat, [[x,y,z+far],[X,Y,Z+far],[X,Y,Z+near],[x,y,z+near]], undefined, light);
    cross(2.22, -2.18, rural ? m.trail : m.paving);
    for (const [lo, hi] of [[-10,-2.18],[2.22,6.6]])
      cross(hi, lo, rural ? m.meadow : m.paving, .8);
    if (!rural) for (const dz of [-2.12,2.18]) {
      beam(m.marble, [x,y,z+dz], [X,Y,Z+dz], .096);
      beam(iron, [x,y,z+dz-.08], [X,Y,Z+dz-.08], .036);
    }
    if (rural) for (let i=0; i<20*(X-x); i++) {
      const t = (i+.5)/(20*(X-x));
      const u = x+t*(X-x), v = y+t*(Y-y);
      const seed = Math.sin(u*373);
      const side = i%3 ? -1 : 1;
      const w = z+t*(Z-z)+side*(1.25+seed*seed*(side>0 ? .8 : 2.2));
      const h = .1+.19*Math.cos(u*41)**2;
      for (const dx of [-.09,0,.09]) {
        const tip = [u+dx,v+h-Math.abs(dx),w];
        quad(m.reed,[tip,tip,[u+.03,v-.03,w],[u-.03,v-.03,w]],undefined,.92+.27*seed);
      }
      if (seed>.68)
        cylinder(i%2 ? "#e44920" : "#fff0b4",[u,v+h-.045,w],.052,.019,.048,undefined,1,5);
    }
  }
  for (const { points } of paths) {
    for (let i=1; i<points.length; i++) {
      const x = points[i-1][0];
      if (x >= -14 && x < -2) continue; // the original courtyard floor
      pave(points[i-1], points[i], x >= 4 && x < 30);
    }
  }
  pave([-40,sites[0].y,sites[0].z], paths[0].points[0], false);
  const last = paths.at(-1).points.at(-1);
  pave(last, [57,last[1],last[2]], false);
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
  for (let j=0; j<37; j++) {
    const rear = j>=16 && j<26;
    const x = rear ? (j<21 ? -33 : 33) + (j-16)%5*3.6 : -42+j*2.83;
    const z = rear ? -31+.72*Math.cos(j*23) : -24.8-2.7*Math.cos(j*23);
    const h = (rear ? 6.2 : 3.1) + 2.5*Math.sin(j*37)**2;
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
      cylinder(m.clay,[x,y+lift*size,z],h*size,base*size,top*size);
    cylinder(iron,[x,y+size,z],.015,.13*size,.13*size);
  }
  function tree(x,z,h) {
    const y = roadHeight(x);
    cylinder(m.oak,[x,y-.6,z],1.6,.17,.095,undefined,.72,7);
    for (const [f,r,s] of [[0,.055,.103],[.28,.102,.08],[.56,.08,.048],[.83,.049,0]]) {
      cylinder(m.needles,[x+.22*f,y+.5+h*f,z],.29*h,h*r,h*s,undefined,.74+.39*f,8);
    }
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
    for (const s of [-1,1]) {
      const a=x+s*2.94;
      box(gate ? m.masonry : m.lime,[a,y+h/2-.21,z-.95],[2.91,h+.42,1.68],undefined,.94);
      box(m.marble,[a,y+.27,z-.096],[2.95,.62,.36],undefined,.83);
      if (gate) {
        for(let j=-1;j<2;j++) box(m.masonry,[a+j*.97,y+h+.22,z-.94],[.54,.49,1.48]);
        box(m.banner,[a,y+2.31,z],[.78,2.8,.065]);
        box(m.roof,[a,y+1.11,z+.04],[.84,.11,.097]);
      } else {
        for(const dx of [1.83,3.75]) column(x+s*dx,y-.05,z+1,h-.22);
        jar(x+s*2.52,y,z+1.04,1.09);
      }
    }
    door(x,y,z-.2,open);
    box(m.marble,[x,y+3.16,z-.36],[3.64,.55,1.1],undefined,.94);
    box(m.frieze,[x,y+h-.03,z-.37],[9.06,.31,gate?2.32:3.86]);
    box(m.marble,[x,y+h+.15,z-.37],[9.17,.08,gate?2.41:4.01]);
    if (gate) {
      box(m.bronze,[x,y+3.36,z+.2],[3.68,.09,.08],bronzeUV);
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
  box(m.lime,[49,5.33,-19.31],[11.2,6.3,1.72]);
  door(49,3.23,-18.16,false);
  for(const side of [-1,1]) {
    box(m.banner,[49+side*3.12,5.09,-18.33],[1.09,3.73,.16]);
    box(m.masonry,[49+side*4.75,3.21,-17.91],[1.81,.86,1.32]);
  }
  for(const dx of [-3.7,-2.41,2.41,3.7]) column(49+dx,2.55,-17.5,4.36);
  box(m.frieze,[49,6.77,-17.5],[8.76,.49,1.03]);
  for(let i=0;i<3;i++)
    box(m.marble,[49,2.87+i*.158,-17.56],[4.3-i*.3,.228,1.92-i*.38]);
  jar(52,2.85,-16.71,1.16);
  jar(51.4,2.85,-16.59,.79);
  for(const i of [0,6,7]) {
    const {x,y,z}=sites[i];
    if(i!==6) {
      const p=x+1.1;
      for (const s of [-1,1]) column(p+s*2.18,y-.1,z-3.25,3.32);
      box(m.frieze,[p,y+3.24,z-3.2],[5.28,.38,1.2]);
      for(let j=0;j<3;j++)box(m.marble,[p,y+.118+j*.237,z-3.21],[2.43-j*.31,.24,1.44-j*.19],undefined,.88);
      jar(p,y+.711,z-3.12,.85);
    }
    for(let j=0;j<16;j++) {
      const a = x-4+j*.6+.35*Math.sin(j*13);
      if(i!==6 && Math.abs(a-x-1)<1.83)continue;
      const b=z-2.65-Math.sin(j)**2*1.4;
      rock(m.crag,[a,roadHeight(a),b],
        [.3+.74*Math.sin(j)**2,.19+Math.cos(j)**2*.55,.7],undefined,.8,j);
      if(i!==6)rock(m.needles,[a,roadHeight(a)+.17,b-.54],
        [1.34,.49+.59*Math.cos(j*.82)**2,1.19],undefined,1,j);
    }
  }
  grid(m.meadow, 64, 14, (u,v) => {
    const x = 1 + 32*u, z = -32+13*v;
    const ridge = 1.4+.44*Math.cos(x*.52)+.29*Math.sin(x*1.65+z*.68);
    return [x, roadHeight(x)-.42+ridge*Math.sin(Math.PI*v), z];
  });
  for(let j=0; j<19; j++) {
    const x=2+j*1.5;
    tree(x,-24.6+1.6*Math.cos(j*.27),1.86+.54*Math.sin(j));
  }
  for (const x of [6.1,7.4,10.8,11.4]) {
    const y=roadHeight(x), z=-16+Math.cos(x*4);
    box(m.masonry,[x,y+.1,z],[.91,.42,.89],undefined,.92,x);
    cylinder(m.pillar,[x,y+.28,z],.51+1.17*Math.cos(x)**2,.32,.29);
  }
  for (const n of [-36,-35,-34,-30,-28,-27,-21,-20,-19,-12,-4,4,13,14,18,19,21,23,26,27,36,42,44,52,54]) {
    tree(n, n===42 ? -21.6 : -18.9 - Math.cos(n)*.8, 3.2+2.4*Math.sin(n)**2);
  }
  const well=sites[2], p=well.x+.94, z=well.z-3.5;
  for (const [d,h,r] of [[0,.23,1.38],[.23,.81,.97],[1.04,.15,1.12]])
    cylinder(m.marble,[p,well.y+d,z],h,r,r,undefined,1,14);
  cylinder("#23607a",[p,well.y+1.19,z],.01,.88,.88);
  for (const s of [-1,1]) {
    column(p+s*1.04,well.y,z,2.65);
    jar(p+s*1.67,well.y,z+.27,.85);
  }
  box(m.roof,[p,well.y+2.72,z],[3.14,.22,1.32]);
  beam(iron,[p,well.y+2.64,z],[p,well.y+1.21,z],.037);
  const street=sites[9];
  box(m.lime,[41,4.82,-19.3],[9.5,5.56,1.6]);
  for (let i=0;i<4;i++) {
    const x=38.43+1.76*i;
    box(m.oak,[x,3.68,-18.47],[1.17,2.63,.14],undefined,.64);
    box(m.banner,[x,5.08,-18.36],[1.25,.39,.11]);
  }
  for(let i=0;i<5;i++) {
    const x=37.55+1.76*i;
    column(x,street.y-.28,-16.86,3.47);
    if(i%2) jar(x+.44,roadHeight(x),-16.12,.83);
  }
  const eave=street.y+3.31;
  pitched(41,eave,-17.54,4.29,1.11,.64);
  box(m.oak,[41,eave-.04,-16.86],[8.62,.36,.3]);
  if (night) for (let i=0;i<4;i++) {
    const x=38.43+1.76*i;
    beam(iron,[x,eave-.19,-16.86],[x,eave-.62,-16.86],.035);
    cylinder(m.bronze,[x,eave-.69,-16.86],.12,.17,.042,bronzeUV,1,6);
    cylinder("#ffc563",[x,eave-.96,-16.86],.28,.105,.14,undefined,2.6,6);
    cylinder(m.bronze,[x,eave-1,-16.86],.06,.13,.13,bronzeUV,1,6);
  }
}
