import { clamp, hash, smooth } from "./math.mjs";
import { lineMood } from "./feelings.mjs";

export { lineMood };

const ease = (from, to, f, span) => from + (to - from) * smooth(clamp(f / span));

export function derivePerformance({
  busy = false, beat = null, revealing = false, voice = false, holdUntil = 0, now = 0, complete = false,
} = {}) {
  const silent = Boolean(beat?.silent);
  const speaker = beat?.speaker || null;
  const listener = beat?.listener || null;
  const mood = beat?.mood || lineMood(beat?.text || "");
  let phase = "idle";
  if (speaker && !silent && (revealing || voice)) phase = "speaking";
  else if (speaker && (silent || now < holdUntil)) phase = "hold";
  else if (busy) phase = "approach";
  return { phase, speaker, listener, typing: phase === "speaking", silent, mood, holdUntil,
    ...(beat?.key && { line: { key: beat.key, notable: beat.notable ?? null, complete, busy,
      ...(beat.reaction && { reaction: beat.reaction }), ...(beat.strength && { strength: beat.strength }) } }) };
}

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

const FACES = {
  warm: { smile: [.82, .78], cheek: .95, brow: [.55, .55], lid: .2 },
  amused: { smile: [1.15, .45], cheek: .6, brow: [1, .1], lid: .06, say: .9 },
  guarded: { smile: [-.2, -.05], cheek: .3, brow: [-.55, .3], lid: .46, side: .26, say: .55 },
  angry: { smile: [-.4, -.4], cheek: .35, brow: [-1, -1], lid: .16, lips: .95, say: 1 },
  afraid: { smile: [-.55, -.55], cheek: 0, brow: [.95, .95], lid: -.2, lips: .1, side: .16, gape: .16, say: .85 },
  sad: { smile: [-1, -1], cheek: 0, brow: [1.15, 1.15], lid: .34, say: .6 },
  shocked: { smile: [-.4, -.4], cheek: 0, brow: [1.45, 1.45], lid: -.5, lips: -.4, gape: 1.05, say: 1 },
};
const FULL = { slight: .7, clear: 1, strong: 1.15 };

