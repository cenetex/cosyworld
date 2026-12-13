import { sites, paths, roadHeight } from "./shore-escort.mjs";

// The two ages of Thebes meet on the Cithaeron road. Keep the front of
// the street open for the camera and leave a level apron at every stop.
export function buildCadmea({ quad, box, beam, cylinder, rock }, { cityOpen, seventhOpen, night }) {
  const marble = [0.553, 0.23, 0.575, 0.39], plaster = [0.617, 0.34, 0.73, 0.56];
  const timber = [0.632, 0.205, 0.661, 0.49], clay = [0.04, 0.84, 0.088, 0.9];
  const light = night ? 0.42 : 1, iron = night ? "#271e21" : "#503532";
  const tile = night ? "#6e4033" : "#b95532";
  function wall(mat, x, y, z, w, h, uv, tone = 1) {
    const a = x - w / 2, b = x + w / 2;
    quad(mat, [[a,y+h,z],[b,y+h,z],[b,y,z],[a,y,z]], uv, tone);
  }
  function pave(a, b, rural) {
    const [x,y,z] = a, [X,Y,Z] = b;
    const cross = (near, far, mat, uv, tint) =>
      quad(mat, [[x,y,z+far],[X,Y,Z+far],[X,Y,Z+near],[x,y,z+near]], uv, tint);
    // Cut paving stones from the pale limestone at the foot of the palace.
    const slab = [.19,.78,.66,.95];
    if (rural) cross(2.22,-2.18,"grove",[.05,.742,.76,.891],.92);
    else {
      cross(2.22,-2.18,"manor",slab,.61*light);
      const point = (t,d) => [x+t, y+(Y-y)*t/(X-x)+.006, z+(Z-z)*t/(X-x)+d];
      for (let row=0;row<6;row++) {
        const lo=-2.16+.72*row, hi=lo+.711;
        for (let n=-(row%2)*.5; n<X-x; n++) {
          const l=Math.max(n,0), r=Math.min(n+1,X-x)-.011;
          const tone=1.08+.09*Math.sin((x+n)*71+row*45);
          quad("manor",[point(l,lo),point(r,lo),point(r,hi),point(l,hi)],slab,light*tone);
        }
      }
    }
    for (const [lo, hi] of [[-10,-2.18],[2.22,6.6]])
      cross(hi, lo, rural ? "grove" : "manor", rural ? [.13,.77,.68,.94] : slab, rural ? .77 : .93*light);
    if (!rural) for (const dz of [-2.12,2.18]) {
      beam("stone", [x,y,z+dz], [X,Y,Z+dz], .096, marble, 1.1);
      beam(iron, [x,y,z+dz-.08], [X,Y,Z+dz-.08], .036);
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
  // A continuous mountain skyline beyond the towers. Alternate the crop
  // direction so the ridges meet at the same height.
  for (let i=0; i<4; i++) {
    const [u,v] = i%2 ? [.78,.426] : [.426,.78];
    wall("road",-36+i*30,-.2,-28,30,12,[u,.047,v,.44]);
    wall("road",-36+i*30,11.8,-28,30,31,[u,0,v,.047]);
  }
  function column(x,y,z,h) {
    cylinder("stone",[x,y,z],h,.197,.149,marble,1.03,10);
    for (const d of [.13,h-.115]) {
      box("stone",[x,y+d,z],[.55,.23,.55],marble);
      cylinder("stone",[x,y+d-.16,z],.32,.255,.251,marble,.86,10);
    }
  }
  function jar(x,y,z,size) {
    for (const [lift,h,base,top] of [[0,.52,.14,.3],[.52,.22,.3,.13],[.74,.19,.13,.15],[.93,.07,.18,.18]])
      cylinder("road",[x,y+lift*size,z],h*size,base*size,top*size,clay,1,10);
    cylinder(iron,[x,y+size,z],.015,.13*size,.13*size);
  }
  function tree(x,z,h) {
    const y = roadHeight(x);
    cylinder("stone",[x,y-.6,z],1.6,.17,.095,timber,.72,7);
    for (const [f,r,s] of [[0,.055,.103],[.28,.102,.08],[.56,.08,.048],[.83,.049,0]]) {
      cylinder("grove",[x+.22*f,y+.5+h*f,z],.29*h,h*r,h*s,[.46,.15,.54,.38],.74+.39*f,8);
    }
  }
  function door(x,y,z,open) {
    if (!open) box(iron,[x,y+1.5,z-.18],[3,3,.2]);
    for (const side of [-1,1]) {
      const hinge = x+side*1.44, angle = open ? -side*1.24 : 0;
      for (let i=0; i<6; i++) {
        const d = side*(i+.5)*.24;
        box("stone",[hinge-d*Math.cos(angle),y+1.45,z+d*Math.sin(angle)],
          [.231,2.9,.12],timber,.79+.09*(i%2),angle);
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
      box("manor",[a,y+h/2-.21,z-.95],[2.91,h+.42,1.68],plaster,.94*light);
      box("stone",[a,y+.27,z-.096],[2.95,.62,.36],marble,.83);
      if (gate) {
        for(let j=-1;j<2;j++) box("manor",[a+j*.97,y+h+.22,z-.94],[.54,.49,1.48],plaster,light);
        box("stone",[a,y+2.31,z],[.68,2.8,.065],[.511,.061,.543,.35],1.1);
        box(tile,[a,y+1.11,z+.04],[.84,.11,.097]);
      } else {
        for(const dx of [1.83,3.75]) column(x+s*dx,y-.05,z+1,h-.22);
        jar(x+s*2.52,y,z+1.04,1.09);
      }
    }
    door(x,y,z-.2,open);
    box("stone",[x,y+3.16,z-.36],[3.64,.55,1.1],marble,.94);
    box("stone",[x,y+h-.03,z-.37],[9.06,.23,gate?2.32:3.86],timber,1.29);
    if(!gate) {
      const a = [x-4.62,y+h+.09,z+1.6], b = [x+4.62,y+h+.09,z+1.6], tip = [x,y+h+1.22,z+1.6];
      quad("manor",[tip,tip,b,a],plaster,light);
      for(const end of [a,b]) beam(tile,end,tip,.2);
    }
    if(night) for (const s of [-1,1]) {
      const p=x+1.64*s;
      cylinder(iron,[p,y+1.9,z+.22],.23,.07,.24);
      cylinder("#ffc35d",[p,y+2.13,z+.22],.37,.13,0);
    }
  }
  facade(1,false);
  facade(4,cityOpen);
  facade(8,seventhOpen);
  // At Oedipus's house the tied bundle and linen screen identify the court.
  wall("manor",49,2.17,-18.55,11.2,6.3,[0,0,1,1],light);
  for(const dx of [-3.7,-2.41,2.41,3.7]) column(49+dx,2.55,-17.5,4.36);
  box("stone",[49,6.77,-17.5],[8.76,.49,1.03],marble);
  for(let i=0;i<3;i++)
    box("manor",[49,2.87+i*.158,-17.56],[4.3-i*.3,.228,1.92-i*.38],[.52,.66,.62,.68],light);
  jar(52,2.85,-16.71,1.16);
  jar(51.4,2.85,-16.59,.79);
  for(const i of [0,6,7]) {
    const {x,y,z}=sites[i];
    if(i!==6) {
      const p=x+1.1;
      for (const s of [-1,1]) column(p+s*2.18,y-.1,z-3.25,3.32);
      box("stone",[p,y+3.24,z-3.2],[5.28,.38,1.2],marble);
      for(let j=0;j<3;j++)box("stone",[p,y+.118+j*.237,z-3.21],[2.43-j*.31,.24,1.44-j*.19],marble,.88);
      jar(p,y+.711,z-3.12,.85);
    }
    for(let j=0;j<13;j++) {
      const a = x-4+j*.69;
      rock("grove",[a,roadHeight(a),z-2.7-Math.sin(j)**2*1.4],
        [.72,.39+Math.cos(j)**2*.73,.84],[.12,.58,.21,.71],.8,j);
    }
  }
  // The exposed valley opens up after the first gate.
  wall("field",9,0,-20.6,16,8,[.015,.05,.96,.82]);
  for (const n of [-36,-35,-34,-30,-28,-27,-21,-20,-19,-12,-4,4,13,14,18,19,21,23,26,27,36,42,44,52,54]) {
    tree(n, -18.9 - Math.cos(n)*.8, 3.2+2.4*Math.sin(n)**2);
  }
  const well=sites[2], p=well.x+.94, z=well.z-3.5;
  for (const [d,h,r] of [[0,.23,1.38],[.23,.81,.97],[1.04,.15,1.12]])
    cylinder("stone",[p,well.y+d,z],h,r,r,marble,1,14);
  cylinder("#23607a",[p,well.y+1.19,z],.01,.88,.88);
  for (const s of [-1,1]) {
    column(p+s*1.04,well.y,z,2.65);
    jar(p+s*1.67,well.y,z+.27,.85);
  }
  box(tile,[p,well.y+2.72,z],[3.14,.22,1.32]);
  beam(iron,[p,well.y+2.64,z],[p,well.y+1.21,z],.037);
  // Cadmea Street: a sheltered arcade between the red gate and the palace.
  const street=sites[9];
  wall("street",41,2.04,-18.5,9.5,5.56,[0,0,1,.84],light);
  for(let i=0;i<5;i++) {
    const x=37.55+1.76*i;
    column(x,street.y-.28,-16.86,3.47);
    if(i%2) jar(x+.44,roadHeight(x),-16.12,.83);
  }
  box(tile,[41,street.y+3.21,-17.09],[8.7,.28,2.1]);
}
