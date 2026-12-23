const sides = [-1, 1];
export const chance = (...n) => {
  const v = Math.sin(n.reduce((s, k, i) => s + k * (12.9898 + i * 65.23), 4.1)) * 43758.5453;
  return v - Math.floor(v);
};
const lerp = (a, b, t) => a + (b - a) * t;

export function moved({ quad, box, beam, cylinder, rock }, [ox, oy, oz]) {
  const to = ([x, y, z]) => [x + ox, y + oy, z + oz];
  return {
    quad: (m, points, ...rest) => quad(m, points.map(to), ...rest),
    box: (m, at, ...rest) => box(m, to(at), ...rest),
    beam: (m, a, b, ...rest) => beam(m, to(a), to(b), ...rest),
    cylinder: (m, at, ...rest) => cylinder(m, to(at), ...rest),
    rock: (m, at, ...rest) => rock(m, to(at), ...rest),
  };
}

export function ruinTones(color, night) {
  return {
    stone: night ? color.night : color.day, deep: night ? "#241d2e" : color.deep ?? "#4b3a45", gap: night ? "#0c0a14" : "#241c28",
    worn: night ? "#84706f" : "#f3d6a6", k: night ? .86 : 1, night,
  };
}

export function giantBlock({ quad }, tones, { x0, x1, y0, y1, z, depth, seed = 0 }) {
  const { stone, k } = tones, b = .09, f = z + (chance(seed, 1) - .5) * .1;
  const hue = k * (.92 + .2 * chance(seed, 2)), nick = chance(seed, 3) > .62 ? Math.min(.3, (y1 - y0) * .22) * (.4 + .6 * chance(seed, 4)) : 0;
  const left = chance(seed, 5) > .5;
  const tl = y1 - (left ? nick : 0), tr = y1 - (left ? 0 : nick), back = z - depth;
  const mid = lerp(x0, x1, .35 + .3 * chance(seed, 6)), swell = f + .05;
  quad(stone, [[x0 + b, tl - b, f], [mid, y1 - b, swell], [mid, y0 + b, swell], [x0 + b, y0 + b, f]], undefined, hue * 1.03);
  quad(stone, [[mid, y1 - b, swell], [x1 - b, tr - b, f], [x1 - b, y0 + b, f], [mid, y0 + b, swell]], undefined, hue * .95);
  quad(stone, [[x0, tl, f - b], [x1, tr, f - b], [x1 - b, tr - b, f], [x0 + b, tl - b, f]], undefined, hue * 1.28);
  quad(stone, [[x0 + b, y0 + b, f], [x1 - b, y0 + b, f], [x1, y0, f - b], [x0, y0, f - b]], undefined, hue * .42);
  quad(stone, [[x0, tl, f - b], [x0 + b, tl - b, f], [x0 + b, y0 + b, f], [x0, y0, f - b]], undefined, hue * 1.16);
  quad(stone, [[x1 - b, tr - b, f], [x1, tr, f - b], [x1, y0, f - b], [x1 - b, y0 + b, f]], undefined, hue * .6);
  quad(stone, [[x0, y1, back], [x1, y1, back], [x1, tr, f - b], [x0, tl, f - b]], undefined, hue * 1.2);
  quad(stone, [[x0, y0, f - b], [x1, y0, f - b], [x1, y0, back], [x0, y0, back]], undefined, hue * .4);
  quad(stone, [[x0, tl, back], [x0, tl, f - b], [x0, y0, f - b], [x0, y0, back]], undefined, hue * .96);
  quad(stone, [[x1, tr, f - b], [x1, tr, back], [x1, y0, back], [x1, y0, f - b]], undefined, hue * .55);
}

export function giantWall(kit, tones, { x0, x1, base, courses, z, depth = 1.4, top = () => Infinity, holes = [], seed = 0 }) {
  let y = base;
  for (const [row, h] of courses.entries()) {
    const y1 = y + h;
    const open = holes.filter(o => o.y0 < y1 - .05 && o.y1 > y + .05).sort((a, b) => a.x0 - b.x0);
    const runs = [];
    let from = x0;
    for (const o of open) {
      if (o.x0 > from) runs.push([from, Math.min(o.x0, x1)]);
      from = Math.max(from, o.x1);
    }
    if (from < x1) runs.push([from, x1]);
    for (let [a, b] of runs) {
      while (b > a && top(b) < y1 - .01) b -= .2;
      if (b - a < .5) continue;
      const cuts = [a];
      for (let i = 0; cuts.at(-1) < b - .01; i++) {
        const next = cuts.at(-1) + 1.3 + 1.6 * chance(seed, row, i, 7);
        cuts.push(next > b - .9 ? b : next);
      }
      for (let i = 1; i < cuts.length; i++) {
        const l = cuts[i - 1], r = cuts[i];
        if (y1 > top((l + r) / 2) + .01) continue;
        kit.quad(tones.gap, [[l, y1, z - .16], [r, y1, z - .16], [r, y, z - .16], [l, y, z - .16]]);
        giantBlock(kit, tones, { x0: l + .025, x1: r - .025, y0: y + .02, y1: y1 - .02, z, depth, seed: seed + row * 17 + i });
      }
    }
    y = y1;
  }
  return y;
}

