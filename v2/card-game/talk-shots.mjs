import { clamp } from "./math.mjs";
import { projectFoot } from "./shore-route.mjs";
import { twoShot } from "./card-camera.mjs";
import { talkPose } from "./talk-poses.mjs";
import { pickFor, sharedFeeling } from "./feelings.mjs";

export const OPEN_MS = 650;
export const REACT_MS = 320;
export const STILL_MS = 1100;
export const AWAY_MS = 750;
const SEEN = { speaker: .42, reaction: .34 };
const GAIN = { slight: .9, clear: 1, strong: 1.14 };

const metOn = (world, id) => world.opening?.met?.[id] ??
  Object.values(world.packs ?? {}).find(pack => pack.met?.[id] != null)?.met[id];

export function lineFacts(world, line, shared = null) {
  if (!line?.actorId) return null;
  const speaker = line.actorId;
  const play = (world.log ?? []).findLast(e => e.turn === line.turn && e.kind === "action" && !e.generated &&
    e.actorId && e.targetId && (e.actorId === speaker || e.targetId === speaker));
  const listener = play ? play.actorId === speaker ? play.targetId : play.actorId : null;
  const met = listener && [speaker, listener].some(id => metOn(world, id) === line.turn);
  const asked = play?.targetId === speaker;
  const threat = ["threaten", "attack"].includes(play?.verb) ? asked ? "threatened" : "threat" : null;
  const notable = play?.accepted === false && asked ? "refusal"
    : play?.accepted === true && (play.verb === "give" || play.verb === "trade") ? "gift"
    : /[?？]["'”’)\s]*$/u.test(line.text ?? "") ? "question"
    : met ? "meeting" : null;
  const fact = threat ?? (play?.accepted === true && asked && notable !== "gift" ? "granted" : notable);
  const { feeling, reaction, strength } = pickFor({ ...line, feeling: sharedFeeling(shared, line) }, fact);
  return { listener, notable, mood: feeling, reaction, strength };
}

export function talkShot({ now, opened, first, second, speaker = null, listener = null, began = null, shown = null,
  silent = false, notable = null, strength = "clear", reduced = false, last = null, asleep = [] }) {
  const both = last?.kind === "both" ? last : { kind: "both", subject: second, partner: first };
  if (!speaker) return last ?? both;
  if (silent) return last ?? both;
  const quick = reduced || began - opened < 120;
  if (!quick && last?.kind === "both" && now < opened + OPEN_MS) return last;
  const reacting = (notable || strength === "strong") && listener && !asleep.includes(listener) && shown != null && now >= shown + (reduced ? STILL_MS : REACT_MS);
  const next = reacting ? { kind: "reaction", subject: listener, partner: speaker, strength }
    : { kind: "speaker", ...(asleep.includes(speaker) && listener ? { subject: listener, partner: speaker } : { subject: speaker, partner: listener }), strength };
  if (!last || last.kind === "both" || last.subject !== next.subject) return next;
  return reduced || last.strength === strength ? last : { ...last, strength, eased: true };
}

export function talkPair(perf, frame, present, asleep = []) {
  const both = [perf?.speaker, perf?.listener];
  const pair = perf?.line && both.every(id => present.includes(id)) ? both
    : frame?.kind === "pair" && !frame.preview ? [frame.partner, frame.subject] : null;
  return pair && pair[0] !== pair[1] && pair.every(id => present.includes(id)) &&
    !pair.every(id => asleep.includes(id)) ? pair : null;
}

const PLAIN = ["calm", "guarded"];
const felt = ({ mood = "calm", line }) => ({ mood, reaction: line.reaction ?? "calm", strength: line.strength ?? "clear" });

export function createTalk() {
  const lastPose = new Map();
  let talk = null, faced = null, heard = null;
  function pose(id, key, tone) {
    const next = talkPose(id, key, tone, lastPose.get(id));
    lastPose.set(id, next.name);
    return next;
  }
  const tone = () => !PLAIN.includes(talk.mood) ? talk.mood
    : ["refusal", "question"].includes(talk.notable) ? talk.notable : talk.mood;
  function start([first, second], now) {
    faced = [first, second];
    talk = { first, second, opened: now, line: null, last: null, speaker: null, listener: null,
      began: null, shown: null, spoke: false, silent: false, notable: null, mood: "calm",
      poses: { [first]: pose(first, "open", "wait"), [second]: pose(second, "open", "wait") } };
  }
  return {
    get faced() { return faced; },
    forget() { talk = faced = null; },
    update({ perf, pair, now, reduced = false, blocked = false, asleep = [] }) {
      const { phase, silent, line } = perf ?? {};
      const running = phase === "approach" || phase === "speaking" || (phase === "hold" && (!silent || line?.busy));
      if (blocked || !pair || !running) return (talk = null);
      if (!talk || !pair.includes(talk.first) || !pair.includes(talk.second)) start(pair, now);
      if (line && line.key !== talk.line && line.key !== heard && pair.includes(perf.speaker)) {
        heard = line.key;
        const speaker = perf.speaker, listener = pair.find(id => id !== speaker);
        const notable = silent ? null : line.notable;
        Object.assign(talk, { line: line.key, speaker, listener, silent, notable, ...felt(perf),
          began: now, shown: null, spoke: false });
        if (silent) talk.strength = talk.last?.strength;
        else talk.poses = { [speaker]: pose(speaker, line.key, tone()), [listener]: pose(listener, line.key, "listen") };
      } else if (line && line.key === talk.line && !talk.silent) {
        const { mood } = talk;
        Object.assign(talk, felt(perf));
        if (mood !== talk.mood) talk.poses = { ...talk.poses, [talk.speaker]: pose(talk.speaker, line.key, tone()) };
      }
      talk.spoke ||= phase === "speaking" && talk.speaker != null;
      if (talk.speaker && talk.shown == null && line?.complete && phase !== "speaking" &&
          (reduced || talk.spoke || now - talk.began > 60)) {
        talk.shown = now;
        if (!talk.silent && !PLAIN.includes(talk.reaction))
          talk.poses = { ...talk.poses, [talk.listener]: pose(talk.listener, talk.line, talk.reaction) };
      }
      const shot = talk.last = talkShot({ ...talk, now, reduced, asleep });
      return { ...talk, shot, due: reduced && (talk.notable || talk.strength === "strong") && talk.shown != null && shot.kind === "speaker" ? talk.shown + STILL_MS - now : null,
        away: talk.speaker && !reduced && talk.shown == null && now < talk.began + AWAY_MS ? talk.speaker : null };
    },
    mood: id => !talk?.speaker || (id !== talk.speaker && talk.shown == null) ? "calm"
      : id === talk.speaker ? talk.mood : talk.reaction,
  };
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function talkAxis(base, a, b) {
  const angle = Math.atan(Math.tan(Math.atan2(b.z - a.z, b.x - a.x) - base[3]));
  return base[3] + angle - clamp(angle * .58, -.66, .66);
}

export function facing(from, to, yaw) {
  const rel = wrap(Math.atan2(to.x - from.x, to.z - from.z) + yaw);
  const rise = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z));
  return { body: rel * .62 - yaw, head: rel * .22, eyes: rel * .16, pitch: -clamp(rise * .55, -.2, .2) };
}

