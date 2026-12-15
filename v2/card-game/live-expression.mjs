const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);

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
    const dart = smooth(clamp(3.6 * Math.sin(2.28 * t) - 2.4));
    const gaze = direction * ((speaking ? 0.33 : 0.49) - 0.3 * dart);
    const age = ((time + 2.75 * offset) % period) - 1.64;
    const wild = fates?.mad || fates?.raving ? 1 : 0;
    const blink = fates?.blind ? 1 : (1 - wild) * smooth(clamp(1.23 - Math.abs(age) * (age < 0 ? 13 : 8)));
    weights[0] = smile;
    weights[1] = smile * 0.84;
    weights[2] = 0.79 - 1.76 * opening;
    weights[3] = 0.63 * smile;
    weights[4] = brow + 0.3 * wild;
    weights[5] = brow * (0.89 + 0.11 * direction);
    weights[6] = -gaze;
    weights[7] = weights[8] = blink;
    face.nod = speaking ? 4.2 * beat * pause : 2.8 * Math.pow(stress, 4);
    face.tilt = direction * (speaking ? 2.8 * Math.sin(2.13 * t) : -1.6) + 4.5 * wild * Math.sin(0.9 * t);
    face.gaze = gaze;
    return face;
  };
}
