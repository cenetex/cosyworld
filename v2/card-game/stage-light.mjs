import { INTERIOR_GRADE, skyPalette } from "./stage-palette.mjs";
import { DAYLIGHT_TURNS } from "./rules.mjs";
import authored from "./stage-light.json" with { type: "json" };

// Presentation-only time of day. The rules keep two light settings, each
// DAYLIGHT_TURNS plays long; the stage reads the same committed turn as a
// continuous game hour, so every viewer of a world sees the same sky. Nothing
// here is read by the rules, saves, the journal or the shared engine.
const DAY_TURNS = 2 * DAYLIGHT_TURNS;
const HOURS_PER_TURN = 24 / DAY_TURNS;

// Turn 0 is 06:00 and the painted night starts at turn 24, 18:00.
export const hourOf = (turn) => (((6 + HOURS_PER_TURN * turn) % 24) + 24) % 24;

// shade multiplies the painting, desat greys it, vignette darkens its edges,
// light and saturate grade the figures, stars fill an open sky.
const neutral = {
  shade: [1, 1, 1],
  desat: 0,
  vignette: 0,
  light: 1,
  saturate: 1,
  stars: 0,
};
const key = (hour, period, shade, desat, vignette, light, saturate, stars) => ({
  hour,
  period,
  shade: [0, 2, 4].map((at) => parseInt(shade.slice(at, at + 2), 16) / 255),
  desat,
  vignette,
  light,
  saturate,
  stars,
});
// Initial colour script; tune on .dev. Each key holds from its hour. The
// rules' light changes at 06:00 and 18:00 (turns 0 and 24), so the grade
// meets them exactly: a wake at dawn opens on full daylight and a wake at
// dusk on night (sleep spec §3). Dawn and dusk are the hour before.
export const KEYS = [
  key(0, "midnight", "48558a", 0.5, 0.6, 0.56, 0.5, 1),
  key(4, "night", "6c76a8", 0.4, 0.35, 0.7, 0.65, 0.6),
  key(5, "dawn", "f3d2c4", 0.08, 0.12, 0.95, 0.95, 0),
  key(6, "morning", "ffffff", 0, 0, 1, 1, 0),
  key(12, "noon", "ffffff", 0, 0, 1, 1, 0),
  key(15, "afternoon", "fff8ee", 0, 0, 1, 1, 0),
  key(16.25, "golden hour", "f2c98e", 0, 0.18, 1, 1.06, 0),
  key(17.25, "dusk", "9fb0d8", 0.2, 0.25, 0.85, 0.8, 0.3),
  key(18, "night", "5f6d9e", 0.4, 0.45, 0.68, 0.6, 0.8),
];
const smooth = (x) => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;

// A painted night already carries its own dark, so it keeps only this share
// of the grade (#1696: night paintings must not be darkened twice).
export const GENTLE = 0.25;

// The grade at a game hour. strength 1 is the full grade, GENTLE the
// share kept over a night painting, 0 none.
export function lightAt(hour, strength = 1, ambient = false) {
  const h = ((hour % 24) + 24) % 24;
  let at = KEYS.length - 1;
  while (at > 0 && KEYS[at].hour > h) at -= 1;
  const from = KEYS[at];
  const to = KEYS[(at + 1) % KEYS.length];
  const span = (to.hour - from.hour + 24) % 24 || 24;
  const t = smooth(((h - from.hour + 24) % 24) / span);
  const value = (name, i) => {
    const a = i === undefined ? from[name] : from[name][i];
    const b = i === undefined ? to[name] : to[name][i];
    const base = i === undefined ? neutral[name] : neutral[name][i];
    return mix(base, mix(a, b, t), strength);
  };
  return {
    hour: h,
    // Windows, rain, and lamps follow the sky even in a brightly lit room.
    dark: (1 - mix(from.light, to.light, t)) / (1 - KEYS[0].light),
    sunlight: from.shade.map((v, i) => mix(v, to.shade[i], t)),
    period: (t < 0.5 ? from : to).period,
    shade: [0, 1, 2].map((i) => value("shade", i)),
    desat: value("desat"),
    vignette: ambient ? 0 : value("vignette"),
    light: value("light"),
    saturate: value("saturate"),
    stars: ambient ? mix(from.stars, to.stars, t) : value("stars"),
  };
}

// Painted backdrops already contain some of the hour's light. The 3D sets
// start from local pigments instead, so use the full sky before that adjustment.
export function scenePalette(light, { place = "", interior, underground, lamp } = {}) {
  const coast = place.startsWith("greek-");
  const attic = place === "attic";
  const moonlit = underground || place === "pond" || (attic && !lamp);
  const sky = moonlit ? 1 : light.dark;
  const sun = moonlit ? KEYS[0].shade : light.sunlight;
  const indoors = interior || (attic && lamp);
  return skyPalette(sun, sky, coast, indoors);
}

