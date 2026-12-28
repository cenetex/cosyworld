import { authoredSites } from "./landscape/terraces.mjs";
import { floatHull, afloat } from "./realms/ocean.mjs";
import { votiveShrine } from "./votive-shrine.mjs";
import { roomScale } from "./landscape/terraces.mjs";
import { rainCourt } from "./landscape/rain-court.mjs";
import { mapOrigin, realmPaths, routeSign, worldOrigin } from "./realm-routes.mjs";
import { buildAttica, byCliff } from "./landscape/attica.mjs";
import { overland } from "./realm-scenes.mjs";
import { homeWorld } from "./realms/home-world.mjs";
import { roomsWorld } from "./realms/rooms-world.mjs";
import { atticWater } from "./landscape/looking-glass.mjs";
import { stairway } from "./landscape/stairway.mjs";
import { berth, drawGangplank } from "./landscape/gangplank.mjs";
import { effects, theban } from "./shore-materials.mjs";
import { buildTerrain, growRegion, growTerrain } from "./shore-terrain.mjs";
import { geometry, objectModel } from "./realms/pond-world.mjs";
import { distanceHaze, sceneBuilder, skyFor } from "./realms/stage-meta.mjs";
import { celestialHorizon } from "./landscape/celestial-horizon.mjs";
import { hillTowns } from "./landscape/hill-towns.mjs";
import { fogAt } from "./black-fog.mjs";
import { sceneryVisibility } from "./walk-sight.mjs";
import { lastStone, seesLastStone } from "./landscape/last-stone.mjs";
import { giantLamp, giantsSeen, skylineGiant } from "./landscape/skyline-giants.mjs";
import { countryside, solarTerraces, surveyLand } from "./landscape/countryside.mjs";
import { cloudSea } from "./landscape/clouds.mjs";
import { floorMarks, floorMesh, floorSupport } from "./realms/stage-floor.mjs";
import { project, unprojectFloor } from "./realms/pond-camera.mjs";
import { painter, prepainter } from "./realms/pond-paint.mjs";
import { linked } from "./render/tracing.mjs";
import { stagePalette } from "./stage-light-view.mjs";
import { fadePalette } from "./stage-palette.mjs";
import { smoothStep } from "./landscape/surfaces.mjs";
import { placement } from "./shore-route.mjs";
import { roadSets } from "./landscape/road-sets.mjs";

