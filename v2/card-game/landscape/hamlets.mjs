import { spiral } from "./spiral.mjs";
import { plankWood, theban } from "../shore-materials.mjs";
import { samples } from "./relief.mjs";
import { grade, spans } from "./valley.mjs";

const timber = "#603e34",
  beam = "#815440",
  trim = "#e7bd7a",
  stone = "#847c73";

function finial(quad, at, edge) {
  const ring = (i, h, radius) => {
    const angle = (i + .5) * Math.PI / 4;
    return at(2.96 + radius * Math.sin(angle), edge + radius * Math.cos(angle), h);
  };
  const courses = [
    [.48, .235], [.56, .256, "#85725d"], [.61, .215, "#c09563"],
    [.93, .188, "#a87849"], [.975, .205, "#6b533f"],
    [1.04, .166, "#c89556"], [1.13, .079, "#cb9b62"], [1.14, 0, "#d4ac72"],
  ];
  for (let j = 1; j < courses.length; j++) {
    const [h, r, color] = courses[j], [y, w] = courses[j - 1];
    for (let i = 0; i < 8; i++)
      quad({ ...theban.masonry, color }, [
        ring(i, y, w), ring(i + 1, y, w), ring(i + 1, h, r), ring(i, h, r),
      ], undefined, .78 + .18 * Math.cos((i + 1) * Math.PI / 4));
  }
  const carving = (i, width) => {
    const [u, v] = spiral(i / 28);
    return at(2.96 + .079 * u + width, edge + .205 - .01 * v, .77 + .108 * v + width);
  };
  for (let i = 0; i < 28; i++)
    quad("#ffdea1", [carving(i, -.013), carving(i, .013), carving(i + 1, .013), carving(i + 1, -.013)]);
}

function stoneBridge({ box, quad }, at, length, arch) {
  const stone = { ...theban.masonry, color: arch ? "#977b69" : "#647180" };
  const cap = arch ? "#d6b58e" : "#9aa696";
  box(stone, at(0, 0, -0.142), [length, 2 * 0.142, 2.12]);
  for (let i = 0; i < length * 2; i++) {
    const x = (i - length) * 0.5 + 0.25;
    box(cap, at(x, 0, -0.024), [0.483, 0.055, 2.13], undefined, 0.91 + 0.12 * Math.sin(i * 7));
    for (const edge of [-1, 1]) {
      const h = edge === 1 ? 0.11 : arch ? 0.42 : 0.22;
      box(stone, at(x, edge, h / 2), [0.49, h, 0.21]);
      box(cap, at(x, edge, h), [0.499, 0.064, 0.25]);
    }
  }
  for (const side of [-1, 1]) {
    box(stone, at(side * 2.96, 0, -1.35), [1.07, 2.24, 2.1]);
    for (const edge of [-1, 1]) {
      box(stone, at(side * 2.96, edge, 0.18), [0.36, 0.74, 0.36]);
      if (arch || side < 0) box(cap, at(side * 2.96, edge, 0.56), [0.42, 0.1, 0.42]);
      else finial(quad, at, edge);
    }
  }
  if (!arch) return;
  const underside = (x) => -1.92 + Math.sqrt(Math.max(0, 1 - (x / 2.45) ** 2)) * 1.41;
  for (let i = 0; i < 15; i++) {
    const x = (i - 7.5) * 4.9 / 15;
    const u = x + 4.9 / 15, y = underside(x), v = underside(u);
    quad("#534252", [at(x, -1, y), at(x, 1, y), at(u, 1, v), at(u, -1, v)]);
    for (const edge of [-1, 1]) {
      quad(stone, [at(x, edge, -0.27), at(x, edge, y), at(u, edge, v), at(u, edge, -0.27)]);
      const rim = edge * 1.021;
      quad(i === 7 ? "#ffd68f" : cap,
        [at(x, rim, y), at(x, rim, y + 0.21), at(u, rim, v + 0.21), at(u, rim, v)],
        undefined, 0.86 + 0.11 * (i % 3));
    }
  }
}

