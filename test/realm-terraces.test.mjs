import { expect, it } from "vitest";
import { joinSites, realmPaths } from "../v2/card-game/realm-routes.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { shoreFloor } from "../v2/card-game/shore-route.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31 });
const input = (id) => ({ id, world, painting: backdrop(id, world) });
const site = (id) => realmSite(input(id));
function style({ region, id }) {
  const local = region.describe(input(id), () => false);
  if (id === "ratiradio-listening-room") local.painting = "listening-room-booth-open";
  return local;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function collisionProbe({ rooms, batches }) {
  const faces = [];
  function load({ vertices: data }, stride) {
    const vertex = (i) => [data[i], data[i + 1], data[i + 2]];
    for (let i = 0; i < data.length; i += 3 * stride) {
      const a = vertex(i), b = vertex(i + stride), c = vertex(i + 2 * stride);
      if (Math.max(a[2], b[2], c[2]) < -2) continue;
      const lo = a.map((v, j) => Math.min(v, b[j], c[j]));
      const hi = a.map((v, j) => Math.max(v, b[j], c[j]));
      faces.push({ lo, hi, a, e: sub(b, a), f: sub(c, a) });
    }
  }
  for (const { part } of rooms) load(part, 7);
  for (const batch of batches) load(batch, 9);
  return (start, end) => {
    const ray = sub(end, start);
    const min = ray.map((_, i) => Math.min(start[i], end[i]));
    const max = ray.map((_, i) => Math.max(start[i], end[i]));
    for (const { lo, hi, a, e, f } of faces) {
      if (lo[0] > max[0] || hi[0] < min[0] || lo[1] > max[1] || hi[1] < min[1] ||
        lo[2] > max[2] || hi[2] < min[2]) continue;
      const p = cross(ray, f), det = dot(e, p);
      if (Math.abs(det) < 1e-8) continue;
      const offset = sub(start, a), u = dot(offset, p) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(offset, e), v = dot(ray, q) / det;
      if (v < 0 || u + v > 1) continue;
      const t = dot(f, q) / det;
      if (t > 0 && t < 1) return ray.map((n, i) => start[i] + t * n);
    }
  };
}

const routes = [...realmPaths.values()].filter((r) => r.kind === "stairs");
it.each(routes)("keeps the walk between $from and $to visible and supported", async ({ from, to }) => {
  for (const [a, b] of [[site(from), site(to)], [site(to), site(from)]]) {
    const route = joinSites(a, b);
    const hit = collisionProbe(await prepareRealm(b, style(b), { route, source: style(a) }));
    expect(route.link.steps).toHaveLength(15);
    for (let i = 0; i <= 60; i++) {
      const u = i / 60;
      const { x, y, z } = route.mark("vale", 0, u);
      const label = a.id + " at " + u;
      expect(hit([x, y + 0.11, z], [x, y - 0.11, z]), label).toBeDefined();
      expect(hit([x, y + 0.16, z], [x, y + 1.86, z]), label).toBeUndefined();
      for (const [w, h] of [[390, 844], [1080, 684]]) {
        const eye = route.camera({ u }, w, h, shoreFloor(h));
        for (const height of [1.05, 1.67])
          expect(hit(eye, [x, y + height, z]), label + " at " + w).toBeUndefined();
      }
    }
  }
});

it.each(["boardyai-parlour", "ratiradio-staff-kitchen"])("files companions through the %s doorway", (id) => {
  const yard = site("behind-station"), room = site(id);
  for (const [a, b] of [[yard, room], [room, yard]]) {
    const route = joinSites(a, b);
    const x = id === "boardyai-parlour" ? -10.94 : -9.35;
    const [dx, dy, dz] = a === yard ? route.shift : [0, 0, 0];
    for (const actor of ["vale", "keeper", "moth"]) {
      let steps = 0;
      for (let i = 0; i <= 100; i++) {
        const point = route.mark(actor, 0, i / 100);
        if (Math.abs(point.z - dz + 7.68) > 0.35) continue;
        expect(point.x - dx).toBeCloseTo(x);
        expect(point.y - dy).toBeCloseTo(0.452);
        steps++;
      }
      expect(steps).toBeGreaterThan(5);
    }
  }
});
