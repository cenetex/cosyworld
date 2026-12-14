import { buildTerrain } from "./shore-terrain.mjs";
import { geometry } from "./black-pond/ink/pond-world.mjs";
import { sceneBuilder, skyFor } from "./black-pond/ink/pond-stage.mjs";
import { painter } from "./black-pond/ink/pond-paint.mjs";
import { stagePalette } from "./stage-light-view.mjs";
import { placement } from "./shore-route.mjs";

const origin = [0, 0, 0];
const location = site => site.region.mark("vale", site.leg, site.u);
const centered = site => location(site).x + (site.region.streamed ? .9 : 0);
function ends(site, style, walk) {
  const r = walk?.route;
  if (!r) return [{ site, style, offset: origin }];
  const from = {site:r.a, style:walk.source, offset:r.shift};
  const to = {site:r.b, style, offset:origin};
  if (r.kind !== "door") {
    const mid = (centered(r.a)+r.shift[0]+centered(r.b))/2;
    from.edge = mid - r.sign*1.14;
    to.edge = mid + r.sign*1.14;
    from.side = r.sign;
    to.side = -r.sign;
  }
  return [from,to];
}

// A cell can have distant scenery extending well past its footprint. Trim
// that side only while two sets are sharing the stage.
function translate(data, stride, {offset,side,edge}, strokes = false) {
  for (let i = 0; i < data.length; i += stride) {
    for (let j = i; j <= i+(strokes?3:0); j+=3) {
      data[j] += offset[0];
      data[j+1] += offset[1];
      data[j+2] += offset[2];
      if (side && (data[j]-edge)*side > 0) data[j] = edge;
    }
  }
  return data;
}
function bridge({box,beam,cylinder}, [a,b], kind) {
  if (kind === "door") {
    const yard = a.site.id === "behind-station" ? a : b;
    const [dx,dy,dz] = yard.offset;
    const x = dx + ([a,b].some(s=>s.site.id==="boardyai-parlour")?-10.94:-9.35);
    box("#704335",[x,dy+.4,dz-9.5],[2.4,.10,3.86]);
    return;
  }
  const x=(a.edge+b.edge)/2, z=location(b.site).z, y=location(b.site).y;
  const cosmic = kind==="stars", campus = kind==="campus";
  const board = kind==="gangway" || campus;
  const base = cosmic ? "#363458" : board ? "#704238" : "#ac836b";
  const metal = cosmic ? "#b096fc" : "#d4a75b";
  const trim = cosmic ? "#484574" : campus ? "#7d263e" : "#4a3535";
  box(base,[x,y-.13,z],[4.9,.24,4.4]);
  for(let n=-9;n<=9;n++){
    box(n%2?base:board?"#935942":cosmic?"#51476d":"#bc9379",
      [x+n*.245,y-.019,z],[.237,.04,4.38]);
  }
  for(const side of [-1,1]){
    const col=x+side*.98;
    for(const depth of [-1.94,1.94]){
      const post=depth>0?.56:campus?3.21:1.17;
      cylinder(trim,[col,y,z+depth],post,.088,.079);
      cylinder(metal,[col,y+post,z+depth],.065,.11,.088);
    }
  }
  for (const depth of [-1.94,1.94])
    beam(trim,[x-1.1,y+.48,z+depth],[x+1.1,y+.48,z+depth],.082);
  if(campus){
    box(trim,[x,y+3.24,z-1.94],[2.44,.16,.31]);
    for(let j=-2;j<=2;j++) box("#d19450",[x+j*.42,y+3.12,z-1.94],[.08,.12,.26]);
  }
}
export async function prepareRealm(site, style, walk) {
  const cells=ends(site, style, walk);
  const batches=[], rooms=[], lamps=[];
  for (const cell of cells) {
    const {region}=cell.site, set=cell.style;
    if (region.streamed) {
      const build=sceneBuilder(set.id), mesh=geometry();
      build(mesh, set);
      const part=mesh.pack();
      translate(part.vertices,7,cell);
      translate(part.strokes,11,cell,true);
      translate(part.lights,4,cell);
      for(let i=0;i<part.lights.length;i+=4) lamps.push(Array.from(part.lights.slice(i,i+4)));
      rooms.push({part,realm:skyFor(build,set.night || (set.id==="attic" && !set.lit))});
    } else {
      for(const batch of buildTerrain(await region.load(),set)) {
        translate(batch.vertices,9,cell);
        batch.source=set.materials[batch.material];
        batches.push(batch);
      }
      for(const [x,y,z,p] of set.lights) lamps.push([x+cell.offset[0],y+cell.offset[1],z+cell.offset[2],p]);
    }
  }
  if (walk?.route) batches.push(...buildTerrain(kit=>bridge(kit,cells,walk.route.kind)));
  // The stone base closes the underside of a freestanding set.
  if (!batches.length) batches.push(...buildTerrain(({box})=>box("#292439",[0,.25,0],[6.6,.48,3.8])));
  return {batches,rooms,lights:lamps.slice(0,8)};
}

export function sharedRooms(gl) {
  const paint=painter(gl,true);
  let parts=[], realm;
  const clear=()=>{for(const part of parts)part.dispose();parts=[];};
  const contacts=new Float32Array(24);
  return {
    mount(rooms) {
      clear();
      realm=rooms.at(-1)?.realm;
      parts=rooms.map(r=>paint.mount(r.part));
    },
    draw(state, stage, data, w, h, time) {
      if(!parts.length)return;
      contacts.fill(0);
      for(const [i,{figure}] of state.actors.slice(0,6).entries()) {
        const p=placement.get(figure);
        if(p?.point && p.presence>.2)contacts.set([p.point.x,p.point.y,p.point.z,.72],4*i);
      }
      const camera=[...data.subarray(4,8),data[9],1-data[10],.5];
      paint.render(parts,camera,w,h,{
        palette:stagePalette(stage), realm, scenery:true, contacts,
        time, wick:data[31]?data.subarray(28,31):null,
      });
    },
    dispose(){clear();paint.dispose();},
  };
}
