import { cypress } from "./coast.mjs";
import { berth, onFairway } from "./gangplank.mjs";
import { isVault } from "./portals.mjs";
import { gateway, standing as standsAt } from "./gateways.mjs";
import { wayside } from "./waysides.mjs";
import { routeSite } from "../realm-scenes.mjs";
import { joinSites, joinedStages, realmPaths, worldOrigin, worldTrails } from "../realm-routes.mjs";
import { noise, samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";
import { theban, bark, foliage, crossingWater } from "../shore-materials.mjs";
import { causeway, harbourStone } from "./causeway.mjs";
import { cloudLevel, cloudSea, onTerrace } from "./clouds.mjs";
import { rockTone, scarpHeight, steepForm } from "./scarps.mjs";

const add = (a, b) => a.map((n, i) => n + b[i]);
const mix = (a, b, t) => a + (b - a) * t;
const key = (x, z) => x + z * 65536;
const meadow = { effect: theban.meadow.effect, color: "#ffffff" };
const fieldUV = [-2, 0, -1, 1];
const colors = {
  greek: [[0.25, 0.44, 0.29], [0.86, 0.645, 0.31], [0.46, 0.49, 0.54]],
  garden: [[0.22, 0.46, 0.38], [0.74, 0.745, 0.37], [0.28, 0.45, 0.46]],
  alpine: [[0.58, 0.69, 0.63], [0.82, 0.89, 0.94], [0.39, 0.49, 0.66]],
  stars: [[0.25, 0.21, 0.43], [0.56, 0.38, 0.61], [0.34, 0.31, 0.59]],
  sky: [[0.58, 0.69, 0.63], [0.82, 0.89, 0.94], [0.39, 0.49, 0.66]],
};
function district(id) {
  if (id.startsWith("greek-")) return "greek";
  if (id.startsWith("elysium-")) return "stars";
  if (id.startsWith("solar-")) return "sky";
  if (/snow-brook|frostpine|highland/.test(id)) return "alpine";
  return "garden";
}

function landscape(id) {
  if (!id.startsWith("greek-")) return;
  if (routeSite(id).region.id === "theban-coast") return "fields";
  if (/argos/.test(id)) return "fields";
  if (/mycenae|tauris|scythia|delphi|ion-court|oeta|cithaeron|trachis/.test(id)) return "ridge";
  if (/farm|press|acharnae|colonus|argive|argolid|pherae|eleusis|grove/.test(id)) return "fields";
  if (/underworld|aether/.test(id)) return "river";
  if (/battlefield|hollow|grave|camp/.test(id)) return "wild";
  if (/athens|assembly|acropolis|city-road|argos|corinth|susa|troezen|piraeus|civic|gate/.test(id)) return "town";
  return "coast";
}

function olive({ beam, rock }, x, y, z, size, grain) {
  const root = [x, y-.44, z], fork = [x+.17*size, y+.71*size, z];
  beam(bark,root,fork,.21*size);
  for (let i=0; i<3; i++) {
    const a = grain*6+i*2.1;
    const p = [x+.56*size*Math.cos(a),y+size*(1.26+i*.19),z+.47*size*Math.sin(a)];
    beam(bark,fork,p,.1*size);
    rock(foliage(["#425d42","#71863e","#9baf62"][i]),p,[1.54*size,1.08*size,1.4*size],undefined,1,a);
  }
}

function vineyard({ quad }, x, y, z, east, grain) {
  const p = (u,v,b=0) => [x+step*u,mix(y,east,u)+v,z+b];
  for (const u of [.04,.9])
    quad(theban.oak,[p(u,-.3),p(u+.033,-.3),p(u+.033,1.07),p(u,1.04)]);
  for (let i=0;i<4;i++) {
    const u=i*.25, tip=.89+.22*Math.sin(i+grain*7);
    const leaf = foliage(i%2 ? "#70903f" : "#4e783a");
    quad(leaf,[p(u,.39),p(u+.25,.46),p(u+.25,tip),p(u,1)],undefined,[.56,.76,1.06,1.24]);
    quad(leaf,[p(u,1),p(u+.25,tip),p(u+.25,.91,-.36),p(u,.93,-.34)],undefined,1.18);
    const end=p(u+.09,.26,.04);
    quad("#6c3858",[p(u,.62,.04),p(u+.17,.58,.04),end,end]);
  }
}

function hillsideHome({ quad, box }, x, y, z, grain) {
  const h = 1.36 + grain*.98;
  box(theban.lime,[x,y+h/2-.63,z],[2.42,h+1.26,1.86]);
  const a = [x-1.36,y+h,z+1.05], b = [x+1.36,y+h,z+1.05], top=[x,y+h+.56,z+1.05];
  quad(theban.lime,[a,b,top,top],undefined,.78);
  for (const end of [a,b]) {
    const back = p=>[p[0],p[1],p[2]-2.11];
    quad(theban.roof,[end,top,back(top),back(end)]);
    const u = x + .44*(end[0]-x);
    box("#543743",[u,y+h-.61,z+.94],[.43,.66,.07]);
    box(theban.clay,[u,y+h-.24,z+1.03],[.64,.093,.31]);
  }
}

function roadside({ quad, rock }, [x, y, z], r, dry) {
  if (r < 0.2) {
    const size = 0.14 + r * 1.32;
    rock(dry ? theban.crag : "#717862", [x, y - 0.012, z], [size, size * 0.72, size * 0.9], undefined, 1, x);
    return;
  }
  const grass = dry ? ["#687435", "#a6a33e", "#d3b54c"] : ["#395e48", "#669449", "#9fac55"];
  const h = 0.13 + r * 0.23;
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.4 + r * 5;
    const width = .034 + .018 * Math.cos(i * 1.7), dx = Math.cos(angle), dz = Math.sin(angle);
    const bow = .68 + .38 * Math.sin(x + i);
    const tip = [x + h * bow * dx, y + h * (1.04 - .56 * bow), z + h * bow * dz];
    quad(grass[i % 3], [
      [x, y - 0.056, z],
      [x + 0.07 * dx - dz * width, y + h * 0.52, z + 0.07 * dz + dx * width],
      tip, [x + 0.09 * dx + dz * width, y + h * 0.44, z + 0.09 * dz - dx * width],
    ], undefined, [0.48, 0.89, 1.4, 0.78]);
  }
  if (r < 0.68) return;
  const petals = r > 0.91 ? "#fff4bc" : dry ? "#ec633e" : "#d1a0f1";
  const top = y + h * 1.31;
  quad("#526636", [[x, y - 0.04, z], [x + 0.02, y - 0.04, z], [x + 0.05, top, z], [x + 0.03, top, z]]);
  const petal = (a, s) => [x + 0.04 + s * Math.cos(a), top + s * Math.sin(a), z + s * Math.cos(a + r)];
  quad("#ffc753", [0, 1, 2, 3].map(i => {
    const p = petal(Math.PI * i / 2, .032);
    p[2] += .017;
    return p;
  }));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + x;
    quad(petals, [petal(a, 0), petal(a - 0.54, 0.058), petal(a, 0.081), petal(a + 0.54, 0.058)],
      undefined, [0.67, 0.98, 1.32, 0.93]);
  }
}

