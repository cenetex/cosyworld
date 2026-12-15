const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);
const hash = (k, salt) => (Math.imul(k + 7919 * salt, 2654435761) >>> 0) / 4294967296;
const ease = (from, to, f, span) => from + (to - from) * smooth(clamp(f / span));

export function blinkPulse(age) {
  if (age < -0.02) return smooth(clamp((age + 0.08) / 0.06));
  if (age <= 0.02) return 1;
  return Math.pow(1 - clamp((age - 0.02) / 0.15), 2.2);
}

export function blinkTrack(time, period, phase = 0) {
  const u = time + phase;
  const k = Math.floor(u / period);
  const age = u - (k + 0.28 + 0.44 * hash(k, 1)) * period;
  const twice = hash(k, 2) < 0.22 ? 0.94 * blinkPulse(age - 0.24) : 0;
  return Math.max(blinkPulse(age), twice);
}

function fixation(t, hold, span, salt) {
  const k = Math.floor(t / hold);
  return ease(hash(k - 1, salt), hash(k, salt), t - k * hold, span);
}

export function expressionTrack(id) {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const offset = (seed % 977) / 977;
  const pace = 0.9 + 0.19 * offset;
  const period = 3.32 + 1.37 * offset;
  const weights = new Float32Array(9);
  const face = { weights, nod: 0, tilt: 0, gaze: 0 };
  return (time, role, facing, fates) => {
    if (!role) return null;
    const t = time * pace + 4.8 * offset;
    const direction = facing === "left" ? -1 : 1;
    const speaking = role === "speak";
    const focus = role === "focus";
    const beat = Math.sin(4.13 * t + 0.54 * Math.sin(2.7 * t));
    const stress = smooth(clamp(0.54 + 0.58 * beat));
    const pause = smooth(clamp(1.6 + 1.95 * Math.sin(2.97 * t)));
    const syllable = 0.5 + 0.5 * Math.sin(21.7 * t + 1.12 * Math.sin(7.5 * t));
    const opening = speaking && !fates?.mute ? pause * (0.72 + 0.28 * stress) * smooth(syllable) : 0;
    const smile = speaking ? 0.26 + 0.25 * stress : focus ? 0.44 : 0.12;
    const brow = speaking ? 0.18 + 0.61 * stress : focus ? 0.56 : 0.16 + 0.19 * stress;
    const hold = speaking ? 1.35 : focus ? 2.2 : 1.85;
    const base = speaking ? 0.33 : 0.49;
    const gaze = direction * (base - 0.3 * fixation(t, hold, 0.6, 3));
    const wild = fates?.mad || fates?.raving ? 1 : 0;
    const blink = (1 - wild) * blinkTrack(time, period, 2.75 * offset);
    const micro = 0.05 * (2 * hash(Math.floor(t * 3.1), 5) - 1);
    const eye = direction * Math.max(0.02, base - 0.3 * fixation(t, hold, 0.08, 3) + micro) * (1 - 0.15 * blink);
    const lid = fates?.blind ? 1 : (1 - wild) * Math.min(1, blink + (1 - blink) * 0.08 * smile);
    weights[0] = smile;
    weights[1] = smile * 0.84;
    weights[2] = 0.79 - 1.76 * opening;
    weights[3] = 0.63 * smile + 0.07 * blink;
    weights[4] = brow + 0.3 * wild - 0.08 * blink;
    weights[5] = brow * (0.89 + 0.11 * direction) - 0.08 * blink;
    weights[6] = -eye;
    weights[7] = weights[8] = lid;
    face.nod = speaking ? 4.2 * beat * pause : 2.8 * Math.pow(stress, 4);
    face.tilt = direction * (speaking ? 2.8 * Math.sin(2.13 * t) : -1.6) + 4.5 * wild * Math.sin(0.9 * t);
    face.gaze = gaze;
    return face;
  };
}
