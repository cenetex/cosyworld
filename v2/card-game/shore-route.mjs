const smooth = (v) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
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

function routePoint(leg, u, companion) {
  const [x, z] = position(leg, u);
  const platform =
    smooth((-z - 0.23) / 1.73) * (leg ? 1 - smooth(u / 0.22) : 1);
  const yard = leg ? smooth((-z - 2.06) / 2.22) : 0;
  if (!companion) return [x + 1.57 * platform - 1.07 * yard, z];
  const corner = leg
    ? smooth((u - 0.14) / 0.13) * (1 - smooth((u - 0.56) / 0.14))
    : 0;
  return [x - 1.14 * (1 - corner), z + corner * 1.14];
}

function survey(leg, companion) {
  const points = [];
  let length = 0;
  for (let i = 0; i <= 96; i++) {
    const [x, z] = routePoint(leg, i / 96, companion);
    if (i) length += Math.hypot(x - points[i - 1].x, z - points[i - 1].z);
    points.push({ x, z, length });
  }
  return { points, length };
}

const legs = [0, 1].map((leg) => [survey(leg, false), survey(leg, true)]);
export const travelMs = 4400;
export const walking = new WeakMap();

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
  const track = legs[leg][Number(companion)];
  const [x, z] = path(track, u);
  const [ax, az] = path(track, u - 0.031);
  const [bx, bz] = path(track, u + 0.031);
  const y =
    x > -7.14 && x < -3.73
      ? 0.32 +
        0.145 * smooth((-z + 0.06) / 0.16) +
        0.143 * smooth((-z - 0.39) / 0.18)
      : 0.32;
  return {
    x,
    y,
    z,
    heading: Math.atan2(bx - ax, bz - az),
    length: track.length,
  };
}

export function progress(t, reverse) {
  const ramp = 0.125;
  const edge = Math.min(t, 1 - t, ramp);
  const distance =
    ((edge * edge) / (2 * ramp) + Math.max(0, Math.min(t, 1 - t) - ramp)) /
    (1 - ramp);
  return t < 0.5 === reverse ? 1 - distance : distance;
}

const cameras = [
  [0, 2.44, 10.86, -0.025],
  [-5.46, 2.21, 2.12, 0.113],
  [-10.56, 2.18, -0.27, 0.009],
];

export function shoreCamera(position) {
  const leg = position < 1 ? 0 : 1;
  const u = Math.min(1, Math.max(0, position - leg));
  const [x, z] = path(legs[leg][0], u);
  const a = cameras[leg],
    b = cameras[leg + 1];
  const bend = Math.sin(Math.PI * u);
  const side = leg ? 0.43 : 0.79;
  return [
    mix(a[0], b[0], u) + side * bend,
    mix(a[1], b[1], u) + 0.47 * bend,
    z +
      mix(
        a[2] - legs[leg][0].points[0].z,
        b[2] - legs[leg][0].points.at(-1).z,
        u,
      ) +
      bend * 1.06,
    mix(a[3], b[3], u) - bend * 0.15 + bend * (x - mix(a[0], b[0], u)) * 0.071,
  ];
}

export function frameCamera(camera, w, h, floor, trip, fade = 0) {
  const frame = Math.min(1, Math.max(0.55, floor * 1.16)) * h;
  const portrait = smooth(1.35 - w / frame);
  let yaw = camera[3] + 0.237 * portrait * smooth((camera[2] - 4) / 4);
  if (trip) {
    const point = footfall(trip.leg, trip.u);
    const other = trip.pair ? footfall(trip.leg, trip.u, true) : point;
    const target = Math.atan2(
      (point.x + other.x) / 2 - camera[0],
      camera[2] - (point.z + other.z) / 2,
    );
    yaw = mix(yaw, target, fade * smooth((1.53 - w / frame) / 0.79));
  }
  return [camera[0], camera[1], camera[2], yaw];
}

export function projectFoot(point, camera, w, h, floor) {
  const frame = Math.min(1, Math.max(0.55, floor * 1.16)) * h;
  const portrait = smooth(1.35 - w / frame);
  const focal = mix(1.02, 0.58, portrait) * frame;
  const yaw = camera[3];
  const dx = point.x - camera[0],
    dz = point.z - camera[2];
  const side = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const depth = dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const x = side / depth,
    y = (point.y - camera[1]) / depth;
  return {
    left: w * 0.5 + focal * x,
    top: frame * mix(0.405, 0.492, portrait) - focal * y,
    pixels: focal / depth,
    yaw,
    ray: [x, y, 1 / depth],
  };
}

export function clearRoute(stage) {
  for (const el of stage.querySelectorAll("[data-traversing]")) {
    delete el.dataset.traversing;
    el.style.removeProperty("--foot-x");
    el.style.removeProperty("--foot-y");
    el.style.removeProperty("--foot-scale");
    const canvas = el.querySelector("[data-shore-actor]");
    if (canvas) walking.delete(canvas);
  }
}

export function advance(state, trip, camera, floor, t, rect) {
  const stride = smooth(t / 0.086) * smooth((1 - t) / 0.096);
  const party = state.actors.filter(
    ({ id, pose }) =>
      id === state.traveler || (trip.from.has(id) && pose === "walk"),
  );
  for (const { figure, id } of party) {
    const canvas = figure.querySelector("[data-shore-actor]");
    if (!canvas || !figure.dataset.shoreModel) continue;
    const { width, height, left, top } = rect;
    const box = figure.getBoundingClientRect();
    if (!box.height) continue;
    const point = footfall(trip.leg, trip.u, id !== state.traveler);
    const target = projectFoot(point, camera, width, height, floor);
    const dx = left + target.left - (box.left + box.width / 2);
    const dy = top + target.top - (box.top + box.height * 0.908);
    const metres = { vale: 1.78, moth: 1.69, keeper: 1.97 }[id];
    const ratio = canvas.clientWidth / canvas.clientHeight;
    const size =
      target.pixels / (box.height * Math.min(0.88 / metres, 0.81 * ratio));
    const duration = id === "vale" ? 28 / 24 : 1;
    const step = id === "moth" ? 0.79 : 0.91;
    const distance = point.length * (trip.reverse ? 1 - trip.u : trip.u);
    walking.set(canvas, {
      time: (duration * distance) / (step * 1.26),
      turn: point.heading + target.yaw + (trip.reverse ? Math.PI : 0),
      ray: target.ray,
      stride,
    });
    figure.dataset.traversing = id;
    figure.style.setProperty("--foot-x", (dx * stride).toFixed(2) + "px");
    figure.style.setProperty("--foot-y", (dy * stride).toFixed(2) + "px");
    figure.style.setProperty(
      "--foot-scale",
      mix(0.83, size, stride).toFixed(4),
    );
  }
}