function junction(roads) {
  const strip = new Map();
  for (const road of roads) for (const point of road.points) {
    const [x, , z] = point;
    const sample = { point, road };
    for (let i = Math.floor(x - 2.5); i <= x + 2.5; i++)
      for (let j = Math.floor(z - 2.5); j <= z + 2.5; j++) {
        const k = key(i, j);
        if (!strip.has(k)) strip.set(k, []);
        strip.get(k).push(sample);
      }
  }
  return (road, point) => {
    const [x, y, z] = point;
    const nearby = strip.get(key(Math.floor(x), Math.floor(z)));
    if (!nearby) return point;
    let h = y;
    for (const { point: [a, b, c], road: other } of nearby) {
      if (other === road || y - b > 1) continue;
      const d = Math.hypot(x - a, z - c);
      h = Math.min(h, mix(b - 0.024, y, smoothStep((d - 1.25) / 1.25)));
    }
    return [x, h, z];
  };
}

function kerb(quad, a, b, c, d, wear, clear) {
  const length = Math.hypot(a[0] - d[0], a[2] - d[2]);
  if (length < .18 || wear < .14 || Math.max(a[1] - b[1], d[1] - c[1]) > .12) return;
  const inset = .015 / length;
  const section = (u, v, height) => a.map((n, i) =>
    mix(mix(n, d[i], u), mix(b[i], c[i], u), v) + (i === 1 ? height : 0));
  if (!clear(section(.5, .45, .29))) return;
  const h = .022 + wear * .023;
  const edge = (u, v) => [
    section(u, .012, -.016), section(v, .1, h),
    section(v, .71 + .11 * wear, h - .006), section(u, .94, -.024),
  ];
  const near = edge(inset, 2 * inset), far = edge(1 - inset, 1 - 2 * inset);
  const stone = wear < .35 ? theban.crag : theban.masonry;
  const sun = .77 + wear * .23;
  for (let i = 0; i < 3; i++)
    quad(stone, [near[i], near[i + 1], far[i + 1], far[i]], undefined,
      i === 1 ? [sun, sun * .87, sun * .96, sun * 1.08] : .68);
  quad(stone, near, undefined, .61);
  quad(stone, far, undefined, .61);
}

// Only a road card is a road. A walk between two other places crosses the land
// itself, with no path laid down; walkways over the clouds and the star bridges
// of Elysium are what there is to walk on, and the Long Walls keep their road.
const roadCard = id => /(^|-)road(-|$)|crossroads/.test(id);
function drawnRoad({ key, start, finish }) {
  if ([start, finish].some(d => d === "sky" || d === "stars")) return true;
  return key === "greek-athens/greek-road-potters-lane" || key.split("/").some(roadCard);
}

// Where no road is laid, the walk goes over the field itself: a strip of the
// field's own ground, coloured as the cells it crosses, carries the feet.
function sward(kit, road, fields, grade, staged, ends = [road.points[0], road.points.at(-1)]) {
  const { points } = road;
  const joined = joinedStages(...road.key.split("/"));
  const cell = ([x, , z]) => fields.get(key(Math.round(x / step), Math.round(z / step)));
  // On each stage its own floor shows: the strip sinks just under it there.
  const sink = ([x, , z]) => .085 * Math.max(...ends.map(e =>
    smoothStep((8 - Math.hypot(x - e[0], z - e[2])) / 2.5)));
  let last, lastCells;
  for (const [i, p] of points.entries()) {
    // On a stage's own ground its floor carries the feet: the strip keeps
    // well under it there, so the two never fight over the same surface.
    const low = sink(p);
    const a = points[i - 1] ?? p, b = points[i + 1] ?? p;
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz) || 1;
    const extend = !i ? -0.23 : i === points.length - 1 ? 0.23 : 0;
    const at = (d, h) => {
      const vertex = [p[0] + (extend * dx - d * dz) / length, p[1] + h, p[2] + (extend * dz + d * dx) / length];
      return Math.abs(d) < .4 ? vertex : grade(road, vertex);
    };
    if (joined) {
      // Two stages side by side share one paved floor across the gap.
      const floor = [at(-2.8, -.06 - low), at(-.35, -.012 - low), at(.35, -.012 - low), at(2.8, -.06 - low)];
      if (last) for (let k = 0; k < floor.length - 1; k++)
        kit.quad(theban.paving, [last[k], last[k + 1], floor[k + 1], floor[k]], undefined, .95);
      last = floor;
      continue;
    }
    const band = [at(-1.6, -.05 - low), at(-1.1, -.012 - low), at(-.35, -.007 - low), at(.35, -.007 - low), at(1.1, -.012 - low), at(1.6, -.05 - low)];
    const cells = band.map(cell);
    if (last) for (let k = 0; k < band.length - 1; k++) {
      const corners = [last[k], last[k + 1], band[k + 1], band[k]];
      const from = [lastCells[k], lastCells[k + 1], cells[k + 1], cells[k]];
      // Where two stages meet, the walk runs over their own paved ground, which
      // the field lies below, rather than over a strip of field.
      if (corners.some(staged) && corners.some((c, n) => from[n] && c[1] - from[n].point[1] > .12)) {
        kit.quad(theban.paving, corners, undefined, .95);
        continue;
      }
      const grassy = from.every(c => c && (c.region === "greek" || c.region === "garden") && !c.sand);
      kit.quad(grassy ? meadow : "#ffffff", corners, grassy ? fieldUV : undefined,
        from.map(c => c?.tone ?? 1), undefined, from.map(c => c?.color ?? [.54, .58, .27]));
    }
    last = band;
    lastCells = cells;
  }
}

