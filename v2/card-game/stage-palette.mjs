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
  [/^greek-underworld/, 0x3f5363, 0x25364c],
  [/^greek-aether/, 0x315568, 0x213550],
  [/^greek-(argive|argos|argolid)/, 0xb77c58, 0x573b48],
  [/^greek-(mycenae|troezen|troy|trojan)/, 0x9b6654, 0x493445],
  [/^greek-(delphi|ion-court|road-sacred|oeta|trachis)/, 0xa67a69, 0x48384e],
  [/^greek-(academy|colonus|olive|attic-farm)/, 0x92946c, 0x354751],
  [/^greek-(acharnae|wine-press|festival)/, 0xa06a62, 0x543247],
  [/^greek-(athens|acropolis|assembly|thinkery|demos|jury-house|civic)/, 0xc49c74, 0x454568],
  [/^greek-(piraeus|harbor|pagasae|aulis|ship|scylla|sicily|thetis|ajax-landing)/, 0x71999c, 0x283f5a],
  [/^greek-(susa|egypt|tauris|scythian)/, 0x74898e, 0x2d3957],
  [/^greek-/, 0xb58768, 0x443754],
  [/^elysium-(gold|void-0(06|19))/, 0x594767, 0x352944],
  [/^elysium-(keystone|void-0(03|09|13))/, 0x37506b, 0x222b4d],
  [/^elysium-/, 0x41446c, 0x252445],
  [/^ruby-high-(science|greenhouse)/, 0x7a9d92, 0x304a57],
  [/^ruby-high-(cafeteria|courtyard)/, 0xc77d68, 0x64384b],
  [/^ruby-high-/, 0xb88a6c, 0x4e3e55],
  [/^(forest-cottage|attic|loft|boardyai)/, 0xa77459, 0x65414a],
  [/^(ratiradio|theatre|train|belfry)/, 0x94666a, 0x49344c],
  [/^hoppycat-(prism|meraki|settled)/, 0xac7180, 0x57375e],
  [/^hoppycat-/, 0x689f9a, 0x344564],
  [/^solar-/, 0xc49669, 0x57405b],
  [/^(willows|pond|station|behind-station)/, 0x699999, 0x2c4658],
  [/^wilderness-(mirror|highland|cairn|heather|frost|snow)/, 0x899aab, 0x374469],
  [/.*/, 0x81966a, 0x304951],
].map(([match, day, night]) => [match, pigment(day), pigment(night)]);

export function stageTint(id, night = false) {
  const [, sun, moon] = washes.find(([pattern]) => pattern.test(id));
  return sun.map((v, i) => mix(v, moon[i], Number(night)));
}
