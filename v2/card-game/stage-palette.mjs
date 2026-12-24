import { clamp, mix } from "./math.mjs";

export const amber = "vec3(1.,.59,.24)";
export const INTERIOR_GRADE = 0.16;
const css = (n) => Number(n.toFixed(3));

export function skyPalette(sun, sky, coast, indoors, warmth = Math.max(0, sun[0] - sun[2])) {
  const night = indoors ? sky * INTERIOR_GRADE : sky;
  const sunset = clamp((warmth - 0.06) / 0.36);
  const blend = (day, midnight, evening) => day.map((v, i) =>
    mix(mix(v, midnight[i], sky), evening[i], sunset));
  const air = coast
    ? blend([0.48, 0.75, 1, 0.115], [0.09, 0.16, 0.39, 0.21], [1, 0.69, 0.42, 0.16])
    : blend([0.62, 0.78, 1, 0.19], [0.13, 0.17, 0.44, 0.32], [1, 0.72, 0.49, 0.24]);
  const water = coast
    ? blend([0.027, 0.34, 0.59, 1.5], [0.028, 0.072, 0.2, 0.95], [0.23, 0.18, 0.48, 1.5])
    : blend([0.078, 0.5, 0.64, 0.88], [0.035, 0.1, 0.26, 0.55], [0.3, 0.24, 0.54, 0.88]);
  const shade = sun.map((v, i) => indoors
    ? 1 + (v - 1) * INTERIOR_GRADE + sky * [0.16, 0.04, -0.07][i]
    : 1 + (v - 1) * 0.86);
  return {
    sky, air, water, shade, warmth, ...castPalette(night, warmth),
  };
}

// Overcast rain: a grey cloud sky and horizon, no low sun, and softer
// shadows. The night share never drops, so a wet night stays night.
export function rainPalette(palette) {
  const tone = (day, night) => day.map((v, i) => mix(v, night[i], palette.sky));
  return {
    ...palette,
    sky: Math.max(palette.sky, 0.22),
    warmth: 0,
    air: tone([0.74, 0.76, 0.79, 0.1], [0.16, 0.2, 0.32, 0.18]),
    water: tone([0.2, 0.34, 0.44, 1.3], [0.05, 0.09, 0.18, 0.95]),
    shade: palette.shade.map((v, i) => Math.min(v, 1) * [0.9, 0.94, 1][i]),
  };
}

export function fadePalette(from, to, k) {
  if (!from || k >= 1) return to;
  if (k <= 0) return from;
  const fade = (a, b) => Array.isArray(b) ? b.map((v, i) => mix(a[i], v, k)) : typeof b === "number" ? mix(a, b, k) : b;
  return Object.fromEntries(Object.entries(to).map(([name, value]) => [name, fade(from[name], value)]));
}

export function castPalette(night, warmth = 0) {
  return {
    night,
    dusk: 0.18 + 0.65 * night - 0.4 * warmth,
    glow: 1 - 0.48 * night,
    figure: `brightness(${css(1 - 0.14 * night)}) saturate(${css(1 - 0.1 * night)})`,
  };
}

