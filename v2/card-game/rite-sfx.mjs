import { soundJitter, voice } from "./combat-sfx.mjs";

const RITES = [
  ["greek-polynices-anointed", "oil"],
  ["greek-polynices-veiled", "cloth"],
  ["greek-burial-performed", "earth"],
];
export function riteTracker() {
  let last;
  return (world) => {
    const flags = world.packs?.["greek-drama"]?.flags || {};
    const now = RITES.map(([key]) => flags[key] === true), prev = last;
    last = { now, seed: world.run?.seed };
    if (!prev || prev.seed !== last.seed) return null;
    return RITES.find((_, i) => now[i] && !prev.now[i])?.[1] ?? null;
  };
}

const handful = [
  ["tone", "sine", 128, 58, .3, .004, .2],
  ["noise", "lowpass", 1100, 260, .34, .006, .34, .8],
];
const sounds = {
  oil: [
    [0, ["noise", "bandpass", 980, 620, .16, .06, .95, 3]],
    [.32, ["tone", "sine", 1480, 940, .05, .002, .09]],
    [.71, ["tone", "sine", 1320, 860, .04, .002, .08]],
  ],
  cloth: [
    [0, ["noise", "highpass", 1900, 880, .15, .12, .5]],
    [.22, ["noise", "bandpass", 700, 1500, .1, .08, .42, .7]],
  ],
  earth: [[0, ...handful], [.58, ...handful], [1.16, ...handful]],
};
export function playRite(context, out, cue, random) {
  for (const [delay, ...specs] of sounds[cue] || []) {
    const jitter = soundJitter(random);
    for (const spec of specs) voice(context, out, context.currentTime + delay, jitter, spec);
  }
}
