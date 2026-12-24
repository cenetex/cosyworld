import { mapOrigin as worldOrigin } from "../realm-routes.mjs";
import { theban } from "../shore-materials.mjs";
import { crag, cutStairs, shrine } from "./last-stone.mjs";

const inside = /^greek-(underworld|aether|jocasta|polynices|road-descent|ship|scylla)/;
const abroad = /^greek-(road-(royal|scythia|ditch)|scythian|susa|troy|trojan|greek-camp|ajax|aulis|lemnos|thrace|egypt|sicily|tauris|fates)/;

const giants = [
  { home: [64, 0, -212], lamp: [-9.4, 43.6, 5], build: door, hidden: /acropolis|areopagus|colonus|road-(academy-walk|oeta-pass|argos-mycenae|saronic)/ },
  { home: [179, 0, -212], lamp: [-13.4, 39.2, 7], build: pillar, hidden: /^$/ },
];

export function giantsSeen(site) {
  if (!site.id.startsWith("greek-") || inside.test(site.id) || abroad.test(site.id)) return [];
  const [x, , z] = worldOrigin(site), at = site.region.mark("vale", site.leg, site.u);
  return giants.filter(({ home, hidden }) => {
    const ahead = z + at.z - home[2];
    return ahead > 20 && Math.abs(home[0] - x - at.x) < 1.3 * ahead && !hidden.test(site.id);
  });
}

export function giantLamp({ home, lamp }, fixed) {
  return home.map((v, i) => v + lamp[i] - fixed[i]);
}

export function skylineGiant(kit, { home, build }, fixed, night) {
  const place = (a, b, c) => [home[0] + a - fixed[0], home[1] + b - fixed[1], home[2] + c - fixed[2]];
  const tones = { stone: { ...theban.crag, color: night ? "#9a7f98" : "#b97c50" },
    rock: { ...theban.crag, color: night ? "#4a4363" : "#7d6468" }, face: .96, lit: 1.3, dark: .4, top: 1.35 };
  build(kit, place, tones, night);
}

function slab(quad, at, rows, depth, tones, seed) {
  const columns = 3, face = (row, s) => row[1] + (row[2] - row[1]) * s / columns;
  for (let i = 1; i < rows.length; i++) {
    const [low, high] = [rows[i - 1], rows[i]];
    for (let k = 0; k < columns; k++)
      quad(tones.stone, [at(face(high, k), high[0], depth / 2), at(face(high, k + 1), high[0], depth / 2),
        at(face(low, k + 1), low[0], depth / 2), at(face(low, k), low[0], depth / 2)], undefined, tones.face * (1 + .06 * Math.sin(i * 5 + k * 4 + seed)));
    for (const side of [1, 2])
      quad(tones.stone, [at(high[side], high[0], depth / 2), at(high[side], high[0], -depth / 2),
        at(low[side], low[0], -depth / 2), at(low[side], low[0], depth / 2)], undefined, side < 2 ? tones.lit : tones.dark);
  }
  for (const [[y, l, r], tone] of [[rows[0], tones.dark], [rows.at(-1), tones.top]])
    quad(tones.stone, [at(l, y, -depth / 2), at(r, y, -depth / 2), at(r, y, depth / 2), at(l, y, depth / 2)], undefined, tone);
}

function door(kit, place, tones, night) {
  const { quad } = kit;
  crag(quad, (a, b, c) => place(a * 1.7, b * .34, c + 2), tones);
  const left = [[1, -20, -8.6], [9, -19.6, -8.8], [20, -19, -9.2], [29, -18.6, -9.2], [37.4, -18.2, -9.4]];
  const right = [[1, 9, 20], [10, 9.2, 19.5], [19, 9.3, 19], [27, 9.6, 18.8], [32.2, 9.8, 18.2]];
  slab(quad, place, left, 9, tones, 1);
  slab(quad, place, right, 9, tones, 6);
  const tilt = (x, y, turn) => (a, b, c) => place(x + a * Math.cos(turn) - b * Math.sin(turn), y + a * Math.sin(turn) + b * Math.cos(turn), c);
  slab(quad, tilt(-22, 38, -.13), [[0, 0, 26.6], [2.4, -.4, 24.8], [4.1, -.2, 26], [6.6, .2, 25.2]], 10.5, tones, 3);
  slab(quad, tilt(5.4, 34, -.34), [[0, 0, 19.5], [3, .8, 20.2], [6.4, -.6, 18.6]], 10.2, tones, 9);
  cutStairs(quad, (a, b, c) => place(a - 14, b, c), 4.52, tones, night,
    Array.from({ length: 10 }, (_, i) => i % 2 ? [-2.6, 2.2, 0] : [2.6, -2.2, 0]));
  shrine(kit, place, [-9.4, 41.5], night);
}

function pillar(kit, place, tones, night) {
  const { quad, cylinder } = kit;
  crag(quad, (a, b, c) => place(a * 1.1, b * .3, c + 2), tones);
  const lean = .25, tall = 34.5, flutes = 14, drums = 6, open = 1.24 * Math.PI, wide = open / flutes;
  const tip = (x, y, z) => place(x * Math.cos(lean) - y * Math.sin(lean), 3 + y * Math.cos(lean) + x * Math.sin(lean), z);
  const radius = y => 6 - 1.7 * (y / tall) ** 1.4;
  const on = (angle, y, r) => {
    const drum = Math.min(drums - 1, Math.floor(y / tall * drums)), slip = .45 * Math.sin(drum * 2.4);
    return tip(Math.sin(angle) * r + slip, y, Math.cos(angle) * r);
  };
  const ring = (low, high, r0, r1, tone) => {
    for (let i = 0; i < flutes; i++) {
      const s = i * wide - open / 2, t = s + wide;
      quad(tones.stone, [on(s, high, r1), on(t, high, r1), on(t, low, r0), on(s, low, r0)], undefined, tone * (.9 - .5 * Math.sin(s + wide / 2)));
    }
  };
  for (let d = 0; d < drums; d++) {
    const low = d * tall / drums + .01, high = (d + 1) * tall / drums - .01, rim = high - .3;
    for (let i = 0; i < flutes; i++) {
      const a = i * wide - open / 2, m = a + wide * .5, b = a + wide * .86, c = a + wide;
      for (const [s, t, near, far, light] of [[a, m, 0, .7, .5], [m, b, .7, 0, 1.2], [b, c, 0, 0, 1.05]])
        quad(tones.stone, [on(s, rim, radius(rim) - near), on(t, rim, radius(rim) - far), on(t, low, radius(low) - far), on(s, low, radius(low) - near)],
          undefined, light * (.94 - .46 * Math.sin(m)) * (1 + .07 * Math.sin(d * 7 + i)));
    }
    ring(rim, high, radius(high) - .3, radius(high) - .3, .3);
  }
  ring(tall, tall + .9, 4.1, 4.5, .7);
  ring(tall + .9, tall + 3.2, 4.5, 7.3, 1.1);
  slab(quad, (a, b, c) => tip(a, tall + 3.2 + b, c), [[0, -7.7, 6.2], [1.1, -7.6, 7.4], [2.7, -7.7, 5]], 15, tones, 4);
  cutStairs(quad, (a, b, c) => on(a / 5.4, b, radius(b) + c), .05, tones, night, Array.from({ length: 5 }, () => [-6.4, 6.4, 0]), 6.6, 18);
  cylinder(tones.stone, place(15, 1, 9), 5.4, 5.2, 4.9, undefined, .9, 14);
  shrine(kit, (a, b, c) => place(a, b, c + 2.6), [-13.4, 38], night);
}
