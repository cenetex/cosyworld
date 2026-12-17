import { isVault } from "./portals.mjs";
import { wayside } from "./waysides.mjs";
import { routeSite } from "../realm-scenes.mjs";
import { joinSites, realmPaths, worldOrigin, worldTrails } from "../realm-routes.mjs";
import { noise, samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";
import { theban, bark, foliage, crossingWater } from "../shore-materials.mjs";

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
};
function district(id) {
  if (id.startsWith("greek-")) return "greek";
  if (id.startsWith("elysium-")) return "stars";
  if (/snow-brook|frostpine|highland|solar-/.test(id)) return "alpine";
  return "garden";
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

function trail(kit, road, surface, seed, grade) {
  const { quad } = kit;
  const { points, start, finish } = road;
  wayside(kit, road);
  const roll = samples(seed, road.key)("stones");
  const clearOfJunction = ([x,,z]) => Math.hypot(x-points[0][0], z-points[0][2]) > 3.3 &&
    Math.hypot(x-points.at(-1)[0], z-points.at(-1)[2]) > 3.3;
  const shrine = road.key === "greek-cithaeron-shrine/greek-road-cithaeron-eleusis";
  const dirtRoad = shrine ||
    road.key === "greek-battlefield/greek-polynices-hollow";
  const greek = start === "greek" || finish === "greek";
  const stars = start === "stars" || finish === "stars";
  const gravel = road.key === "belfry/clearing" ? { effect: theban.paving.effect, color: "#77948b" } : greek ? theban.paving : stars ? "#9786bb" : theban.trail;
  const soil = greek ? "#af824e" : stars ? "#5e507a" : "#857158";
  const turf = !stars && (greek || start === "garden" || finish === "garden");
  const verge = stars ? "#5e587b" : turf ? { effect: meadow.effect, color: greek ? "#8a9344" : "#719651" } : "#93a897";
  const clear = p => grade(road, p)[1] >= p[1];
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
    const path = dirt ? theban.trail : gravel;
    if (last) for (let k = 0; k < band.length - 1; k++) {
      const border = Math.abs(k - 4);
      const tint = border > 2 ? verge : border === 2 && !dirt ? soil : path;
      const light = (border === 4 ? 0.78 : 0.91) + 0.16 * roll(i, 5 + k);
      const left = .5 + (k - 4.5) * .28, right = left + .28;
      const uv = tint === verge && turf ? fieldUV : tint === theban.trail ? [[0, left], [0, right], [1, right], [1, left]] : undefined;
      quad(tint, [last[k], last[k + 1], band[k + 1], band[k]], uv, light);
    }
    if (greek && !stars && last && clearOfJunction(p) && clearOfJunction(a)) {
      kerb(quad, last[3], last[2], band[2], band[3], roll(i, -57), clear);
      kerb(quad, last[6], last[7], band[7], band[6], roll(i, 57), clear);
    }
    last = band;
  }
}

