const tau = 2 * Math.PI;
const { sin, cos, max, min, abs } = Math;
const clamp = x => min(1, max(0, x));
const polar = (a, r, y) => [sin(a)*r, y, -cos(a)*r];
const tone = (hex, gain) => [16, 8, 0].map(k => (hex >> k & 255) * gain / 255);

// Keep the valley open to the setting sun. Further ridges are pushed into violet.
function valley(mesh, rand) {
  for (const [radius, ink, shift] of [[43,0x847992,.32],[26,0x57516c,-.6],[15,0x574851,1.2]]) {
    let first, previous;
    for (let i = 0; i <= 112; i++) {
      const a = i*tau/112;
      const valley = clamp((1-cos(a-.38))*3.5);
      const ridge = .16 + .05*sin(7*a+shift*6) + .04*sin(12*a+shift) + .07*rand();
      const h = radius*(valley*ridge + .025 + .04*rand()) - .55;
      const row = i===112 ? first : [
        polar(a, radius*(1+.08*rand()), h),
        polar(a, radius*(.81+.16*rand()), h*.56-.43),
        polar(a, radius*(.65+.18*rand()), h*.22-1),
        polar(a, radius*.62,-6),
      ];
      if (!i) first = row;
      if (previous) for (let j=0; j<3; j++) {
        const light = 1 - .115*j + .11*cos(4*a+shift);
        mesh.tri(previous[j], row[j], row[j+1], tone(ink,light+.21*rand()));
        mesh.tri(previous[j], previous[j+1], row[j+1], tone(ink,light-.18*rand()));
      }
      previous = row;
    }
  }
}

function path(x, z) {
  return clamp(1.3 - abs(x - 1.72 + z*.23 + .49*sin(z*.92)) * 1.44);
}

function height(x,z) {
  const r = Math.hypot(x,z);
  const bank = clamp((r-2.75)*.54) * (1-path(x,z));
  return bank*(.33 + .21*sin(x*1.11+z) + .19*cos(z*1.32-x*.56) + .12*sin(4*x+3*z))
    - max(0,r-5)*.23;
}

function clearing(mesh, rand) {
  let previous;
  const count = 80;
  for (let ring=0; ring<=36; ring++) {
    const row = [];
    const radius = ring*.175 + max(0,ring-26)*.85;
    for (let i=0; i<count; i++) {
      const a = tau*(i+rand()*.6)/count;
      const [x,,z] = polar(a, ring ? radius + rand()*.12 : 0, 0);
      row.push([x,height(x,z),z]);
    }
    if (previous) row.forEach((p,i) => {
      const [x,y,z] = p, j = (i+1)%count;
      const sand = path(x,z);
      const base = radius<2.75 || sand>.48 ? 0x99633f : 0x705035;
      const rough = .01+.13*clamp(radius*.46);
      const light = .91 + .06*sin(x*3+z*4) + .09*cos(z*1.7+x) + .13*y + .085*sand;
      mesh.tri(previous[i],p,row[j],tone(base,light+rand()*rough));
      if (ring>1) mesh.tri(previous[i],previous[j],row[j],tone(base,light+rand()*rough));
    });
    previous = row;
  }
}

function marble(mesh, rand) {
  for (let j=-9; j<9; j++) for (let i=-9; i<9; i++) {
    const x = i + (j%2 ? .5 : 0), z = j*.76;
    const near = Math.hypot(x,z)<4.5;
    mesh.box([x,-.04,z],[.993,.08,.753],tone(near ? 0x736785 : 0x4a4a67,.91+rand()*.14));
  }
  mesh.box([0,-.12,0],[18,.21,14],0x241d37);
}

function cypress(mesh, x, y, z, h) {
  const p = f => [x+.034*f*h,y+h*f,z];
  mesh.rod(p(0),p(.32),.045*h,.023*h,0x442c32,6);
  for (const [a,b,r,s,color] of [[.17,.4,.036,.102,0x212a32],[.4,.68,.102,.067,0x253731],[.68,1,.067,.002,0x445039]])
    mesh.rod(p(a),p(b),h*r,h*s,color,7);
}

