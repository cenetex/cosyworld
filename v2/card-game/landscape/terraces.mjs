import { atticaLink, cliffWalk } from "./attica.mjs";
import { smoothStep } from "./surfaces.mjs";

const rooms = {
  "ratiradio-staff-kitchen": [0, 0, 0],
  "ratiradio-dispatch-window": [17.4, 0, -1],
  "ratiradio-listening-room": [-3.8, 3.36, 8.4],
  "ratiradio-broadcast-booth": [14.9, 5.4, 8.4],
  "ruby-high-courtyard": [0, 0, 0],
  "ruby-high-cafeteria": [-12.6, 0, 0],
  "ruby-high-greenhouse": [12.6, 0, 0],
  "ruby-high-science-lab": [12.6, 0, 11.6],
  "ruby-high-homeroom": [-12.6, 0, 11.6],
  "ruby-high-library": [12.6, 5.04, 11.6],
  "forest-cottage": [0, 0, 0],
  loft: [14.6, 2.04, 0],
  attic: [-15.6, 2.04, 0],
  pond: [-33, 2.04, -12.4],
};

const links = new Map();
function span(left, right, form, overlook) {
  links.set(left + "/" + right, { form, overlook });
}
span("ratiradio-staff-kitchen", "ratiradio-dispatch-window", "alley");
span("ratiradio-listening-room", "ratiradio-dispatch-window", "bend", "ratiradio-staff-kitchen");
span("ratiradio-listening-room", "ratiradio-broadcast-booth", "spiral", "ratiradio-dispatch-window");
span("ruby-high-cafeteria", "ruby-high-courtyard", "arch");
span("ruby-high-courtyard", "ruby-high-greenhouse", "garden");
span("ruby-high-cafeteria", "ruby-high-homeroom", "west");
span("ruby-high-greenhouse", "ruby-high-science-lab", "east");
span("ruby-high-homeroom", "ruby-high-science-lab", "pergola", "ruby-high-courtyard");
span("ruby-high-homeroom", "ruby-high-library", "stair", "ruby-high-science-lab");
span("forest-cottage", "loft", "ladder");
span("attic", "forest-cottage", "garret");
span("pond", "attic", "mirror");

export function terrace(a, b) {
  const start = rooms[a], end = rooms[b];
  if (!start || !end) return atticaLink(a, b);
  const sign = Math.sign(end[0] - start[0]) || Math.sign(end[2] - start[2]);
  const plan = links.get(sign > 0 ? a + "/" + b : b + "/" + a);
  if (!plan) return;
  const width = Math.abs(end[0] - start[0]);
  const left = sign > 0 ? start : end;
  const wing = plan.form === "west" ? 1 : plan.form === "east" ? -1 : 0;
  const below = plan.overlook && rooms[plan.overlook].map((n, i) => n - left[i]);
  return {
    ...plan, below, sign, width, wing, halfSpan: wing ? 0 : width / 2 - 5.15,
    midpoint: start.map((n, i) => (n + end[i]) / 2),
    rise: end[1] - start[1], depth: end[2] - start[2],
    campus: a.startsWith("ruby-high-"),
  };
}

