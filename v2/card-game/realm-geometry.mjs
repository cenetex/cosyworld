import { buildAttica } from "./landscape/attica.mjs";
import { homeWorld } from "./black-pond/ink/home-world.mjs";
import { roomsWorld } from "./black-pond/ink/rooms-world.mjs";
import { atticWater } from "./landscape/looking-glass.mjs";
import { stairway } from "./landscape/stairway.mjs";
import { buildTerrain } from "./shore-terrain.mjs";
import { geometry, objectModel } from "./black-pond/ink/pond-world.mjs";
import { distanceHaze, sceneBuilder, skyFor } from "./black-pond/ink/pond-stage.mjs";
import { theban } from "./shore-materials.mjs";
import { floorMarks, floorMesh, floorSupport } from "./black-pond/ink/stage-floor.mjs";
import { project, unprojectFloor } from "./black-pond/ink/pond-camera.mjs";
import { painter } from "./black-pond/ink/pond-paint.mjs";
import { stagePalette } from "./stage-light-view.mjs";
import { placement } from "./shore-route.mjs";

const origin = [0, 0, 0];
const location = (site) => site.region.mark("vale", site.leg, site.u);
const centered = (site) => site.region.streamed ? 0 : location(site).x;
function ends(site, style, walk) {
  const r = walk?.route;
  if (!r) {
    const cells = [{ site, style, offset: origin }];
    if (site.id === "behind-station") {
      const both = style.doors.parlour && style.doors.kitchen;
      for (const [name, id, x, side] of [
        ["parlour", "boardyai-parlour", -10.94, 1],
        ["kitchen", "ratiradio-staff-kitchen", -9.35, -1],
      ]) {
        if (!style.doors[name]) continue;
        cells.push({
          site: { id, region: { streamed: true } },
          offset: [x + 0.9, -0.198, -12.4],
          style: { id, seed: style.seed, night: style.night },
          preview: true,
          side: both ? side : 0,
          edge: -10.145,
        });
      }
    }
    return cells;
  }
  const from = { site: r.a, style: walk.source, offset: r.shift };
  const to = { site: r.b, style, offset: origin };
  if (r.kind === "door") {
    const yard = r.a.id === "behind-station" ? from : to;
    yard.back = -8.5 + yard.offset[2];
  } else {
    const mid = r.link?.center ?? (centered(r.a) + r.shift[0] + centered(r.b)) / 2;
    const reach = r.link?.halfSpan ?? 1.14;
    from.edge = mid - r.sign * reach;
    to.edge = mid + r.sign * reach;
    if (r.link && r.kind !== "path") from.passage = to.passage = true;
    if (r.kind === "path") from.approach = to.approach = true;
    from.side = r.sign;
    to.side = -r.sign;
  }
  if (r.link?.wing) {
    from.side = to.side = r.link.wing;
    from.edge = to.edge = r.link.ends[0][0];
  }
  if (r.link?.form === "mirror") (r.a.id === "pond" ? from : to).side = 0;
  const cells = [from, to];
  if (r.link?.campus && (r.link.overlook || r.link.wing)) {
    const id = "ruby-high-courtyard", [x, y, z] = r.link.garden;
    cells.push({
      site: { id, region: { streamed: true } },
      style: { id, seed: style.seed, night: style.night, garden: r.link.wing ? "border" : r.link.form === "stair" ? "library" : "full" },
      preview: true,
      offset: [x, y - .65, z],
    });
    if (r.link.form === "stair") cells.push({
      site: { id, region: { streamed: true } },
      style: { id, seed: style.seed, night: style.night },
      preview: true, facade: true,
      offset: [x, y - .65, z - 5.8],
    });
  }
  if (r.link?.overlook) {
    const { overlook: id, below } = r.link;
    const left = r.sign > 0 ? from : to;
    cells.push({
      site: { id, region: { streamed: true } },
      style: { id, seed: style.seed, night: style.night, exitSide: r.link.form === "stair" ? -1 : 0 },
      preview: true,
      facade: true,
      underLibrary: r.link.form === "stair",
      offset: below.map((n, i) => n + left.offset[i]),
    });
  }
  return cells;
}

