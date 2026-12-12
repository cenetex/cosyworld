import { humanAvatar, humanPresent } from "../human-cast.mjs";
import { grievanceActive } from "../knowledge.mjs";
import { minorCard } from "../minor-arcana.mjs";
import { entityActive } from "../pack-registry.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { nameOf, places, theName } from "./catalog.mjs";

// Only earlier refusals of this very request count. The appeal establishes
// who saw the latest one. A gift, a rumor or a generated line proves neither.
function refusals(s, speaker, g) {
  const seq = Number(g.incident.slice(6));
  return s.log.filter(e => e.kind === "action" && !e.generated && e.verb === "ask" &&
    e.actorId === g.other && e.targetId === speaker && e.itemId === g.response.item &&
    e.accepted === false && e.seq < seq && e.turn < g.turn && g.turn - e.turn <= 6 &&
    e.witnesses?.includes(speaker) && e.witnesses.includes(g.other));
}

function newToListener(s, speaker, g) {
  if (g.kind !== "pestering" || !g.response || g.response.target === g.other || g.comparison) return false;
  const prior = refusals(s, speaker, g);
  return prior.length > 0 && prior.every(e => !e.witnesses.includes(g.response.target));
}

function heard(s, speaker, g, before = Infinity) {
  return s.log.some(e => e.kind === "action" && !e.generated && e.verb === "talk" &&
    e.actorId === g.other && e.targetId === speaker && e.seq > g.response.seq && e.seq < before &&
    e.witnesses?.includes(speaker) && e.witnesses.includes(g.other));
}

function witnessed(s, actor) {
  if (!humanAvatar(actor) || !humanPresent(s, actor)) return [];
  const cases = [];
  for (const [speaker, list] of Object.entries(s.motives?.grievances ?? {})) {
    for (const g of list) {
      if (g.kind !== "pestering" || g.other !== actor || !g.response?.viewers.includes(actor) ||
          !grievanceActive(s, g) || !entityActive(s, speaker)) continue;
      cases.push({ speaker, g });
    }
  }
  return cases.sort((a, b) => b.g.response.seq - a.g.response.seq);
}

// A hint on an existing Talk, never a second action or a scripted reply.
export function talkContext(s, actor, target, visible = () => true) {
  const here = s.actors[actor].place;
  for (const { speaker, g } of witnessed(s, actor)) {
    const listener = g.response.target;
    if (![listener, speaker].includes(target) || s.actors[target].place !== here ||
        ![speaker, listener, g.response.item].every(visible)) continue;
    if (newToListener(s, speaker, g) && entityActive(s, listener) &&
        s.actors[listener].place === here && !residentAsleep(s, listener)) {
      const who = nameOf(listener), other = nameOf(speaker);
      return target === speaker
        ? { minor: minorCard("Swords", "Three"), note: g.response.result === "withdraw"
          ? `${who} can hear about the earlier refusals here.`
          : `${who} may stop vouching for you after hearing about the earlier refusals.` }
        : { minor: minorCard("Swords", "Seven"),
          note: `${who} heard only the last refusal. ${other} knows the rest.` };
    }
    if (target === speaker) return heard(s, speaker, g)
      ? { minor: minorCard("Swords", "Nine"), note: "You’ve heard the objection. You can walk away alone." }
      : { minor: minorCard("Cups", "Eight"), note: "You can hear them out and give them space." };
  }
  return null;
}

export function loseSupport(s, listener, other) {
  const a = s.actors[listener];
  if (!(a.trust[other] > 0)) return false;
  a.trust[other]--;
  if (a.contact?.[other] && a.trust[other] <= a.contact[other][1]) {
    delete a.contact[other];
    if (!Object.keys(a.contact).length) delete a.contact;
  }
  return true;
}

function words(speaker, g, step) {
  const who = nameOf(g.other), resident = nameOf(speaker), listener = nameOf(g.response.target);
  if (step === "space") return `${who} heard the objection and left ${resident} in peace.`;
  return `${listener} heard ${resident} describe how ${who} kept asking for ${theName(g.response.item)} after the first refusal.` +
    (g.comparison.lost ? ` ${listener} trusts ${who} less.` : "");
}

// Either the two residents talk or the listener hears the original pair
// revisit the incident. Talking just to the listener makes no statement.
function compares(event, speaker, g) {
  const listener = g.response.target;
  const other = event.actorId === speaker ? event.targetId : event.targetId === speaker ? event.actorId : null;
  return event.verb === "talk" && [g.other, listener].includes(other) &&
    [speaker, listener, other].every(id => event.witnesses?.includes(id));
}