const pigment = rgb => [rgb >> 16, (rgb >> 8) & 255, rgb & 255].map(v => v / 255);
const washes = [
  [/^greek-underworld/, 0x3f5363, 0x25364c, 0x8bffe4, 0x54e0be],
  [/^greek-aether/, 0x315568, 0x213550, 0x9effff, 0x6dd3ff],
  [/^greek-(argive|argos|argolid)/, 0xb77c58, 0x573b48, 0xffdb8e, 0xff9d48],
  [/^greek-(mycenae|troezen|troy|trojan)/, 0x9b6654, 0x493445, 0xffb476, 0xff7354],
  [/^greek-(delphi|ion-court|road-sacred|oeta|trachis)/, 0xa67a69, 0x48384e, 0xffe7bf, 0xedb1f2],
  [/^greek-(academy|colonus|olive|attic-farm)/, 0x92946c, 0x354751, 0xf5ffbb, 0xffdb82],
  [/^greek-(acharnae|wine-press|festival)/, 0xa06a62, 0x543247, 0xffd39f, 0xff957d],
  [/^greek-(athens|acropolis|assembly|thinkery|demos|jury-house|civic)/, 0xc49c74, 0x454568, 0xfff1bc, 0xffcc80],
  [/^greek-(piraeus|harbor|pagasae|aulis|ship|scylla|sicily|thetis|ajax-landing)/, 0x71999c, 0x283f5a, 0xa9f7ff, 0x79bfff],
  [/^greek-(susa|egypt|tauris|scythian)/, 0x74898e, 0x2d3957, 0xffd797, 0xb3dfff],
  [/^greek-/, 0xb58768, 0x443754, 0xffdda6, 0xffa963],
  [/^elysium-(gold|void-0(06|19))/, 0x594767, 0x352944, 0x91fffa, 0x54edf8],
  [/^elysium-(keystone|void-0(03|09|13))/, 0x37506b, 0x222b4d, 0x77dcff, 0x4dc3ff],
  [/^elysium-/, 0x41446c, 0x252445, 0x86faff, 0x4cdeff],
  [/^ruby-high-(science|greenhouse)/, 0x7a9d92, 0x304a57, 0xb9fff5, 0x6bffd9],
  [/^ruby-high-(cafeteria|courtyard)/, 0xc77d68, 0x64384b, 0xffcc83, 0xff8646],
  [/^ruby-high-/, 0xb88a6c, 0x4e3e55, 0xffedb3, 0xff998d],
  [/^(forest-cottage|attic|loft|boardyai)/, 0xa77459, 0x65414a, 0xffbc54, 0xff9232],
  [/^(ratiradio|theatre|train|belfry)/, 0x94666a, 0x49344c, 0xffdb9c, 0xff8a81],
  [/^hoppycat-(prism|meraki|settled)/, 0xac7180, 0x57375e, 0xffb7d1, 0xff7ebf],
  [/^hoppycat-/, 0x689f9a, 0x344564, 0xb6fff5, 0x87d5ff],
  [/^solar-/, 0xc49669, 0x57405b, 0xffe785, 0xffad43],
  [/^(willows|pond|station|behind-station)/, 0x699999, 0x2c4658, 0xb6faff, 0x7dceff],
  [/^wilderness-(mirror|highland|cairn|heather|frost|snow)/, 0x899aab, 0x374469, 0xd8f8ff, 0x9cafff],
  [/.*/, 0x81966a, 0x304951, 0xfff4a6, 0xc3f7be],
].map(([match, day, night, poolDay, poolNight]) =>
  [match, pigment(day), pigment(night), pigment(poolDay), pigment(poolNight)]);

const steel = pigment(0xa3c9f7), sunset = pigment(0xffb466), sunrise = pigment(0xffdcc4);
export function stageColors(id, night = false) {
  const [, day, moon, sunPool, moonPool] = washes.find(([pattern]) => pattern.test(id));
  const practical = /^(forest-cottage|attic|loft|boardyai|ruby-high|ratiradio|theatre|train|belfry)/.test(id);
  const luminous = /^(elysium-|greek-(underworld|aether))/.test(id);
  const tint = new Float32Array(night ? moon : day), pool = new Float32Array(night ? moonPool : sunPool);
  function colorAt({ sky, warmth = 0 }, hour = 12) {
    const evening = .5 + .5 * Math.sin((hour - 12) * Math.PI / 12);
    const gold = clamp((warmth - .06) / .36) * (1 - sky) * (luminous ? .05 : .35);
    const silver = sky * (luminous ? 0 : practical ? .045 : .67);
    for (let i = 0; i < 3; i++) {
      tint[i] = mix(day[i], moon[i], sky);
      const local = mix(sunPool[i], moonPool[i], sky);
      pool[i] = mix(mix(local, steel[i], silver), mix(sunrise[i], sunset[i], evening), gold);
    }
  }
  return { tint, pool, colorAt };
}