function trail(kit, road, surface, seed, grade) {
  const { quad } = kit;
  const { points, start, finish } = road;
  if (!road.at) wayside(kit, road);
  const roll = samples(seed, road.key)("stones");
  const clearOfJunction = ([x,,z]) => Math.hypot(x-points[0][0], z-points[0][2]) > 3.3 &&
    Math.hypot(x-points.at(-1)[0], z-points.at(-1)[2]) > 3.3;
  const shrine = road.key === "greek-cithaeron-shrine/greek-road-cithaeron-eleusis";
  const dirtRoad = shrine ||
    road.key === "greek-battlefield/greek-polynices-hollow";
  const greek = start === "greek" || finish === "greek";
  const stars = start === "stars" || finish === "stars";
  const river = /greek-(aether|underworld)/.test(road.key);
  const gravel = river ? "#3a4765" : road.key === "belfry/clearing" ? { effect: theban.paving.effect, color: "#77948b" } : greek ? theban.paving : stars ? "#9786bb" : theban.trail;
  const soil = greek ? "#af824e" : stars ? "#5e507a" : "#857158";
  const turf = !stars && (greek || start === "garden" || finish === "garden");
  const verge = stars ? "#5e587b" : turf ? { effect: meadow.effect, color: greek ? "#8a9344" : "#719651" } : "#93a897";
  const clear = p => grade(road, p)[1] >= p[1];
  // A long Greek road between towns is paved only near each town; out in the
  // country it is a worn track, as country roads were.
  const along = [0];
  for (let i = 1; i < points.length; i++)
    along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  const total = along.at(-1);
  // The walled road into Athens and the walkways to the Solar Temple stay built.
  const built = road.key === "greek-athens/greek-road-potters-lane" || start === "sky" || finish === "sky";
  const country = greek && !stars && !river && !dirtRoad && !built && total > 45;
  const outside = i => country && Math.min(along[i], total - along[i]) > 7.5;
  let last;
  for (const [i, p] of points.entries()) {
    const a = points[i - 1] ?? p, b = points[i + 1] ?? p;
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz) || 1;
    const extend = !i ? -0.23 : i === points.length - 1 ? 0.23 : 0;
    const distance = Math.hypot(p[0]-points[0][0], p[2]-points[0][2]);
    const shoulder = shrine ? smoothStep((4-distance)/1.8) : 0;
    const at = (d, h) => {
      h -= shoulder * smoothStep((d-.55)/1.4) * .84;
      const vertex = [
        p[0] + (extend * dx - d * dz) / length, p[1] + h,
        p[2] + (extend * dz + d * dx) / length,
      ];
      return Math.abs(d) < .4 ? vertex : grade(road, vertex);
    };
    const bank = d => {
      const corner = at(d, -1.14);
      corner[1] = Math.min(corner[1], surface(corner) - 0.5);
      return corner;
    };
    if (!stars && clearOfJunction(p)) for (const side of [-1, 1]) {
      if (roll(i, side * 19) > 0.52 + 0.25 * Math.sin(i * 0.51)) continue;
      const chance = roll(i, 21 * side);
      const d = 1.67 + 0.43 * chance;
      const root = at(side * d, -0.089 - 0.08 * chance);
      if (!atlas.cliffs.has(key(Math.floor(root[0]), Math.floor(root[2]))) && clear([root[0], root[1] + 0.56, root[2]]))
        roadside(kit, root, roll(i, 22 * side), greek);
    }
    const band = [
      bank(-3.3), at(-2.18, -0.18), at(-1.38 - 0.25 * roll(i), -0.058),
      at(-1.1 - 0.09 * roll(i, 1), -0.012), at(-0.33, -0.007), at(0.37, -0.007),
      at(1.1 + 0.09 * roll(i, 2), -0.012), at(1.38 + 0.25 * roll(i, 3), -0.058),
      at(2.18, -0.18), bank(3.3),
    ];
    const dirt = dirtRoad && distance < 6;
    const track = outside(i) && (!i || outside(i - 1));
    const path = dirt || track ? theban.trail : gravel;
    if (last) for (let k = 0; k < band.length - 1; k++) {
      const border = Math.abs(k - 4);
      const worn = track && (k === 3 || k === 5);
      const tint = river ? (border > 1 ? "#253553" : path) : border > 2 || (track && border === 2) ? verge :
        worn ? "#98894f" : border === 2 && !dirt ? soil : path;
      const light = (border === 4 ? 0.78 : 0.91) + 0.16 * roll(i, 5 + k);
      const left = .5 + (k - 4.5) * .28, right = left + .28;
      // Where the road runs high above the land, its outer bank is a stone embankment, not a wall of turf.
      const fall = border === 4 && Math.max(last[k + (k ? 0 : 1)][1] - last[k + (k ? 1 : 0)][1],
        band[k + (k ? 0 : 1)][1] - band[k + (k ? 1 : 0)][1]) > 1.1;
      const face = fall ? theban.crag : tint;
      const uv = face === verge && turf ? fieldUV : face === theban.trail ? [[0, left], [0, right], [1, right], [1, left]] : undefined;
      quad(face, [last[k], last[k + 1], band[k + 1], band[k]], uv, fall ? 0.82 + 0.12 * roll(i, 5 + k) : light);
    }
    if (greek && !stars && last && !track && clearOfJunction(p) && clearOfJunction(a)) {
      kerb(quad, last[3], last[2], band[2], band[3], roll(i, -57), clear);
      kerb(quad, last[6], last[7], band[7], band[6], roll(i, 57), clear);
    }
    last = band;
  }
}

function grove({ cylinder, quad, rock }, x, y, z, region, h, roll) {
  if (roll < 0.43) {
    rock(region === "greek" ? theban.crag : "#627469", [x, y, z], [h * 0.84, h * 0.78, h], undefined, 1, x);
    return;
  }
  const slim = region === "greek" || region === "alpine";
  const [shade, light] = (region === "stars" ? ["#473565", "#885a96"] :
    slim ? ["#1a383e", "#576f44"] : ["#265446", "#98a542"]).map(foliage);
  cylinder(bark, [x, y - .72, z], h * .69 + .72, .17, .08, undefined, 1, 5);
  for (let i = 0; i < 3; i++) {
    const azimuth = i * 2.4 + x;
    const drift = h * (slim ? .026 : .104) * (i === 2 ? .32 : 1);
    const wind = h * (.014 + .007 * Math.cos(z)) * i * i;
    const cx = x + wind + drift * Math.sin(azimuth), cz = z + drift * Math.cos(azimuth);
    const base = y + h * (slim ? .24 + .21 * i : .39 + .13 * i);
    const radius = h * (slim ? .18 : .244) * (1 - (slim ? .21 : .08) * i);
    const foot = [x, base - .04 * h, z], top = [cx, base + h * (slim ? .38 : .32), cz];
    const ring = Array.from({ length: 6 }, (_, k) => {
      const a = k * Math.PI / 3 + azimuth;
      const r = radius * (.91 + .22 * Math.cos(a * 5 + z) + .15 * Math.cos(a));
      const point = (width, rise) => [cx + width * Math.cos(a), base + h * rise, cz + width * Math.sin(a)];
      return [point(r, .052 * Math.sin(a * 3 + x) + .03 * Math.cos(a)), point(r * (slim ? .55 : .85), .21 + .026 * Math.sin(a * 4))];
    });
    for (let k = 0; k < ring.length; k++) {
      const [a, d] = ring[k], [b, c] = ring[(k + 1) % ring.length];
      const bright = .89 + .16 * Math.sin(azimuth - k) + i * .08;
      quad(shade, [foot, foot, b, a], undefined, .51);
      quad(shade, [a, b, c, d], undefined, [.6, .73, bright, bright]);
      quad(light, [d, c, top, top], undefined, [bright, bright, 1.2, 1.2]);
    }
  }
}

const harbors = [...realmPaths.values()].flatMap(({ from, to }) => {
  const moored = berth(from, to), site = moored && { id: moored.dock, region: { streamed: true } };
  if (!moored || !/^(greek|hoppycat)-/.test(moored.dock) || moored.dock === "greek-harbor") return [];
  const dock = worldOrigin(site), [x, , z] = moored.offset;
  return [moored.pier ? [dock[0] + x, dock[1], dock[2] + z + 13] : dock];
}).concat(["ship", "scylla"].map(name => worldOrigin({ id: "greek-" + name, region: { streamed: true } })));
const seaLevel = .18;
export const dryGround = (h, shore) =>
  shore >= 1.18 && Math.abs(h - seaLevel) < .16 ? seaLevel + .16 : h;

