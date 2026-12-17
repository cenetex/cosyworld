import { modelFamily } from "./stage-cast.mjs";
import { voidSeed } from "./void-models.mjs";
import { sculpted } from "./render/stage-figures.mjs";
import cast from "./shared-cast.json" with { type: "json" };
import { forestHeight, smoothStep as smooth } from "./landscape/surfaces.mjs";
import { mix } from "./math.mjs";

const playableIds = new Set(cast.avatars.map(a => a.id));
export const playable = id => playableIds.has(id);

const fateIds = new Set(cast.fates.map(a => a.id));
export const companyRig = id => id.startsWith("greek-") || fateIds.has(id) || !!modelFamily(id) || voidSeed(id) != null || sculpted(id);

export function pondRig(id) {
  if (playable(id) || id === "keeper") return id;
  return id === "moth" ? "pip" : null;
}

export function sceneRig(id, company) {
  const visitor = company || id === "boardyai" || sculpted(id);
  return pondRig(id) ?? (visitor && companyRig(id) ? id : null);
}

const landing = [-5.42, -1.98];

function position(leg, t) {
  if (!leg) {
    const z = mix(7.02, landing[1], t);
    return [-0.7 - 4.72 * smooth((7.02 - z) / 6.33), z];
  }
  if (t < 0.24)
    return [
      landing[0] - 0.57 * smooth((t - 0.13) / 0.11),
      mix(landing[1], 0.48, t / 0.24),
    ];
  if (t < 0.6) return [mix(-5.99, -10.03, (t - 0.24) / 0.36), 0.48];
  return [
    -10.03 - 0.64 * smooth((t - 0.6) / 0.12),
    mix(0.48, -4.32, (t - 0.6) / 0.4),
  ];
}

function routePoint(leg, u, id) {
  const [x, z] = position(leg, u);
  const platform =
    smooth((-z - 0.23) / 1.73) * (leg ? 1 - smooth(u / 0.22) : 1);
  const yard = leg ? smooth((-z - 2.06) / 2.22) : 0;
  if (id === "vale") return [x + 1.57 * platform - 1.07 * yard, z];
  if (id === "keeper") {
    const bench = smooth((-z - 0.58) / 1.4) * platform;
    const lane = leg ? 1.08 * yard : 0.7 * (1 - smooth(u / 0.29));
    return [x + lane - 2.34 * bench, z - 0.67 * bench];
  }
  const corner = leg
    ? smooth((u - 0.14) / 0.13) * (1 - smooth((u - 0.56) / 0.14))
    : 0;
  const lane =
    1.14 + (leg ? 0 : 0.38 * (1 - smooth(u / 0.26))) - 0.52 * platform;
  return [x - lane * (1 - corner) * (1 - yard), z + corner * 1.14];
}

function survey(leg, id) {
  const points = [];
  let length = 0;
  for (let i = 0; i <= 96; i++) {
    const [x, z] = routePoint(leg, i / 96, id);
    if (i) length += Math.hypot(x - points[i - 1].x, z - points[i - 1].z);
    points.push({ x, z, length });
  }
  return { points, length };
}

const heights = { vale: 1.78, moth: 1.69, keeper: 1.97 };
const maiden = "greek-ismene";
export function actorHeight(id) {
  if (playable(id)) return id === "ada" ? 1.43 : heights.vale;
  if (Object.hasOwn(heights, id)) return heights[id];
  if (id === maiden) return 1.7;
  if (id === "greek-antigone") return 1.66;
  if (id === "greek-creon" || id.endsWith("-guard")) return 1.84;
  return 1.74;
}
const legs = [0, 1].map((leg) =>
  Object.fromEntries(Object.keys(heights).map((id) => [id, survey(leg, id)])),
);
export const travelMs = 9000;
export function walkMs(path, leg) {
  const length = path?.mark?.("vale", leg, 0)?.length;
  if (!Number.isFinite(length)) return travelMs;
  if (length <= 29) return Math.min(5600, Math.max(1600, Math.round(600 + 175 * length)));
  return Math.round(5600 + (travelMs - 5600) * (1 - Math.exp((29 - length) / 60)));
}
export const placement = new WeakMap();
const residentMarks = new WeakMap();

