// Combat presentation: read one play's committed standoff events as beats.
//
// The rules own every outcome. This module only reads the log the rules
// wrote. Structured fields (damage, resolveBefore/After, outcome, lossCount,
// and a "retreat" or "sent-home" move) are used when present; otherwise the
// standoff state before the play and the rules' own English lines fill in.
import { currentActor, nameOf } from "./rules.mjs";

export const COMBAT_VERBS = ["threaten", "guard", "intercept", "attack"];
export const DEFEAT_MOVES = ["retreat", "sent-home"];
export const MAX_RESOLVE = 4;
const YIELDED = /after yielding to/u;
// A name inside a sentence: "strikes the keeper", not "strikes The keeper".
const ARTICLE = /^(?:The|A|An) /u;
export const inSentence = (id) =>
  nameOf(id).replace(ARTICLE, (article) => article.toLowerCase());
// A thing named with "the" once: "the lamp", "the Burial Decree", never
// "the the Burial Decree".
export const theName = (id) =>
  ARTICLE.test(nameOf(id)) ? inSentence(id) : `the ${nameOf(id)}`;

const holderRoot = (world, id) => {
  let holder = world.items?.[id]?.holder;
  const seen = new Set();
  while (world.items?.[holder] && !seen.has(holder)) {
    seen.add(holder);
    holder = world.items[holder].holder;
  }
  return holder ?? null;
};

function defeatMove(entry) {
  return (
    !entry.generated &&
    (DEFEAT_MOVES.includes(entry.verb) ||
      (!entry.verb &&
        entry.fromLocationId &&
        entry.fromLocationId !== entry.locationId &&
        YIELDED.test(entry.text || "")))
  );
}

// A standoff line the viewer took part in or saw.
export function isCombatLine(entry, viewer) {
  if (!entry || entry.generated) return false;
  const combat = COMBAT_VERBS.includes(entry.verb) || defeatMove(entry);
  if (!combat) return false;
  return (
    entry.actorId === viewer ||
    entry.targetId === viewer ||
    Boolean(entry.witnesses?.includes(viewer))
  );
}

export const lastSeq = (world) => world?.log?.at(-1)?.seq ?? 0;

function outcomeOf(entry, after) {
  if (["hit", "guarded", "yield", "sent-home"].includes(entry.outcome))
    return entry.outcome;
  if (after === 0) return "yield";
  return /guard softens/u.test(entry.text || "") ? "guarded" : "hit";
}

export function outcomeWord(beat) {
  if (beat.kind === "threaten") return "Standoff";
  if (beat.kind === "guard") return "Guarding";
  if (beat.kind === "intercept") return "Guarding";
  if (beat.outcome === "sent-home") return "Sent home";
  if (beat.outcome === "yield") return "Yields";
  if (beat.outcome === "guarded") return `Guarded −${beat.damage}`;
  return `−${beat.damage} resolve`;
}

export function telegraphText(beat) {
  const who = nameOf(beat.actorId),
    other = inSentence(beat.targetId);
  if (beat.kind === "threaten")
    return beat.itemId
      ? `${who} eyes ${theName(beat.itemId)}`
      : `${who} squares up to ${other}`;
  if (beat.kind === "guard") return `${who} stands guard`;
  // Alignment is read from the latest plays only; the rules keep no sides.
  if (beat.kind === "intercept") return `${who} guards ${other}`;
  const aimed = inSentence(beat.coveredId || beat.targetId);
  return `${who} ${beat.weapon === "spear" ? "pierces" : beat.weapon === "bow" ? "looses an arrow at" : beat.turnsOn ? "turns on" : "strikes"} ${aimed}`;
}

export const resultText = (beat) =>
  beat.front.reduce((text, id) => {
    const [first, ...rest] = text.split(nameOf(id));
    return rest.reduce((out, part) =>
      out + (/[a-z,] $/u.test(out) ? inSentence(id) : nameOf(id)) + part, first);
  }, beat.text ?? "");