function crossing(kit, { x, z, length, north, style }) {
  const { quad, box, beam: rail } = kit;
  const at = (i, j, h = 0) => {
    const depth = z + (north ? i : j);
    return [x + (north ? j : i), grade(depth) + h, depth];
  };
  if (style === "arch" || style === "slate")
    return stoneBridge(kit, at, length, style === "arch");
  const snow = style === "snow";
  const half = north ? 1.82 : snow ? 0.88 : 1.02;
  if (snow) {
    for (const side of [-1, 1]) {
      for (const edge of [-0.64, 0.64]) {
        const x = side * 2.24;
        const rock = { ...theban.masonry, color: "#778294" };
        box(rock, at(x, edge, -2.61), [0.56, 4.94, 0.57]);
        rail(timber, at(x, edge, -1.59), at(side * 0.35, edge, -0.16), 0.24);
        box(rock, at(x, edge, -0.32), [0.94, 0.32, 0.76]);
      }
    }
  }
  const oak = { ...theban.oak, color: "#825137" };
  const n = length * 4;
  for (let i = 0; i < n; i++) {
    const u = i / 4 - length / 2,
      v = u + 0.25;
    const end = half + 0.03 * Math.sin(i * 8);
    const shade = 0.92 + 0.08 * Math.sin(5 * i);
    const plank = (a, b, y, color) =>
      quad(
        color,
        [at(a, -end, y), at(b, -end, y), at(b, end, y), at(a, end, y)],
        undefined,
        shade,
      );
    plank(u, v, 0.002, timber);
    plank(u + 0.01, v - 0.01, 0.004, north ? "#846a4e" : plankWood);
    for (const side of [-end, end])
      quad(
        beam,
        [
          at(u, side, 0),
          at(v, side, 0),
          at(v, side, -0.15),
          at(u, side, -0.15),
        ],
        undefined,
        shade,
      );
  }
  for (const sign of [-1, 1]) {
    const j = sign * (half - 0.08);
    const high = north || sign < 0;
    const top = high ? (snow ? 0.91 : 0.72) : 0.14;
    if (north) {
      for (const h of [0.22, 0.53, 0.76]) {
        rail(timber, at(-2.9, j, h), at(2.9, j, h), 0.16);
        for (const u of [-2.56, -0.92, 0.92, 2.56])
          rail("#d2aa6c", at(u - 0.055, j, h), at(u + 0.055, j, h), 0.19);
      }
      for (const u of [-2.56, -0.92, 0.92, 2.56])
        box(oak, at(u, j, -0.31), [0.17, 2.36, 0.17]);
      continue;
    }
    const posts = [-0.42, -0.19, 0.19, 0.42].map((f) => f * length);
    for (const [i, u] of posts.entries()) {
      box(oak, at(u, j, (top - 0.94) / 2), [0.15, top + 1.16, 0.15]);
      box("#314545", at(u, j, top + 0.065), [0.18, 0.08, 0.18]);
      const near = j + (north ? -0.092 : 0.092);
      const point = (x, y) => at(u + x, near, top + y);
      quad(trim, [point(-0.062, 0.06), point(0, 0.12), point(0.062, 0.06), point(0, 0)]);
      if (!i || !high) continue;
      const left = posts[i - 1];
      const rope = (t, h) =>
        at(left + t * (u - left), j, top - 0.105 - 0.58 * t * (1 - t) + h);
      for (let k = 0; k < 6; k++) {
        const a = k / 6, b = (k + 1) / 6;
        quad("#d59d56", [rope(a, 0), rope(a, 0.033), rope(b, 0.033), rope(b, 0)]);
      }
    }
    for (const s of [-1, 1]) {
      rail(oak, at(s * length * 0.44, j, top), at(0, j, top), 0.09);
      if (snow) rail("#d3e7ff", at(s * length * 0.44, j, top + 0.065), at(0, j, top + 0.065), 0.062);
      rail(oak, at(s * length * 0.19, j, -0.7), at(s * length * 0.08, j, -0.16), 0.14);
    }
    rail(oak, at(-0.49 * length, j, -0.18), at(0.49 * length, j, -0.18), 0.13);
  }
}