function stepping({ rock }, { key, points }, seed) {
  const roll = samples(seed, key)("mere");
  let run = .5;
  for (let i = 1; i < points.length; i++) {
    const [a, b, c] = points[i - 1], [x, y, z] = points[i];
    const length = Math.hypot(x - a, z - c);
    for (; run < length; run += .72) {
      const t = run / length, top = b + (y - b) * t, n = i * 17 + Math.round(run * 9);
      rock("#8a8298", [a + (x - a) * t + .2 * (roll(n) - .5), (top - .08) / 2, c + (z - c) * t],
        [.62 + .28 * roll(n + 1), top + .14, .46 + .2 * roll(n + 2)], undefined, .85 + .3 * roll(n + 3), roll(n + 4) * 6);
    }
    run -= length;
  }
}

function inlet(x, z) {
  let edge = Infinity;
  for (const [u, , v] of harbors) {
    const across = x - u, inland = z - v + 11;
    if (Math.abs(across) > 24 || Math.abs(inland) > 17) continue;
    const radius = Math.hypot(across / 16, inland / 11.4);
    edge = Math.min(edge, radius + .047 * Math.sin(.48 * x + .28 * z) + .032 * Math.cos(.61 * z));
  }
  return edge;
}

const step = 2.5;
const reach = 14;
function* corridors() {
  yield* worldTrails();
  for (const { from, to, kind } of realmPaths.values()) {
    if (kind !== "cliff") continue;
    const route = joinSites(routeSite(from), routeSite(to));
    yield { from, to, kind, link: route.link.key, sign: 1, points: route.paths[0].points.map(p => add(p, route.origin)) };
  }
}

const sharedPlazas = new Set([
  "greek-pagasae", "greek-scylla", "greek-thrace",
  "greek-festival", "greek-ajax-landing", "greek-aether", "greek-aether-reeds",
]);
const districtKey = site => site.region.streamed ? site.id : site.region.id;
const floors = new WeakMap();

function floorAt(region) {
  if (floors.has(region)) return floors.get(region);
  const heights = new Map();
  for (const leg of region.paths.keys()) {
    const count = Math.ceil(region.mark("vale", leg, 0).length * 3);
    for (let i = 0; i <= count; i++) {
      const { x, y, z } = region.mark("vale", leg, i / count);
      for (let a = Math.floor(x - 1.5); a <= x + 1.5; a++)
        for (let b = Math.floor(z - 1); b <= z + 1; b++) {
          const k = key(a, b), range = heights.get(k);
          if (!range) heights.set(k, [y, y]);
          else {
            range[0] = Math.min(range[0], y);
            range[1] = Math.max(range[1], y);
          }
        }
    }
  }
  floors.set(region, heights);
  return heights;
}