export function compareAccounts(s, event, log) {
  if (event.generated || event.kind !== "action" || event.verb !== "talk") return;
  for (const speaker of [event.actorId, event.targetId]) {
    for (const g of s.motives?.grievances[speaker] ?? []) {
      if (!g.response || g.comparison || event.seq <= g.response.seq || !grievanceActive(s, g) ||
          !compares(event, speaker, g) || residentAsleep(s, g.response.target) ||
          !newToListener(s, speaker, g)) continue;
      g.comparison = {
        seq: event.seq, turn: event.turn, place: event.locationId,
        viewers: event.witnesses.filter(id => humanAvatar(id) && humanPresent(s, id)),
        lost: g.response.result !== "withdraw" && loseSupport(s, g.response.target, g.other),
      };
      log(s, "World", words(speaker, g, "comparison"), { kind: "narration", actorId: speaker,
        targetId: g.response.target, witnesses: event.witnesses, locationId: event.locationId, consequence: true });
    }
  }
}

export function respectSpace(before, s, action, log) {
  if (action.kind !== "move" || action.item || !humanAvatar(action.actor)) return;
  const actor = action.actor, from = before.actors[actor].place;
  if (s.actors[actor].place === from) return;
  const e = s.log.find(e => e.seq > before.eventSeq && e.actorId === actor && e.kind === "action" &&
    e.verb === "move" && !e.generated && e.fromLocationId === from && e.locationId === s.actors[actor].place);
  if (!e) return;
  for (const { speaker, g } of witnessed(before, actor)) {
    if (before.actors[speaker].place !== from || s.actors[speaker].place !== from || !heard(before, speaker, g)) continue;
    const current = s.motives.grievances[speaker].find(v => v.response?.seq === g.response.seq);
    if (!current || current.repaired) continue;
    current.space = { seq: e.seq, turn: e.turn, place: from, viewers: [actor] };
    log(s, "World", words(speaker, current, "space"), {
      kind: "narration", actorId: actor, locationId: from, witnesses: [actor], consequence: true,
    });
  }
}

export function aftermathMemories(speaker, g, actor) {
  const rows = [];
  for (const [step, event, minor] of [
    ["comparison", g.comparison, "three-of-swords"], ["space", g.space, "nine-of-swords"],
  ]) {
    if (event?.viewers.includes(actor)) rows.push({ seq: event.seq, turn: event.turn,
      place: event.place, text: words(speaker, g, step), minor });
  }
  return rows;
}

export function validAftermath(s, speaker, g) {
  const { comparison, response: r, space } = g;
  if (comparison === undefined && space === undefined) return true;
  if (!r || g.kind !== "pestering") return false;
  const valid = (v, extra, check) => {
    if (!v || Object.keys(v).length !== 4 + extra || !Number.isSafeInteger(v.turn) ||
        !Number.isSafeInteger(v.seq) || v.seq <= r.seq || v.seq > s.eventSeq ||
        v.turn < r.turn || v.turn > s.turn || !Object.hasOwn(places, v.place) ||
        !Array.isArray(v.viewers) || new Set(v.viewers).size !== v.viewers.length ||
        v.viewers.some(id => !humanAvatar(id))) return false;
    const e = s.log.find(e => e.seq === v.seq);
    return !e || (e.turn === v.turn && e.kind === "action" && !e.generated && check(e) &&
      v.viewers.every(id => e.witnesses?.includes(id)));
  };
  if (comparison !== undefined && (r.target === g.other || typeof comparison?.lost !== "boolean" ||
      (comparison.lost && r.result === "withdraw") ||
      refusals(s, speaker, g).some(e => e.witnesses.includes(r.target)) ||
      !valid(comparison, 1, e => compares(e, speaker, g) && e.locationId === comparison.place))) return false;
  return space === undefined || (r.viewers.includes(g.other) && valid(space, 0, e =>
    e.verb === "move" && !e.itemId && e.actorId === g.other && e.fromLocationId === space.place &&
    e.locationId !== space.place) && space.viewers.length === 1 && space.viewers[0] === g.other &&
    (!s.log.some(e => e.seq === r.seq) || heard(s, speaker, g, space.seq)) &&
    (!comparison || space.seq > comparison.seq));
}