// Whether a grade reads as night: the stars are out and the figures dim.
export const gradedNight = (light) => light.stars > 0.5 && light.light < 0.8;

// An unlit place without night art takes the full cool grade.
export const UNPAINTED_NIGHT_TINT = [0.8, 0.88, 1];
export function gradeStrength({ grade, painted = false, night = false, source }) {
  if (source?.interior) return grade ?? INTERIOR_GRADE;
  if (source) return Math.min(grade ?? 1, painted ? GENTLE : 0.35);
  if (night && painted) return grade ?? GENTLE;
  if (night) return Math.max(grade ?? 1, 1);
  return grade ?? 1;
}
// The tint multiplied into the shade as the hour darkens.
export function tintShade(light, tint, hour) {
  if (!tint) return light;
  const n = light.hour === hour ? light.dark : nightness(hour);
  return {
    ...light,
    shade: light.shade.map((v, i) => v * mix(1, tint[i], n)),
  };
}

export const isNeutral = (light) =>
  !(light.pools || []).some((pool) => pool.on > 0) &&
  light.shade.every((v) => v > 0.995) &&
  light.desat < 0.005 &&
  light.vignette < 0.005 &&
  Math.abs(light.light - 1) < 0.005 &&
  Math.abs(light.saturate - 1) < 0.005;

// How a stage moves from the hour on screen to the committed turn: a play
// eases over EASE_MS; a longer jump (a long rest) is a short time-lapse that
// sweeps through the hours between; going back in time (a new game) or a new
// place cuts.
export const EASE_MS = 4000;
export const LAPSE_MS = 3000;
export function lightPath(fromTurn, toTurn) {
  if (fromTurn == null || toTurn < fromTurn || toTurn - fromTurn > DAY_TURNS)
    return { from: toTurn, to: toTurn, duration: 0 };
  const jump = toTurn - fromTurn;
  return {
    from: fromTurn,
    to: toTurn,
    duration: jump > 4 ? LAPSE_MS : jump > 0 ? EASE_MS : 0,
  };
}

// How dark the hour itself is, whatever share the painting takes: 0 by day,
// 1 at midnight. Weather tones and light pools follow it.
export const nightness = (hour) => lightAt(hour).dark;

// A place's authored stage light (stage-light.json); places without an entry
// are open to the sky and take the full grade.
export const placeLight = (id) => authored.places[id] || {};
export const stageAmbienceAssets = Object.values(authored.places)
  .map(({ ambience }) => ambience?.impact)
  .filter(Boolean);
export const stageDepthAssets = Object.values(authored.places)
  .map(({ depth }) => depth?.map)
  .filter(Boolean);
export const LIGHT_TINTS = {
  lamp: [1.3, 1.02, 0.66],
  fire: [1.35, 0.95, 0.58],
  signal: [1.35, 0.65, 0.56],
};

const css = (n) => Number(n.toFixed(3));
// Match the shader's hard-light grade on its reference midtone.
function hardLightRgb(tint) {
  return tint.map((v) => {
    const mid = 0.42;
    const channel = v <= 1 ? v / 2 : 0.5 + (v - 1) * mid / (2 * (1 - mid));
    return Math.round(255 * channel);
  }).join(" ");
}
function poolGradient({ x, y, r, tint, on }) {
  const color = hardLightRgb(LIGHT_TINTS[tint] || LIGHT_TINTS.lamp);
  const stops = [0, 0.25, 0.5, 0.75, 1].map((distance) => {
    const opacity = smooth(on * smooth(1 - distance));
    return `rgb(${color} / ${css(opacity)}) ${distance * 100}%`;
  });
  const center = `calc(var(--art-left) + var(--art-w) * ${x / 100}) calc(var(--art-top) + var(--art-h) * ${y / 100})`;
  return `radial-gradient(circle calc(var(--art-h) * ${r}) at ${center}, ${stops.join(", ")})`;
}
export function lightStyle(light) {
  const pool = light.pools?.[0];
  const gradients = (light.pools || []).filter((p) => p.on > 0).map(poolGradient).reverse();
  return {
    "--tod-shade": `rgb(${hardLightRgb(light.shade)})`,
    "--light-pools": gradients.join(", ") || "none",
    "--tod-desat": String(css(light.desat)),
    "--tod-vignette": String(css(light.vignette)),
    "--tod-figure": `brightness(${css(light.light)}) saturate(${css(light.saturate)})`,
    // The trail vignette follows the first (portable) pool.
    "--light-x": String((pool?.x ?? 50) / 100),
    "--light-y": String((pool?.y ?? 50) / 100),
    "--light-r": String(pool?.r ?? 0.3),
    "--light-on": String(css(pool?.on ?? 0)),
  };
}