export function expressionTrack(id) {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const offset = (seed % 977) / 977;
  const pace = 0.9 + 0.19 * offset;
  const period = 3.32 + 1.37 * offset;
  const weights = new Float32Array(10);
  const face = { weights, nod: 0, tilt: 0, gaze: 0 };
  const eyesOut = { eye: 0, lid: 0, blink: 0 };
  let lastOpening = 0, lastTime = 0;
  function sampleEyes(time, facing, fates, hold = 1.85, base = 0.34, smile = 0) {
    const t = time * pace + 4.8 * offset;
    const direction = facing === "left" ? -1 : 1;
    const wild = fates?.mad || fates?.raving ? 1 : 0;
    const blink = (1 - wild) * blinkTrack(time, period, 2.75 * offset);
    const micro = 0.05 * (2 * hash(Math.floor(t * 3.1), 5) - 1);
    const eye = direction * Math.max(0.02, base - 0.3 * fixation(t, hold, 0.08, 3) + micro) * (1 - 0.15 * blink);
    const lid = fates?.blind ? 1 : (1 - wild) * Math.min(1, blink + (1 - blink) * (0.1 + 0.08 * smile));
    eyesOut.eye = eye;
    eyesOut.lid = lid;
    eyesOut.blink = blink;
    return eyesOut;
  }
  function sample(time, role, facing, fates, mood = "calm", speechLevel = null, look = null, strength = "clear") {
    if (!role) return null;
    const t = time * pace + 4.8 * offset;
    const direction = facing === "left" ? -1 : 1;
    const speaking = role === "speak";
    const focus = role === "focus";
    const waiting = role === "anticipate";
    const reacting = role === "react";
    const beat = look != null ? 0 : Math.sin(4.13 * t + 0.54 * Math.sin(2.7 * t));
    const stress = smooth(clamp(0.54 + 0.58 * beat));
    const pause = smooth(clamp(1.6 + 1.95 * Math.sin(2.97 * t)));
    const syllable = 0.5 + 0.5 * Math.sin(21.7 * t + 1.12 * Math.sin(7.5 * t));
    const dt = time - lastTime;
    const envelope = typeof speechLevel === "number" && Number.isFinite(speechLevel);
    if (speaking) {
      if (envelope) {
        const target = fates?.mute ? 0 : clamp(speechLevel);
        const stepDt = dt > 0 && dt <= 0.15 ? dt : 0.042;
        const tau = target >= lastOpening ? 0.028 : 0.065;
        lastOpening += (target - lastOpening) * (1 - Math.exp(-stepDt / tau));
      } else {
        lastOpening = fates?.mute ? 0 : pause * (0.72 + 0.28 * stress) * smooth(syllable);
      }
      lastTime = time;
    } else if (dt <= 0 || dt > 0.5 || fates?.mute) lastOpening = 0;
    const opening = speaking ? lastOpening : lastOpening * (1 - clamp(dt / 0.14));
    let smile = speaking ? 0.26 + 0.25 * stress : focus ? 0.44 : 0.12;
    let brow = speaking ? 0.18 + 0.61 * stress : focus ? 0.28 : waiting ? 0.22 : 0.16 + 0.19 * stress;
    const wild = fates?.mad || fates?.raving ? 1 : 0;
    const felt = !wild && (speaking || reacting) ? FACES[mood] : null;
    const hold = speaking ? 1.35 : focus ? 2.2 : 1.85;
    const base = speaking ? 0.33 : waiting ? 0.36 : 0.34;
    const gaze = direction * (base - 0.3 * fixation(t - 0.1, hold, 0.6, 3));
    const { eye, lid, blink } = sampleEyes(time, facing, fates, hold, base, smile);
    weights[0] = smile;
    weights[1] = smile * 0.84;
    weights[2] = 0.79 - 1.76 * opening;
    weights[3] = 1.15 * smile + 0.07 * blink;
    weights[4] = brow + 0.3 * wild - 0.08 * blink;
    weights[5] = brow * (0.89 + 0.11 * direction) - 0.08 * blink;
    weights[6] = -eye;
    weights[7] = weights[8] = lid;
    weights[9] = 0.75 * opening;
    if (felt) {
      const k = FULL[strength] ?? 1, lift = speaking ? .12 * (stress - .5) : 0;
      weights[0] = felt.smile[0] * k + lift;
      weights[1] = felt.smile[1] * k + lift;
      weights[2] = (felt.lips == null ? .79 : .79 + (felt.lips - .79) * (speaking ? .3 : k)) - 1.76 * opening;
      weights[3] = felt.cheek * k + .07 * blink;
      weights[4] = felt.brow[0] * k + lift - .08 * blink;
      weights[5] = felt.brow[1] * k + lift - .08 * blink;
      weights[9] = Math.max((felt.gape ?? 0) * k * (speaking ? .3 : 1), Math.min(1, (felt.say ?? .75) * k) * opening);
      if (fates?.mute) {
        weights[2] = .79;
        weights[9] = 0;
      }
      if (!fates?.blind) weights[7] = weights[8] = Math.max(blink, felt.lid * k);
    }
    if (look != null) {
      weights[3] = Math.max(0, weights[3]);
      weights[6] = -look - (felt?.side ?? 0) * Math.sign(look || 1);
      face.nod = face.tilt = face.gaze = 0;
      return face;
    }
    const nod = waiting ? 0.6 : reacting ? 1.5 : 2.8;
    face.nod = speaking
      ? 4.2 * beat * (envelope ? 0.35 + 0.65 * lastOpening : pause)
      : nod * Math.pow(stress, 4);
    const tilt = reacting && mood === "sad" ? -3.2 : -1.6;
    face.tilt = direction * (speaking ? 2.8 * Math.sin(2.13 * t) : tilt) + 4.5 * wild * Math.sin(0.9 * t);
    face.gaze = gaze;
    return face;
  }
  sample.eyes = (time, facing, fates) => sampleEyes(time, facing, fates);
  return sample;
}