function olive(mesh, rand) {
  function spray([x,y,z],k) {
    for (let i=0; i<13; i++) {
      const a = i*2.4, r = k*(.107+.13*rand());
      const tip = [x+r*cos(a),y+r*(1.52*rand()-.89),z+r*sin(a)];
      const base = [x,y,z];
      const left = s => [x+r*(.44*cos(a)+s*.11*sin(a)),y+.44*(tip[1]-y)+s*r*.141,z+.39*r*sin(a)-s*.09*r*cos(a)];
      mesh.quad(base,left(1),tip,left(-1),tone(i%3 ? 0xca7323 : 0xf8bb43,.78+.26*rand()));
    }
  }
  const trunk = [-2.48,height(-2.48,-1.8)-.17,-1.8];
  function branch(a,b,r,s,depth) {
    mesh.rod(a,b,r,s,tone(0x573526,.8+.31*rand()),r>.1 ? 8 : 4);
    if (r>.066) {
      mesh.ball(b,[s*1.04,s*1.09,s],0x533325,7,4);
      for(let i=0; i<7; i++) {
        const d = tau*i/7;
        const bark = (p,w,t) => [p[0]+w*cos(d+t),p[1]+.21*w*sin(2*d),p[2]+w*sin(d+t)];
        mesh.tri(bark(a,r,.11),bark(a,r,-.11),bark(b,s,.25),i%3 ? 0x402529 : 0x80543a);
      }
    }
    if (!depth) return;
    const [u,v,w] = b.map((x,i)=>x-a[i]);
    for (const side of [-1,1]) {
      const k = .51 + .39*rand(), bend = side*(.48+.36*rand());
      const len = .16*depth;
      const next = [b[0]+k*(u*cos(bend)-v*sin(bend)),b[1]+k*(u*sin(bend)+v*cos(bend)),
        b[2]+w*.47+len*(rand()-.5)];
      branch(b,next,s,.52*s,depth-1);
      if (depth===1 && rand()<.62) spray(next,.61+rand()*.62);
      if (depth===2) {
        const tip = [b[0]+.28*rand()-.14,b[1]+.31*(rand()-.39),b[2]-.21];
        mesh.rod(b,tip,s*.42,0,0x5a3524,4);
        spray(tip,.82);
      }
    }
  }
  for (let i=0; i<9; i++) {
    const a = tau*i/9, x=trunk[0]+.91*cos(a), z=trunk[2]+.94*sin(a);
    mesh.rod([trunk[0],trunk[1]+.4,trunk[2]],[x,height(x,z)-.1,z],.25,.054,0x4a2d1e,6);
  }
  const elbow = [-2.86,1.02,-1.72], crown = [-2.21,1.85,-1.78];
  branch(trunk,elbow,.52,.36,0);
  branch(elbow,crown,.365,.29,0);
  branch(elbow,[-3.58,1.67,-2.03],.25,.13,4);
  branch(crown,[-2.56,2.72,-1.58],.2,.11,5);
  const perch = [-1.28,2.08,-2.06];
  branch(crown,perch,.24,.136,0);
  branch(crown,[-1.88,2.34,-2.04],.122,.076,3);
  branch(perch,[-.58,2.57,-2.3],.14,.08,4);
  branch(perch,[-.49,2.18,-2.35],.087,.047,3);
  for (const [x,y,z] of [[-1.34,2.2,-2.03],[-.61,2.62,-2.31]]) {
    mesh.ball([x,y+.091,z],[.12,.094,.076],0x201926,7,4);
    mesh.ball([x+.068,y+.185,z],[.064,.072,.069],0x161624,7,4);
    mesh.rod([x-.026,y+.1,z],[x-.235,y-.01,z],.064,.017,0x171727,5);
    mesh.rod([x+.105,y+.195,z],[x+.216,y+.178,z],.033,.004,0x221b29,5);
    for(const dz of [-.027,.027]) mesh.rod([x,y+.07,z+dz],[x+.023,y-.11,z+dz],.01,.009,0x291f20,4);
  }
}

