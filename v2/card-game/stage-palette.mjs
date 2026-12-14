// Keep this module independent of the world so the cast and the offline
// studies can use the same light as the game.
export const amber = "vec3(1.,.59,.24)";
export const INTERIOR_GRADE = 0.16;
const css = (n) => Number(n.toFixed(3));

// sky goes from daylight (0) to midnight (1). The fourth components of air
// and water control travel fog density and wave speed, respectively.
export function skyPalette(sun, sky, coast, indoors) {
  const night = indoors ? sky * INTERIOR_GRADE : sky;
  const warmth = Math.max(0, sun[0] - sun[2]);
  const blend = (day, midnight) => day.map((v, i) => v + (midnight[i] - v) * sky);
  const air = coast
    ? blend([0.61, 0.79, 0.98, 0.084], [0.192, 0.247, 0.42, 0.21])
    : blend([0.68, 0.84, 0.95, 0.19], [0.17, 0.25, 0.46, 0.32]);
  const water = coast
    ? blend([0.027, 0.302, 0.52, 1.5], [0.036, 0.094, 0.184, 0.95])
    : blend([0.078, 0.49, 0.6, 0.88], [0.045, 0.14, 0.23, 0.55]);
  // Keep lamps warm and faces readable while the exterior cools.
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
