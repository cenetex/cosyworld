import { seedOf, random, fps, frameCount } from "./anime-story.mjs";

export const rate = 48000;
const tau = Math.PI * 2;

export function score(film) {
  const samples = new Float32Array((frameCount(film) * rate) / fps);
  const roll = random(seedOf(film.seed + film.motif + film.arc));
  const key = 48 + Math.floor(roll() * 6);
  const minor = film.arc === "farewell";
  const third = minor ? 3 : 4;
  const octave = [0, 2, third, 7, 9, 12, 14, 12, 9, 7, third, 2];
  const tune = Math.floor(roll() * 6);
  const bar = film.arc === "wish" ? 2.5 : 3;
  const change = minor ? [0, -4, -2, -5] : [0, -3, -5, -7];
  function note(at, midi, duration, gain, bell = false) {
    const start = Math.round(at * rate);
    const n = Math.min(samples.length - start, Math.floor(rate * duration));
    const step = (tau * 440 * Math.pow(2, (midi - 69) / 12)) / rate;
    const decay = Math.exp(-(bell ? 6 : 3) / (rate * duration));
    let a = gain;
    for (let j = 0; j < n; j++) {
      const angle = step * j;
      const wave =
        Math.sin(angle) +
        0.26 * Math.sin(2.005 * angle) +
        0.13 * Math.sin(angle * (bell ? 3.99 : 3.005));
      samples[start + j] +=
        wave * a * Math.min(1, j / (bell ? 220 : 1800), (n - j) / 2300);
      a *= decay;
    }
  }
  for (let i = 0; i * bar < samples.length / rate; i++) {
    const root = key + change[i % 4],
      base = i * bar;
    note(base, root - 12, bar * 1.55, 0.09);
    note(base + 0.07, root + 7, bar * 1.35, 0.06);
    note(base + 0.21, root + 12, bar * 1.22, 0.056);
    for (let k = 0; k < 4; k++) {
      const n =
        octave[(tune + i * 2 + k + Math.floor(roll() * 2)) % octave.length];
      if (k === 2 && roll() < 0.45) continue;
      note(
        base + (k * bar) / 4,
        key + 12 + n,
        2.65,
        0.082 + roll() * 0.047,
        true,
      );
    }
  }
  let frame = 0;
  for (const cut of film.cuts) {
    if (cut.shot === "face" || cut.shot === "vista") {
      const t = frame / fps + 0.13;
      note(t, key + 24, 2.33, 0.056, true);
      note(t + 0.23, key + 31, 1.5, 0.025, true);
    }
    frame += cut.frames;
  }
  let breath = 0;
  for (let i = 0; i < samples.length; i++) {
    breath = 0.97 * breath + 0.03 * (roll() - 0.5);
    samples[i] =
      (samples[i] + breath * (0.051 + 0.03 * Math.sin(i * 0.000038))) *
      Math.min(1, i / (rate * 0.45), (samples.length - i) / (rate * 1.2));
  }
  return samples;
}

export function soundtrack() {
  let context, source, saved, buffer;
  function stop() {
    source?.stop();
    source?.disconnect();
    source = null;
  }
  return {
    stop,
    play(film, seconds) {
      if (!globalThis.AudioContext) return;
      stop();
      context ??= new globalThis.AudioContext();
      context.resume().catch(() => {});
      if (saved !== film) {
        const samples = score(film);
        buffer = context.createBuffer(1, samples.length, rate);
        buffer.copyToChannel(samples, 0);
        saved = film;
      }
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0, seconds);
    },
  };
}
