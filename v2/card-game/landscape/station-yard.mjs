import { wall } from "./bank.mjs";
import { yard } from "./surfaces.mjs";
import { brass, darkOak, flat, green, greenDark, iron, oak, paleOak, stone, yardKit } from "./yard-kit.mjs";
import { arcade, house, roof } from "./yard-house.mjs";
import { flagstones, sideWall, things } from "./yard-things.mjs";

const z = -7.67, sill = .452;

function doorway(tools, doors, room, x, radius, side) {
  const { quad, box, face, glow, pane, disc, arch } = tools;
  const open = doors?.[room] || doors?.through === room;
  const parlour = room === "parlour";
  const hinge = x + side * radius;
  const angle = open ? side * 1.68 : 0;
  const c = Math.cos(angle), s = Math.sin(angle);
  const on = (u, y, d = 0) =>
    [hinge + (u - hinge) * c + d * s, y, z + .022 - (u - hinge) * s + d * c];
  const top = u => parlour ? 1.994 + .383 * Math.sqrt(Math.max(0, 1 - u * u)) : 2.508;
  const patch = (material, a, b, low, high, d, light = 1) =>
    quad(material, [on(a, high, d), on(b, high, d), on(b, low, d), on(a, low, d)], [0, 1, 1, 0], light);
  const skin = parlour ? oak : green;
  const deep = parlour ? darkOak : greenDark;
  const steps = parlour ? 14 : 4;
  for (let i = 0; i < steps; i++) {
    const u = i * 2 / steps - 1, v = (i + 1) * 2 / steps - 1;
    const a = x + radius * u, b = x + radius * v, h = top(u), k = top(v);
    for (const [d, light] of [[0, parlour ? 1.08 + .16 * (i % 4 < 2) : 1.1], [-.045, open ? 1.3 : .8]])
      quad(skin, [on(a, h, d), on(b, k, d), on(b, sill, d), on(a, sill, d)], [0, 1, 1, 0], light);
    quad(deep, [on(a, h, -.045), on(b, k, -.045), on(b, k, 0), on(a, h, 0)]);
    if (open) quad("#3a241f", [[a, h, z], [b, k, z], [b, k, z - .82], [a, h, z - .82]]);
  }
  const edge = x - side * radius;
  quad(deep, [on(edge, top(1), 0), on(edge, top(1), -.045), on(edge, sill, -.045), on(edge, sill, 0)]);
  for (const d of [.006, -.051]) {
    const w = radius - .09;
    for (const [low, high] of parlour ? [[.56, 1.13]] : [[.56, 1.02], [1.16, 2.0]])
      for (const [a, b] of [[x - w, x - .035], [x + .035, x + w]]) {
        patch(deep, a, b, low, high, d, .95);
        patch(skin, a + .045, b - .045, low + .05, high - .05, d * 1.8, 1.25);
      }
    if (parlour) {
      for (let k = -2; k <= 2; k++)
        patch(darkOak, x + k * .14 - .006, x + k * .14 + .006, 1.2, top(k * .14 / radius) - .03, d, .8);
      patch(darkOak, x - radius + .02, x + radius - .02, 1.15, 1.21, d * 1.3);
      const ring = (r, color, far, light) => {
        const at = i => on(x + r * Math.sin(i * Math.PI / 8), 1.82 + r * Math.cos(i * Math.PI / 8), d * far);
        for (let i = 0; i < 16; i += 2)
          glow(color, [on(x, 1.82, d * far), at(i), at(i + 1), at(i + 2)], light);
      };
      ring(.168, "#d7a85a", 2, 1);
      ring(.14, "#3f86e0", 2.6, 1);
      const mark = (a, b, low, high) => glow("#e4f4ff",
        [on(x + a, high, d * 3.2), on(x + b, high, d * 3.2), on(x + b, low, d * 3.2), on(x + a, low, d * 3.2)]);
      mark(-.062, -.028, 1.842, 1.894);
      mark(.028, .062, 1.842, 1.894);
      for (let i = 0; i < 8; i++) {
        const p = k => {
          const a = Math.PI * (1.12 + .76 * k / 8);
          return [x + .09 * Math.cos(a), 1.825 + .082 * Math.sin(a)];
        };
        const [a, b] = [p(i), p(i + 1)];
        glow("#e4f4ff", [on(a[0], a[1] + .016, d * 3.2), on(b[0], b[1] + .016, d * 3.2),
          on(b[0], b[1] - .016, d * 3.2), on(a[0], a[1] - .016, d * 3.2)]);
      }
    } else {
      patch(darkOak, x - .33, x + .33, 2.1, 2.4, d, .8);
      for (let k = -1; k <= 1; k++) {
        const mid = x + k * .21;
        const lit = [on(mid - .085, 2.37, d * 1.7), on(mid + .085, 2.37, d * 1.7),
          on(mid + .085, 2.13, d * 1.7), on(mid - .085, 2.13, d * 1.7)];
        glow("#ffc766", lit, [1.05, 1.05, .86, .86]);
      }
    }
  }
  const latch = x - side * (radius - .1);
  if (!parlour) {
    patch(brass, latch - .055, latch + .055, 1.02, 1.5, .02, 1.05);
    patch(iron, latch - .012, latch + .012, 1.1, 1.17, .024);
  }
  box(brass, on(latch, parlour ? 1.25 : 1.36, .062), [.085, .085, .085], undefined, 1.25, angle);
  box(iron, on(latch, parlour ? 1.25 : 1.36, .03), [.045, .045, .05], undefined, 1, angle);
  for (const y of [.72, 1.78])
    patch(iron, hinge - side * .24, hinge - side * .015, y - .022, y + .022, .012);
  if (!open) return;
  for (const jamb of [x - radius, x + radius]) {
    box(darkOak, [jamb, 1.45, z - .41], [.05, 2, .81], undefined, 1.5);
    glow("#e2a45c", [[jamb + (jamb < x ? .028 : -.028), 1.98, z - .09], [jamb + (jamb < x ? .028 : -.028), 1.98, z - .13],
      [jamb + (jamb < x ? .028 : -.028), .46, z - .13], [jamb + (jamb < x ? .028 : -.028), .46, z - .09]]);
  }
  if (doors.through !== room && doors.through !== "both") wall(quad, room, x - radius, x + radius, z - .81, sill, 2.56,
    parlour ? [.284, .124, .54, .79] : [.29, .132, .598, .85], parlour ? 1.27 : 1.48);
  box(paleOak, [x, .425, z - .39], [radius * 2, .059, .88], undefined, 1.3);
}

function step({ box, quad }, x, radius) {
  box(stone, [x, .39, -7.34], [radius * 2 + .34, .13, .66], flat, .95);
  quad(stone, [[x - radius - .19, .464, -7.66], [x + radius + .19, .464, -7.66],
    [x + radius + .19, .464, -6.99], [x - radius - .19, .464, -6.99]], [0, 0, 1, 1], 1.18);
}

export function courtyard(kit, doors) {
  const tools = yardKit(kit);
  const open = { parlour: doors?.parlour || doors?.through === "parlour", kitchen: doors?.kitchen || doors?.through === "kitchen" };
  flagstones(tools, yard, open);
  house(tools);
  for (const [room, x, radius, side] of [["parlour", -10.94, .415, -1], ["kitchen", -9.35, .449, 1]]) {
    doorway(tools, doors, room, x, radius, side);
    step(tools, x, radius);
  }
  roof(tools);
  arcade(tools, open.parlour || open.kitchen);
  things(tools);
  sideWall(tools);
}
