import { buildTerrain } from "./shore-terrain.mjs";
import { geometry, objectModel } from "./black-pond/ink/pond-world.mjs";
import { sceneBuilder, skyFor } from "./black-pond/ink/pond-stage.mjs";
import { floorMarks, floorMesh, floorSupport } from "./black-pond/ink/stage-floor.mjs";
import { painter } from "./black-pond/ink/pond-paint.mjs";
import { stagePalette } from "./stage-light-view.mjs";
import { placement } from "./shore-route.mjs";

const origin = [0, 0, 0];
const location = site => site.region.mark("vale", site.leg, site.u);
const centered = site => location(site).x + (site.region.streamed ? .9 : 0);
function ends(site, style, walk) {
  const r = walk?.route;
  if (!r) {
    const cells = [{site, style, offset:origin}];
    if (site.id === "behind-station") {
      const both = style.doors.parlour && style.doors.kitchen;
      for (const [name,id,x,side] of [["parlour","boardyai-parlour",-10.94,1],
        ["kitchen","ratiradio-staff-kitchen",-9.35,-1]]) {
        if (!style.doors[name]) continue;
        cells.push({
          site:{id, region:{streamed:true}}, offset:[x+.9,-.198,-12.4],
          style:{id,seed:style.seed,night:style.night},
          preview:true, side:both ? side : 0, edge:-10.145,
        });
      }
    }
    return cells;
  }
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

function translate(data, stride, cell) {
  const { offset, side, edge } = cell;
  const p = cell.preview ? null : location(cell.site);
  const step = stride === 11 ? 3 : stride;
  const size = stride === 11 || stride === 4 ? stride : stride * 3;
  const points = stride === 11 ? 2 : size / step;
  let end = 0;
  for (let i = 0; i < data.length; i += size) {
    let outside = !!side, front = !!side && !!p, high = false;
    for (let k = 0; k < points; k++) {
      const j = i + k * step;
      front &&= (data[j]-p.x)*side > 3.35 && data[j+2] > p.z-1.02;
      high ||= front && data[j+1] > p.y+.12;
      data[j] += offset[0];
      data[j+1] += offset[1];
      data[j+2] += offset[2];
      if (side && (data[j]-edge)*side > 0) data[j] = edge;
      else outside = false;
    }
    if (outside || (front && high)) continue;
    if (i !== end) data.copyWithin(end, i, i+size);
    end += size;
  }
  return data.subarray(0, end);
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
  box(base,[x,y-.15,z],[5.25,.26,7.8]);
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
    box("#854740",[x,y+1.7,z-2.42],[2.32,3.42,.12]);
    box("#463244",[x,y+1.87,z-2.34],[2.16,2.53,.07]);
    for (const d of [-1,1]) {
      box("#618191",[x+d*.48,y+1.97,z-2.28],[.87,2.07,.08]);
      box("#e4ae65",[x+d*.48,y+2.33,z-2.22],[.88,.045,.07]);
    }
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
      part.vertices = translate(part.vertices,7,cell);
      part.strokes = translate(part.strokes,11,cell);
      part.lights = translate(part.lights,4,cell);
      for(let i=0;i<part.lights.length;i+=4) lamps.push(Array.from(part.lights.slice(i,i+4)));
      rooms.push({part,realm:skyFor(build,set.night || (set.id==="attic" && !set.lit))});
    } else {
      const door = walk?.route?.kind === "door";
      const through = cells.some(c=>c.site.id === "boardyai-parlour") ? "parlour" : "kitchen";
      const preview = cells.some(c=>c.preview);
      const terrain = door || preview ? {...set, doors:{...set.doors, through:preview ? "both" : through}} : set;
      for(const batch of buildTerrain(await region.load(),terrain)) {
        batch.vertices = translate(batch.vertices,9,cell);
        if (!batch.vertices.length) continue;
        batch.source=set.materials[batch.material];
        batches.push(batch);
      }
      for(const [x,y,z,p] of set.lights) lamps.push([x+cell.offset[0],y+cell.offset[1],z+cell.offset[2],p]);
    }
  }
  if (walk?.route) batches.push(...buildTerrain(kit=>bridge(kit,cells,walk.route.kind)));
  if (!batches.length) batches.push(...buildTerrain(({box})=>box("#292439",[0,.25,0],[6.6,.48,3.8])));
  return {batches,rooms,lights:lamps.slice(0,8)};
}

export function sharedRooms(gl) {
  const paint=painter(gl,true);
  let parts=[], realm, floor, room, support, vertices, lastState, size;
  let elements = [];
  function clearFloor() {
    for (const el of elements) delete el.dataset.realmFloor;
    elements = [];
    floor?.dispose();
    floor = null;
    delete gl.canvas.dataset.floorModels;
  }
  function clear() {
    clearFloor();
    for (const part of parts) part.dispose();
    parts = [];
    lastState = support = vertices = null;
  }
  function placeItems(stage, state, camera, aspect) {
    clearFloor();
    lastState = state;
    size = aspect;
    const items = [...stage.querySelectorAll('#floor-items .floor-item[data-covered="false"]')]
      .filter(el => !el.querySelector("img")?.src.includes("/card-game/art/") &&
        objectModel(el.dataset.item,el.dataset.variant));
    if (!items.length) return;
    const marks = floorMarks(stage, items);
    if (!marks.length) return;
    support ??= floorSupport(vertices,room);
    const mesh = floorMesh(marks,camera,aspect,room,support);
    if (!mesh.centers.length) return;
    floor = {...paint.mount(mesh),contacts:mesh.contacts,wick:mesh.wick};
    elements = items.filter(el => mesh.centers.some(([id])=>id===el.dataset.item));
    for (const el of elements) el.dataset.realmFloor = "";
    gl.canvas.dataset.floorModels = JSON.stringify(mesh.centers);
  }
  const contacts=new Float32Array(24);
  return {
    mount(rooms, id) {
      clear();
      room=id;
      vertices=room && rooms[0]?.part.vertices;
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
      if (room && (lastState !== state || size !== w/h) && !state.movingLens &&
          !stage.matches("[data-shore-shot], [data-combat], [data-shore-walking]")) {
        placeItems(stage,state,camera,w/h);
      }
      const visible = floor && !stage.matches("[data-shore-shot], [data-combat], [data-shore-walking]");
      if (visible) {
        const slots = Math.min(floor.contacts.length,24);
        contacts.set(floor.contacts.subarray(0,slots),24-slots);
      }
      paint.render(visible ? [...parts,floor] : parts,camera,w,h,{
        palette:stagePalette(stage), realm, scenery:true, contacts,
        time, wick:data[31]?data.subarray(28,31):visible ? floor.wick : null,
      });
    },
    dispose(){clear();paint.dispose();},
  };
}