// The beats of every standoff line after `sinceSeq` that the viewer saw from
// `place` (the viewer's place before the play).
export function combatBeats(before, after, { viewer, place, sinceSeq } = {}) {
  const since = sinceSeq ?? lastSeq(before);
  const here = place ?? before?.actors?.[viewer]?.place;
  const fresh = (after?.log || []).filter(
    (entry) => entry.seq > since && !entry.generated,
  );
  // Each combatant is in one battle, so one map holds every resolve, and
  // `sides` holds who guards whom after the latest plays.
  const pool = {},
    sides = new Map();
  for (const c of before?.standoffs || []) {
    Object.assign(pool, c.resolve);
    for (const [guard, ward] of Object.entries(c.covering || {}))
      sides.set(guard, ward);
  }
  const beats = [];
  for (const entry of fresh) {
    if (!COMBAT_VERBS.includes(entry.verb)) continue;
    const at = entry.locationId || entry.fromLocationId;
    if (at !== here && entry.fromLocationId !== here) continue;
    if (Array.isArray(entry.witnesses) && !isCombatLine(entry, viewer)) continue;
    const actorId = entry.actorId,
      targetId = entry.targetId,
      coveredId = entry.coveredId || null;
    // A Brace names no target.
    if (!actorId || (!targetId && entry.verb !== "guard")) continue;
    const base = {
      seq: entry.seq,
      kind: entry.verb,
      actorId,
      targetId,
      coveredId,
      // Who steps forward for this exchange: the actor, a guard taking the
      // hit, and the one aimed at.
      front: [actorId, targetId, coveredId].filter(Boolean),
      itemId: entry.itemId || null,
      locationId: here,
      text: entry.text,
      viewerInvolved: [actorId, targetId, coveredId].includes(viewer),
    };
    if (entry.verb === "threaten") {
      pool[actorId] = entry.resolveBefore ?? MAX_RESOLVE;
      pool[targetId] = MAX_RESOLVE;
    }
    for (const id of base.front) pool[id] ??= MAX_RESOLVE;
    if (entry.verb === "intercept") sides.set(actorId, targetId);
    if (entry.verb !== "attack") {
      beats.push({ ...base, resolve: { ...pool } });
      continue;
    }
    const aimed = coveredId || targetId;
    const turnsOn =
      sides.get(actorId) === aimed || sides.get(aimed) === actorId;
    sides.delete(actorId);
    const damage = Number.isFinite(entry.damage)
      ? entry.damage
      : Number(/loses (\d+) resolve/u.exec(entry.text || "")?.[1] || 0);
    const resolveBefore = Number.isFinite(entry.resolveBefore)
      ? entry.resolveBefore
      : (pool[targetId] ?? MAX_RESOLVE);
    const resolveAfter = Number.isFinite(entry.resolveAfter)
      ? entry.resolveAfter
      : Math.max(0, resolveBefore - damage);
    pool[targetId] = resolveAfter;
    const outcome = outcomeOf(entry, resolveAfter);
    const beat = {
      ...base,
      turnsOn,
      ...(entry.weapon ? { weapon: entry.weapon } : {}),
      damage,
      resolveBefore,
      resolveAfter,
      outcome,
      lossCount: Number.isFinite(entry.lossCount) ? entry.lossCount : null,
      resolve: { ...pool },
      structured: Number.isFinite(entry.resolveAfter),
    };
    beats.push(beat);
    if (outcome === "yield" || outcome === "sent-home")
      beats.push(defeatBeat(before, after, beat, fresh, { viewer, here }));
  }
  return beats;
}

function defeatBeat(before, after, attack, fresh, { viewer, here }) {
  const loserId = attack.targetId;
  const move = fresh.find(
    (entry) =>
      entry.seq > attack.seq && entry.actorId === loserId && defeatMove(entry),
  );
  const sentHome = attack.outcome === "sent-home" || move?.verb === "sent-home";
  const locationId =
    move?.locationId || after?.actors?.[loserId]?.place || here;
  const droppedItemIds = Array.isArray(move?.droppedItemIds)
    ? move.droppedItemIds
    : Array.isArray(attack.droppedItemIds)
      ? attack.droppedItemIds
      : Object.keys(before?.items || {}).filter(
          (id) =>
            holderRoot(before, id) === loserId &&
            after?.items?.[id]?.holder === here,
        );
  return {
    seq: move?.seq ?? attack.seq,
    kind: "defeat",
    actorId: attack.actorId,
    targetId: loserId,
    winnerId: attack.actorId,
    loserId,
    fromLocationId: here,
    locationId,
    moved: locationId !== here,
    droppedItemIds,
    sentHome,
    lossCount: attack.lossCount,
    viewerLost: loserId === viewer,
    viewerInvolved: [attack.actorId, loserId].includes(viewer),
    text: move?.text || null,
  };
}

// What the loss screen says, worded from the viewer's defeat beat with no
// AI: who drove them off, then each change the rules made as a plain
// caption (kind, sentence). Its cards are the winner and what was lost.
export function defeatSummary(beat) {
  return {
    title: `${nameOf(beat.winnerId)} ${beat.moved === false ? "beat you" : "drove you off"}.`,
    changes: [
      ...beat.droppedItemIds.map((id) => ({
        kind: "drop",
        text: `You dropped ${theName(id)}.`,
      })),
      ...(beat.sentHome ? [{ kind: "sent-home", text: "Sent home." }] : []),
      {
        kind: "retreat",
        text: `You wake at ${inSentence(beat.locationId)}.`,
      },
    ],
    cards: [beat.winnerId, ...beat.droppedItemIds].slice(0, 4),
  };
}

// The death screen: the black shows only the dead player's own card, and
// the words say what the living now owe the body.
// The viewer's own death in this play, as a loss screen with no fight.
export const deathAt = (before, after, locationId) => {
  const id = currentActor(before);
  return !before.actors[id]?.fate && after.actors?.[id]?.fate?.state === "shade" ? deathSummary(id, locationId) : null;
};
export function deathSummary(id, locationId) {
  return {
    title: "You have died.",
    changes: [
      { kind: "retreat", text: "Someone living must anoint, shroud and bury you." },
    ],
    cards: [id],
    locationId,
  };
}