function wilds(mesh, rand) {
  olive(mesh,rand);
  for (let j=0; j<50; j++) {
    const [x,,z] = polar(j*2.4,6+rand()*5,0);
    if (z<0 && abs(x+z*.32)<5) continue;
    cypress(mesh,x,height(x,z)-.42,z,1.8+2.1*rand());
  }
  for (let i=0; i<11; i++) {
    const x = 3.08+rand()*4.67, z = -7.61-rand()*2.18;
    cypress(mesh,x,height(x,z)-.35,z,1.37+.54*rand());
  }
  for (let i=0; i<228; i++) {
    const a = i*2.4, r = i<155 ? 2.8 + 3.35*rand() : .55+2.21*rand();
    const [x,,z] = polar(a,r,0);
    const k = (.09+rand()**2*.46)*(r<2.8 || path(x,z)>.55 ? .065 : 1);
    const y = height(x,z), h = k*(.27+.43*rand());
    const corner = j => [x+k*cos(a+j*tau/6),y-.16*k,z+.81*k*sin(a+j*tau/6)];
    for (let j=0; j<6; j++)
      mesh.tri(corner(j),corner(j+1),[x+.15*k,y+h,z+.18*k],tone(i%2 ? 0x725446 : 0x644d45,.82+.46*rand()));
  }
  for (let j=0; j<749; j++) {
    const radius = 2.16+rand()*3.9;
    const [x,,z] = polar(j*2.4,radius,0);
    if ((z>1.5 && abs(x)<1.65) || path(x,z)>.54) continue;
    const y = height(x,z)-max(0,radius-2.84)*.027, h = (.16+.37*rand())*clamp(radius-1.91);
    for (let i=0; i<8; i++) {
      const u = cos(i*2.4)*rand(), v = sin(i*2.4)*rand();
      const base = [x+u*.06,y-.24,z+v*.06];
      const mid = [x+u*h*.49,y+h*(.22+.49*rand()),z+v*h*.44];
      const edge = [mid[0]+.033,mid[1],mid[2]+.013];
      mesh.tri(base,mid,edge,tone(j%3 ? 0x635234 : 0x696033,.71+.59*rand()));
      mesh.tri(mid,edge,[x+u*h,y+h*(.57+rand()*.46),z+v*h],tone(j%3 ? 0xde9f46 : 0xaf953c,.69+.48*rand()));
    }
    if ((j%3 && radius>2.94) || h<.107) continue;
    const bloom = [x+.079,y+.065+h*.99,z];
    mesh.quad([x-.015,y-.21,z],bloom,[bloom[0]+.019,bloom[1],z+.011],[x+.015,y-.21,z+.011],0x66592b);
    mesh.tri([x+.045,y+.46*h,z],[x-.036,y+.85*h,z+.061],[x+.068,y+.68*h,z],0x827131);
    for (let i=0; i<5; i++) {
      const a = tau*i/5;
      const petal = dir => [bloom[0]+.068*cos(dir),bloom[1]+.041+cos(dir)*.032,z+.068*sin(dir)];
      mesh.tri(bloom,petal(a-.78),petal(a+.78),j%2 ? 0xea4127 : 0xffedb3);
    }
  }
}

const gold = 0xefbb59, bronze = 0xa76933, lapis = 0x263564, indigo = 0x151937;
const stone = 0xc5bac3, dusk = 0x797695;

// The floor is broken into separate concentric courses of stone tesserae.
function mosaic(mesh, rand) {
  function band(radius, width, ink, count=140) {
    for (let i=0; i<count; i++) {
      const lo = (i+.008)*tau/count, hi = (i+.992)*tau/count;
      const cell = (a,u) => polar(a,radius+u*width,.004);
      mesh.quad(cell(lo,0),cell(hi,0),cell(hi,1),cell(lo,1),tone(ink,.91+.14*rand()));
    }
  }
  for (const row of [[.01,.37,bronze],[.38,.05,gold],[.43,1.21,lapis],[1.64,.044,gold],
    [1.684,.13,0xad6658],[1.814,.055,gold],[1.869,.38,indigo],[2.249,.05,gold],
    [2.299,.16,lapis],[2.459,.052,bronze],[2.511,.071,stone]]) band(...row);
  for (let i=0; i<16; i++) {
    const p = (a,r) => polar((i+a)*tau/16,r,.007);
    const tip = p(0,i%2 ? 1.1 : 1.59);
    mesh.tri(p(0,.418),p(-.42,.84),tip,gold);
    mesh.tri(p(0,.418),p(.42,.84),tip,bronze);
    mesh.quad(p(.5,1.14),p(.66,1.35),p(.5,1.53),p(.34,1.35),0x6ab8b4);
    mesh.tri(p(0,.372),p(.5,.177),[0,.007,0],0xffdb87);
    mesh.tri(p(0,.372),p(-.5,.177),[0,.007,0],0xffe8b6);
  }
  for (let i=0; i<28; i++) {
    const p = (u,v) => polar((i+u)*tau/28,1.888+v*.34,.008);
    for (const [l,t,r,b] of [[0,.85,.85,1],[.85,0,1,1],[.19,0,.85,.15],[.19,.15,.34,.68],[.34,.53,.66,.68],[.51,.31,.66,.53]])
      mesh.quad(p(l,t),p(r,t),p(r,b),p(l,b),gold);
  }
}