export function talkCamera(base, shot, a, b, w, h, floor, human = true) {
  if (!a) return null;
  if (shot.kind === "both" || !b) return b ? twoShot(base, a, b, w, h, floor, 0, true) : null;
  const axis = talkAxis(base, a, b);
  const side = Math.sign((b.x - a.x) * Math.cos(axis) + (b.z - a.z) * Math.sin(axis)) || 1;
  const close = shot.kind === "reaction";
  const look = facing(a, b, axis);
  const yaw = axis - side * clamp(side * (look.body + look.head + axis) - SEEN[shot.kind], .72, 1.1);
  const tall = w < h * .75, low = h < 480;
  const scale = human ? close ? 1.5 : 1.18 : close ? .96 : .8;
  const near = GAIN[shot.strength] ?? 1;
  const pixels = near * Math.min(h * scale * (low ? .7 : 1), w * scale * (tall ? 1.6 : 1.18));
  const top = low ? 30 : Math.max(tall ? 84 : 65, h * (close ? .1 : .115));
  const range = close ? 2.7 : 3;
  const offset = -side * (tall ? .03 : .075) * w / pixels;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const camera = [a.x - s * range - c * offset, a.y, a.z + c * range - s * offset, yaw];
  const lens = projectFoot(a, camera, w, h, floor);
  camera[1] += (top - lens.top) / pixels;
  camera[4] = pixels / lens.pixels;
  return camera;
}