function path(track, u) {
  const { length, points } = track;
  const d = length * Math.max(0, Math.min(1, u));
  let lo = 0,
    hi = points.length - 1;
  while (hi - lo > 1) {
    const k = (lo + hi) >> 1;
    if (points[k].length < d) lo = k;
    else hi = k;
  }
  const a = points[lo],
    b = points[hi];
  const f = (d - a.length) / (b.length - a.length);
  return [mix(a.x, b.x, f), mix(a.z, b.z, f)];
}

export function footfall(leg, u, companion = false) {
  return mark(companion ? "moth" : "vale", leg, u);
}
export function groupClose(w, h, floor) {
  return smooth((1.29 - w / (h * floor * 1.16)) / 0.67);
}

export function mark(id, leg, u, close = 0, escort = false) {
  const track = legs[leg][id];
  function lane(t) {
    let [x, z] = path(track, t);
    if (escort) {
      const bend = (a, b) => Math.sin(Math.PI * Math.max(0, Math.min(1, (t - a) / (b - a))));
      if (!leg && id === "keeper") {
        x += .67 * bend(0, .8);
        z -= .92 * bend(0, .8);
      }
      if (leg && id === "keeper") x += .89 * bend(.32, 1);
      if (leg && id === "moth") z -= 1.06 * bend(.66, 1);
    }
    const platform = leg ? 1 - smooth(t / 0.18) : smooth((t - 0.73) / 0.25);
    const pond = leg ? 0 : 1 - smooth(t / 0.22);
    const offset = id === "moth" ? 0.19 : id === "keeper" ? -0.19 : 0;
    const yard = leg ? smooth((t - 0.74) / 0.26) : 0;
    const side = id === "keeper" ? -0.31 : id === "vale" ? 0.09 : 0;
    return [
      x +
        close * (pond * offset + yard * side - 0.365 * (x + 5.805) * platform),
      z,
    ];
  }
  const [x, z] = lane(u);
  const [ax, az] = lane(u - 0.031);
  const [bx, bz] = lane(u + 0.031);
  const y = forestHeight(x, z);
  return {
    x,
    y,
    z,
    heading: Math.atan2(bx - ax, bz - az),
    length: track.length,
  };
}

export function progress(t, reverse) {
  const hold = 0.043,
    ramp = 0.113;
  const v = Math.max(0, Math.min(t, 1 - t) - hold);
  const edge = Math.min(1, v / ramp);
  const distance =
    (edge ** 3 * (1 - 0.5 * edge) * ramp + Math.max(0, v - ramp)) /
    (1 - 2 * hold - ramp);
  return t < 0.5 === reverse ? 1 - distance : distance;
}

export function shoreFloor(height) {
  return (
    0.48 +
    0.13 * smooth((height - 400) / 190) +
    0.13 * smooth((height - 590) / 160)
  );
}

const cameras = [
  [-0.24, 1.12, 10.17, -0.025],
  [-5.76, 1.91, 1.39, 0.022],
  [-10.39, 1.82, -0.96, 0.009],
];

export function shoreCamera(position) {
  const leg = position < 1 ? 0 : 1;
  const u = Math.min(1, Math.max(0, position - leg));
  const track = legs[leg].vale;
  const span = Math.min(0.087, u, 1 - u);
  const [px, pz] = path(track, u);
  const [ax, az] = path(track, u - span),
    [bx, bz] = path(track, u + span);
  const x = (ax + 2 * px + bx) * 0.25,
    z = (az + 2 * pz + bz) * 0.25;
  const a = cameras[leg],
    b = cameras[leg + 1];
  const bend = Math.sin(Math.PI * u);
  return [
    mix(a[0], b[0], u) + (leg ? 0.36 : 0.68) * bend,
    mix(a[1], b[1], u) + 0.43 * bend,
    z +
      mix(a[2] - track.points[0].z, b[2] - track.points.at(-1).z, u) +
      bend * 1.43 +
      (leg ? 1.46 * smooth(u / 0.18) * (1 - smooth((u - 0.25) / 0.35)) : 0),
    mix(a[3], b[3], u) - bend * 0.15 + bend * (x - mix(a[0], b[0], u)) * 0.071,
  ];
}

