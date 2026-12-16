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