function column(mesh,x,y,z,h) {
  const point = dy => [x,y+dy,z];
  mesh.box(point(.085),[.89,.17,.89],dusk);
  mesh.box(point(h-.11),[.91,.22,.91],stone);
  for (const [lift,a,b,r,s,ink] of [[0,.16,.22,.417,.401,bronze],[0,.22,.345,.38,.33,stone],
    [0,.345,.4,.344,.344,gold],[0,.4,.57,.31,.31,lapis],[0,.57,.603,.316,.316,gold],
    [h,-.74,-.69,.268,.268,gold],[h,-.69,-.48,.278,.278,lapis],
    [h,-.48,-.428,.29,.305,gold],[h,-.428,-.22,.3,.426,stone]])
    mesh.rod(point(lift+a),point(lift+b),r,s,ink,16);
  const flute = (a,u) => [x+cos(a)*(.303-.042*u),y+.603+(h-1.343)*u,z+sin(a)*(.303-.042*u)];
  for (let i=0; i<40; i++) {
    const p = (u,v) => flute(tau*(i+u)/40,v);
    mesh.quad(p(0,0),p(1,0),p(1,1),p(0,1),i%2 ? stone : 0xa499a9);
  }
}

function banner(mesh,x,z,ink) {
  const cloth = (u,v) => [x+.682*u,4.27-2.91*v+.39*abs(u)*v,z+.064*cos(10*u)+.045*sin(6*v+u)];
  for(let i=-21;i<21;i++) {
    const edge = abs(i+.5);
    const color = edge>17 && edge<20 ? gold : ink;
    const p = (u,v) => cloth((i+u)/21,v);
    for (const [a,b,c] of [[0,.905,color],[.905,.92,gold],[.92,.966,color],[.966,1,bronze]])
      mesh.quad(p(0,a),p(1,a),p(1,b),p(0,b),c);
  }
  const seal = (i,r) => [x+cos(tau*i/14)*r,2.81+sin(tau*i/14)*r,z+.15];
  for(let i=0;i<14;i++) {
    mesh.tri(seal(i,.24),seal(i+1,.24),seal(i+.5,.47),gold);
    mesh.tri(seal(i,.204),seal(i+1,.204),seal(i,0),0xffdf93);
  }
  mesh.rod([x-.82,4.27,z+.09],[x+.82,4.27,z+.09],.058,.058,gold);
}

function brazier(mesh,x,z) {
  const p = y => [x,y,z];
  mesh.box(p(.081),[.68,.162,.68],dusk);
  for (const [a,b,r,s,c] of [[.15,.24,.32,.24,bronze],[.24,.33,.22,.175,gold],
    [.33,.94,.175,.12,0x422d34],[.94,1.015,.204,.216,gold],[1.015,1.22,.158,.34,bronze],
    [1.22,1.27,.34,.34,gold],[1.27,1.3,.326,.326,indigo],[1.3,1.385,.29,.15,[2.3,.72,.14]]])
    mesh.rod(p(a),p(b),r,s,c,14);
  for (let i=0; i<11; i++) {
    const u = cos(i*2.4)*.146, v = sin(i*2.4)*.146;
    const y = 1.45 + .19*cos(4*i)**2;
    mesh.rod([x+u,1.31,z+v],[x+.066+u*.7,y,z+v*.79],.102,0,[2.45,.85,.19],6);
  }
  mesh.rod(p(1.34),[x+.047,1.86,z],.17,0,[3.2,1.82,.51],8);
}

