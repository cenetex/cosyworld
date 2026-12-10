import { readingScore } from "./tarot-score.mjs";
import { wakeContext } from "./audio-wake.mjs";
import { mediaUrl } from "./media.mjs";
import streams from "./music-streams.json" with { type: "json" };
import song from "./tarot-reading.json" with { type: "json" };

export const TAROT_SONG = song;

export function readingClips(revealed, { intro = false, data = song } = {}) {
  const newest = [];
  for (const id of [...revealed].reverse())
    if (data.cards[id] && !newest.includes(id)) newest.push(id);
  const whole = Object.keys(data.cards).every((id) => newest.includes(id));
  return [
    ...(intro ? [data.intro.file] : []),
    ...newest.slice(0, data.reading).map((id) => data.cards[id].file),
    ...(whole ? [data.outro.file] : []),
  ];
}

const curve = (shape) =>
  Float32Array.from({ length: 64 }, (_, i) => shape(((i / 63) * Math.PI) / 2));
const RISE = curve(Math.sin);
const FALL = curve(Math.cos);
const DUCKED = 0.25;
const LEAD = 0.05;

export function createTarotReading({
  makeContext = () =>
    new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  fetchBytes = (url) =>
    fetch(url).then((reply) => (reply.ok ? reply.arrayBuffer() : Promise.reject())),
  ended = () => {},
  data = song,
} = {}) {
  let context = null,
    master = null,
    failed = false,
    take = null,
    introPlayed = false,
    unlocked = false,
    enabled = true,
    hidden = false,
    ducked = false,
    volume = 0.3,
    sleepTimer = null;
  const buffers = new Map(),
    fade = data.crossfade,
    original = new Map(Object.values(data.cards).map(card => [card.file, card]));

  function build() {
    if (context || failed) return Boolean(context);
    try {
      context = makeContext();
      master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      return true;
    } catch {
      failed = true;
      context = null;
      return false;
    }
  }
  const level = () => (enabled && !hidden ? volume * (ducked ? DUCKED : 1) : 0);
  function setLevel(seconds) {
    if (!master) return;
    const at = context.currentTime;
    master.gain.cancelScheduledValues(at);
    master.gain.setValueAtTime(master.gain.value, at);
    master.gain.linearRampToValueAtTime(level(), at + seconds);
  }
  function load(file) {
    if (!buffers.has(file)) {
      const original = `assets/music/${file}`;
      const buffer = Promise.resolve()
        .then(() => fetchBytes(mediaUrl(streams[original]?.file || original)))
        .then((bytes) => context.decodeAudioData(bytes));
      buffer.catch(() => buffers.delete(file));
      buffers.set(file, buffer);
    }
    return buffers.get(file).catch(() => null);
  }
  function finish(current) {
    if (take !== current) return;
    take = null;
    ended();
  }
  function retire(old, at) {
    try {
      old.out.gain.setValueCurveAtTime(FALL, at, fade);
    } catch {}
    for (const [source, start] of old.sources)
      try {
        if (start >= at + fade) source.stop();
        else source.stop(at + fade);
      } catch {}
  }
  function schedule(current, buffer, start, offset, duration, fadeIn, fadeOut) {
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = 0;
    gain.gain.setValueCurveAtTime(RISE, start, fadeIn);
    gain.gain.setValueCurveAtTime(FALL, start + duration - fadeOut, fadeOut);
    source.connect(gain);
    gain.connect(current.out);
    current.sources.set(source, start);
    source.onended = () => {
      current.sources.delete(source);
      gain.disconnect();
      if (current.done && !current.sources.size) finish(current);
    };
    source.start(start, offset, duration);
  }
  async function perform(current, clips, files) {
    let at = 0;
    for (const [i, clip] of clips.entries()) {
      const buffer = await clip;
      if (take !== current) return;
      if (!buffer) continue;
      const start = Math.max(at, context.currentTime + LEAD);
      if (current.previous) retire(current.previous, start);
      current.previous = null;
      const card = original.get(files[i]);
      const offset = card?.preRoll || 0;
      const duration = buffer.duration - offset - (card?.postRoll || 0);
      const edge = Math.min(fade, duration / 3);
      schedule(current, buffer, start, offset, duration, edge, edge);
      at = start + duration - edge;
    }
    current.done = true;
    if (current.sources.size) return;
    if (current.previous?.sources.size) take = current.previous;
    else finish(current);
  }
  async function performSpread(current, cards, ready) {
    const buffers = await Promise.all(cards.map(card => card && load(card.file)));
    if (take !== current) return;
    if (!buffers.some(Boolean) || (!hidden && !await wakeContext(context)) || take !== current) {
      finish(current);
      return;
    }
    const start = context.currentTime + LEAD;
    const score = readingScore(cards, buffers.map(buffer => buffer?.duration), data.beats);
    if (current.previous) retire(current.previous, start);
    current.previous = null;
    for (const [i, part] of score.entries()) {
      if (buffers[i]) schedule(current, buffers[i], start + part.start, part.offset,
        part.end - part.offset, part.fadeIn, part.fadeOut);
    }
    current.done = true;
    const last = score.at(-1);
    ready({ cues: score.map(part => part.cue), end: last.start + last.end - last.offset,
      until: seconds => (start + seconds - context.currentTime) * 1000 });
  }
  function play(files, performTake) {
    if (!unlocked || !enabled || !files.length || !build()) return false;
    if (!hidden) void wakeContext(context);
    const out = context.createGain();
    out.connect(master);
    const previous = take?.sources.size ? take : take?.previous ?? null;
    const current = { out, previous, sources: new Map(), done: false };
    take = current;
    setLevel(0.15);
    void performTake(current).catch(() => finish(current));
    return true;
  }
  function stop() {
    if (!take) return;
    const old = take;
    take = null;
    for (const each of [old, old.previous])
      if (each && context) retire(each, context.currentTime);
  }

  return {
    spread(ids, ready) {
      return play(ids, current => performSpread(current, ids.map(id => data.cards[id]), ready));
    },
    reveal(revealed) {
      try {
        const intro = !introPlayed && !take;
        const files = readingClips(revealed, { intro, data });
        if (play(files, current => perform(current, files.map(load), files)) && intro)
          introPlayed = true;
      } catch {
        take = null;
      }
    },
    stop,
    get sounding() {
      return Boolean(take);
    },
    setDucked(value) {
      if (ducked === Boolean(value)) return;
      ducked = Boolean(value);
      setLevel(ducked ? 0.3 : 0.8);
    },
    setEnabled(value) {
      enabled = Boolean(value);
      if (!enabled) stop();
      setLevel(0.3);
    },
    setVolume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.max(0, Math.min(1, value));
      setLevel(0.15);
    },
    setHidden(value) {
      if (hidden === Boolean(value)) return;
      hidden = Boolean(value);
      clearTimeout(sleepTimer);
      setLevel(hidden ? 0.3 : 0.4);
      if (!context) return;
      if (!hidden) return void wakeContext(context);
      sleepTimer = setTimeout(() => {
        if (hidden) Promise.resolve(context.suspend?.()).catch(() => {});
      }, 300);
    },
    unlock() {
      unlocked = true;
      if (context && !hidden) void wakeContext(context);
    },
  };
}