function translate(data, stride, cell) {
  const { offset, side, edge } = cell;
  const p = cell.preview ? null : location(cell.site);
  const approach = cell.approach && stride !== 4;
  const step = stride === 11 ? 3 : stride;
  // Terrain sends quads to the Wasm indexer. Ink uses triangles, strokes and lights.
  const size = stride === 9 ? 54 : stride === 7 ? 21 : stride;
  const points = stride === 11 ? 2 : size / step;
  let end = 0;
  for (let i = 0; i < data.length; i += size) {
    let outside = !!side || cell.back != null,
      front = !!side && !!p && !cell.passage,
      high = false, obstruction = false, low = false;
    for (let k = 0; k < points; k++) {
      const j = i + k * step;
      front &&= (data[j] - p.x) * side > 3.35 && data[j + 2] > p.z - 1.02;
      if (approach && (data[j] - p.x) * side > .58 && data[j + 2] > p.z - .55 &&
          data[j + 2] < p.z + 4.8) {
        obstruction ||= data[j + 1] > p.y + .1;
        low ||= data[j + 1] < p.y + 2.8;
      }
      high ||= front && data[j + 1] > p.y + 0.12;
      if ((cell.passage || cell.facade) && cell.site.region.streamed) {
        const back = cell.site.id === "ruby-high-courtyard" ? -6.97 : cell.site.id === "ruby-high-greenhouse" ? -4.56 : -3.39;
        if (data[j + 1] <= .66) data[j + 2] = Math.max(back, data[j + 2]);
      }
      if (cell.underLibrary) data[j + 1] = Math.min(5.53, data[j + 1]);
      if (cell.facade) {
        data[j] = Math.max(-5.14, Math.min(5.14, data[j]));
        data[j + 2] = Math.min(3.7, data[j + 2]);
      }
      data[j] += offset[0];
      data[j + 1] += offset[1];
      data[j + 2] += offset[2];
      if (cell.back != null && data[j + 2] < cell.back) data[j + 2] = cell.back;
      else if (side && (data[j] - edge) * side > 0) data[j] = edge;
      else outside = false;
    }
    if (outside || (obstruction && low) || (front && high)) continue;
    if (i !== end) data.copyWithin(end, i, i + size);
    end += size;
  }
  return data.subarray(0, end);
}
function footpath({ box, cylinder, rock, quad }, x, y, z, sites, link) {
  const greek = sites.some((s) => s.site.id.startsWith("greek-"));
  const flagstone = greek ? [theban.paving.color, "#ccb08c", "#dcc09e"] : ["#85705d", "#997963", "#aa906a"];
  for (const { site, edge, offset } of sites) {
    const p = location(site), start = p.x + offset[0];
    const span = Math.abs(start - edge);
    const deck = site.region.id === "reflected-shore" ? theban.oak : greek ? theban.paving : "#8a7456";
    if (!site.region.streamed && site.region.id !== "reflected-shore") {
      const ground = site.region.id === "theban-coast" ? theban.masonry : theban.meadow;
      box(ground, [(edge + start) / 2, p.y + offset[1] - .33, p.z + offset[2]], [span, .48, 8]);
    }
    box(deck, [(edge + start) / 2, p.y + offset[1] - .113, p.z + offset[2]], [span, .22, 2.18]);
  }
  const cuts = link?.ends ?? Array.from({ length: 9 }, (_, i) => [x + (i - 4) * .36, y, z]);
  const edge = ([u, v, w], depth, lift = 0) => [u, v + lift, w + depth];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i];
    const soil = greek ? "#956a50" : "#574e3d";
    quad(soil, [edge(a, -7, -.02), edge(b, -7, -.02), edge(b, 4, -.02), edge(a, 4, -.02)]);
    quad(soil, [edge(a, 4), edge(b, 4), edge(b, 4, -3), edge(a, 4, -3)]);
    for (let row = -4; row < 4; row++) {
      const l = row * .46, r = l + .452;
      quad(flagstone[(i + row * 2 + 9) % 3], [edge(a, l), edge(b, l), edge(b, r), edge(a, r)]);
    }
  }
  for (const d of [-1, 1]) {
    const [at, y, z] = cuts[Math.round((cuts.length - 1) * (.5 + d * .28))];
    for (let i = 0; i < 5; i++) {
      const rise = 0.27 + 0.14 * Math.cos(i * 2 + d);
      rock(
        i % 2 ? "#42543c" : "#706039",
        [at + 0.34 * Math.sin(i * 5), y + rise * 0.56, z - 2.74 - i * 0.46],
        [0.72, rise, 0.7],
      );
    }
    if (greek) {
      const h = d < 0 ? 2.71 : 1.1;
      box("#bc8864", [at, y + 0.09, z - 2.16], [0.69, 0.18, 0.69]);
      cylinder("#e1b788", [at, y + 0.18, z - 2.16], 0.11, 0.37, 0.29);
      cylinder("#e8bc8c", [at, y + 0.29, z - 2.16], h, 0.254, 0.19);
      if (h > 2) {
        cylinder("#f7cb91", [at, y + h + 0.29, z - 2.16], 0.125, 0.19, 0.33);
        box("#c38f66", [at, y + h + 0.47, z - 2.16], [0.68, 0.14, 0.68]);
      }
    } else {
      cylinder("#654339", [at, y, z - 2.36], 1.92, 0.145, 0.105);
      for (let i = 0; i < 3; i++)
        cylinder(
          i % 2 ? "#385040" : "#354241",
          [at, y + 0.65 + i * 0.64, z - 2.36],
          1.6,
          1.05 - i * 0.19,
          0.04,
        );
    }
  }
}