export function cameraBeat(leg, u) {
  const open = leg ? 0.055 : 0.075,
    close = 0.955;
  const t = Math.min(1, Math.max(0, (u - open) / (close - open)));
  const edge = Math.min(t, 1 - t),
    ramp = 0.085;
  const distance =
    (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
  return t < 0.5 ? distance : 1 - distance;
}

export function frameCamera(camera, w, h, floor, trip) {
  const frame = Math.min(1, Math.max(0.55, floor * 1.16)) * h;
  const narrow = smooth((1.56 - w / frame) / 0.88);
  if (h < 460)
    camera = [
      camera[0],
      camera[1] - 0.15 * smooth((460 - h) / 70),
      camera[2],
      camera[3],
    ];
  if (!narrow) return camera;
  const { leg, u } = trip;
  const pond = leg ? 0 : 1 - smooth(u / 0.63);
  const station = leg ? 1 - smooth(u / 0.56) : smooth((u - 0.52) / 0.48);
  const a = footfall(leg, u),
    b = footfall(leg, u, true);
  const close = groupClose(w, h, floor);
  const x = camera[0] - (0.82 + 1.25 * close) * pond * narrow;
  const steps = leg ? 1 - smooth(u / 0.18) : smooth((u - 0.78) / 0.22);
  const yard = leg ? smooth((u - 0.78) / 0.22) : 0;
  const z =
    camera[2] +
    narrow * (0.86 + 2.25 * station - 0.24 * pond) -
    close * (2.21 * steps + 0.87 * yard);
  const aim =
    (a.x + b.x) / 2 -
    0.74 * station +
    0.18 * pond -
    close * (0.1 * pond + 0.21 * yard) +
    (leg ? 0.535 * smooth((u - 0.62) / 0.38) : 0);
  const yaw = Math.atan2(aim - x, z - (a.z + b.z) / 2);
  return [
    x,
    camera[1] +
      narrow * (0.49 + 0.26 * station - 0.3 * pond) -
      close * (0.39 * steps + 0.36 * yard),
    z,
    mix(camera[3], yaw, narrow),
  ];
}

export function projectFoot(point, camera, w, h, floor) {
  const frame = Math.min(1, Math.max(0.55, floor * 1.16)) * h;
  const portrait = smooth(1.35 - w / frame);
  const focal = mix(1.02, 0.58, portrait) * frame * (camera[4] ?? 1);
  const horizon = mix(
    0.405 - 0.055 * smooth((camera[2] - 8) / 4.42),
    0.492,
    portrait,
  );
  const skyline = frame * horizon + h * (camera[5] ?? 0);
  const yaw = camera[3];
  const dx = point.x - camera[0],
    dz = point.z - camera[2];
  const side = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const depth = dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const divisor = Math.abs(depth) < 1e-4 ? (depth < 0 ? -1e-4 : 1e-4) : depth;
  const x = side / divisor,
    y = (point.y - camera[1]) / divisor;
  return {
    left: w * 0.5 + focal * x,
    top: skyline - focal * y,
    depth,
    pixels: focal / divisor,
    projection: [focal / w, focal / h, 1 - skyline / h],
    yaw,
    ray: [x, y, 1 / divisor],
  };
}

export function exchangeCamera(base, a, b, w, h, floor, shoulder, amount) {
  const span = Math.hypot(b.x - a.x, b.z - a.z);
  const single = !shoulder && w < h && span > .6;
  const mid = single ? b : { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2 };
  const arc = Math.atan2(mid.x - base[0], base[2] - mid.z);
  const wide = shoulder ? smooth((span - .87) / 1.15) : 0;
  const angle = shoulder ? Math.sign(b.x - a.x) * mix(w < h ? .82 : .70, w < h ? .46 : .26, wide) : 0;
  const radius = Math.hypot(base[0] - mid.x, base[2] - mid.z);
  const range = shoulder ? mix(1.37, 2.48, wide) : single ? 1.85 : Math.max(1.85, span * 1.28);
  const yaw = mix(arc, angle, amount);
  const distance = mix(radius, range, amount);
  const camera = [
    mid.x - distance * Math.sin(yaw), base[1],
    mid.z + distance * Math.cos(yaw), mix(base[3], angle, amount),
  ];
  const lens = projectFoot(mid, camera, w, h, floor);
  const extent = span * .5;
  const nearest = 1 - extent * Math.abs(Math.sin(angle)) / range;
  camera[3] -= wide * amount * Math.sin(angle) * Math.cos(angle) * (extent / range) ** 2;
  const width = shoulder ? (span * Math.cos(angle) + .53) / nearest : single ? 1.03 : span + .92;
  const pixels = Math.min(h * (shoulder ? mix(.56, .5, wide) : .7), w / width);
  const line = h * (shoulder ? mix(h < 460 ? .49 : .36, w < h ? .365 : .29, wide) : h < 560 ? .34 : .3);
  const horizon = lens.top + (mid.y - base[1]) * lens.pixels;
  camera[1] = mix(base[1], mid.y + (line - horizon) / pixels, amount);
  camera[4] = mix(1, pixels * range / (lens.projection[0] * w), amount);
  return camera;
}

export function clearRoute(stage) {
  for (const el of stage.querySelectorAll("[data-grounded]")) {
    delete el.dataset.traversing;
    delete el.dataset.offering;
    delete el.dataset.grounded;
    delete el.dataset.shoreExtra;
    for (const key of ["x", "y", "scale", "depth", "presence"])
      el.style.removeProperty("--foot-" + key);
    placement.delete(el);
    residentMarks.delete(el);
  }
}

function backRow(region, at, rect, floor, close) {
  const { width, height } = rect;
  const camera = region.camera(at, width, height, floor);
  const front = ["vale", "keeper", "moth"].map(id => region.mark(id, at.leg, at.u, close));
  const project = p => projectFoot(p, camera, width, height, floor);
  const xs = front.map(p => project(p).left).sort((a,b) => a - b);
  const depth = .96, c = Math.cos(camera[3]), s = Math.sin(camera[3]);
  const base = project({ ...front[0], x: front[0].x + depth*s, z: front[0].z - depth*c });
  xs.unshift(Math.max(0, xs[0] - 1.8 * base.pixels));
  xs.push(Math.min(width, xs.at(-1) + 1.8 * base.pixels));
  return () => {
    let gap = 1;
    for (let i = 2; i < xs.length; i++)
      if (xs[i] - xs[i-1] > xs[gap] - xs[gap-1]) gap = i;
    const mid = (xs[gap] + xs[gap-1]) / 2;
    xs.splice(gap, 0, mid);
    const shift = (mid - base.left) / base.pixels;
    return [depth*s + shift*c, -depth*c + shift*s];
  };
}

function seatGuests(guests, standing, { site, region }, width, height, floor) {
  if (!guests.length) return;
  const rest = region.camera(site, width, height, floor);
  const home = region.mark("vale", site.leg, site.u);
  const project = p => projectFoot(p, rest, width, height, floor);
  const base = project(home);
  const occupied = standing.map(({ point, radius }) => {
    const { left, pixels } = project(point);
    return [left - pixels * radius, left + pixels * radius];
  }).sort(([a], [b]) => a - b);
  const inset = Math.min(12, width * .016);
  const gaps = [];
  let start = inset;
  for (const [left, right] of [...occupied, [width - inset, width]]) {
    if (left > start) gaps.push({ start, span: left - start, count: 0 });
    start = Math.max(start, right);
  }
  if (!gaps.length) gaps.push({ start: inset, span: width - 2 * inset, count: 0 });
  const room = gap => gap.span / (gap.count + 1);
  for (let i = 0; i < guests.length; i++)
    gaps.reduce((a, b) => room(a) > room(b) ? a : b).count++;
  let index = 0;
  for (const gap of gaps) for (let i = 0; i < gap.count; i++) {
    const cell = gap.span / gap.count;
    const lo = gap.start + cell * i;
    const heightM = Math.min(1.78, cell / (.8 * base.pixels));
    const half = .4 * heightM * base.pixels;
    const preferred = width * (.38 + .57 * (index + .5) / guests.length);
    const center = Math.max(lo + half, Math.min(lo + cell - half, preferred));
    const offset = (center - base.left) / base.pixels;
    residentMarks.set(guests[index++], {
      x: home.x + offset * Math.cos(rest[3]), y: home.y,
      z: home.z + offset * Math.sin(rest[3]), heightM,
    });
  }
}

export function advance(state, trip, camera, floor, t, rect, cast) {
  const { width, height, left, top } = rect;
  const area = cast.getBoundingClientRect();
  const x0 = area.left + area.width * 0.5 - left,
    y0 = area.top - top;
  const at = state.site;
  const moving = trip && t < 1;
  const rigged = new Set(
    state.actors.filter(({ id }) => sceneRig(id, false)).map(({ figure }) => figure),
  );
  const guests = [...cast.children].filter(
    el => el.dataset.avatar && !rigged.has(el),
  );
  const standing = [];
  const lanes = ["moth", "keeper"].filter(lane => !state.actors.some(a => a.id === lane || (lane === "keeper" && a.id === "boardyai")));
  const traveler = state.traveler ?? "vale";
  const close = groupClose(width, height, floor);
  let next = 0, extra;
  for (const { figure, id, pose } of state.actors) {
    if (!sceneRig(id, false)) continue;
    const lead = id === traveler;
    const guest = (playable(id) || sculpted(id)) && !lead;
    const seat = guest ? next++ : -1;
    const lane = lead ? "vale" : id === "boardyai" ? "keeper" : guest ? lanes[seat] ?? "vale" : id;
    if (figure.hasAttribute("data-shore-extra")) delete figure.dataset.shoreExtra;
    const walking =
      moving &&
      (lead || id === trip.companion || (trip.from.has(id) && pose === "walk"));
    const leg = walking ? trip.leg : at.leg;
    const beat =
      walking && !lead ? Math.max(0, (t - 0.028) / 0.972) : t;
    const u = walking
      ? progress(state.region.paths[leg].follow ? t : beat, trip.reverse)
      : at.u;
    const point = state.region.mark(lane, leg, u, close, walking && !lead);
    if (seat >= lanes.length) {
      extra ??= backRow(state.region, at, rect, floor, close);
      const [dx, dz] = extra();
      point.x += dx;
      point.z += dz;
      if (state.region.id === "reflected-shore") point.y = forestHeight(point.x, point.z);
    }
    if (guests.length) standing.push({
      point: walking ? state.region.mark(lane, at.leg, at.u, close) : point,
      radius: id === "moth" ? .86 : .5,
    });
    const target = projectFoot(point, camera, width, height, floor);
    const metres = actorHeight(id);
    const scale = (target.pixels * metres) / (height * 0.52 * 0.815);
    const stride = walking
      ? smooth(beat / 0.115) * smooth((1 - beat) / 0.1)
      : 0;
    const reverse = walking && trip.reverse;
    const distance = point.length * (reverse ? 1 - u : u);
    const duration = playable(id) ? 28 / 24 : 1;
    const step = id === "moth" ? 0.76 : playable(id) ? 0.9 : 0.86;
    const presence = 1;
    placement.set(figure, {
      presence,
      distance,
      time: (duration * distance) / (step * 1.26),
      turn: point.heading + target.yaw + (reverse ? Math.PI : 0),
      ray: target.ray,
      projection: target.projection,
      point,
      yaw: target.yaw,
      metres,
      feet: placement.get(figure)?.feet,
      stride,
      pivot: smooth(beat / 0.088) * smooth((1 - beat) / 0.091),
      walking,
    });
    if (walking && !figure.dataset.traversing) figure.dataset.traversing = id;
    else if (!walking) delete figure.dataset.traversing;
    if (!figure.dataset.grounded) figure.dataset.grounded = id;
    if (moving && !walking)
      figure.style.setProperty("--foot-presence", presence.toFixed(3));
    else figure.style.removeProperty("--foot-presence");
    figure.style.setProperty("--foot-x", (target.left - x0).toFixed(2) + "px");
    figure.style.setProperty("--foot-y", (target.top - y0).toFixed(2) + "px");
    figure.style.setProperty("--foot-scale", scale.toFixed(5));
    figure.style.setProperty(
      "--foot-depth",
      String(Math.round(100 * target.ray[2])),
    );
  }
  if (guests.length) {
    if (!trip?.finish) {
      const locals = guests.filter(el => !el.dataset.removing);
      seatGuests(locals, standing, state, width, height, floor);
    }
    for (const figure of guests) {
      const mark = residentMarks.get(figure);
      if (!mark) continue;
      const foot = projectFoot(mark, camera, width, height, floor);
      const leaving = figure.hasAttribute("data-shore-leaving") || trip?.finish;
      const visibility = leaving ? 1 - smooth((t - .1) / .32) :
        moving ? smooth((t - .54) / .32) : 1;
      figure.dataset.grounded = figure.dataset.avatar;
      figure.dataset.shoreExtra = "";
      figure.style.setProperty("--foot-presence", foot.pixels > 0 ? visibility.toFixed(3) : "0");
      figure.style.setProperty("--foot-x", (foot.left - x0).toFixed(2) + "px");
      figure.style.setProperty(
        "--foot-y",
        (foot.top - y0 - 0.01 * height).toFixed(2) + "px",
      );
      figure.style.setProperty(
        "--foot-scale",
        (Math.max(0, mark.heightM * foot.pixels) / (height * 0.52)).toFixed(5),
      );
    }
  }
}

export function castLights(values, state, combat, crowd) {
  values.fill(0);
  crowd?.fill(0);
  if (combat) return values;
  let index = 0;
  for (const { figure, lamp, lit, leaving } of state.residents?.length ? [...state.actors, ...state.residents] : state.actors) {
    const pose = placement.get(figure);
    if (
      !pose ||
      !figure.dataset.shoreModel ||
      pose.presence < 0.5 ||
      (!leaving && figure.getAttribute("aria-hidden") === "true") ||
      figure.classList.contains("entering")
    )
      continue;
    const { point, metres, wick, feet } = pose;
    const slot = index++;
    const body = [point.x, point.y, point.z, metres];
    if (slot < 3) {
      values.set(body, slot * 4);
      if (feet) values.set(feet, 16 + slot * 8);
    } else if (crowd && slot < 6) {
      crowd.set(body, (slot - 3) * 12);
      if (feet) crowd.set(feet, (slot - 3) * 12 + 4);
    }
    if (state.lamp && lamp && lit && wick) values.set([...wick, 1], 12);
  }
  return values;
}

export function trailRoutes(paths) {
  const tracks = paths.map(({ points }) => {
    if (
      !points ||
      points.length < 2 ||
      points.some(
        (p, i) =>
          p.length !== 3 ||
          !p.every(Number.isFinite) ||
          (i && p.every((v, k) => v === points[i - 1][k])),
      )
    )
      throw Error("Invalid terrain trail");
    let length = 0;
    const nodes = points.map(([x, y, z], i) => {
      if (i)
        length += Math.hypot(
          x - points[i - 1][0],
          y - points[i - 1][1],
          z - points[i - 1][2],
        );
      return { x, y, z, length };
    });
    return { points: nodes, length };
  });
  const position = (leg, u) => {
    const track = tracks[leg],
      d = track.length * Math.min(1, Math.max(0, u));
    const n = track.points;
    let k = 1;
    while (k + 1 < n.length && n[k].length < d) k++;
    const a = n[k - 1],
      b = n[k],
      t = (d - a.length) / (b.length - a.length);
    return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) };
  };
  function mark(id, leg, u, close = 0) {
    const p = position(leg, u);
    const a = position(leg, u - 0.05),
      b = position(leg, u + 0.05);
    const offset =
      (id === "vale" ? 0 : id === "moth" ? -1 : 1) * (1.29 - 0.43 * close);
    return {
      ...p,
      x: p.x + offset,
      length: tracks[leg].length,
      heading: Math.atan2(b.x - a.x, b.z - a.z),
    };
  }
  function camera({ leg, u }, w, h, floor) {
    const close = groupClose(w, h, floor);
    const p = position(leg, u);
    const bend = Math.sin(Math.PI * u);
    const [side, rise, reach] = paths[leg].eye ?? [0.75, 1.26, 3.7];
    let offset = side * (1 - 0.8 * close);
    const depart = paths[leg].departureX;
    if (depart != null) {
      const lens = projectFoot(
        p,
        [p.x, p.y + rise, p.z + reach, 0],
        w,
        h,
        floor,
      );
      offset = mix(
        ((0.5 - depart) * w) / lens.pixels,
        offset,
        smooth(u / 0.46),
      );
    }
    const arrive = paths[leg].arrivalX;
    if (arrive != null) {
      const lens = projectFoot(
        p,
        [p.x, p.y + rise, p.z + reach, 0],
        w,
        h,
        floor,
      );
      offset = mix(
        offset,
        ((0.5 - arrive) * w) / lens.pixels,
        smooth((u - 0.54) / 0.46),
      );
    }
    return [
      p.x + offset,
      p.y + rise + 0.25 * bend,
      p.z + reach + 1.17 * bend,
      0,
    ];
  }
  return { mark, camera };
}
