import { samples } from "./relief.mjs";

const tau = 2 * Math.PI;

function darkRange(quad, p, roll) {
  for (let layer = 0; layer < 2; layer++) {
    let last;
    for (let i = 0; i <= 68; i++) {
      const x = i * 2.8 - 51 + 4 * layer;
      const z = -198 + 19 * layer + 4 * roll(i,1);
      const ridge = .5 + .5 * Math.cos(.135*x + layer*4);
      const y = 5 + (14 - 6*layer) * (.22 + .78*ridge) * (.52 + .64*roll(i,2+layer));
      const crest = p(x,y,z);
      const facet = p(x-2*roll(i,4),y*.41,z+2);
      const foot = p(x-3,-6,z+4);
      if (last) {
        const [a,b,c] = last;
        quad(layer ? "#282650" : "#545086", [a,crest,facet,b], undefined, [.91,1.2,.77,.63]);
        quad(layer ? "#26234a" : "#494780", [b,facet,foot,c], undefined, [.84,.95,.43,.58]);
        if (ridge > .3 && roll(i,6) < .68) {
          const lip = p(x,y-.09,z+.18);
          quad(layer ? "#74ded6" : "#b895f2", [a,crest,lip,a], undefined, 1.8);
          if (i%4 === 0) quad("#5ac0c9",[crest,lip,facet,facet], undefined, 1.9);
        }
      }
      last = [crest,facet,foot];
    }
  }
  for (let i=0;i<15;i++) {
    const x = 35 + i*.86, y = 9.4 + Math.sin(i*.63), z = -185 + Math.cos(i*1.6);
    const tip = p(x,y,z);
    const high = p(x+.38,y+.33*roll(i,9)+.06,z);
    const low = p(x-.38,y+.17*roll(i,11),z);
    quad("#8acec9", [tip,high,p(x+.28,y+.02,z),tip],undefined,1.9);
    quad("#ad9be5", [tip,low,p(x-.26,y-.04,z),tip],undefined,1.9);
  }
}

function orbit(quad, point, radius, rotation, tilt, color) {
  const rim = (i,r) => {
    const x = r*Math.cos(i*tau/48), y = r*Math.sin(i*tau/48);
    return point(x*Math.cos(rotation)-y*tilt*Math.sin(rotation),
      x*Math.sin(rotation)+y*tilt*Math.cos(rotation), y*Math.sqrt(1-tilt*tilt));
  };
  for (let i=0;i<48;i++) {
    quad(color,[rim(i,radius),rim(i+1,radius),rim(i+1,radius-.19),rim(i,radius-.19)],
      undefined,1.18+.68*Math.sin(i*.13));
    if (i%4 === 0)
      quad("#ffd788",[rim(i,radius-.57),rim(i,radius+.15),rim(i+.18,radius+.15),rim(i+.18,radius-.57)],undefined,2.1);
  }
}

function citadel(quad,p,x,y,z,size,turn) {
  const place = (a,b,c) => p(x+a*size,y+b*size,z+c*size);
  const edge = (i,r,h) => place(Math.sin(tau*i/13)*r,h,Math.cos(tau*i/13)*r);
  for (let i=0;i<13;i++) {
    const low = -3.2 + .9*Math.sin(i*4.1);
    quad("#514475",[edge(i,6,0),edge(i+1,6,0),edge(i+1,2.8,low),edge(i,2.8,low)],undefined,[1,.68,.42,.61]);
    quad("#282441",[edge(i,6,0),edge(i+1,6,0),place(0,-6.2,0),place(0,-6.2,0)]);
    quad("#c89e7d",[edge(i,6,.22),edge(i+1,6,.22),edge(i+1,6,0),edge(i,6,0)],undefined,1.93);
  }
  for (let i=-4;i<=4;i++) {
    const h = .92 + 5.7 * Math.pow(1-Math.abs(i/5),1.5) + 1.19*Math.cos(i*4.1+turn);
    const face = (d,v,f=0) => place(i*1.17+d,v,3.6-.14*i*i+f);
    quad("#23183d",[face(-.53,-.4),face(.54,-.4),face(.45,h),face(-.45,h)]);
    quad("#3c3a68",[face(-.47,h),face(.47,h),face(0,h+1.2),face(0,h+1.2)]);
    quad("#ac8297",[face(-.53,-.4),face(-.34,-.4,.13),face(-.34,h,.13),face(-.45,h)]);
    for(let j=.42;j<h-.24;j+=.92)
      quad("#ffbd61",[face(-.14,j,.09),face(.14,j,.09),face(.11,j+.33,.09),face(-.11,j+.33,.09)],undefined,2.19);
  }
  const dial = (a,b,c) => place(a,7.84+b,c);
  orbit(quad,dial,6.23,turn,.88,"#c4a7fa");
  orbit(quad,dial,8.2,turn+.61,.35,"#f6be81");
}

export function celestialHorizon({ quad }, site, fixed, style) {
  const id = style.id ?? site.id;
  const river = /^greek-(?:aether|underworld)/.test(id);
  if (!river && !id.startsWith("elysium-")) return;
  const p = (x,y,z) => [x-fixed[0],y-fixed[1],z-fixed[2]];
  const roll = samples(style.seed, "firmament")("skyline");
  if (river) {
    darkRange(quad,p,roll);
    return;
  }
  for (const [x,y,z,s,t] of [[-39,8,11,.75,-.65],[38,10,5,1.16,-.42],
    [117,11,32,.82,.45],[184,14,17,1.26,-.66],[68,19,94,.74,.12],[212,20,102,.72,-.34]]) {
    citadel(quad,p,x,y,z,s,t);
    for (let i=0;i<5;i++) {
      const u = x + (i%2 ? 1 : -1) * (10 + i*3.8), v = y + roll(i,x)*7 - 1, d=z-8*roll(i,y);
      const r = .69 + roll(i,z)*1.48;
      const foot = p(u+.19*r,v-1.42*r,d+.35);
      const ledge = p(u-.34*r,v-.83*r,d+.41);
      quad("#33234b",[p(u-r,v,d),p(u+r,v,d),foot,ledge],undefined,[.45,.85,.29,.51]);
      quad("#413564",[p(u-r,v,d),p(u,v,d+.28),foot,ledge]);
      quad("#b2aeed",[p(u-r,v,d),p(u+r,v,d),p(u+.58*r,v+.23,d-.52),p(u-.58*r,v+.23,d-.52)]);
      if (i%3) for(let j=-1;j<=1;j++) {
        const a = u+j*.37*r, b = v+r*(j ? .69+.22*j : 1.27);
        quad("#281f40",[p(a-r*.17,v,d),p(a+r*.17,v,d),p(a+.06,b,d),p(a+.08,b,d)]);
      }
    }
  }
}