export function flights(link, center, y, z) {
  if (link.form === "cliff") return cliffWalk(link, center, y, z);
  const { halfSpan: r, form, sign } = link;
  const rise = sign * link.rise, depth = sign * link.depth;
  const nodes = [], decks = [];
  if (link.campus) {
    const [u, h, d] = link.midpoint;
    link.garden = [center - u, y - h, z - d + rooms["ruby-high-homeroom"][2] / 2];
  }
  const add = (x, h, d, stepped = false) => {
    const p = [center + x, y + h - rise / 2, z + d - depth / 2];
    if (nodes.length) decks.push({ a: nodes.at(-1), b: p, stepped });
    nodes.push(p);
  };
  const curve = (n, sample, stepped = false) => {
    for (let i = 1; i <= n; i++) add(...sample(i / n), stepped);
  };
  const line = (n, end, stepped = false) => {
    const [u, v, w] = nodes.at(-1);
    const a = [u - center, v - y + rise / 2, w - z + depth / 2];
    curve(n, t => a.map((k, j) => k + (end[j] - k) * t), stepped);
  };
  if (link.wing) {
    const s = link.wing;
    add(s * 5.15, 0, 0);
    curve(7, t => [s * (5.15 + 1.95 * Math.sin(t * Math.PI / 2)), 0, 1.95 * (1 - Math.cos(t * Math.PI / 2))]);
    line(10, [s * 7.1, 0, depth - 1.95]);
    curve(7, t => [s * (5.15 + 1.95 * Math.cos(t * Math.PI / 2)), 0, depth - 1.95 + 1.95 * Math.sin(t * Math.PI / 2)]);
    return { center, y, z, ends: nodes, decks };
  }
  add(-r, 0, 0);
  if (form === "mirror") {
    curve(36, t => [r * (2 * t - 1) ** 3, 0, depth * (1 - Math.cos(t * Math.PI)) / 2]);
  } else if (form === "spiral") {
    const orbit = t => {
      const angle = (0.93 - 0.86 * t) * Math.PI;
      return [2.22 * Math.cos(angle), rise * t, 2.22 * Math.sin(angle) - 0.74];
    };
    add(...orbit(0));
    curve(14, orbit, true);
    add(r, rise, depth);
  } else if (form === "bend") {
    // Ease into the grade at both sills. The skyline and the walking surface share these stations.
    curve(32, t => {
      const wave = Math.sin(2 * Math.PI * t);
      const turn = t - wave / (2 * Math.PI);
      const grade = smoothStep(t);
      return [r * (2 * t - 1) + .36 * wave, rise * grade, depth * turn + .78 * Math.sin(Math.PI * t) ** 2];
    });
  } else if (form === "stair") {
    add(-r + .91, 0, 0);
    const flank = t => 3.43 * smoothStep(t / .82);
    curve(14, t => [-r + .91 + (r - 1.83) * t, rise * t / 2, flank(t)], true);
    line(4, [.92, rise / 2, flank(1)]);
    curve(14, t => [.92 + (r - 1.83) * t, rise * (.5 + t / 2), flank(1 - t)], true);
    add(r, rise, 0);
  } else if (form === "ladder") {
    add(-0.42, 0, 0);
    add(-0.42 + rise * 0.32, rise, 0);
    add(r, rise, 0);
  } else if (form === "garret") {
    add(-r + 0.62, 0, 0);
    line(12, [r - 0.62, rise, 0], true);
    add(r, rise, 0);
  } else {
    const bow = { alley: .68, ramp: 0.92 }[form] ?? 0;
    curve(form === "arch" || form === "garden" ? 4 : 22, t => {
      const along = smoothStep(t);
      return [r * (2 * t - 1), rise * smoothStep(t), depth * along + bow * Math.sin(Math.PI * t) ** 2];
    });
  }
  return { center, y, z, ends: nodes, decks };
}

export function onLadder(link, point) {
  const [x, y] = link.ends[1];
  const height = point.y - y, lip = link.ends[2][0];
  const weight = smoothStep((point.x - x + 0.47) / 0.47) * smoothStep((lip + 0.48 - point.x) / 0.48);
  if (!weight) return;
  point.climb = { weight, height, pitch: 0.255 };
  point.heading += (Math.PI / 2 - point.heading) * weight;
}

export function crossingCamera(link, lens, route, u, point) {
  const { form, sign } = link;
  const reveal = Math.sin(Math.PI * u) ** 2;
  const t = sign === 1 ? u : 1 - u;
  const left = route.mark("vale", 0, u - 0.045);
  const right = route.mark("vale", 0, u + 0.045);
  const ease = k => (left[k] + right[k] - 2 * point[k]) * reveal * 0.27;
  const curve = sign * (right.z - left.z) / Math.max(0.01, right.length * 0.09);
  const tower = form === "spiral";
  const intimate = form === "mirror" || form === "ladder";
  const panorama = form === "stair" || form === "bend" || form === "pergola";
  const library = form === "stair";
  const turn = form === "bend" ? .16 : library ? .34 : form === "ladder" ? 0.58 : tower ? -0.51 * Math.cos(Math.PI * t) : panorama ? -0.29 : 0.08;
  const yaw = link.wing ? -link.wing * 1.43 * reveal : (turn + curve * 0.28) * reveal;
  const reach = lens[2] - point.z + (library ? 3.86 : intimate ? 0.09 : form === "bend" ? 1.18 : panorama ? 1.81 : 1.12) * reveal;
  lens[0] += reveal * (point.x - lens[0]) + ease("x") - reach * Math.sin(yaw);
  lens[1] += ease("y") + (library ? -.36 : form === "bend" ? 1.16 : panorama ? 0.73 : tower ? 0.59 : intimate ? 0.06 : 0.3) * reveal;
  lens[2] = point.z + ease("z") + reach * Math.cos(yaw);
  lens[3] += yaw;
  if (form === "mirror") {
    const through = smoothStep((5.6 - Math.abs(point.z - link.z + 1.5)) / 2.3);
    lens[0] += (link.center - lens[0]) * through;
    lens[3] *= 1 - through;
  }
  if (u > 0 && u < 1) lens[4] = 1 - (intimate ? 0.03 : 0.12) * reveal;
}
