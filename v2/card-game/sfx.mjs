import { starReading } from "./world/astrology.mjs";
import { isNight } from "./level-tiers.mjs";
import { wakeContext } from "./audio-wake.mjs";
import { COMBAT_SOUNDS, shapeCombatSound } from "./combat-sfx.mjs";
import { CHIME_FILES, shapeCardSound, shapeTurnSound, shareCardSounds } from "./card-sfx.mjs";
import { mediaUrl } from "./media.mjs";
import { voiceTone } from "./voice-tone.mjs";

// World sound effects made in the browser: a struck bell and the fight's
// sounds (combat-sfx.mjs). They wait for a user gesture, follow the volume
// and keep their own gain. The bell follows the music switch; fight sounds
// follow the Voices switch, like the letters' blips, and sit under the
// battle song.

// Inharmonic partials of a small hand bell: ratio, level, decay seconds.
const BELL = [
  [1, 1, 2.8],
  [2, 0.55, 2.2],
  [2.76, 0.4, 1.6],
  [5.4, 0.22, 0.9],
  [8.9, 0.12, 0.5],
];
const BELL_ROOT = 523;
const BELL_SECONDS = 3;
const PEAK = 0.6;
const FIGHT_PEAK = 0.4;
const CHIME_CAP = 8;

// A small seeded generator so each ring has its own slight detune.
export function seeded(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The newest committed ring after `since`, heard here or from next door.
export function heardRing(log = [], since, place, nearby = []) {
  for (let i = log.length - 1; i >= 0 && log[i].seq > since; i -= 1) {
    const entry = log[i];
    if (entry.verb !== "ring") continue;
    if (entry.locationId === place) return { seq: entry.seq, near: true };
    if (nearby.includes(entry.locationId))
      return { seq: entry.seq, near: false };
  }
  return null;
}

export function createSfx({
  makeContext = () =>
    new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  fetchBytes = (url) =>
    fetch(url).then((reply) => (reply.ok ? reply.arrayBuffer() : Promise.reject())),
} = {}) {
  let context = null,
    failed = false,
    unlocked = false,
    enabled = true,
    voices = true,
    hidden = false,
    volume = 0.3,
    ringingUntil = 0,
    cursor = null,
    chimesAsked = false;
  const chimes = new Map(),
    ringing = [];

  const audible = () => unlocked && enabled && !hidden && volume > 0;

  function build() {
    if (context || failed) return Boolean(context);
    try {
      context = makeContext();
      return true;
    } catch {
      failed = true;
      return false;
    }
  }

  let lastSky;
  function stars(world, id) {
    const actor = world.actors[id];
    const prior = lastSky;
    lastSky = { id, seed: world.run?.seed, turn: world.turn, shade: actor.fate?.state === "shade" };
    if (!prior || prior.id !== id || prior.seed !== lastSky.seed || prior.turn >= world.turn ||
        !actor.doom || actor.doom.remaining != null || !audible() || !isNight(world)) return false;
    const final = lastSky.shade && !prior.shade;
    if (!final && (actor.fate || isNight(prior) && prior.turn >= actor.doom.turn)) return false;
    if (!build()) return false;
    void wakeContext(context);
    const { house, pace, progress } = starReading(world, id);
    const root = [220, 261.63, 293.66, 329.63][house];
    const intervals = final ? [1, 1.5, 2] : [1, 1.5 + pace * (1 - progress)];
    intervals.forEach((ratio, i) => {
      const at = context.currentTime + .23 * i;
      const note = context.createOscillator(), gain = context.createGain();
      note.type = "sine";
      note.frequency.value = root * ratio;
      gain.gain.setValueAtTime(.00001, at);
      gain.gain.exponentialRampToValueAtTime(.095 * volume, at + .16);
      gain.gain.exponentialRampToValueAtTime(.00001, at + 3.8);
      note.connect(gain);
      gain.connect(context.destination);
      note.start(at);
      note.stop(at + 4);
    });
    return true;
  }

  function bell(seed = 1, { near = true } = {}) {
    if (!audible() || !build()) return false;
    void wakeContext(context);
    const now = context.currentTime;
    // One ring at a time: a second strike waits until the first has faded.
    if (now < ringingUntil) return false;
    ringingUntil = now + BELL_SECONDS;
    const random = seeded(seed);
    const root = BELL_ROOT * (1 + (random() - 0.5) * 0.03);
    const out = context.createGain();
    out.gain.value = volume * PEAK * (near ? 1 : 0.3);
    out.connect(context.destination);
    for (const [ratio, level, decay] of BELL) {
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = "sine";
      tone.frequency.value = root * ratio * (1 + (random() - 0.5) * 0.008);
      const g = gain.gain;
      g.setValueAtTime(0.0001, now);
      g.exponentialRampToValueAtTime(level / BELL.length, now + 0.004);
      g.exponentialRampToValueAtTime(0.0001, now + decay * (near ? 1 : 0.8));
      tone.connect(gain);
      gain.connect(out);
      tone.start(now);
      tone.stop(now + BELL_SECONDS + 0.1);
    }
    return true;
  }

  // One fight sound by name; the seed fixes its pitch and filter jitter.
  function fight(name, seed = 1) {
    if (!COMBAT_SOUNDS.includes(name)) return false;
    if (!unlocked || !voices || hidden || volume <= 0 || !build()) return false;
    void wakeContext(context);
    const out = context.createGain();
    out.gain.value = volume * FIGHT_PEAK;
    out.connect(context.destination);
    return shapeCombatSound(context, out, name, seeded(seed));
  }

  function loadChimes() {
    if (chimesAsked) return;
    chimesAsked = true;
    for (const [tier, file] of Object.entries(CHIME_FILES))
      Promise.resolve()
        .then(() => fetchBytes(mediaUrl(file)))
        .then((bytes) => context.decodeAudioData(bytes))
        .then((buffer) => chimes.set(tier, buffer))
        .catch(() => {});
  }
  // The card sounds (card-sfx.mjs) follow the Voices switch and the volume,
  // like the fight's. No new setting.
  const cardAudible = () => unlocked && voices && !hidden && volume > 0;
  function cardOut() {
    if (!cardAudible() || !build()) return null;
    void wakeContext(context);
    loadChimes();
    const out = context.createGain();
    out.gain.value = volume * FIGHT_PEAK;
    out.connect(context.destination);
    return out;
  }
  function chime(tier) {
    const buffer = chimes.get(tier);
    if (!cardAudible() || !buffer) return 0;
    void wakeContext(context);
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = buffer;
    level.gain.value = volume;
    source.connect(level);
    level.connect(voiceTone(context));
    source.onended = () => ringing.splice(ringing.indexOf(source) >>> 0, 1);
    ringing.push(source);
    if (ringing.length > CHIME_CAP) ringing.shift().stop();
    source.start();
    return buffer.duration * 1000;
  }
  function cardTurn(plan, seed = 1) {
    const out = cardOut();
    if (!out) return false;
    chime(plan.tier);
    return shapeTurnSound(context, out, plan, seeded(seed));
  }
  // The pack's paper slide as its cards rise, and the settle as they go back.
  function card(name, seed = 1) {
    const out = cardOut();
    return out ? shapeCardSound(context, out, name, seeded(seed)) : false;
  }
  shareCardSounds(card);

  return {
    bell,
    stars,
    prepareChimes() {
      if (voices && volume > 0 && build()) loadChimes();
    },
    fight,
    cardTurn,
    chime,
    card,
    // Ring for a new committed ring event; the first look only sets the mark.
    watch(log, place, nearby) {
      const since = cursor;
      const top = log?.at(-1)?.seq ?? 0;
      cursor = top;
      if (since === null || top < since) return false;
      const ring = heardRing(log, since, place, nearby);
      return ring ? bell(ring.seq * 2654435761, ring) : false;
    },
    setEnabled(value) {
      enabled = Boolean(value);
    },
    setVoices(value) {
      voices = Boolean(value);
    },
    setVolume(value) {
      volume = Math.max(0, Math.min(1, Number(value) || 0));
    },
    setHidden(value) {
      hidden = Boolean(value);
    },
    // Browsers allow audio only after a gesture.
    unlock() {
      unlocked = true;
      if ((enabled || voices) && build()) void wakeContext(context);
      if (voices && context) loadChimes();
    },
  };
}