// The loss screen in ms at 1×: the fade to black, the read once the words
// are whole, the words leaving (and a breath after), and the slow lift onto
// wherever the rules put the player. 2× halves it; reduced motion keeps the
// read and shortens each fade to a 300 ms dip, with nothing moving.
export const LOSS_MS = Object.freeze({
  faint: 1400,
  read: 2600,
  out: 400,
  wake: 2500,
});
export const REDUCED_FADE_MS = 300;
export const lossTimes = ({ speed = 1, reduced = false } = {}) =>
  Object.fromEntries(
    Object.entries(LOSS_MS).map(([step, ms]) => [
      step,
      reduced && step !== "read" ? REDUCED_FADE_MS : Math.round(ms / speed),
    ]),
  );
// Its steps. Nothing waits on a button: a tap (or Enter, Space, Escape)
// shows the words whole, the next moves on, and the read moves on alone.
export function lossStep(step, event) {
  if (event === "cancel") return "done";
  if (step === "writing" && ["tap", "written"].includes(event)) return "read";
  if (step === "read" && ["tap", "read"].includes(event)) return "leaving";
  return step === "leaving" && event === "left" ? "done" : step;
}

// Timing. Each beat lists its phases in ms from the beat's start at 1×.
export const BEAT_MS = Object.freeze({
  telegraph: 360,
  lunge: 400,
  hold: 100,
  back: 300,
  recoil: 450,
  hitStop: 100,
  drain: 350,
  word: 800,
  result: 450,
  shortest: 260,
  beaten: 520,
  breath: 350,
  budget: 3000,
});
const QUICKEN = 0.62;
const QUICKEST = 0.3;
const landing = (beat, phase) =>
  phase === "beaten" || phase === (beat.kind === "attack" ? "impact" : "resolve");

export function beatPlan(beat, order = 0) {
  const t = BEAT_MS;
  const felling = ["yield", "sent-home"].includes(beat.outcome);
  const pace = Math.max(felling ? QUICKEN : QUICKEST, QUICKEN ** order);
  if (beat.kind === "defeat")
    return {
      windup: pace,
      steps: [{ at: 0, phase: "beaten", scale: 1 }],
      duration: t.beaten,
    };
  const attack = beat.kind === "attack";
  const land = (t.telegraph + (attack ? t.recoil : 0)) * pace;
  const full = attack ? t.result : beat.kind === "threaten" ? 560 : t.beaten - 160;
  const read = felling ? full : Math.max(t.shortest, full * Math.sqrt(pace));
  const settle = read / full;
  return {
    windup: pace,
    steps: [
      { at: 0, phase: "telegraph", scale: pace },
      ...(attack ? [
        { at: t.telegraph * pace, phase: "strike", scale: pace },
        { at: land, phase: "impact", scale: settle },
        { at: land + t.hitStop * settle, phase: "resolve", scale: settle },
      ] : [{ at: land, phase: "resolve", scale: settle }]),
    ],
    duration: land + read,
  };
}

export function sequencePlan(beats, { speed = 1 } = {}) {
  let order = 0;
  const plans = beats.map((beat) => ({ beat, ...beatPlan(beat, beat.kind === "defeat" ? order : order++) }));
  const last = beats.at(-1);
  const breath = !last || (last.kind === "defeat" && last.viewerLost) ? 0 : BEAT_MS.breath;
  const total = plans.reduce((sum, p) => sum + p.duration, breath);
  const scale = Math.min(1, BEAT_MS.budget / total) / speed;
  return {
    scale,
    total: total * scale,
    breath: breath * scale,
    plans: plans.map((p) => ({
      beat: p.beat,
      windup: p.windup * scale,
      duration: p.duration * scale,
      steps: p.steps.map((step) => ({ ...step, at: step.at * scale, scale: step.scale * scale })),
    })),
  };
}

export function createBeatRunner({ apply, delay, approach, ready }) {
  let skip = null,
    skipping = false,
    cancelled = false;
  const wait = (ms) =>
    new Promise((resolve) => {
      if (skipping || cancelled || ms <= 0) return resolve();
      const timer = delay(ms, resolve);
      skip = () => {
        timer?.cancel?.();
        resolve();
      };
    });
  return {
    async run(beats, options = {}) {
      cancelled = false;
      const plan = sequencePlan(beats, options);
      for (const { beat, steps, duration, windup } of plan.plans) {
        if (cancelled) return false;
        if (ready) await ready();
        if (cancelled) return false;
        skipping = false;
        const walk = approach?.(beat, windup);
        if (walk) await wait(walk);
        if (cancelled) return false;
        let at = 0;
        for (const { phase, at: due, scale } of steps) {
          await wait(due - at);
          if (cancelled) return false;
          at = due;
          if (landing(beat, phase)) skipping = false;
          apply(beat, phase, { skipped: skipping, scale });
        }
        await wait(duration - at);
        skip = null;
      }
      skipping = false;
      if (!cancelled) await wait(plan.breath);
      skip = null;
      return !cancelled;
    },
    finishBeat() {
      skipping = true;
      skip?.();
    },
    cancel() {
      cancelled = true;
      skip?.();
    },
  };
}
