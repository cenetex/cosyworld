import { atticaLink, cliffWalk } from "./attica.mjs";
import { carvedStair } from "./carved-stair.mjs";
import { civicStair } from "./civic-stair.mjs";
import { theban } from "../shore-materials.mjs";
import { marketAwning, pottery } from "./street-sets.mjs";
import { quayHeight, smoothStep } from "./surfaces.mjs";

export function marketTerraces(kit, layer) {
  const quay = quayHeight(2.7);
  marketAwning(kit, [-11.16, quay, 2.7], 2.24, 1.76, 2.8, "#a73724");
  pottery(kit, [-10.99, quay, 3.61], layer("arcade"));
  const x = -10.85, z = -8.21;
  const y = quayHeight(z) + .15;
  kit.box(theban.masonry, [x, y - .21, z + .62], [1.92, .42, 1.48]);
  kit.box(theban.marble, [x, y - .046, z + 1.42], [2, .1, .16]);
  kit.box(theban.masonry, [x, y - .32, z + 1.54], [1.88, .26, .4]);
  pottery(kit, [x + .17, y, z + .73], layer("hill market"));
  marketAwning(kit, [-12.01, quayHeight(-15.13), -15.13], 3.32, 2.3, 2.85, "#257677", .717);
}

const rooms = {
  "ratiradio-staff-kitchen": [0, 0, 0],
  "ratiradio-dispatch-window": [11.6, 0, 0],
  "ratiradio-listening-room": [11.6, 0, -16],
  "ratiradio-broadcast-booth": [-7.1, 2.04, -16],
  "ruby-high-courtyard": [0, 0, 0],
  "ruby-high-cafeteria": [-12.6, 0, 0],
  "ruby-high-greenhouse": [12.6, 0, 0],
  "ruby-high-science-lab": [12.6, 0, 11.6],
  "ruby-high-homeroom": [-12.6, 0, 11.6],
  "ruby-high-library": [12.6, 5.04, 11.6],
  "forest-cottage": [0, 0, 0],
  loft: [14.6, 2.04, 0],
  attic: [-10.65, 2.04, 0],
  pond: [-21.95, 2.04, -11.5],
};

const links = new Map();
function span(left, right, form, overlook) {
  links.set(left + "/" + right, { form, overlook });
}
span("ratiradio-staff-kitchen", "ratiradio-dispatch-window", "threshold");
span("ratiradio-listening-room", "ratiradio-dispatch-window", "threshold");
span("ratiradio-broadcast-booth", "ratiradio-listening-room", "spiral");
span("ruby-high-cafeteria", "ruby-high-courtyard", "arch");
span("ruby-high-courtyard", "ruby-high-greenhouse", "garden");
span("ruby-high-cafeteria", "ruby-high-homeroom", "west");
span("ruby-high-greenhouse", "ruby-high-science-lab", "east");
span("ruby-high-homeroom", "ruby-high-science-lab", "pergola", "ruby-high-courtyard");
span("ruby-high-homeroom", "ruby-high-library", "stair", "ruby-high-science-lab");
span("forest-cottage", "loft", "ladder");
span("attic", "forest-cottage", "garret");
span("pond", "attic", "mirror");

const authored = [carvedStair, civicStair];
export const authoredSites = new Set(authored.map(stair => stair.site));

export function authoredLink(a, b) {
  for (const stair of authored) {
    const { site, top, rise, depth, halfSpan, view } = stair;
    const sign = a === site && b === top ? 1 : b === site && a === top ? -1 : 0;
    if (sign) return { form: "cliff", authored: stair, key: site + "/" + top, sign, halfSpan, rise: rise * sign, depth: depth * sign, view };
  }
}

export function terrace(a, b) {
  const start = rooms[a], end = rooms[b];
  if (!start || !end) return authoredLink(a, b) ?? atticaLink(a, b);
  const sign = Math.sign(end[0] - start[0]) || Math.sign(end[2] - start[2]);
  const plan = links.get(sign > 0 ? a + "/" + b : b + "/" + a);
  if (!plan) return;
  const width = Math.abs(end[0] - start[0]);
  const left = sign > 0 ? start : end;
  const wing = plan.form === "west" || (plan.form === "threshold" && !width) ? 1 : plan.form === "east" ? -1 : 0;
  const below = plan.overlook && rooms[plan.overlook].map((n, i) => n - left[i]);
  return {
    ...plan, below, sign, width, wing, halfSpan: wing ? 0 : width / 2 - 5.15,
    midpoint: start.map((n, i) => (n + end[i]) / 2),
    rise: end[1] - start[1], depth: end[2] - start[2],
    campus: a.startsWith("ruby-high-"),
  };
}

export function roomScale(id) {
  return id.startsWith("ratiradio-") ? .65 : id.startsWith("ruby-high-") ? .67 : 1;
}