function cypress({ cylinder, quad }, x, y, z, h) {
  cylinder(bark, [x, y - 0.64, z], h * 0.35 + 0.64, 0.12, 0.076, undefined, 1, 6);
  const crown = (k, tier) => {
    const a = (k % 7) * Math.PI * 2 / 7 + x + 0.17 * tier;
    const r = [0.052, 0.121, 0.088, 0.051, 0][tier] * h * (1 + 0.29 * Math.sin(a * 4 + tier));
    const v = [0.12, 0.3, 0.57, 0.79, 1][tier];
    const lean = h * (.07 + .04 * Math.sin(z)) * v * v;
    const billow = r * (.33 * Math.sin(a * 3 + z) + .14 * Math.cos(a));
    return [x + r * Math.cos(a) + lean, y + h * v + billow, z + r * Math.sin(a)];
  };
  for (let k = 0; k < 7; k++) for (let i = 0; i < 4; i++) {
    const sun = 0.72 + 0.17 * Math.cos(k * 0.9 + x) + i * 0.09;
    quad(foliage(i < 2 ? "#194543" : "#516f37"),
      [crown(k, i), crown(k + 1, i), crown(k + 1, i + 1), crown(k, i + 1)],
      undefined, [sun * 0.65, sun, sun * 1.21, sun]);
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

const harbors = [
  "piraeus", "aulis", "pagasae", "ajax-landing", "thrace", "troy-beach", "troy", "ship", "scylla",
].map(name => worldOrigin({ id: "greek-" + name, region: { streamed: true } }));
const seaLevel = .18;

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

let atlas;
function survey() {
  const fields = new Map(), roads = new Map(), clear = new Map(), cliffs = new Map();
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
  for (const { from, to, kind, points, sign, link } of corridors()) {
    const mask = new Map();
    const road = { key: from + "/" + to, start: district(from), finish: district(to),
      points: sign > 0 ? points : [...points].reverse() };
    if (kind !== "cliff") roads.set(road.key, road);
    for (const [x, y, z] of points) reserve(mask, x, y, z, .76, 3.7);
    for (const [a, b] of [[from, to], [to, from]]) {
      const route = joinSites(routeSite(a), routeSite(b)), offset = route.origin;
      const count = Math.ceil(route.mark("vale", 0, 0).length * 1.6);
      for (let i = 0; i <= count; i++) {
        const u = i / count, p = route.mark("vale", 0, u);
        const eye = route.camera({ leg: 0, u }, 390, 844, 0.74);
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
      for (const [k, cell] of mask)
        for (const target of targets) merge(target, k, cell.low, cell.high);
    }
    let last;
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i];
      if (last && i + 1 < points.length && Math.hypot(x - last[0], z - last[2]) < 1.28) continue;
      last = points[i];
      const region = district((i * 2 < points.length) === (sign > 0) ? from : to);
      const u = Math.round(x / step), v = Math.round(z / step);
      for (let a = u - reach; a <= u + reach; a++) {
        const d = (a * step - x) ** 2;
        for (let b = v - reach; b <= v + reach; b++) {
          const dist = d + (b * step - z) ** 2;
          const k = key(a, b);
          const cell = fields.get(k);
          const limit = y + Math.max(0, dist - 26) * 0.032;
          if (!cell) fields.set(k, { dist, region, y, limit });
          else {
            if (dist < cell.dist) {
              cell.dist = dist;
              cell.region = region;
              cell.y = y;
            }
            cell.limit = Math.min(cell.limit, limit);
          }
        }
      }
    }
  }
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
  const ids = new Set([...roads.keys()].flatMap(key => key.split("/")).filter(isVault));
  const vaults = [...ids].map(id => worldOrigin(routeSite(id)));
  return { fields, roads, clear, cliffs, districts, cuts, vaults, grade: junction(roads.values()) };
}

export function countryside(joins, origin, seed, approaches = []) {
  atlas ??= survey();
  const { grade, clear } = atlas;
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
  const phases = new Map();
  const roads = joins.map(({ route, phase = 0 }) => {
    const [from, to] = [route.a.id, route.b.id].sort();
    const key = from + "/" + to;
    phases.set(key, phase);
    const fixed = atlas.roads.get(key);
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
  function draw(kit) {
    for (const cell of fields.values()) {
      const { u, v, a, b, y, region } = cell;
      const d = Math.sqrt(cell.dist);
      const blend = smoothStep((d - 6.5) / 18);
      const hill = noise(roll, a * step / 8, b * step / 8);
      const grain = roll(a, b);
      const land = Math.min(cell.limit, y + blend * (2.6 + 9 * hill * hill + 2.6 * grain)) - .42;
      const shore = inlet(a * step, b * step);
      const shelf = mix(-1.14, .46, smoothStep((shore - .59) / .46));
      const h = mix(Math.min(land, shelf), land, smoothStep((shore - 1) / .42));
      cell.point = [u, h, v];
      const [dark, light, far] = colors[region];
      cell.color = dark.map((n, i) =>
        mix(mix(n, light[i], hill * 0.63 + grain * 0.37), far[i], blend));
      cell.tone = 0.72 + 0.39 * grain + 0.11 * hill;
      if (shore < 1.18) {
        const sand = [.78, .64, .42], beach = smoothStep((1.18 - shore) / .25);
        cell.color = cell.color.map((n, i) => mix(n, sand[i], beach));
        cell.sand = true;
        cell.wet = h < seaLevel;
        continue;
      }
      kit.phase?.(cell.phase);
      if (region === "greek" && d > 4.4 && d < 15 && roll(a + 52, b) > 0.91 &&
          !reserved(u - 2, u + 2, h - 0.4, h + 7, v - 2, v + 2)) {
        cypress(kit, u, h, v, 4.1 + 2.1 * grain);
        if (grain > 0.32) cypress(kit, u + 1.06, h - 0.19, v - 0.54, 2.8 + grain);
        cell.tone *= 0.64;
      } else if (d > 9 && d < 26 && roll(a + 26, b) > 0.91 && !reserved(u - 1, u + 1, h, h + 5, v - 1, v + 1))
        grove(kit, u, h, v, region, 1.93 + 3.8 * grain, roll(b, a));
    }
    kit.phase?.(0);
    const surface = ([x, y, z]) => fields.get(key(Math.round(x / step),
      Math.round(z / step)))?.point[1] ?? y;
    for (const road of roads) {
      kit.phase?.(phases.get(road.key));
      trail(kit, road, surface, seed, grade);
      kit.phase?.(0);
    }
    for (const [k, p] of fields) {
      const q = fields.get(k + 1), r = fields.get(k + 65537), s = fields.get(k + 65536);
      if (!q || !r || !s) continue;
      const corners = [p, q, r, s];
      kit.phase?.(p.phase | q.phase | r.phase | s.phase);
      if (corners.some(c => c.wet) && corners.every(c => c.limit > seaLevel + .08)) {
        const water = corners.map(c => [c.u, seaLevel, c.v]);
        const uv = corners.map(c => [.7 * Math.sin(c.a * step / 10), c.b * step / 16]);
        kit.quad(crossingWater, water, uv);
      }
      const grassy = corners.every(c => (c.region === "greek" || c.region === "garden") && !c.sand);
      kit.quad(grassy ? meadow : "#ffffff", corners.map(c => c.point), grassy ? fieldUV : undefined, corners.map(c => c.tone),
        undefined, corners.map(c => c.color));
    }
    kit.phase?.(0);
  }
  const rooms = atlas.vaults.map(point => point.map((v, i) => v - origin[i]));
  const crossesBerth = phases.has("greek-well/wilderness-willowbrook-bridge");
  function clearance(site) {
    if (isVault(site.id)) return;
    const globalMask = site.id === "greek-road-athens-piraeus" || site.id === "solar-practice-court";
    const mask = globalMask ? clear : atlas.districts.get(districtKey(site));
    const greek = site.region.streamed && site.id.startsWith("greek-");
    const shared = sharedPlazas.has(site.id);
    const berth = site.region.id === "theban-coast" && !crossesBerth;
    if (!mask && !greek) return;
    const [x, y, z] = worldOrigin(site).map((v, i) => v - origin[i]);
    const nearby = greek ? rooms.filter(([u, , v]) => Math.abs(u-x) < 24 && Math.abs(v-z) < 26) : [];
    const floor = !site.region.streamed && floorAt(site.region);
    return (l, r, low, high, b, f) => {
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
  function setback(link, offset) {
    const ids = link.key.split("/");
    const nearby = [...atlas.cuts].filter(([id]) =>
      id !== link.key && id.split("/").some(end => ids.includes(end)));
    const { ends, decks, center, halfSpan } = link;
    return (l, r, low, high, b, f) => {
      const u = (l + r - 2 * (offset[0] + center)) / (4 * halfSpan) + .5;
      const foot = ends[Math.round(Math.min(1, Math.max(0, u)) * decks.length)];
      if (high < offset[1] + foot[1] + .095) return false;
      return blocked(l, r, low, high, b, f, clear) || nearby.some(([, mask]) => blocked(l, r, low, high, b, f, mask));
    };
  }
  return { blocked, clearance, crossesBerth, draw, setback };
}