function palace(mesh, rand) {
  marble(mesh,rand);
  mosaic(mesh,rand);
  for (let i=0;i<4;i++) {
    const y = (i+1)*.162, z = -2.98-.41*i, width=9.12-.26*i;
    mesh.box([0,y*.5,z-.24],[width,y,.48],tone(dusk,.82+rand()*.25));
    mesh.box([0,y-.035,z-.183],[width,.07,.43],stone);
    mesh.box([0,y-.076,z-.036],[width,.021,.112],bronze);
  }
  mesh.box([0,.316,-5.875],[9.46,.664,2.52],dusk);
  mesh.box([0,2.75,-7.54],[20,5.72,.61],0x57485c);
  for (const [y,h,width,color] of [[.47,.37,.64,dusk],[.78,.14,.78,bronze],[1.34,.96,.78,lapis],[1.88,.12,.81,gold],
    [4.89,.26,.93,indigo],[5.08,.1,1.04,gold],[5.27,.28,1.23,stone]]) mesh.box([0,y,-7.4],[20,h,width],color);
  // A deep lintel keeps the carved doors in shade behind the transformation.
  mesh.box([0,2.67,-6.99],[3.58,4.18,.28],indigo);
  mesh.box([0,4.63,-6.76],[3.96,.23,.68],gold);
  mesh.box([0,4.84,-6.8],[4.22,.2,.85],stone);
  for (const side of [-1,1]) {
    const d = side*.758;
    for (let i=0;i<8;i++) mesh.box([side*(.116+.186*i),2.58,-6.784],[.176,3.84,.12],tone(0x613638,.82+.23*rand()));
    for (const y of [.86,2.36,4.26]) {
      mesh.box([d,y,-6.68],[1.44,.15,.12],bronze);
      for (let i=-2;i<=2;i++) mesh.ball([d+.26*i,y,-6.61],[.047,.05,.044],gold,5,3);
    }
    mesh.box([1.686*side,2.575,-6.72],[.36,3.94,.64],stone);
    mesh.rod([d*.59,2.36,-6.61],[d*.59,2.36,-6.52],.209,.162,gold,16);
    banner(mesh,side*3.55,-6.763,0x20356e);
    banner(mesh,side*5.75,-6.763,0x862d46);
    brazier(mesh,2.52*side,-2.55);
    for (const x of [2.13,3.96]) column(mesh,x*side,.648,-5.17,3.9);
    for (let i=-1;i<4;i++) column(mesh,4.94*side,0,-2.92+2.75*i,4.55);
    mesh.box([side*4.94,4.68,.1],[1.22,.29,13.86],lapis);
    mesh.box([side*4.94,4.89,.1],[1.42,.138,14.48],gold);
    mesh.box([side*4.94,5.04,.1],[1.52,.22,14.61],stone);
    mesh.box([side*7.14,.66,.1],[.5,1.36,14.44],dusk);
    mesh.box([side*7.14,1.38,.1],[.62,.13,14.54],stone);
    for (const y of [.52,1.15]) mesh.box([side*7.14,y,.1],[.539,.061,14.48],bronze);
    for (let k=-5; k<=5; k++) {
      mesh.box([side*6.851,.82,k*1.29],[.12,.557,1.22],lapis);
      mesh.rod([side*6.79,.82,k*1.29],[side*6.74,.82,k*1.29],.183,.138,gold,8);
    }
    for (let j=0;j<14;j++) cypress(mesh,side*(8.47+2.5*rand()),0,-7+j+rand(),2.92+3.45*rand());
  }
  mesh.box([0,4.68,-5.17],[9.52,.29,1.14],lapis);
  mesh.box([0,4.89,-5.17],[9.64,.138,1.31],gold);
  mesh.box([0,5.04,-5.17],[9.82,.22,1.51],stone);
  for (let j=-16;j<=16;j++) mesh.box([j*.279,4.68,-4.59],[.123,.128,.063],bronze);
}

// The renderer batches the entire set once, independently of animated props.
export function buildSet(mesh, court) {
  let seed = 7283;
  const rand = () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296);
  valley(mesh,rand);
  if (court) palace(mesh,rand);
  else { clearing(mesh,rand); wilds(mesh,rand); }
}
