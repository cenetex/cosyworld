import { mapOrigin as worldOrigin } from "../realm-routes.mjs";

const sites = {
  acropolis: "temple", delphi: "terrace", "ion-court": "terrace",
  eleusis: "gate", "mycenae-palace": "gate", "argos-sanctuary": "temple",
  "argos-palace": "court", "argive-jury": "court", "argive-farm": "farm",
  piraeus: "port", pagasae: "port", aulis: "port", trachis: "farm",
  athens: "court", "civic-avenue": "court", "north-gate": "gate",
  "wine-press": "farm", "olive-press": "farm", "attic-farm": "farm",
  marathon: "farm", colonus: "farm", acharnae: "farm", pherae: "court",
  troy: "gate", susa: "palace", tauris: "temple", corinth: "columns",
  troezen: "port", academy: "court", "seven-gates": "gate",
};
const grown = 1.8;
const surface = id => id.startsWith("greek-") && !/^greek-(underworld|aether|eleusis-lower|jocasta)/.test(id);

export function outlook(site, visited, covered, closed, locate) {
  if (!surface(site.id)) return [];
  const [u,v,w] = worldOrigin(site);
  const result = [];
  for (const [name, form] of Object.entries(sites)) {
    const id = "greek-" + name;
    if (site.id === id) continue;
    const anchor = locate(id);
    const [x,y,z] = worldOrigin(anchor);
    const depth = w - z;
    if (depth < 1 || depth > 55 || Math.abs(y-v) > 9 || Math.abs(x-u) > 11 + depth*.9) continue;
    if (closed(id) || covered(id)) continue;
    result.push({ id, form, x, y, z, familiar: !!visited?.includes(id) });
  }
  return result;
}

function village({ box, quad, cylinder }, { form, familiar }, x, y, z, night, far) {
  const cliff = far ? "#707797" : "#766979";
  const lime = far ? "#cbc5bc" : "#edce9e";
  const clay = form === "palace" ? "#438995" : far ? "#926a70" : "#ad5b42";
  const base = form === "terrace" ? 5.2 : form === "temple" ? 4.4 : form === "farm" ? 1.05 : 2.15;
  const wall = (tone, a, b, c, width, h, d) => box(tone,[x+a*grown,y+base+(b+h/2)*grown,z+c*grown],[width*grown,h*grown,d*grown]);
  const point = (a,b,c) => [x+a*grown,y+base+b*grown,z+c*grown];
  for (let i=-4; i<=4; i++) {
    const h = -.052*i*i*(1+base*.39);
    const k = i*1.53;
    const top = point(k,h,1.76);
    const next = point(k+1.53,h-.052*(2*i+1)*(1+base*.39),1.76);
    const foot = point(k*1.62,-base-7,3.1);
    quad(cliff,[top,next,point((k+1.53)*1.62,-base-7,3.1),foot],undefined,[.91+.11*(i%2),1,.67,.59]);
    if (Math.abs(i)<3 || far) continue;
    wall(lime,k,h,0,1.58,1.53,.98);
    wall(clay,k,h+1.48,0,1.74,.23,1.16);
    wall(familiar && night ? "#ffc869" : "#525069",k,h+.46,.52,.36,.63,.06);
  }
  wall(cliff,0,-.74,0,8,.86,3);
  if (form === "columns") {
    for (const [i, [a, h, r]] of [[-3, 2.6, .5], [-.7, 5, .85], [1.7, 1.9, .5], [3.6, 3.3, .55]].entries()) {
      cylinder(far ? "#a58a92" : "#d3836f", point(a, 0, 0), h * grown, r * grown, r * .92 * grown, undefined, 1, 9);
      wall(lime, a, h, 0, r * 3.2, .3, r * 3);
      wall(i === 1 ? "#763d60" : lime, a, h + .3, 0, r * 2, r * 1.7, r * 2);
      wall(clay, a, h + .3 + r * 1.7, 0, r * 2.4, .16, r * 2.4);
      wall(familiar && night ? "#ffc869" : "#525069", a, h + .5, r, .3, .5, .06);
    }
    return;
  }
  if (form==="port") {
    for (const a of [-2.4,-.9,.43,2.23]) {
      const h=4.1+Math.sin(a*3);
      wall("#665968",a,0,0,.116,h,.15);
      quad(lime,[point(a,h-.26,.12),point(a+1.24,1.57,.12),point(a+1.28,1.39,.12),point(a,1.39,.12)]);
    }
  } else if (form==="gate") {
    for(const s of [-1,1]) {
      wall(clay,s*2,.07,0,2.28,3.12,2);
      wall(cliff,s*2,3.18,0,2.5,.24,2.2);
    }
    wall(lime,0,2.01,0,2.36,.56,1.91);
    for(const s of [-1,1])quad(clay,[point(0,3.94,.9),point(1.08*s,2.52,.9),point(.74*s,2.52,.9),point(0,3.47,.9)]);
  } else {
    const farm=form==="farm", width=farm ? 1.93 : 3.33;
    const h=farm ? 1.33 : form==="palace" ? 4.35 : 2.36;
    if (farm || far) wall(lime,0,0,0,width*1.79,h,1.87);
    else for(let i=-3;i<=3;i++)wall(lime,i*.94,0,0,.39,h,1.71);
    wall(clay,0,h,0,width*2,.24,2.21);
    quad(lime,[point(-width,h+.24,1),point(0,h+1.19,1),point(.09,h+1.19,1),point(width,h+.24,1)]);
    for (const s of [-1,1])
      quad(clay,[point(s*width,h+.24,1.14),point(0,h+1.23,1.14),point(0,h+1.23,-1),point(s*width,h+.24,-1)]);
    if(!far) for(const a of [-4.24,4.66,5.23])
      cylinder("#365e61",point(a,-.75,.86),(3.6+Math.sin(a*3))*grown,.47*grown,.027,undefined,1,5);
  }
}

export function hillTowns(kit, views, fixed, walk, night) {
  const [u,v,w] = fixed;
  let rear = 0;
  if (walk?.route && !walk.route.link?.cut) for(let i=0;i<=32;i++)
    rear = Math.min(rear, walk.route.mark("vale",0,i/32).z);
  for (const view of views) {
    const back = view.back ?? 0;
    const x = view.x-u, y = view.y-v, z = view.z-w-11;
    if (z - back > rear-8) continue;
    village(kit,view,x,y,z,night,z - back < -32);
  }
}