function bridge(kit, [a, b], { kind, link }) {
  if (link?.form === "path") return footpath(kit, link.center, link.y, link.z, [a, b], link);
  if (link?.form === "cliff") return buildAttica(kit, link, b.style.night);
  if (link) return stairway(kit, link, b.style.night);
  const { box, beam, cylinder } = kit;
  if (kind === "door") {
    const yard = a.site.id === "behind-station" ? a : b;
    const [dx, dy, dz] = yard.offset;
    const x = dx + ([a, b].some((s) => s.site.id === "boardyai-parlour") ? -10.94 : -9.35);
    box("#704335", [x, dy + 0.4, dz - 9.5], [2.4, 0.1, 3.86]);
    return;
  }
  const x = (a.edge + b.edge) / 2,
    z = location(b.site).z,
    y = location(b.site).y;
  if (kind === "path") return footpath(kit, x, y, z, [a, b]);
  const cosmic = kind === "stars",
    campus = kind === "campus";
  const base = cosmic ? "#363458" : "#704238";
  const metal = cosmic ? "#b096fc" : "#d4a75b";
  const trim = cosmic ? "#484574" : campus ? "#7d263e" : "#4a3535";
  box(base, [x, y - 0.15, z], [5.25, 0.26, 7.8]);
  for (let n = -9; n <= 9; n++) {
    box(n % 2 ? base : cosmic ? "#51476d" : "#935942", [x + n * 0.245, y - 0.019, z], [0.237, 0.04, 4.38]);
  }
  for (const side of [-1, 1]) {
    const col = x + side * 0.98;
    for (const depth of [-1.94, 1.94]) {
      const post = depth > 0 ? 0.56 : campus ? 3.21 : 1.17;
      cylinder(trim, [col, y, z + depth], post, 0.088, 0.079);
      cylinder(metal, [col, y + post, z + depth], 0.065, 0.11, 0.088);
    }
  }
  for (const depth of [-1.94, 1.94])
    beam(trim, [x - 1.1, y + 0.48, z + depth], [x + 1.1, y + 0.48, z + depth], 0.082);
  if (campus) {
    box("#854740", [x, y + 1.7, z - 2.42], [2.32, 3.42, 0.12]);
    box("#463244", [x, y + 1.87, z - 2.34], [2.16, 2.53, 0.07]);
    for (const d of [-1, 1]) {
      box("#618191", [x + d * 0.48, y + 1.97, z - 2.28], [0.87, 2.07, 0.08]);
      box("#e4ae65", [x + d * 0.48, y + 2.33, z - 2.22], [0.88, 0.045, 0.07]);
    }
    box(trim, [x, y + 3.24, z - 1.94], [2.44, 0.16, 0.31]);
    for (let j = -2; j <= 2; j++) box("#d19450", [x + j * 0.42, y + 3.12, z - 1.94], [0.08, 0.12, 0.26]);
  }
}
function roomMesh(build, style, side, cache) {
  const settings = { ...style, waterGlass: style.id === "attic" };
  if (build === homeWorld || build === roomsWorld) settings.exitSide = side;
  return cache("room", settings, () => {
    const mesh = geometry();
    build(mesh, settings);
    return [mesh.pack()];
  })[0];
}

export function prepareNeighbor(site, style, sign, cache) {
  const build = sceneBuilder(site.id);
  if (build) roomMesh(build, style, -sign, cache);
}