const origin = [0, 0, 0], moonlight = 1.7;
const location = (site) => site.region.mark("vale", site.leg, site.u);
const centered = (site) => site.region.streamed ? 0 : location(site).x;
function attachRooms(cells) {
  for (const { site, style, offset, phase } of [...cells]) {
    const { doors, seed, night } = style;
    if (!doors || site.region.streamed) continue;
    const station = site.id === "behind-station";
    const open = station
      ? [["boardyai-parlour", doors.parlour], ["ratiradio-staff-kitchen", doors.kitchen]]
      : [["greek-jocasta-rooms", doors.jocasta]];
    for (const [id, entry] of open) {
      if (!entry || cells.some(cell => cell.site.id === id)) continue;
      const room = { id, region: { streamed: true } };
      const base = worldOrigin(site);
      cells.push({
        site: room, preview: true, phase,
        style: { id, seed, night, painting: typeof entry === "string" ? entry : "" },
        offset: worldOrigin(room).map((v, i) => v - base[i] + offset[i]),
      });
    }
  }
}
function ends(site, style, walk) {
  const r = walk?.route;
  if (!r) return [{ site, style, offset: origin }];
  const from = { site: r.a, style: walk.source, offset: r.shift, phase: walk.leaving };
  const to = { site: r.b, style, offset: origin, phase: walk.entering };
  if (overland(r) || r.kind === "cliff") return [from, to];
  if (r.link?.form === "gangway") {
    // The ship moors behind the quay: neither scene is cut, and a ship drawn
    // into the harbour itself gives way to the one being boarded.
    const { ship, deck } = berth(r.a.id, r.b.id);
    for (const cell of [from, to]) cell.style = {
      ...cell.style, docked: false, ship: false, berthed: true,
      ...(cell.site.id === ship && { berth: deck }),
    };
    return [from, to];
  }
  if (r.kind === "door") {
    const yard = r.a.region.streamed ? to : from;
    if (yard.site.id === "behind-station") {
      const name = [r.a.id, r.b.id].includes("boardyai-parlour") ? "parlour" : "kitchen";
      yard.style = { ...yard.style, doors: { ...yard.style.doors, [name]: true } };
    } else if (!yard.style.doors?.jocasta) yard.style = { ...yard.style, doors: { jocasta: true } };
  } else {
    const mid = r.link?.center ?? (centered(r.a) + r.shift[0] + centered(r.b)) / 2;
    const reach = r.link?.halfSpan ?? 1.14;
    from.edge = mid - r.sign * reach;
    to.edge = mid + r.sign * reach;
    if (r.link && r.kind !== "path") from.passage = to.passage = true;
    from.side = r.sign;
    to.side = -r.sign;
  }
  if (r.link?.wing) {
    from.side = to.side = r.link.wing;
    from.edge = to.edge = r.link.ends[0][0];
  }
  if (["mirror", "garret"].includes(r.link?.form)) {
    for (const cell of [from, to]) {
      cell.side = 0;
      cell.phase = 0;
      cell.facade = cell.site.region.streamed;
      if (cell.facade) cell.style = { ...cell.style, exterior: true, portal: r.link.form === "mirror" };
    }
  }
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
      offset: [x, y - .65, z - 5.8 * r.link.scale],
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

const partitionX = depth => -10.145 - 1.42 * smoothStep((depth - 8.52) / 3.8);

function framed(data, stride, planes) {
  const segment = stride === 11, size = segment ? stride : 3 * stride, out = [];
  for (let i = 0; i < data.length; i += size) {
    let points = segment ? [data.slice(i, i + 3), data.slice(i + 3, i + 6)] :
      [0, 1, 2].map(k => data.slice(i + k * stride, i + (k + 1) * stride));
    for (const [axis, sign, limit] of planes) {
      const next = [], depth = p => sign * p[axis] - limit;
      for (let k = 0; k < points.length; k++) {
        const a = points[k], b = points[(k + 1) % points.length], da = depth(a), db = depth(b);
        if (da <= 0) next.push(a);
        if (da <= 0 !== db <= 0 && !(segment && k)) next.push(a.map((n, j) => n + (b[j] - n) * da / (da - db)));
      }
      points = next;
      if (points.length < (segment ? 2 : 3)) break;
    }
    if (segment) {
      if (points.length < 2) continue;
      for (const value of points[0]) out.push(value);
      for (const value of points[1]) out.push(value);
      for (let j = i + 6; j < i + size; j++) out.push(data[j]);
    } else for (let k = 2; k < points.length; k++)
      for (const point of [points[0], points[k - 1], points[k]])
        for (const value of point) out.push(value);
  }
  return Float32Array.from(out);
}

function stationHall({ box, quad }, { offset: [x, y, z], framing, style: { doors } }) {
  for (const [open, u] of [[doors.parlour, -10.94], [doors.kitchen, -9.35]]) {
    if (!open) {
      if (framing) continue;
      const side = u < -10 ? -1 : 1;
      const edge = x + partitionX(8.52);
      const middle = edge + side * 2.5;
      box("#3c3031", [middle, y + 1.93, z - 8.65], [5, 4.12, .21]);
      for (let j = 0; j < 12; j++) {
        const post = edge + side * (j + .5) * .41;
        box(j % 2 ? "#53392f" : "#644435", [post, y + 1.93, z - 8.53], [.392, 4.1, .06]);
      }
      for (const h of [.5, 1.26, 3.36]) box("#352933", [middle, y + h, z - 8.45], [5, .12, .11]);
      box("#bb8245", [middle, y + 1.35, z - 8.45], [5, .04, .08]);
      continue;
    }
    box("#784831", [x + u, y + .4, z - 9.5], [1.55, .1, 3.86]);
    for (const depth of [8.55, 9.04, 9.53, 10.02])
      box("#a97546", [x + u, y + .45, z - depth], [1.54, .006, .034]);
  }
  const at = (depth, h) => [x + partitionX(depth), y + h, z - depth];
  for (let i = 0; i < 14; i++) {
    const d = 8.52 + i * .45;
    for (const [a, b, color] of [[.38, 1.3, "#743c33"], [1.3, 1.37, "#c17e48"], [1.37, framing ? 3.2 : 3.76, "#39505a"]])
      quad(color, [at(d, a), at(d + .45, a), at(d + .45, b), at(d, b)], undefined, .9 + .08 * (i % 2));
  }
}

export function trimmed(solids, cell) {
  const { mask, ledge, offset: [a, b, c] } = cell, scale = roomScale(cell.site.id);
  const limit = ledge ? 5.15 : Infinity, within = x => Math.max(-limit, Math.min(limit, x));
  return solids?.flatMap(solid => {
    const [l, r, y, t, back, front] = solid.box;
    const box = [a + within(l) * scale, a + within(r) * scale, b + y, b + t, c + back * scale, c + front * scale];
    const shut = k => mask(k[0], k[1], k[2], k[3], k[4], k[5]);
    const met = solid.whole ? shut(box) : [0, 1, 2, 3, 4, 5].some(side => {
      const face = box.slice();
      face[side ^ 1] = box[side];
      return shut(face);
    });
    if (!met) return [];
    if (solid.whole) return [solid];
    for (let step = 1; step < 13; step++) for (const side of [0, 1, 4, 5]) {
      const less = box.slice();
      less[side] += (box[side ^ 1] - box[side]) * step / 16;
      if (!shut(less)) return [{ ...solid, less, from: box }];
    }
    return [solid];
  });
}
function translate(data, stride, cell, hidden, solids) {
  const { offset, side, edge } = cell;
  const scale = stride !== 9 ? roomScale(cell.site.id) : 1;
  const p = cell.preview ? null : location(cell.site);
  const plaza = cell.plaza && (stride === 7 || stride === 11);
  const step = stride === 11 ? 3 : stride;
  // Terrain sends quads to the Wasm indexer. Ink uses triangles, strokes and lights.
  const size = stride === 9 ? 54 : stride === 7 ? 21 : stride;
  const points = stride === 11 ? 2 : size / step;
  let end = 0, next = 0, near = 0;
  const [first, last] = stride === 7 ? ["vertex", "vertexEnd"] : ["stroke", "strokeEnd"];
  for (let i = 0; i < data.length; i += size) {
    const tree = hidden?.[next];
    if (tree && i === (stride === 7 ? tree.vertex : tree.stroke)) {
      i = (stride === 7 ? tree.vertexEnd : tree.strokeEnd) - size;
      next++;
      continue;
    }
    while (solids?.[near]?.[last] <= i) near++;
    const met = solids?.[near]?.[first] <= i ? solids[near] : null, less = met?.less;
    if (met && !less) continue;
    const backdrop = stride === 9 && (data[i + 8] === effects.sky || data[i + 8] === theban.hills.effect);
    if (backdrop && cell.horizon < 0) continue;
    if (backdrop && cell.horizon && !cell.phase)
      for (let j = i + 8; j < i + size; j += step) data[j] += 64 * cell.horizon;
    const mask = !backdrop && !met && cell.mask;
    let outside = !!side || cell.back != null || !!cell.partition,
      front = !!side && !!p && !cell.passage,
      high = false;
    let x = Infinity, y = Infinity, z = Infinity, X = -Infinity, Y = -Infinity, Z = -Infinity;
    let paving = plaza;
    for (let k = 0; paving && k < points; k++) {
      const height = data[i + k * step + 1];
      paving = Math.abs(height - 0.45) < 0.0001 || Math.abs(height - 0.65) < 0.0011;
    }
    for (let k = 0; k < points; k++) {
      const j = i + k * step;
      if (cell.ledge) {
        data[j] = Math.max(-5.15, Math.min(5.15, data[j]));
        if (data[j + 1] <= .66) data[j + 2] = Math.max(-3.39, data[j + 2]);
      } else if (paving) {
        data[j] = Math.max(-5.25, Math.min(5.25, data[j]));
        data[j + 2] = Math.max(-5.4, data[j + 2]);
        if (data[j + 1] < 0.5) data[j + 1] = -1.65;
      }
      front &&= (data[j] - p.x) * side > 3.35 && data[j + 2] > p.z - 1.02;
      high ||= front && data[j + 1] > p.y + 0.12;
      if ((cell.passage || cell.facade) && cell.site.region.streamed) {
        const back = cell.site.id === "ruby-high-courtyard" ? -6.97 : cell.site.id === "ruby-high-greenhouse" ? -4.56 : -3.39;
        if (data[j + 1] <= .66) data[j + 2] = Math.max(back, data[j + 2]);
      }
      if (cell.underLibrary) data[j + 1] = Math.min(5.53, data[j + 1]);
      if (cell.facade) {
        const edge = cell.passage ? 5.15 : 5.14;
        data[j] = Math.max(-edge, Math.min(edge, data[j]));
        data[j + 2] = Math.min(data[j + 1] <= .67 ? 6 : 3.7, data[j + 2]);
      }
      data[j] = data[j] * scale + offset[0];
      data[j + 1] += offset[1];
      data[j + 2] = data[j + 2] * scale + offset[2];
      if (less) {
        const { from } = met;
        for (const [k, a, b] of [[j, 0, 1], [j + 2, 4, 5]]) {
          const share = (data[k] - from[a]) / (from[b] - from[a]);
          data[k] = less[a] + Math.max(0, Math.min(1, share)) * (less[b] - less[a]);
        }
      }
      if (cell.back != null && data[j + 2] < cell.back) data[j + 2] = cell.back;
      else if (side && (data[j] - edge) * side > 0) data[j] = edge;
      else if (cell.partition) {
        const { x, z, direction } = cell.partition;
        const seam = x + partitionX(z - data[j + 2]);
        if (direction * (data[j] - seam) > 0) data[j] = seam;
        else outside = false;
      } else outside = false;
      if (mask) {
        x = Math.min(x, data[j]);
        y = Math.min(y, data[j + 1]);
        z = Math.min(z, data[j + 2]);
        X = Math.max(X, data[j]);
        Y = Math.max(Y, data[j + 1]);
        Z = Math.max(Z, data[j + 2]);
      }
    }
    if (outside || (front && high) || (mask && (!cell.ledge || Y > offset[1] + .66) &&
      (cell.aloft && Y <= offset[1] + .66 ? cell.aloft : mask)(x, X, y, Y, z, Z))) continue;
    if (i !== end) data.copyWithin(end, i, i + size);
    end += size;
  }
  return data.subarray(0, end);
}

function bridge(kit, [a, b], { kind, link }) {
  if (link?.form === "gangway") return drawGangplank(kit, link);
  if (link) return stairway(kit, link.model ?? link, b.style.night);
  const { box, beam, cylinder } = kit;
  if (kind === "door") return;
  const x = (a.edge + b.edge) / 2,
    z = location(b.site).z,
    y = location(b.site).y;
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
const waterGlass = style => style.id === "attic" && !style.painting?.includes("attic-lit");
function roomMesh(build, style, side, cache) {
  const settings = { ...style, waterGlass: waterGlass(style) };
  if (build === homeWorld || build === roomsWorld) settings.exitSide = side;
  return cache("room", settings, () => {
    const mesh = geometry();
    build(mesh, settings);
    votiveShrine(mesh, settings.id, settings.souls);
    if (!settings.night && /^(greek-(?:road-|piraeus|troy|aulis|pagasae|argive-|marathon|colonus|acharnae|athens|delphi)|forest-garden|wilderness-|ruby-high-courtyard|solar-cloud-landing|hoppycat-signal-jetty)/.test(settings.id)) {
      for (const [x,y,z] of [[-4,5.21,-12],[-3.16,5.36,-12.39],[-4.61,5.15,-11.41]])
        for (const side of [-1,1])
          mesh.triangle([x,y,z],[x+side*.24,y+.09,z],[x+side*.09,y+.067,z-.08],"#484962",15);
    }
    return [mesh.pack()];
  })[0];
}

export function prepareNeighbor(site, style, sign, cache) {
  const build = sceneBuilder(site.id);
  if (build) roomMesh(build, style, -sign, cache);
}

const exits = new Map();
for (const { from, to, kind } of realmPaths.values()) {
  if (kind !== "path") continue;
  if (!exits.has(from)) exits.set(from, routeSign(from, to));
  if (!exits.has(to)) exits.set(to, routeSign(to, from));
}

export async function prepareRealm(site, style, walk, cache = (_, __, build) => build(), neighbors = [], roads = neighbors, views = [], breathe = () => {}) {
  if (!walk) {
    const mooring = neighbors.find(n => n.route.link?.form === "gangway" && n.route.b.id === site.id);
    if (mooring) walk = { route: mooring.route, source: mooring.style, leaving: 0, entering: 0, settled: true };
  }
  const cells = ends(site, style, walk);
  const temporary = walk?.entering != null && !walk.route?.continuous ? 3 : 0;
  for (const cell of cells) if (cell.preview) cell.phase = temporary;
  const route = walk?.route;
  const joins = [], cliffs = [];
  if (overland(route)) joins.push({ route, offset: origin });
  else if (route?.kind === "cliff") cliffs.push({ link: route.link, offset: origin });
  for (const next of roads) {
    const mount = neighbors.includes(next) && !cells.some(cell => cell.site.id === next.site.id);
    const offset = next.offset.map((n, i) => n - next.route.shift[i]);
    if (next.route.link?.form === "cliff") {
      cliffs.push({ link: next.route.link, offset, phase: next.phase, unseen: next.unseen });
    } else if (overland(next.route)) joins.push({ route: next.route, offset, phase: next.phase, half: next.route.link.cut && next.route.b.id, unseen: next.unseen });
    else continue;
    if (mount) cells.push({ site: next.site, style: next.style, offset: next.offset, phase: next.scenery });
  }
  if (!route || overland(route) || route.kind === "cliff" || route.kind === "door") attachRooms(cells);
  const station = cells.find(c => c.site.id === "behind-station");
  if (station?.style.doors?.kitchen || station?.style.doors?.parlour) {
    const [x, y, z] = station.offset;
    const entering = route?.kind === "door";
    if (entering) station.back = z - 8.5;
    else station.framing = [[0, -1, 12.98 - x], [0, 1, x - 8.2], [1, 1, y + 3.2], [2, 1, z - 7.69]];
    for (const cell of cells) {
      const direction = cell.site.id === "boardyai-parlour" ? 1 : cell.site.id === "ratiradio-staff-kitchen" ? -1 : 0;
      if (direction) cell.partition = { x, z, direction };
      if (direction && cell.preview && station.framing) cell.framing = station.framing;
    }
  }
  const radio = cells.find(c => c.site.id.startsWith("ratiradio-") && !c.preview);
  let court;
  if (radio) {
    const kitchen = { id: "ratiradio-staff-kitchen", region: { streamed: true } };
    const base = worldOrigin(radio.site);
    court = worldOrigin(kitchen).map((v, i) => v - base[i] + radio.offset[i]);
    if (!cells.some(c => c.site.id === kitchen.id)) cells.push({
      site: kitchen, offset: court, preview: true,
      style: { id: kitchen.id, seed: style.seed, night: style.night },
    });
    for (const c of cells) if (c.site.id.startsWith("ratiradio-")) {
      c.facade = true;
      c.passage = true;
    }
  }
  // Boarding keeps the harbour's own world around the ship moored in it.
  const boarding = route?.link?.form === "gangway" && berth(route.a.id, route.b.id)?.ship === site.id;
  const fixed = boarding ? worldOrigin(route.a).map((n, i) => n - route.shift[i]) : worldOrigin(site);
  const approaches = cliffs.flatMap(({ link, offset, phase }) =>
    [link.ends[0], link.ends.at(-1)].map(p => Object.assign(p.map((n, i) => n + offset[i] + fixed[i]), { phase })));
  // A Greek ship moored at a dock with no road in view still lies in that
  // dock's own sea: the water and shore are laid around the gangplank walk.
  const offshore = route?.link?.form === "gangway" && berth(route.a.id, route.b.id) && !joins.length &&
    [route.a, route.b].every(end => end.region.streamed && end.id.startsWith("greek-"));
  if (offshore) for (const [x, y, z] of route.paths[0].points) approaches.push([x + fixed[0], y + fixed[1], z + fixed[2]]);
  const aloft = site.id.startsWith("solar-");
  if (joins.length || cliffs.length || offshore) await surveyLand(breathe);
  await breathe();
  const country = (joins.length || cliffs.length || offshore) && countryside(joins, fixed, style.seed, approaches, aloft);
  const quiet = !route && [...joins, ...cliffs].every(road => road.unseen);
  if (country) for (const cell of cells) {
    cell.mask = quiet || authoredSites.has(cell.site.id) ? undefined : country.clearance(cell.site);
    cell.ledge = byCliff(cell.site.id) && !cell.style.berthed;
    // Solar terraces float: nothing at or under their floor can block a view.
    cell.aloft = cell.site.id.startsWith("solar-") && country.walkway;
    cell.plaza = !cell.ledge && !cell.side && !cell.preview && cell.site.region.streamed && cell.site.id.startsWith("greek-");
    if (cell.site.id === "forest-cottage") {
      cell.side = 1;
      cell.edge = cell.offset[0] + 3.86;
      cell.offset = cell.offset.map((n, i) => i === 1 ? n + 0.028 : n);
    }
    cell.exit = exits.get(cell.site.id) ?? 0;
  }
  const batches = [],
    rooms = [],
    lamps = [];
  function addBatch(batch, phase) {
    if (phase) for (let i = 8; i < batch.vertices.length; i += 9) batch.vertices[i] += phase * 64;
    batches.push(batch);
  }
  for (const cell of cells) {
    await breathe();
    const { region } = cell.site,
      set = cell.style;
    if (region.streamed) {
      const build = sceneBuilder(set.id);
      const mesh = roomMesh(build, set, cell.preview ? set.exitSide : cell.side || cell.exit, cache);
      if (waterGlass(set) && !set.portal) for (const batch of buildTerrain(atticWater, cell)) addBatch(batch, cell.phase);
      const [a, b, c] = cell.offset, scale = roomScale(set.id);
      const hidden = cell.mask && mesh.trees?.filter(({ x, y, z, r, h }) =>
        cell.mask(a + (x-r)*scale, a + (x+r)*scale, b + y, b + y + h, c + (z-r)*scale, c + (z+r)*scale));
      const solids = cell.mask && trimmed(mesh.solids, cell);
      let part = cell.partition || roomScale(set.id) !== 1 || cell.facade || cell.mask || cell.ledge || cell.plaza || cell.side || cell.preview || cell.offset !== origin ? {
        ...mesh,
        vertices: translate(mesh.vertices.slice(), 7, cell, hidden, solids),
        strokes: translate(mesh.strokes.slice(), 11, cell, hidden, solids),
        lights: translate(mesh.lights.slice(), 4, cell),
      } : mesh;
      if (cell.framing) part = { ...part, vertices: framed(part.vertices, 7, cell.framing), strokes: framed(part.strokes, 11, cell.framing) };
      for (let i = 0; i < part.lights.length; i += 4) lamps.push([...part.lights.subarray(i, i + 4), cell.phase]);
      if (mesh.stone) {
        const { build, lights } = mesh.stone, { night } = set;
        for (const batch of cache(build.name, { night }, () => buildTerrain(kit => build(kit, night), { night, lights: night ? lights : [] })))
          addBatch({ vertices: translate(batch.vertices.slice(), 9, cell), material: batch.material }, cell.phase);
      }
      for (const [x, y, z, p] of mesh.lamps ?? []) lamps.push([a + x * scale, b + y, c + z * scale, p, cell.phase, !set.night]);
      rooms.push({
        id: cell.site.id, part, offset: cell.offset, phase: cell.phase,
        vessel: part.moving && { id: set.id, offset: cell.offset, pin: route?.link?.plank?.b },
        current: cell.site.id === site.id,
        departing: cell.site.id === route?.a.id,
        realm: skyFor(build, set.night || (set.id === "attic" && !set.lit), set.id),
      });
    } else {
      const station = cell.site.id === "behind-station";
      const door = route?.kind === "door";
      const through = cells.some((c) => c.site.id === "boardyai-parlour") ? "parlour" : "kitchen";
      const preview = cells.some((c) => c.preview);
      cell.horizon = route?.continuous ? 0 : region === site.region ? (route ? 2 : 0) : region === route?.a.region ? 1 : -1;
      const terrain = walk?.route?.link?.form === "mirror" ? { ...set, mirrorWalk: true } :
        station && (door || preview) ? { ...set, doors: { ...set.doors, through: preview ? "both" : through, ...(door && { entering: true }) } } : set;
      const campus = region.id === "reflected-shore" && cells.some(c => c.site.id === "ruby-high-courtyard");
      const build = await region.load();
      const berth = region.id === "reflected-shore" && cells.some(c => c.site.id === "greek-ship");
      const bank = campus || berth ? { ...terrain, campus, berth } : terrain;
      for (const batch of await growRegion(cache, region.id, bank, build, breathe)) {
        const vertices = translate(batch.vertices.slice(), 9, cell);
        if (vertices.length) addBatch({ vertices, material: batch.material, source: set.materials[batch.material] }, cell.phase);
      }
      const lit = ([x, y, z, p], ...kind) => lamps.push([x + cell.offset[0], y + cell.offset[1], z + cell.offset[2], p, cell.phase, ...kind]);
      for (const lamp of set.lights) lit(lamp);
      if (!set.night) for (const lamp of set.dusk ?? []) lit(lamp, true);
      else if (set.quayLamp) lit([...set.quayLamp, 1.16], false, true);
    }
  }
  await breathe();
  function addPlan(batch, scale, phase, offset = origin) {
    if (scale) for (let i = 0; i < batch.vertices.length; i += 9) {
      batch.vertices[i] = batch.vertices[i] * scale + offset[0];
      batch.vertices[i + 2] = batch.vertices[i + 2] * scale + offset[2];
    }
    addBatch(batch, phase);
  }
  if (route?.road) {
    const { set, offset } = route.road;
    const { scene, build } = roadSets[set];
    if (scene) {
      const walked = { site: { id: scene }, offset, preview: true }, builder = sceneBuilder(scene);
      const mesh = roomMesh(builder, { id: scene, seed: style.seed, night: style.night }, 0, cache);
      rooms.push({ id: scene, offset, phase: 3, realm: skyFor(builder, style.night, scene), part: {
        ...mesh,
        vertices: translate(mesh.vertices.slice(), 7, walked),
        strokes: translate(mesh.strokes.slice(), 11, walked),
        lights: translate(mesh.lights.slice(), 4, walked),
      } });
    } else for (const batch of buildTerrain(kit => build(kit, style.night))) {
      if (style.night) for (let i = 0; i < batch.vertices.length; i += 9)
        for (const k of [5, 6, 7]) batch.vertices[i + k] *= moonlight;
      addPlan(batch, 1, 3, offset);
    }
    for (const [x, y, z, power] of roadSets[set].lights) if (style.night) lamps.push([x + offset[0], y, z + offset[2], power, 3]);
  }
  if (court) for (const batch of buildTerrain(kit => rainCourt(kit, [0, court[1], 0], style.night)))
    addPlan(batch, roomScale(radio.site.id), 0, court);
  if (station?.style.doors?.kitchen || station?.style.doors?.parlour) batches.push(...buildTerrain(stationHall, station));
  if (route && !overland(route) && route.kind !== "cliff")
    for (const batch of buildTerrain(kit => bridge(kit, cells, route))) addPlan(batch, route.link?.scale, walk.settled ? 2 : temporary);
  for (const { link, offset, phase, unseen } of cliffs) {
    if (unseen) continue;
    await breathe();
    const mask = !(link.giant || link.via?.giant || link.authored) && country.setback(link, offset);
    const open = points => {
      if (!mask) return true;
      const span = k => points.map(p => p[k] + offset[k]);
      const [x, y, z] = [span(0), span(1), span(2)];
      return !mask(Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y), Math.min(...z), Math.max(...z));
    };
    for (const batch of buildTerrain(kit => buildAttica(kit, link, style.night, open))) {
      const vertices = translate(batch.vertices, 9, { offset, preview: true, mask });
      if (vertices.length) addBatch({ vertices, material: batch.material }, phase);
    }
  }
  if (country) {
    const size = 33000 * 54;
    for (const { vertices, material } of await growTerrain(country.steps, breathe)) {
      for (let i = 0; i < vertices.length; i += 9) {
        vertices[i] -= fixed[0];
        vertices[i + 1] -= fixed[1];
        vertices[i + 2] -= fixed[2];
      }
      for (let i = 0; i < vertices.length; i += size)
        batches.push({ material, vertices: vertices.subarray(i, i + size) });
    }
  }
  await breathe();
  if (aloft && !country) batches.push(...buildTerrain(kit => cloudSea(kit, { terraces: solarTerraces(), seed: style.seed, origin: fixed })));
  if (!batches.length)
    batches.push(...buildTerrain(({ box }) => box("#292439", [0, /^(greek-ship|greek-scylla)$/.test(site.id) ? -2 : 0.25, 0], [6.6, 0.48, 3.8])));
  const outlookFrom = mapOrigin(site), leftFrom = route?.link?.cut && mapOrigin(route.a).map((n, i) => n - route.shift[i]);
  const near = giantsSeen(site), left = route ? giantsSeen(route.a) : near, beacons = [];
  const skyline = leftFrom ? [...near.map(giant => [giant, 2, outlookFrom]), ...left.map(giant => [giant, 1, leftFrom])] :
    [...new Set([...near, ...left])].map(giant => [giant, !near.includes(giant) ? 1 : left.includes(giant) ? 0 : 2, outlookFrom]);
  const stones = [seesLastStone(site) && outlookFrom, leftFrom && seesLastStone(route.a) && leftFrom].filter(Boolean);
  if (skyline.length || stones.length) batches.push(...buildTerrain(kit => {
    for (const from of stones) lastStone(kit, from, style.night);
    for (const [giant, phase, from] of skyline) {
      kit.phase(phase);
      skylineGiant(kit, giant, from, style.night);
      beacons.push([giantLamp(giant, from), phase]);
    }
  }));
  await breathe();
  if (views.length || /^(elysium-|greek-(aether|underworld))/.test(site.id))
    batches.push(...buildTerrain(kit => {
      if (views.length) hillTowns(kit, views, outlookFrom, walk, style.night);
      celestialHorizon(kit, site, fixed, style);
    }));
  return { batches, rooms, beacons: t => beacons.map(([lamp, phase]) => [...lamp, sceneryVisibility(phase, t)]), sampleLights: (camera, t, hour, time) => sceneryLights(lamps, camera, t, hour, time) };
}

export function sceneryLights(lamps, camera, t, hour = 12, time = 0) {
  const visible = [];
  for (const [x, y, z, power, phase, dusk, flicker] of lamps) {
    const flame = flicker ? 1 + .04 * Math.sin(3.1 * time) + .026 * Math.sin(7.3 * time) : 1;
    const intensity = power * sceneryVisibility(phase, t) * flame * (dusk ? 2.2 * fogAt(hour) : 1);
    if (intensity > 0) visible.push([x, y, z, intensity]);
  }
  if (visible.length <= 8) return visible;
  const weight = ([x, y, z, p]) => p / (1 + (x-camera[0])**2 + (y-camera[1])**2 + (z-camera[2])**2);
  visible.sort((a,b) => weight(b) - weight(a));
  const cutoff = weight(visible[8]);
  const strongest = visible.slice(0, 8);
  for (const light of strongest) light[3] *= smoothStep((weight(light) / cutoff - 1) * 8);
  return strongest;
}

export function warmRooms(gl) {
  prepainter(gl);
  return linked(gl);
}

export function sharedRooms(gl) {
  const paint = painter(gl, true);
  let parts = [],
    skyFrom, skyTo, ship,
    floor,
    support,
    vertices,
    lastState,
    floorCamera,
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
    const beside = aspect < 1 && actorLanes(state, camera, aspect);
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
      if (beside) mark.avoid = beside;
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
    floor = { ...paint.mount(mesh), picks: mesh.centers.map(([id, at], i) => [id, at, mesh.contacts[4 * i + 3]]), contacts: mesh.contacts, wick: mesh.wick };
    elements = items.filter((el) => mesh.centers.some(([id]) => id === el.dataset.item));
    for (const el of elements) el.dataset.realmFloor = "";
    gl.canvas.dataset.floorModels = JSON.stringify(mesh.centers);
  }
  function actorLanes(state, camera, aspect) {
    return state.actors.flatMap(({ figure, leaving }) => {
      const pose = !leaving && placement.get(figure);
      if (!pose?.point || pose.offscreen) return [];
      const { x, y, z } = pose.home ?? pose.point;
      return [project([x, y, z], camera, aspect)[0]];
    });
  }
  const contacts = new Float32Array(24);
  return {
    mount(rooms) {
      clear();
      const current = rooms.find(r => r.current);
      vertices = current?.part.vertices;
      skyTo = current?.realm ?? -1;
      skyFrom = rooms.find(r => r.departing)?.realm ?? -1;
      ship = null;
      for (const { id, part, phase, offset, realm, vessel } of rooms) {
        const [v,s] = part.moving ?? [0,0];
        const { vertices, strokes } = part;
        if (v || s) parts.push({ ...paint.mount({
          vertices: vertices.subarray(0,v), strokes: strokes.subarray(0,s),
        }), id, phase, offset, realm });
        const body = { ...paint.mount(v || s ? {
          ...part, vertices: vertices.subarray(v), strokes: strokes.subarray(s),
        } : part), id, phase, offset, realm };
        parts.push(body);
        if (vessel) ship = { body, vessel };
      }
    },
    motion(time, drift) {
      if (!ship) return null;
      const deck = floatHull(ship.vessel, time, drift);
      ship.body.matrix = deck.matrix;
      return deck;
    },
    draw(state, stage, data, w, h, time) {
      contacts.fill(0);
      for (const [i, { figure }] of state.actors.slice(0, 6).entries()) {
        const p = placement.get(figure);
        if (p?.point && p.presence > 0.2) contacts.set([p.point.x, p.point.y, p.point.z, 0.72], 4 * i);
      }
      const camera = [...data.subarray(4, 8), data[9], 1 - data[10], 0.5];
      const { cardShot, airShot, shoreShot, combat, shoreWalking } = stage.dataset;
      const showFloor = shoreShot == null && combat == null && shoreWalking == null &&
        !airShot;
      if (showFloor && !state.movingLens && (lastState !== state || size !== w / h)) {
        if (cardShot !== "detail" || lastState?.id !== state.id || size !== w / h) floorCamera = camera;
        placeItems(stage, state, floorCamera, w / h);
      }
      const visible = floor && showFloor;
      const deck = state.deck?.id === state.id ? state.deck : null;
      state.floorPicks = visible ? floor.picks : null;
      if (visible) floor.matrix = deck?.matrix;
      if (visible && deck) state.floorPicks = floor.picks.map(([id,p,size]) => [id,afloat(deck,p),size]);
      if (!visible && !parts.length) return;
      if (visible) {
        const slots = Math.min(floor.contacts.length, 24);
        contacts.set(floor.contacts.subarray(0, slots), 24 - slots);
        if (deck) for (let i = 24-slots; i < 24; i += 4)
          contacts.set(afloat(deck, contacts.subarray(i,i+3)), i);
      }
      const t = state.voyage ? 1 : data[139] ?? 1;
      const skyMix = smoothStep(t);
      state.haze = distanceHaze(state.id, stage.dataset);
      const startHaze = state.departureHaze ?? state.haze;
      for (const part of parts) part.visibility = sceneryVisibility(part.phase, t);
      paint.render(
        visible ? [...parts, floor] : parts,
        camera,
        w,
        h,
        {
          palette: fadePalette(state.departurePaint, state.paint = stagePalette(stage), skyMix),
          astro: state.astro,
          origin: data.subarray(136, 139),
          realm: Math.max(0, skyTo), skyFrom, skyTo, skyMix,
          scenery: !!parts.length,
          contacts,
          haze: startHaze + (state.haze - startHaze) * skyMix,
          time,
          wick: data[31] ? data.subarray(28, 31) : visible && floor.wick ? (deck ? afloat(deck, floor.wick) : floor.wick) : null,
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