const roadId = ({ key, at }) => at ? key + "/" + at : key;
let atlas, mapping;
function chart() {
  try {
    mapping ??= survey();
    const { done, value } = mapping.next();
    if (done) atlas = value;
  } catch (error) {
    mapping = null;
    throw error;
  }
}
function mapped() {
  while (!atlas) chart();
  return atlas;
}
export async function surveyLand(breathe) {
  while (!atlas) {
    chart();
    await breathe();
  }
}
function* survey() {
  const fields = new Map(), roads = new Map(), clear = new Map(), cliffs = new Map(), walks = new Map();
  // How high land may stand under each camera's line to the walk.
  const sights = new Map();
  function sightline(x, y, z) {
    for (let a = Math.floor(x - 1.6); a <= x + 1.6; a++)
      for (let b = Math.floor(z - 1.6); b <= z + 1.6; b++) {
        const k = key(a, b);
        sights.set(k, Math.min(sights.get(k) ?? Infinity, y));
      }
  }
  const districts = new Map(), cuts = new Map();
  function merge(mask, k, low, high) {
    const cell = mask.get(k);
    if (cell) {
      cell.low = Math.min(cell.low, low);
      cell.high = Math.max(cell.high, high);
    } else mask.set(k, { low, high });
  }
  function reserve(mask, x, y, z, radius, head) {
    for (let a = Math.floor(x - radius); a <= x + radius; a++) {
      for (let b = Math.floor(z - radius); b <= z + radius; b++) {
        merge(mask, key(a, b), y + .11, y + head);
      }
    }
  }
  const filmed = new Set();
  for (const { from, to, kind, points, sign, link, voyage, at, floor } of corridors()) {
    yield;
    const startLand = landscape(at ?? from), endLand = landscape(at ?? to);
    const mask = new Map();
    const road = { key: from + "/" + to, start: district(at ?? from), finish: district(at ?? to),
      points: sign > 0 ? points : [...points].reverse(), ...((voyage || floor) && { voyage: true }), ...(at && { at }) };
    if (kind !== "cliff") roads.set(roadId(road), road);
    if (!floor) for (const [x, y, z] of points) {
      reserve(mask, x, y, z, .76, 3.7);
      if (kind !== "cliff") reserve(walks, x, y, z, .76, 3.7);
    }
    const film = from + "/" + to, shown = at && (filmed.has(film) || !filmed.add(film));
    if (!shown) for (const [a, b] of [[from, to], [to, from]]) {
      const route = joinSites(routeSite(a), routeSite(b)), offset = route.origin;
      const count = Math.ceil(route.mark("vale", 0, 0).length * 1.6);
      for (let i = 0; i <= count; i++) {
        const u = i / count, p = route.mark("vale", 0, u);
        const side = at && route.cuts.filter(cut => u >= cut).length;
        if (route.road && route.cuts.filter(cut => u >= cut).length === 1) continue;
        if (at && !route.open[side] && !routeSite(!side ? a : b).region.streamed) continue;
        const eye = route.camera({ leg: 0, u }, 390, 844, 0.74);
        // Wider screens frame the walk from other spots; keep land under those
        // lines too.
        for (const lens of [eye, route.camera({ leg: 0, u }, 1280, 850, 0.74), route.camera({ leg: 0, u }, 960, 680, 0.69)])
          for (let j = 0; j <= 16; j++) {
            const t = j / 16;
            sightline(mix(p.x, lens[0], t) + offset[0], mix(p.y, lens[1], t) + offset[1] - .55, mix(p.z, lens[2], t) + offset[2]);
          }
        for (let j = 0; j <= 16; j++) {
          const t = j / 16;
          reserve(mask, mix(p.x, eye[0], t) + offset[0], p.y + offset[1],
            mix(p.z, eye[2], t) + offset[2], 0.83, eye[1] - p.y + 2.1);
        }
      }
    }
    if (kind === "cliff") {
      cuts.set(link, mask);
      for (const [k, cell] of mask) merge(cliffs, k, cell.low, cell.high);
    } else {
      const targets = [clear];
      const sites = [from, to];
      if (kind === "gangway" && (from === "greek-harbor" || from === "greek-piraeus")) sites.push("pond");
      for (const id of sites) {
        const k = districtKey(routeSite(id));
        if (!districts.has(k)) districts.set(k, new Map());
        targets.push(districts.get(k));
      }
      // A walk through a gate leaves the gate's own building standing: it passes
      // through the opening, and the gate's planks belong there when it is shut.
      const gated = gateway(from, to);
      const [gx, , gz] = gated ? worldOrigin(routeSite(gated.place)) : [];
      const frame = gated && ((k) => {
        const a = ((k % 65536) + 65536) % 65536, u = a > 32768 ? a - 65536 : a;
        const b = Math.round((k - u) / 65536);
        return Math.abs(u + .5 - gx - (gated.x ?? 0)) < 5.9 && b + .5 > gz + gated.z - 3.6 && b + .5 < gz + gated.z + 3.6;
      });
      for (const [k, cell] of mask) {
        if (frame?.(k)) continue;
        for (const target of targets) merge(target, k, cell.low, cell.high);
      }
    }
    let last;
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i];
      if (last && i + 1 < points.length && Math.hypot(x - last[0], z - last[2]) < 1.28) continue;
      last = points[i];
      const first = (i * 2 < points.length) === (sign > 0);
      const region = district(at ?? (first ? from : to));
      const form = first ? startLand : endLand;
      const u = Math.round(x / step), v = Math.round(z / step);
      for (let a = u - reach; a <= u + reach; a++) {
        const d = (a * step - x) ** 2;
        for (let b = v - reach; b <= v + reach; b++) {
          const dist = d + (b * step - z) ** 2;
          const k = key(a, b);
          const cell = fields.get(k);
          const limit = y + Math.max(0, dist - 26) * 0.032;
          const cone = y + Math.max(0, Math.sqrt(dist) - 2.4) * 2.4;
          if (!cell) fields.set(k, { dist, region, y, limit, cone, form });
          else {
            if (dist < cell.dist) {
              cell.dist = dist;
              cell.region = region;
              cell.form = form;
              cell.y = y;
            }
            cell.limit = Math.min(cell.limit, limit);
            cell.cone = Math.min(cell.cone, cone);
          }
        }
      }
    }
  }
  yield;
  for (const { from, to } of realmPaths.values()) {
    if (!berth(from, to)) continue;
    const route = joinSites(routeSite(from), routeSite(to));
    const count = Math.ceil(route.mark("vale", 0, 0).length * 1.6);
    for (const [id, [x, y, z]] of [[from, route.shift], [to, [0, 0, 0]]]) {
      const k = districtKey(routeSite(id)), [a, b, c] = worldOrigin(routeSite(id));
      if (!districts.has(k)) districts.set(k, new Map());
      for (let i = 0; i <= count; i++) {
        const p = route.mark("vale", 0, i / count);
        reserve(districts.get(k), p.x - x + a, p.y - y + b, p.z - z + c, .5, 1.9);
      }
    }
  }
  yield;
  for (const id of ["greek-jocasta-rooms", "ruby-high-cafeteria", "ruby-high-courtyard"]) {
    const [x, y, z] = worldOrigin(routeSite(id));
    for (let a = Math.floor((x - 5.3) / step); a <= Math.ceil((x + 5.3) / step); a++)
      for (let b = Math.floor((z - 5.7) / step); b <= Math.ceil((z + 7.5) / step); b++) {
        const cell = fields.get(key(a, b));
        if (cell) {
          cell.limit = Math.min(cell.limit, y);
          cell.dist = 0;
        }
      }
  }
  const native = new Set();
  for (const { from } of realmPaths.values()) {
    const site = routeSite(from), { region } = site;
    if (region.streamed || native.has(region)) continue;
    native.add(region);
    const [a, h, b] = worldOrigin(site);
    for (const leg of region.paths.keys()) {
      const count = Math.ceil(region.mark("vale", leg, 0).length);
      for (let i = 0; i <= count; i++) {
        const p = region.mark("vale", leg, i / count);
        const u = Math.round((p.x + a) / step), v = Math.round((p.z + b) / step);
        for (let x = u - 2; x <= u + 2; x++) for (let z = v - 2; z <= v + 3; z++) {
          const cell = fields.get(key(x, z));
          if (cell) {
            cell.limit = Math.min(cell.limit, p.y + h);
            cell.dist = 0;
          }
        }
      }
    }
  }
  const [quayX, quayY, quayZ] = worldOrigin(routeSite("greek-harbor"));
  for (let x = Math.floor((quayX - 4.4) / step); x <= Math.ceil((quayX + 9) / step); x++)
    for (let z = Math.floor((quayZ - 4.86) / step); z <= Math.ceil((quayZ + 4.2) / step); z++) {
      const cell = fields.get(key(x, z));
      if (cell) {
        cell.limit = Math.min(cell.limit, quayY);
        cell.dist = 0;
      }
    }
  const ids = new Set([...roads.values()].flatMap(road => road.key.split("/")).filter(isVault));
  const vaults = [...ids].map(id => worldOrigin(routeSite(id)));
  const solar = new Set([...realmPaths.values()].flatMap(({ from, to }) => [from, to]).filter(id => id.startsWith("solar-")));
  const terraces = [...solar].map(id => worldOrigin(routeSite(id)));
  const views = [...new Set([...realmPaths.values()].flatMap(({ from, to }) => [from, to]))]
    .filter(id => id.startsWith("greek-") && routeSite(id).region.streamed).map(id => worldOrigin(routeSite(id)));
  const stages = views
    .reduce((grid, point) => {
      // Each stage is filed in every 32-unit square it could reach.
      for (let a = Math.floor((point[0] - 12) / 32); a <= Math.floor((point[0] + 12) / 32); a++)
        for (let b = Math.floor((point[2] - 12) / 32); b <= Math.floor((point[2] + 12) / 32); b++) {
          const k = key(a, b);
          grid.set(k, [...grid.get(k) ?? [], point]);
        }
      return grid;
    }, new Map());
  // Thebes keeps its gentle Boeotian ground around the city; the scarps rise
  // only further out, toward Cithaeron.
  const thebes = [];
  {
    const id = [...realmPaths.values()].flatMap(({ from, to }) => [from, to])
      .find(id => routeSite(id).region.id === "theban-coast");
    const site = id && routeSite(id), base = site && worldOrigin(site);
    if (site) for (const leg of site.region.paths.keys())
      for (let i = 0; i <= 12; i++) {
        const p = site.region.mark("vale", leg, i / 12);
        thebes.push([p.x + base[0], p.y + base[1], p.z + base[2]]);
      }
  }
  return { fields, roads, clear, cliffs, walks, sights, stages, views, thebes, districts, cuts, vaults, terraces, grade: junction(roads.values()) };
}

let heights = {};
export function solarTerraces() {
  return mapped().terraces;
}