function tread({ quad }, tones, { x0, x1, y, z, run, rise, dip }) {
  const n = 4, sag = t => dip * Math.sin(Math.PI * t) ** 1.5;
  for (let i = 0; i < n; i++) {
    const [s, t] = [i / n, (i + 1) / n], [a, b] = [lerp(x0, x1, s), lerp(x0, x1, t)];
    quad(tones.worn, [[a, y, z - run], [b, y, z - run], [b, y - sag(t), z], [a, y - sag(s), z]], undefined, tones.k * .92);
    quad(tones.stone, [[a, y - sag(s), z], [b, y - sag(t), z], [b, y - rise, z], [a, y - rise, z]], undefined, tones.k * .74);
  }
}

export function giantSteps(kit, tones, { x0, x1, base, count, z, rise = .5, run = .55, notch, under = 0, seed = 0 }) {
  for (let i = 0; i < count; i++) {
    const front = z - i * run, y1 = base + (i + 1) * rise, y0 = i ? y1 - rise : base - under;
    const holes = notch ? [{ x0: notch.x0, x1: notch.x1, y0: -99, y1: 99 }] : [];
    giantWall(kit, tones, { x0, x1, base: y0, courses: [y1 - y0], z: front, depth: run + .15, holes, seed: seed + i * 31 });
  }
  if (!notch) return;
  const { x0: a, x1: b } = notch, n = count * 2, deep = z - count * run;
  for (let k = 0; k < n; k++)
    tread(kit, tones, { x0: a, x1: b, y: base + (k + 1) * rise / 2, z: z - .04 - k * (count * run - .04) / n, run: run / 2 + .06, rise: rise / 2, dip: .07 + .04 * chance(seed, k) });
  for (const [x, light] of [[a, .5], [b, .8]]) for (let i = 0; i < count; i++) {
    const front = z - i * run, y1 = base + (i + 1) * rise;
    kit.quad(tones.stone, [[x, y1, deep], [x, y1, front], [x, base, front], [x, base, deep]], undefined, light * tones.k);
  }
}

export function wallStair({ quad, box }, tones, { from, to, z, headroom = 1.8 }) {
  const [[x0, y0], [x1, y1]] = [from, to].sort((a, b) => a[1] - b[1]), n = Math.round((y1 - y0) / .24), run = (x1 - x0) / n, rise = (y1 - y0) / n;
  for (let k = 0; k < n; k++) {
    const a = x0 + k * run, l = Math.min(a, a + run), r = Math.max(a, a + run), y = y0 + (k + 1) * rise, dip = .05 + .04 * chance(k, 3);
    quad(tones.deep, [[l, y + headroom, z + .1], [r, y + headroom, z + .1], [r, y - dip, z + .1], [l, y - dip, z + .1]]);
    box(tones.worn, [(l + r) / 2, y - .06 - dip / 2, z + .14], [r - l + .02, .12, .16], undefined, tones.k);
    quad(tones.stone, [[l, y - .12, z + .11], [r, y - .12, z + .11], [r, y - .34, z + .11], [l, y - .34, z + .11]], undefined, .6 * tones.k);
  }
}

export function giantBeam({ quad }, tones, a, b, { width = 1.3, height = 1.2, seed = 0 }) {
  const { stone, k } = tones, dx = b[0] - a[0], dz = b[2] - a[2], long = Math.hypot(dx, dz) || 1;
  const nx = -dz / long * width / 2, nz = dx / long * width / 2, n = Math.max(1, Math.round(long / 2.6));
  const at = (t, s, up) => [lerp(a[0], b[0], t) + nx * s, lerp(a[1], b[1], t) + up * height, lerp(a[2], b[2], t) + nz * s];
  for (let i = 0; i < n; i++) {
    const [s, t] = [i / n, (i + 1) / n], hue = k * (.92 + .16 * chance(seed, i));
    for (const side of sides) for (const [low, high, light] of [[0, .3, .74], [.3, .36, .36], [.36, 1, 1]])
      quad(stone, [at(s, side, high), at(t, side, high), at(t, side, low), at(s, side, low)], undefined, hue * light * (side * (nx + nz) > 0 ? 1.06 : .72));
    quad(stone, [at(s, -1, 1), at(t, -1, 1), at(t, 1, 1), at(s, 1, 1)], undefined, hue * 1.4);
    quad(stone, [at(s, -1, 0), at(t, -1, 0), at(t, 1, 0), at(s, 1, 0)], undefined, hue * .4);
  }
  for (const t of [0, 1]) quad(stone, [at(t, -1, 1), at(t, 1, 1), at(t, 1, 0), at(t, -1, 0)], undefined, k * .9);
}

export function rubble({ rock, box }, tones, spots) {
  for (const [i, [x, y, z, s]] of spots.entries()) {
    if (i % 2) rock(tones.stone, [x, y + s * .4, z], [s * 1.1, s * .9, s * .9], undefined, tones.k, i * 2.3);
    else box(tones.stone, [x, y + s * .36, z], [s * 1.25, s * .72, s * .8], undefined, tones.k * 1.05, .4 - .7 * chance(i, 5));
  }
}
