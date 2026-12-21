import { groupClose, projectFoot } from "./shore-route.mjs";
import { smoothStep } from "./landscape/surfaces.mjs";
import { companyHome } from "./shore-company.mjs";

function mooring(site, terrain) {
  return terrain?.neighbors?.find(({ route }) => route.b.id === site.id && route.link?.form === "gangway")?.route.link.plank;
}

function frameBerth(site, plank, base, lastSlot, w, h, floor) {
  const close = groupClose(w, h, floor);
  const lead = site.region.mark("vale", site.leg, site.u, close);
  const { a, b } = plank;
  const front = b[2] - lead.z;
  const side = b[0] - lead.x;
  const yaw = front > 4 ? (side > 0 ? .06 : -.18)
    : front === 0 && side > 0 ? -.3
    : Math.abs(side) < .35 || site.id === "hoppycat-signal-jetty" ? -.2
    : site.id === "greek-aulis" ? -.35 : base[3];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const projection = projectFoot(lead, base, w, h, floor);
  const focal = projection.projection[0] * w;
  const width = .406 * w / focal;
  const horizon = (1 - projection.projection[2]) * h;
  const height = ((floor - .071) * h - horizon) / focal;
  let near = projection.depth, left = -Infinity, right = Infinity;
  function fit(x, y, z, pad) {
    const dx = x - lead.x, dz = z - lead.z;
    const lateral = dx * c + dz * s, depth = dx * s - dz * c;
    near = Math.max(near, (base[1] - y) / height - depth);
    left = Math.max(left, lateral + pad - width * depth);
    right = Math.min(right, lateral - pad + width * depth);
  }
  for (const [x, y, z] of [a, b]) fit(x, y, z, .21);
  fit(lead.x, lead.y, lead.z, .31);
  if (site.region.streamed) for (let slot = 1; slot <= Math.min(3, lastSlot); slot++) {
    const { x, y, z } = companyHome(site, { slot }, close);
    fit(x, y, z, .31);
  }
  const range = Math.max(near, (left - right) / (2 * width));
  const offset = (base[0] - lead.x) * Math.cos(base[3]) + (base[2] - lead.z) * Math.sin(base[3]);
  const aim = Math.max(left - width * range, Math.min(right + width * range, offset));
  return [lead.x + c * aim - s * range, base[1], lead.z + s * aim + c * range, yaw];
}

export function stageCamera({ site, region, terrain }, walk, shot, w, h, floor) {
  const route = walk?.route;
  const base = (route ?? region).camera(shot, w, h, floor);
  const boarding = route?.link?.form === "gangway";
  const plank = boarding ? route.link.plank : mooring(site, terrain);
  if (!route) return plank && !walk ? frameBerth(site, plank, base, shot.lastSlot, w, h, floor) : base;
  const source = mooring(route.a, walk.surroundings);
  if (!source && !plank) return base;
  function ease(side, ends, lastSlot, weight) {
    if (!ends || !weight) return;
    const rest = side.region.camera({ ...side, lastSlot }, w, h, floor);
    const target = frameBerth(side, ends, rest, lastSlot, w, h, floor);
    for (let i = 0; i < 4; i++) base[i] += weight * (target[i] - rest[i]);
  }
  ease(route.a, source, shot.departureSlot, smoothStep(1 - shot.u * 2));
  ease(route.b, plank, shot.lastSlot, smoothStep(shot.u * 2 - 1));
  return base;
}