function house({ box, quad }, { x, z, size: s, cottage, town }, night, choose) {
  const at = (u, v, w) => [x + u * s, 0.38 + v * s, z + w * s];
  const solid = (color, u, v, w, a, b, d) => box(color, at(u, v, w), [a * s, b * s, d * s]);
  const face = (color, a, b, c, d, light = 1) =>
    quad(color, [a, b, c, d].map((p) => at(...p)), undefined, light);
  const panel = (color, u, bottom, top, width, w, light = 1) => {
    const l = u - width / 2,
      r = u + width / 2;
    face(color, [l, top, w], [r, top, w], [r, bottom, w], [l, bottom, w], light);
  };
  const dark = "#392532",
    honey = "#e7a157";
  const lotX = Math.round(x * 100), lotZ = Math.round(z * 100);
  const variant = Math.floor(choose(lotX, lotZ) * 3);
  const pane = (i) => {
    if (cottage && i < 7) return ["#3eafff", night ? [1.4, 1.45, 2.2, 2.1] : [.7, .91, 1.45, 1.31]];
    if (cottage) return ["#ffb351", night ? 2.3 : 1.32];
    if (!night) return ["#ffc668", [0.79, 0.81, 1.21, 1.16]];
    return choose(lotX + i, lotZ) < 0.58
      ? ["#ff9c3d", [2, 2, 3.2, 3.2]]
      : ["#344761", [0.82, 0.82, 1, 1]];
  };
  const [walls, tile, trimColor] = cottage
    ? ["#86b9bc", "#307e85", "#365364"]
    : [
        ["#efcf9b", "#ae5235", "#704145"],
        ["#f0b879", "#534860", "#3c4554"],
        ["#e4ddb1", "#50746f", "#2f5556"],
      ][(variant + town) % 3];
  const plaster = { ...theban.lime, color: walls };
  const roof = { ...theban.roof, color: tile };
  const wood = { ...theban.oak, color: timber };
  const sill = { ...theban.masonry, color: stone };
  const peak = cottage ? 4.54 : 3.66 + variant * 0.36;
  const ridge = cottage ? 0 : (variant - 1) * 0.51;
  const hip = !cottage && variant === 1 ? 0.85 : 0;
  solid(sill, 0, 0.105, 0, 4.2, 0.42, 3.51);
  solid(plaster, 0, 1.35, 0, 4, 2.1, 3.36);
  solid(sill, 0, 0.11, 2.02, 1.48, 0.22, 0.71);
  if (variant !== 1) {
    panel(sill, 0, -0.04, 0.11, 1.76, 2.68);
    face(sill, [-0.88, 0.11, 2.37], [0.88, 0.11, 2.37], [0.88, 0.11, 2.68], [-0.88, 0.11, 2.68]);
    if (!cottage) {
      face(roof, [-0.79, 2.47, 1.76], [0.79, 2.47, 1.76], [0.79, 2.37, 2.18], [-0.79, 2.37, 2.18]);
      panel(trimColor, 0, 2.3, 2.37, 1.58, 2.18);
    }
    for (const side of [-1, 1]) {
      const u = side * 0.88, post = side * 0.55;
      face(sill, [u, 0.11, 2.37], [u, 0.11, 2.68], [u, -0.04, 2.68], [u, -0.04, 2.37]);
      const tip = cottage ? 2.21 : 2.39;
      face(wood, [post, 1.87, 1.7], [post, tip - 0.1, 2.08], [post * 1.15, tip, 2.08], [post * 1.15, 2.05, 1.7]);
    }
  }
  const hook = cottage ? 2.39 : variant === 1 ? 1.82 : 2.06;
  panel(dark, 0.55, 1.94, cottage ? 2.11 : 2.32, 0.03, hook);
  panel(dark, 0.55, 1.7, 1.97, 0.21, hook);
  panel(theban.bronze, 0.55, 1.94, 2, 0.26, hook + 0.01);
  panel(night ? "#ffc563" : "#a17845", 0.55, 1.74, 1.94, 0.145, hook + 0.02, night ? 2.7 : 1);
  solid(wood, 0, 2.38, 0, 4.3, 0.22, 3.66);
  solid(trimColor, ridge, peak, 0, 0.17, 0.14, 4.24 - 2 * hip);
  for (const side of [-1, 1]) {
    const joint = 1.86 * side,
      end = 2.42 * side,
      tip = 2.05;

    const shade = side < 0 ? 1.1 : 0.82;
    face(roof, [ridge, peak, -2.1 + hip], [ridge, peak, 2.1 - hip], [joint, 2.48, 2.1], [joint, 2.48, -2.1], shade);
    face(roof, [joint, 2.48, -2.1], [joint, 2.48, 2.1], [end, tip, 2.1], [end, tip, -2.1], shade * 1.18);
    solid(trimColor, end, tip - 0.06, 0, 0.12, 0.15, 4.24);
    const depth = side * 1.68;
    if (hip) {
      const top = [ridge, peak, side * (2.1 - hip)];
      face(roof, [-1.86, 2.48, side * 2.1], top, top, [1.86, 2.48, side * 2.1]);
    } else {
      const top = [ridge, peak, depth];
      face(plaster, [1.86, 2.48, depth], top, top, [-1.86, 2.48, depth]);
      face(trimColor, [ridge, peak, 2.11], [joint, 2.48, 2.11], [joint, 2.21, 2.11], [ridge, peak - 0.27, 2.11]);
      face(trim, [ridge, peak, 2.12], [joint, 2.48, 2.12], [joint, 2.38, 2.12], [ridge, peak - 0.1, 2.12]);
    }
    face(trimColor, [joint, 2.48, 2.11], [end, tip, 2.11], [end, tip - 0.14, 2.11], [joint, 2.21, 2.11]);
    panel(wood, 1.93 * side, 0.28, 2.32, 0.14, 1.71);
    panel(wood, 0.55 * side, 0.28, 2.32, 0.14, 1.71);
    const u = 1.24 * side;
    panel(dark, u, 0.8, 2.08, 1, 1.72);
    for (const sign of [-1, 1]) {
      const center = u + sign * 0.2025;
      const index = side * (sign < 0 ? 1 : 3);
      for (const [i, low, high] of [[index, 0.89, 1.585], [index + side, 1.585, 1.99]]) {
        const [color, light] = pane(i);
        panel(color, center, low, high, 0.405, 1.74, light);
      }
    }
    panel(beam, u, 0.85, 2.01, 0.055, 1.76);
    panel(beam, u, 1.56, 1.61, 0.86, 1.77);
    for (const sign of [-1, 1]) {
      const a = u + sign * 0.47,
        b = u + sign * 0.65;
      face(trimColor, [a, 2, 1.74], [b, 1.96, 1.97], [b, 0.85, 1.97], [a, 0.86, 1.74]);
      if (cottage) {
        const cx = u + sign * 0.405;
        face(
          "#fff1c8",
          [cx, 1.98, 1.75],
          [cx - sign * 0.26, 1.98, 1.75],
          [cx - sign * 0.08, 1.31, 1.75],
          [cx, 1.21, 1.75],
        );
        for (const y of [0.96, 1.8])
          face(honey, [a, y, 1.75], [b, y, 1.98], [b, y + 0.047, 1.98], [a, y + 0.047, 1.75]);
      }
    }
    if (cottage) solid(trimColor, u, 0.81, 1.84, 1.06, 0.15, 0.32);
    else {
      const front = town === 0 ? 2.1 : 2;
      panel(trimColor, u, 0.68, 0.88, 1.1, front);
      face(trimColor, [u - 0.55, 0.88, 1.7], [u + 0.55, 0.88, 1.7],
        [u + 0.55, 0.88, front], [u - 0.55, 0.88, front]);
    }
    if (cottage) {
      panel(honey, u, 0.83, 0.86, 1.05, 2.01);
      for (let j = 0; j < 11; j++) {
        const h = 0.93 + 0.21 * choose(j, side),
          a = u + (j - 5) * 0.086;
        face(
          j % 2 ? "#598547" : "#93a543",
          [a, 0.87, 1.92],
          [a - 0.132, h, 1.96],
          [a + 0.03, h - 0.05, 2.08],
          [a + 0.063, 0.84, 2.03],
        );
        if (j % 3 !== 1)
          face(
            j % 2 ? "#ff8857" : "#ffbf91",
            [a - 0.07, h, 2.02],
            [a, h + 0.095, 2.02],
            [a + 0.08, h, 2.02],
            [a, h - 0.067, 2.05],
          );
      }
      face(
        wood,
        [side * 0.54, 2.39, 1.7],
        [side * 1.04, 3.25, 1.7],
        [side * 1.15, 3.17, 1.7],
        [side * 0.7, 2.39, 1.7],
      );
    }

    const sidePanel = (color, w, b, t, len, offset, light) => {
      const wall = side * offset;
      face(color, [wall, t, w - len], [wall, t, w + len], [wall, b, w + len], [wall, b, w - len], light);
    };
    sidePanel(dark, 0, 0.84, 1.93, 0.7, 2.01);
    for (const w of [-0.31, 0.31]) {
      const [color, light] = pane(side * (w < 0 ? 5 : 6));
      sidePanel(color, w, 0.93, 1.83, 0.255, 2.02, light);
    }
  }
  panel(dark, 0, 0.17, 2.29, 1.04, 1.73);
  panel(wood, 0, 0.2, 2.2, 0.9, 1.75);
  for (const h of [0.34, 1.32]) {
    panel(beam, 0, h, h + 0.67, 0.76, 1.77);
    panel(wood, 0, h + 0.055, h + 0.59, 0.66, 1.78);
  }
  panel({ ...theban.bronze, color: honey }, 0.32, 1.025, 1.155, 0.13, 1.81);
  if (!hip) {
    const ring = (j, r, w) => [ridge + r * Math.sin((j * Math.PI) / 4), 2.96 + r * Math.cos((j * Math.PI) / 4), w];
    panel(dark, ridge, 2.63, 3.29, 0.66, 1.71);
    for (let j = 0; j < 8; j++) {
      face(trimColor, ring(j, 0.46, 1.72), ring(j + 1, 0.46, 1.72), ring(j + 1, 0.34, 1.72), ring(j, 0.34, 1.72));
      const [glaze, glass] = pane(7 + j);
      face(
        glaze,
        ring(j + 0.04, 0.34, 1.72),
        ring(j + 0.96, 0.34, 1.72),
        ring(j + 0.96, 0.06, 1.72),
        ring(j + 0.04, 0.06, 1.72),
        glass,
      );
    }
  }
  if (cottage) {
    for (const sign of [-1, 1]) {
      const side = [sign * 0.82, 2.09, 2.39],
        peak = [0, 2.51, 2.39];
      face(roof, [0, 2.51, 1.69], [sign * 0.82, 2.09, 1.69], side, peak);
      face(trimColor, peak, side, [sign * 0.82, 2, 2.39], [0, 2, 2.39]);
      face(trim, peak, side, [sign * 0.82, 2.02, 2.4], [0, 2.44, 2.4]);
      solid(wood, sign * 0.59, 1.16, 2.25, 0.09, 1.95, 0.09);
    }
  }
  if (!cottage && town === 0) {
    for (const sign of [-1, 1]) {
      const end = sign * 1.82;
      face(wood, [end, 2.45, 1.74], [end - sign * 0.21, 2.45, 1.74],
        [ridge, peak - 0.45, 1.74], [ridge, peak - 0.29, 1.74]);
    }
    if (!hip) panel(wood, ridge, 2.42, peak - 0.18, 0.13, 1.73);
    for (const u of [-1.24, 1.24]) {
      for (let i = 0; i < 5; i++) {
        const a = u + (i - 2) * 0.2;
        const y = 1.1 + 0.22 * choose(lotX + i, lotZ);
        face("#739342", [a - 0.09, 0.84, 2.03], [a + 0.08, 0.84, 2.03],
          [a + 0.16, y, 1.93], [a - 0.14, y - 0.13, 1.93]);
      }
    }
  } else if (!cottage && town === 1) {
    for (const side of [-1, 1]) panel(wood, 1.73 * side, -0.02, 2.04, 0.11, 2.81);
    for (let i = 0; i < 5; i++) {
      const a = -1.89 + 0.756 * i, b = a + 0.756;
      const cloth = i % 2 ? "#f2d9a2" : variant ? "#bf6748" : "#468996";
      face(cloth, [a, 2.31, 1.78], [b, 2.31, 1.78], [b, 2, 2.94], [a, 2, 2.94]);
      face(cloth, [a, 2, 2.94], [b, 2, 2.94], [b - 0.08, 1.82, 2.94], [a + 0.08, 1.82, 2.94]);
    }
  }
  const flue = cottage || variant === 0 ? 1.28 : -1.14;
  solid(sill, flue, peak - 0.72, -0.69, 0.53, 1.94, 0.6);
  solid(wood, flue, peak + 0.24, -0.69, 0.68, 0.13, 0.73);
  if (cottage) solid(trimColor, flue, peak + 0.39, -0.69, 0.39, 0.21, 0.46);
}

export function hamlets(kit, { homes }, { night, seen, seed }) {
  const choose = samples(seed, "wilderness")("house joinery");
  for (const span of spans) crossing(kit, span);
  for (const home of homes)
    if (!home.cottage || seen.includes("forest-cottage"))
      house(kit, home, night, choose);
  if (!seen.includes("forest-garden")) return;
  for (const [x, z] of [
    [-19, 22],
    [-16, 22],
    [-13.4, 22],
  ]) {
    for (const h of [0.34, 0.65])
      kit.box(beam, [x, grade(z) + h, z], [3.05, 0.12, 0.085]);
    for (const side of [-1, 1])
      kit.box(
        timber,
        [x + side * 1.42, grade(z) + 0.41, z],
        [0.15, 1.06, 0.15],
      );
  }
}