export async function prepareRealm(site, style, walk, cache = (_, __, build) => build()) {
  const cells = ends(site, style, walk);
  const batches = [],
    rooms = [],
    lamps = [];
  for (const cell of cells) {
    const { region } = cell.site,
      set = cell.style;
    if (region.streamed) {
      const build = sceneBuilder(set.id);
      const mesh = roomMesh(build, set, cell.preview ? set.exitSide : cell.side, cache);
      if (set.id === "attic") batches.push(...buildTerrain(atticWater, cell));
      const part = cell.side || cell.preview || cell.offset !== origin ? {
        ...mesh,
        vertices: translate(mesh.vertices.slice(), 7, cell),
        strokes: translate(mesh.strokes.slice(), 11, cell),
        lights: translate(mesh.lights.slice(), 4, cell),
      } : mesh;
      for (let i = 0; i < part.lights.length; i += 4) lamps.push(Array.from(part.lights.slice(i, i + 4)));
      rooms.push({ part, realm: skyFor(build, set.night || (set.id === "attic" && !set.lit)) });
    } else {
      const door = walk?.route?.kind === "door";
      const through = cells.some((c) => c.site.id === "boardyai-parlour") ? "parlour" : "kitchen";
      const preview = cells.some((c) => c.preview);
      const terrain = walk?.route?.link?.form === "mirror" ? { ...set, mirrorWalk: true } :
        door || preview ? { ...set, doors: { ...set.doors, through: preview ? "both" : through } } : set;
      const build = await region.load();
      for (const batch of cache(region.id, terrain, () => buildTerrain(build, terrain))) {
        const vertices = translate(batch.vertices.slice(), 9, cell);
        if (vertices.length) batches.push({ vertices, material: batch.material, source: set.materials[batch.material] });
      }
      for (const [x, y, z, p] of set.lights)
        lamps.push([x + cell.offset[0], y + cell.offset[1], z + cell.offset[2], p]);
    }
  }
  if (walk?.route) batches.push(...buildTerrain((kit) => bridge(kit, cells, walk.route)));
  if (!batches.length)
    batches.push(...buildTerrain(({ box }) => box("#292439", [0, 0.25, 0], [6.6, 0.48, 3.8])));
  return { batches, rooms, lights: lamps.slice(0, 8) };
}

export function sharedRooms(gl) {
  const paint = painter(gl, true);
  let parts = [],
    realm,
    floor,
    support,
    vertices,
    lastState,
    size;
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
    const items = [...stage.querySelectorAll('#floor-items .floor-item[data-covered="false"]')].filter(
      (el) => !el.querySelector("img")?.src.includes("/card-game/art/"),
    );
    if (!items.length) return;
    const { id, site, region } = state;
    const marks = floorMarks(stage, items).filter((mark) => {
      mark.shape = objectModel(mark.id, mark.variant);
      return mark.shape;
    });
    if (!marks.length) return;
    if (region.streamed) {
      support ??= floorSupport(vertices, id);
    } else {
      const p = location(site);
      const y = project([p.x, p.y, p.z], camera, aspect)[1];
      if (y <= camera[5] || p.y >= camera[1]) return;
      for (const mark of marks) {
        const u = Math.max(0.11, Math.min(0.89, mark.x));
        const v = Math.max(camera[5] + 0.05, y + 0.038 - mark.lift * 0.0048);
        mark.anchorPoint = unprojectFloor([u, v], camera, aspect, p.y);
      }
    }
    const mesh = floorMesh(marks, camera, aspect, id, support);
    if (!mesh.centers.length) return;
    floor = { ...paint.mount(mesh), contacts: mesh.contacts, wick: mesh.wick };
    elements = items.filter((el) => mesh.centers.some(([id]) => id === el.dataset.item));
    for (const el of elements) el.dataset.realmFloor = "";
    gl.canvas.dataset.floorModels = JSON.stringify(mesh.centers);
  }
  const contacts = new Float32Array(24);
  return {
    mount(rooms) {
      clear();
      vertices = rooms[0]?.part.vertices;
      realm = rooms.at(-1)?.realm;
      parts = rooms.map((r) => paint.mount(r.part));
    },
    draw(state, stage, data, w, h, time) {
      contacts.fill(0);
      for (const [i, { figure }] of state.actors.slice(0, 6).entries()) {
        const p = placement.get(figure);
        if (p?.point && p.presence > 0.2) contacts.set([p.point.x, p.point.y, p.point.z, 0.72], 4 * i);
      }
      const camera = [...data.subarray(4, 8), data[9], 1 - data[10], 0.5];
      if (
        (lastState !== state || size !== w / h) &&
        !state.movingLens &&
        !stage.matches("[data-shore-shot], [data-combat], [data-shore-walking]")
      ) {
        placeItems(stage, state, camera, w / h);
      }
      const visible = floor && !stage.matches("[data-shore-shot], [data-combat], [data-shore-walking]");
      if (!visible && !parts.length) return;
      if (visible) {
        const slots = Math.min(floor.contacts.length, 24);
        contacts.set(floor.contacts.subarray(0, slots), 24 - slots);
      }
      paint.render(
        visible ? [...parts, floor] : parts,
        camera,
        w,
        h,
        {
          palette: stagePalette(stage),
          realm,
          scenery: !!parts.length,
          contacts,
          haze: distanceHaze(state.id, stage.dataset),
          time,
          wick: data[31] ? data.subarray(28, 31) : visible ? floor.wick : null,
        },
        !!parts.length,
      );
    },
    dispose() {
      clear();
      paint.dispose();
    },
  };
}