export function countryside(joins, origin, seed, approaches = [], aloftView = false) {
  const { grade, clear } = mapped();
  const fields = new Map(), roll = samples(seed, "country")("uplands");
  function sample([x, , z], phase = 0) {
    const i = Math.round(x / step), j = Math.round(z / step);
    for (let a = i - reach; a <= i + reach; a++)
      for (let b = j - reach; b <= j + reach; b++) {
        const k = key(a, b), existing = fields.get(k);
        if (existing) {
          existing.phase &= phase;
          continue;
        }
        const cell = atlas.fields.get(k);
        if (cell) fields.set(k, { ...cell, a, b, u: a * step, v: b * step, phase });
      }
  }
  for (const point of approaches) sample(point, point.phase);
  const phases = new Map(), hidden = new Set();
  const halves = joins.flatMap(join => join.route?.link?.cut && !join.half
    ? [join.route.a.id, join.route.b.id].map(half => ({ ...join, half })) : [join]);
  const roads = halves.map(({ route, half, phase = 0, unseen }) => {
    const [from, to] = [route.a.id, route.b.id].sort();
    const key = from + "/" + to;
    phases.set(key, phase);
    if (unseen) hidden.add(key);
    const fixed = atlas.roads.get(half ? key + "/" + half : key);
    if (fixed) return fixed;
    const points = route.paths[0].points.map(p => add(p, route.origin));
    if (route.a.id !== from) points.reverse();
    return { key, points, start: district(from), finish: district(to) };
  }).sort((a, b) => a.key.localeCompare(b.key));
  for (const road of roads) {
    let last;
    for (const p of road.points) {
      if (!last || Math.hypot(p[0] - last[0], p[2] - last[2]) >= 1 || p === road.points.at(-1)) {
        sample(p, phases.get(road.key));
        last = p;
      }
    }
  }

  function reserved(left, right, low, high, back, front, mask) {
    for (let i = Math.floor(left); i <= right; i++)
      for (let j = Math.floor(back); j <= front; j++) {
        const k = key(i, j), cell = (mask ?? clear).get(k);
        if (!mask && atlas.cliffs.has(k)) return true;
        if (cell && high > cell.low && low < cell.high) return true;
      }
    return false;
  }
  function blocked(left, right, low, high, back, front, mask) {
    const [x, y, z] = origin;
    return reserved(left + x, right + x, low + y, high + y, back + z, front + z, mask);
  }
  const { terraces } = atlas;
  const level = terraces.length ? cloudLevel(terraces) : 0;
  // Seen from the Solar Temple, the land around it falls away into the cloud
  // sea. Other places keep their land; no road joins them to the terraces
  // except the long walks that leave Cloud Landing.
  function aloft(u, v) {
    if (!aloftView || !terraces.length) return 0;
    const air = terraces.reduce((d, [x, , z]) => Math.min(d, Math.hypot(u - x, v - z)), Infinity);
    return smoothStep((62 - air) / 22);
  }
  // Greek land stays low inside and just around each stage, so scarps never
  // rise through a room's floor.
  function onStage(u, v) {
    let near = 0;
    for (const [x, , z] of atlas.stages.get(key(Math.floor(u / 32), Math.floor(v / 32))) ?? []) {
      const ex = Math.max(0, Math.abs(u - x) - 6.5), ez = Math.max(0, z - 7 - v, v - z - 6.5);
      near = Math.max(near, 1 - smoothStep(Math.hypot(ex, ez) / 4.5));
    }
    return near;
  }
  function skyCap(u, v) {
    let cap = Infinity;
    for (const [x, y, z] of atlas.views) {
      const back = z - v;
      if (back < 4 || back > 60) continue;
      const aside = Math.max(0, Math.abs(u - x - .9) - 3 - .45 * back);
      cap = Math.min(cap, y + 2.25 + .18 * back + 1.6 * aside);
    }
    return cap;
  }
  function sightCap(u, v) {
    let cap = Infinity;
    for (let a = Math.floor(u - 2.6); a <= u + 2.6; a++)
      for (let b = Math.floor(v - 2.6); b <= v + 2.6; b++) cap = Math.min(cap, atlas.sights.get(key(a, b)) ?? Infinity);
    return cap;
  }
  function riseOf({ form, dist }, u, v, a, b) {
    const d = Math.sqrt(dist), blend = smoothStep((d - 6.5) / 18);
    const hill = noise(roll, u / 11, v / 11), grain = roll(a, b);
    if (!form || form === "wild" || form === "river") return blend * (3.4 + 6.8 * hill * hill + .72 * noise(roll, u / 6, v / 6));
    const high = form === "ridge", cultivated = form === "fields";
    const fold = .5 + .5 * Math.cos((u + v*.56)/4.7 + 3.1*hill);
    const crest = smoothStep((d-4.7)/(high ? 11 : 15));
    const slope = crest * ((high ? 5.6 : 2.8) + (high ? 6.4 : 2.1)*fold + 4*hill);
    const ledge = Math.floor(slope) + smoothStep((slope%1-.42)*3.3);
    return high ? slope + crest*grain*1.61 : mix(slope,ledge,cultivated ? .88 : .54);
  }
  const isSteep = c => c?.region === "greek" && steepForm(c.form);
  // Greek scarp heights come from the shared atlas alone, never from which
  // cells this view happens to hold, so ground stays put when roads change.
  if (heights.seed !== seed) heights = { seed, raw: new Map(), settled: new Map() };
  const { raw, settled } = heights;
  function scarpAt(a, b) {
    const k = key(a, b);
    if (raw.has(k)) return raw.get(k);
    const c = atlas.fields.get(k);
    let h = null;
    if (isSteep(c)) {
      const u = a * step, v = b * step;
      // Stages and harbour shores keep the gentle land they were laid out on.
      const city = atlas.thebes.reduce((d, [x, , z]) => Math.min(d, Math.hypot(u - x, v - z)), Infinity);
      const keep = Math.max(onStage(u, v), 1 - smoothStep((inlet(u, v) - 1.4) / 1.2), 1 - smoothStep((city - 18) / 14));
      const cap = Math.min(c.cone, sightCap(u, v));
      h = Math.min(skyCap(u, v),
        mix(scarpHeight(roll, c.form, u, v, Math.sqrt(c.dist), c.y, cap), Math.min(c.limit, c.y + riseOf(c, u, v, a, b)), keep));
    }
    raw.set(k, h);
    return h;
  }
  const ring = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  // A cell may stand only a little above its second-highest neighbour, so
  // walls stay and lone needles between camera lines go.
  function scarp(a, b) {
    const k = key(a, b);
    if (settled.has(k)) return settled.get(k);
    const h = scarpAt(a, b);
    const near = ring.map(([i, j]) => scarpAt(a + i, b + j)).filter(n => n != null).sort((p, q) => q - p);
    const out = h == null || near.length < 2 ? h : Math.min(h, near[1] + 3);
    settled.set(k, out);
    return out;
  }
  const slopeAt = (a, b) => Math.max(0, ...ring.slice(0, 4).map(([i, j]) => scarp(a + i, b + j))
    .filter(n => n != null).map(n => Math.abs(n - scarp(a, b)) / step));
  function* steps(kit) {
    let count = 0;
    for (const cell of fields.values()) {
      if (++count % 64 === 0) yield;
      const { u, v, a, b, y, region } = cell;
      cell.steep = isSteep(cell);
      const d = Math.sqrt(cell.dist);
      const blend = smoothStep((d - 6.5) / 18);
      const hill = noise(roll, u / 11, v / 11);
      const grain = roll(a, b);
      const rise = cell.steep ? scarp(a, b) - y : riseOf(cell, u, v, a, b);
      const land = (cell.steep ? y + rise : Math.min(cell.limit, y + rise)) - .42;
      const shore = inlet(a * step, b * step);
      const shelf = mix(-1.14, .46, smoothStep((shore - .59) / .46));
      cell.sky = aloft(u, v);
      const h = dryGround(mix(mix(Math.min(land, shelf), land, smoothStep((shore - 1) / .42)), level - 10, cell.sky), shore);
      // Greek ground is nudged off the lattice so scarps don't run in rows.
      const jitter = cell.steep ? 1.1 : cell.sky ? 0 : .8;
      cell.point = [u + jitter * (roll(a + 101, b) - .5), h, v + jitter * (roll(a, b + 101) - .5)];
      const [dark, light, far] = colors[region];
      cell.color = dark.map((n, i) =>
        mix(mix(n, light[i], hill * 0.63 + grain * 0.37), far[i], blend));
      if (cell.form === "fields") {
        const tint = Math.floor((u+v*.24)/7.5)%2 ? [.93,.69,.26] : [.46,.63,.28];
        cell.color = cell.color.map((n,i)=>mix(n,tint[i],.63*(1-blend)));
      }
      if (cell.form === "ridge") {
        const exposure = smoothStep((rise-.66)/3);
        cell.color = cell.color.map((n,i)=>mix(n,[.51,.47,.55][i],exposure*.76));
      }
      cell.tone = 0.83 + 0.16 * grain + 0.11 * hill;
      if (shore < 1.18) {
        const sand = [.78, .64, .42], beach = smoothStep((1.18 - shore) / .25);
        cell.color = cell.color.map((n, i) => mix(n, sand[i], beach));
        cell.sand = true;
        cell.wet = h < seaLevel;
        continue;
      }
    }
    for (const cell of fields.values()) {
      if (++count % 256 === 0) yield;
      if (!cell.steep || cell.sand) continue;
      cell.slope = slopeAt(cell.a, cell.b);
      cell.color = rockTone(cell.color, cell.slope, cell.u, cell.v);
    }
    for (const [k, cell] of fields) {
      if (++count % 64 === 0) yield;
      const { u, v, a, b, region, sand } = cell;
      if (cell.sky > .02 || cell.slope > 1.25) continue;
      if (sand && cell.wet && cell.form === "coast" && cell.dist>63 && roll(a,b+21)>.968 && !reserved(u-3,u+4,-1,5,v-3,v+3) && !onFairway(id => worldOrigin(routeSite(id)), u, v)) {
        kit.phase?.(cell.phase);
        const height=1.41+2.69*roll(b,a);
        kit.rock("#536a80",[u,-.19,v],[4.22,height*1.82,3.16],undefined,1,a);
        kit.rock("#6c858d",[u+1.74,-.14,v],[2.93,height,2.24],undefined,1,b);
      }
      if (sand || cell.form === "river" || !atlas.fields.has(k + 1) || !atlas.fields.has(k - 65536) || !atlas.fields.has(k - 65535)) continue;
      const h = cell.point[1], d = Math.sqrt(cell.dist), grain = roll(a,b);
      const hasCypress = region === "greek" && d > 4.4 && d < 15 && roll(a + 52, b) > 0.91 &&
          !reserved(u - 2, u + 2, h - 0.4, h + 7, v - 2, v + 2);
      if (hasCypress) cell.tone *= 0.64;
      if (!fields.has(k + 1) || !fields.has(k - 65536) || !fields.has(k - 65535)) continue;
      kit.phase?.(cell.phase);
      if (cell.form === "fields" && d > 5.7 && d < 18 && !hasCypress &&
          !reserved(u-2,u+3,h-1,h+4,v-2,v+2)) {
        const east = fields.get(k+1).point[1];
        if (b%3 && Math.abs(east-h)<1.18) vineyard(kit,u,h,v,east,grain);
        else if (!(a%2)) olive(kit,u,h,v,.94+grain*.34,grain);
      } else if (cell.form==="town" && d>7 && d<19 && grain>.68 && !hasCypress &&
          !reserved(u-2,u+2,h-2,h+4,v-2,v+2)) {
        hillsideHome(kit,u,h,v,grain);
      } else if (hasCypress) {
        cypress(kit, u, h, v, 4.1 + 2.1 * grain);
        if (grain > 0.32) {
          const east = fields.get(k + 1).point[1], north = fields.get(k - 65536).point[1];
          const root = h + ((east - h) * 1.06 + (north - h) * .54) / step;
          cypress(kit, u + 1.06, root, v - 0.54, 2.8 + grain);
        }
      } else if (d > 9 && d < 26 && roll(a + 26, b) > 0.91 && !reserved(u - 1, u + 1, h, h + 5, v - 1, v + 1))
        grove(kit, u, h, v, region, 1.93 + 3.8 * grain, roll(b, a));
    }
    kit.phase?.(0);
    const surface = ([x, y, z]) => fields.get(key(Math.round(x / step),
      Math.round(z / step)))?.point[1] ?? y;
    let aloftSea = aloftView;
    const over = p => onTerrace(terraces, p, -.3);
    const staged = p => onStage(p[0], p[2]) > .99;
    // Over a harbour inlet's water, off the floor of either stage the walk joins.
    const onEnd = (ends, [x, , z]) => ends.some(([u, , v]) =>
      Math.abs(x - u - .9) < 6.6 && z - v < 3.5 && v - z < 3.3);
    // Runs of a walk, split where test changes; neighbouring runs share their end point.
    const split = (points, test) => {
      const runs = [];
      for (const p of points) {
        const here = test(p);
        if (runs.at(-1)?.on !== here) runs.push({ on: here, points: runs.length ? [runs.at(-1).points.at(-1)] : [] });
        runs.at(-1).points.push(p);
      }
      return runs.filter(run => run.points.length > 1);
    };
    for (const road of roads) {
      yield;
      // A voyage between two docks is sailed: the sea between them stays open water.
      if (road.voyage || hidden.has(road.key)) continue;
      kit.phase?.(phases.get(road.key));
      const sky = [road.start, road.finish].filter(d => d === "sky").length;
      const stars = [road.start, road.finish].filter(d => d === "stars").length;
      if (stars === 1) {
        // A star bridge belongs to Elysium: past Elysium's own ground the walk
        // goes on over the field, as any walk that is no road does.
        const home = road.start === "stars" ? road.points[0] : road.points.at(-1);
        const starry = p => Math.hypot(p[0] - home[0], p[2] - home[2]) < 24 &&
          fields.get(key(Math.round(p[0] / step), Math.round(p[2] / step)))?.region === "stars";
        for (const run of split(road.points, starry)) {
          const part = { ...road, points: run.points };
          if (run.on) trail(kit, part, surface, seed, (_, p) => grade(road, p));
          else sward(kit, part, fields, grade, staged);
        }
        kit.phase?.(0);
        continue;
      }
      if (sky === 1 && !aloftView) {
        // Seen from the land, the long walk up to Cloud Landing crosses that land.
        sward(kit, road, fields, grade, staged);
        kit.phase?.(0);
        continue;
      }
      if (!drawnRoad(road)) {
        // What stands along the way still stands there, on the land itself.
        if (!road.at) wayside(kit, road);
        // Where the walk leaves a harbour stage over the water, it goes out
        // along a stone mole on piers, not over a strip of ground in the sea.
        const ends = [road.points[0], road.points.at(-1)];
        const afloat = p => inlet(p[0], p[2]) < 1.02 && !onEnd(ends, p);
        const mere = road.key.split("/").indexOf("pond");
        const bank = mere < 0 ? null : ends[mere];
        const wading = p => bank && Math.hypot(p[0] - bank[0], p[2] - bank[2]) < 13;
        for (const run of split(road.points, p => wading(p) ? "stones" : afloat(p))) {
          const part = { ...road, points: run.points };
          if (run.on === "stones") stepping(kit, part, seed);
          else if (run.on) causeway(kit, part, seed, p => onEnd(ends, p), level, surface, harbourStone);
          else sward(kit, part, fields, grade, staged, ends);
        }
        kit.phase?.(0);
        continue;
      }
      if (aloftView && sky) {
        // Over the sunken land a walk becomes a causeway; on solid ground it
        // crosses the field itself. Neighbouring runs share their end point.
        aloftSea = true;
        const both = road.start === road.finish;
        const runs = [];
        for (const p of road.points) {
          const aloftHere = both || aloft(p[0], p[2]) > .15;
          if (runs.at(-1)?.aloft !== aloftHere) runs.push({ aloft: aloftHere, points: runs.length ? [runs.at(-1).points.at(-1)] : [] });
          runs.at(-1).points.push(p);
        }
        for (const run of runs) {
          if (run.points.length < 2) continue;
          const part = { ...road, points: run.points };
          if (run.aloft) causeway(kit, part, seed, over, level, surface);
          else if (both) trail(kit, part, surface, seed, (_, p) => grade(road, p));
          else sward(kit, part, fields, grade, staged);
        }
      } else trail(kit, road, surface, seed, grade);
      kit.phase?.(0);
    }
    yield;
    if (aloftSea) cloudSea(kit, { terraces, seed });
    for (const [k, p] of fields) {
      if (++count % 64 === 0) yield;
      const q = fields.get(k + 1), r = fields.get(k + 65537), s = fields.get(k + 65536);
      if (!q || !r || !s) continue;
      const corners = [p, q, r, s];
      if (corners.every(c => c.sky > .98)) continue;
      kit.phase?.(p.phase | q.phase | r.phase | s.phase);
      if (corners.some(c => c.wet) && corners.every(c => c.limit > seaLevel + .08)) {
        const water = corners.map(c => [c.u, seaLevel, c.v]);
        const uv = corners.map(c => [.7 * Math.sin(c.a * step / 10), c.b * step / 16]);
        kit.quad(crossingWater, water, uv);
      }
      const cliff = (p.form==="ridge" || p.steep) && Math.max(...corners.map(c=>c.point[1])) - Math.min(...corners.map(c=>c.point[1])) > 1.45;
      const grassy = !cliff && corners.every(c => (c.region === "greek" || c.region === "garden") && !c.sand);
      // Alternate the split of steep quads so their creases don't line up.
      // Alternate the split of each quad so creases and ink edges don't line up.
      const [u0, v0, u1, v1] = fieldUV, square = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const turn = roll(p.a, p.b + 7) > .5;
      if (turn) {
        corners.push(corners.shift());
        square.push(square.shift());
      }
      kit.quad(grassy ? meadow : cliff ? { ...theban.crag, color: "#ffffff" } : "#ffffff", corners.map(c => c.point), grassy ? (turn ? square : fieldUV) : undefined, corners.map(c => c.tone),
        undefined, corners.map(c => c.color));
    }
    kit.phase?.(0);
  }
  function draw(kit) {
    const work = steps(kit);
    while (!work.next().done);
  }
  const rooms = atlas.vaults.map(point => point.map((v, i) => v - origin[i]));
  function clearance(site) {
    if (isVault(site.id)) return;
    const globalMask = site.id === "greek-road-athens-piraeus" || site.id === "solar-practice-court";
    const mask = globalMask ? clear : atlas.districts.get(districtKey(site));
    const greek = site.region.streamed && site.id.startsWith("greek-");
    const shared = sharedPlazas.has(site.id);
    const berth = site.region.id === "theban-coast";
    if (!mask && !greek) return;
    const [x, y, z] = worldOrigin(site).map((v, i) => v - origin[i]);
    const nearby = greek ? rooms.filter(([u, , v]) => Math.abs(u-x) < 24 && Math.abs(v-z) < 26) : [];
    const floor = !site.region.streamed && floorAt(site.region);
    const stands = standsAt(site.id);
    return (l, r, low, high, b, f) => {
      if (stands.some(([west, east, back, front]) => l >= x + west && r <= x + east && b >= z + back && f <= z + front)) return false;
      if (site.id === "forest-cottage" && f < z - .41 && b >= z - 4.25) return false;
      if (site.id === "greek-road-scythia" && b >= z-.32 && high <= y+.66 && low >= y+.44) return false;
      if (berth && l >= x - 4.6 && r <= x + 6 && b >= z - 5.2 && f <= z + 4.7) return false;
      for (const [u, h, v] of nearby)
        if (l < u+4.6 && r > u-4.6 && b < v+3.4 && f > v-4.8 && high > h+.62 && low < h+5.8) return true;
      const outskirts = greek && (l > x + 3 || r < x - 3 || b > z - 2.5);
      if ((shared || outskirts) && high > y + .66 &&
          (blocked(l, r, low, high, b, f, clear) || blocked(l, r, low, high, b, f, atlas.cliffs))) return true;
      if (!mask) return false;
      if (!floor && !site.id.startsWith("greek-") &&
          (l > x + 6 || r < x - 6 || f < z - 7 || b > z + 5))
        return blocked(l, r, low, high, b, f);
      if (site.id === "willows-thicket" && r < x + 6 && high - low < .002 && Math.abs(high - y - .65) < .002) return false;
      if (!blocked(l, r, low, high, b, f, mask)) return false;
      if (floor && high - low < .32) {
        for (let a = Math.floor(l - x); a <= r - x; a++)
          for (let c = Math.floor(b - z); c <= f - z; c++) {
            const range = floor.get(key(a, c));
            if (range && high >= y + range[0] - .16 && low <= y + range[1] + .16) return false;
          }
      }
      return true;
    };
  }
  const nearest = (ends, x, z) => {
    const close = ends.filter(p => Math.abs(p[0] - x) < .8 && Math.abs(p[2] - z) < 1.2);
    return close.length ? close.reduce((a, b) => b[1] > a[1] ? b : a) : ends.reduce((best, p) =>
      Math.hypot(p[0] - x, p[2] - z) < Math.hypot(best[0] - x, best[2] - z) ? p : best);
  };
  function setback(link, offset) {
    const ids = link.key.split("/");
    const nearby = [...atlas.cuts].filter(([id]) =>
      id !== link.key && id.split("/").some(end => ids.includes(end)));
    const { ends, decks, center, halfSpan } = link;
    return (l, r, low, high, b, f) => {
      const u = (l + r - 2 * (offset[0] + center)) / (4 * halfSpan) + .5;
      // A stair of flights doubles back, so its foot is the nearest point of the walk, not the one across.
      const foot = link.flights ? nearest(ends, (l + r) / 2 - offset[0], (b + f) / 2 - offset[2])
        : ends[Math.round(Math.min(1, Math.max(0, u)) * decks.length)];
      if (high < offset[1] + foot[1] + .095) return false;
      return blocked(l, r, low, high, b, f, clear) || nearby.some(([, mask]) => blocked(l, r, low, high, b, f, mask));
    };
  }
  // Only the walking corridors, without the camera lines: what a terrace
  // floor must still give way to.
  const walkway = (l, r, low, high, b, f) => blocked(l, r, low, high, b, f, atlas.walks);
  return { blocked, clearance, draw, steps, setback, walkway };
}