export function worldFlight(link, center, y, z, id) {
  const scale = roomScale(id);
  if (scale === 1) return flights(link, center, y, z);
  const model = { ...link, depth: link.depth / scale };
  Object.assign(model, flights(model, center / scale, y, z / scale));
  const plan = ([x, h, d]) => [x * scale, h, d * scale];
  const ends = model.ends.map(plan);
  const decks = model.decks.map(({ stepped }, i) => ({ a: ends[i], b: ends[i + 1], stepped }));
  return {
    model, scale, center, y, z, ends, decks,
    garden: model.garden && plan(model.garden), below: link.below && plan(link.below),
    midpoint: plan(link.midpoint), halfSpan: link.halfSpan * scale, width: link.width * scale,
  };
}

export function flights(link, center, y, z) {
  if (link.authored) return link.authored.way(link, center, y, z);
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
  if (form === "mirror") {
    const door = link.width / 2 - .9;
    add(-door - .45, 0, 0);
    curve(18, t => [-door - .45 + (2 * door - 4.05) * t, 0, (depth - 9.7) * smoothStep(t)]);
    curve(14, t => [door - 4.5 + 4.5 * Math.sin(t * Math.PI / 2), 0, depth - 9.7 + 4.5 * (1 - Math.cos(t * Math.PI / 2))]);
    line(5, [door, 0, depth - 3.37]);
    return { center, y, z, ends: nodes, decks };
  }
  if (form === "garret") {
    const left = -link.width / 2 - .9, right = left + link.width;
    add(left, 0, 3.68);
    curve(10, t => [left + 2.08 * (1 - Math.cos(t * Math.PI / 2)), 0, 3.68 + 2.08 * Math.sin(t * Math.PI / 2)]);
    line(12, [right - 2.08, rise * .62, 5.76], true);
    curve(12, t => [right - 2.08 + 2.08 * Math.sin(t * Math.PI / 2),
      rise * (.62 + .38 * Math.max(0, 2 * t - 1)), 3.68 + 2.08 * Math.cos(t * Math.PI / 2)], true);
    return { center, y, z, ends: nodes, decks };
  }
  add(-r, 0, 0);
  if (form === "spiral") {
    const orbit = t => {
      const angle = (0.93 - 0.86 * t) * Math.PI;
      return [2.22 * Math.cos(angle), rise * t, 2.22 * Math.sin(angle) - 0.74];
    };
    add(...orbit(0));
    curve(14, orbit, true);
    add(r, rise, depth);
  } else if (form === "threshold") {
    line(2, [r, 0, 0]);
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
  } else {
    const bow = form === "ramp" ? .92 : 0;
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

function framing(form, t) {
  switch (form) {
    case "threshold": return [0, -.36, .04];
    case "spiral": return [-.51 * Math.cos(Math.PI * t), 1.12, .59];
    case "pergola": return [-.29, 1.81, .73];
    case "stair": return [.34, 3.86, -.36];
    case "garret": return [-1.16, .68, .28];
    case "mirror": return [0, .09, .06];
    case "ladder": return [.58, .09, .06];
    default: return [.08, 1.12, .3];
  }
}

export function crossingCamera(link, lens, route, u, point) {
  const { form, sign } = link;
  const reveal = Math.sin(Math.PI * u) ** 2;
  const t = sign === 1 ? u : 1 - u;
  const left = route.mark("vale", 0, u - 0.045);
  const right = route.mark("vale", 0, u + 0.045);
  const ease = k => (left[k] + right[k] - 2 * point[k]) * reveal * 0.27;
  const curve = sign * (right.z - left.z) / Math.max(0.01, right.length * 0.09);
  const intimate = form === "mirror" || form === "ladder";
  const [turn, distance, lift] = framing(form, t);
  const yaw = form === "mirror" ? -1.56 * smoothStep(t / .21) * smoothStep((.65 - t) / .26) :
    link.wing ? -link.wing * (link.campus ? 1.43 : 1.82) * reveal : (turn + curve * 0.28) * reveal;
  const reach = lens[2] - point.z + distance * reveal - (link.wing ? 1.15 * Math.min(1, 6 * reveal) * (1 - reveal) : 0);
  lens[0] += reveal * (point.x - lens[0]) + ease("x") - reach * Math.sin(yaw);
  lens[1] += ease("y") + lift * reveal;
  lens[2] = point.z + ease("z") + reach * Math.cos(yaw);
  lens[3] += yaw;
  if (form === "mirror") {
    const door = link.ends.at(-1);
    const through = smoothStep((point.z - door[2] + 6.2) / 3.5) * smoothStep((door[2] + 3.37 - point.z) / 2);
    lens[0] += (door[0] - lens[0]) * through;
    lens[3] *= 1 - through;
  }
  if (u > 0 && u < 1) lens[4] = 1 - (intimate ? 0.03 : 0.12) * reveal;
}
