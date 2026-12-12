import { aftermathMemories, compareAccounts, loseSupport, validAftermath } from "./aftermath.mjs";
import { expressionOf } from "../expression.mjs";
import { humanAvatar, humanPresent } from "../human-cast.mjs";
import { activeGrievances } from "../motives.mjs";
import { packTalkChoice } from "../pack-registry.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { nameOf, people, places, theName } from "./catalog.mjs";
import { voiced } from "./forms.mjs";

// A resident can spend a free turn addressing a specific incident. An
// Assist, a missed gift, or a rumor can never supply that incident.
function incidentOf(s, actor, g) {
  if (!g.incident || g.response || g.turn >= s.turn ||
      !["pestering", "threat"].includes(g.kind)) return null;
  const e = s.log.find(entry => "event:" + entry.seq === g.incident);
  if (e?.kind !== "action" || e.generated || e.turn !== g.turn || e.actorId !== g.other ||
      e.targetId !== actor || !e.witnesses?.includes(actor)) return null;
  if (g.kind === "pestering" ? e.verb !== "ask" || e.accepted !== false :
    !["threaten", "attack"].includes(e.verb)) return null;
  return e;
}

const trust = (s, id, other) => s.actors[id].trust[other] ?? 0;
const speaks = (s, id) => expressionOf(voiced(s, id, people[id])) === "speech";

// The speaker knows whom they trust. They cannot see how the listener will
// weigh the two relationships. That decision is made when Talk resolves.
export function grievancePlay(s, actor, ordinary, actions) {
  if (humanAvatar(actor) || !["wait", "talk"].includes(ordinary?.kind) ||
      ordinary.guards || ordinary.sleep || s.actors[actor].fate || !speaks(s, actor)) return null;
  const grievances = activeGrievances(s, actor).sort((a, b) => b.weight - a.weight || b.turn - a.turn);
  for (const g of grievances) {
    const event = incidentOf(s, actor, g);
    if (!event) continue;
    const talks = actions.filter(a => a.kind === "talk" && !a.phase && !residentAsleep(s, a.target) &&
      (ordinary.kind === "wait" || ordinary.target === a.target) &&
      !packTalkChoice(s, a, { turn: s.turn - 1 }));
    const injury = g.weight + Number(g.kind === "threat");
    // Risk asking someone to take sides only after serious or repeated harm.
    const allies = injury >= 2 && injury > trust(s, actor, g.other)
      ? talks.filter(a => a.target !== g.other && !humanAvatar(a.target) &&
          event.witnesses.includes(a.target) && trust(s, actor, a.target) >= 2 &&
          !s.actors[a.target].fate && speaks(s, a.target)) : [];
    allies.sort((a, b) => trust(s, actor, b.target) - trust(s, actor, a.target) ||
      a.target.localeCompare(b.target));
    const talk = allies[0] ?? talks.find(a => a.target === g.other);
    if (talk) return { ...talk, grievance: g.incident };
  }
  return null;
}

function responseText(speaker, g, response) {
  const who = nameOf(speaker), other = nameOf(g.other), witness = nameOf(response.target);
  if (response.result === "direct") return g.kind === "pestering"
    ? `${who} tells ${other}, “I’ve already said no. Please stop asking for ${theName(response.item)}.”`
    : `${who} asks ${other} to answer for the quarrel.`;
  const issue = g.kind === "pestering" ? `the repeated requests for ${theName(response.item)}` : "the quarrel";
  const appeal = `After ${issue}, ${who} asks ${witness} to stop vouching for ${other}.`;
  if (response.result === "withdraw") return `${appeal} ${witness} agrees.`;
  if (response.result === "backfire") return `${appeal} ${witness} stands by ${other} and trusts ${who} less.`;
  return `${appeal} ${witness} declines to take sides.`;
}

// This is a one-sided social cost. Only the listener changes their mind.
// The original injury stays open to a later, independent act of repair.
export function settleGrievance(s, action, event, log) {
  compareAccounts(s, event, log);
  const { actor, target, grievance } = action;
  if (!grievance || event.verb !== "talk" || event.actorId !== actor || event.targetId !== target ||
      !event.witnesses.includes(actor) || !event.witnesses.includes(target)) return;
  const g = activeGrievances(s, actor).find(g => g.incident === grievance);
  const incident = g && incidentOf(s, actor, g);
  if (!incident || !incident.witnesses.includes(target) || humanAvatar(actor)) return;
  let result = "direct";
  if (target !== g.other) {
    if (humanAvatar(target)) return;
    const support = trust(s, target, actor), loyalty = trust(s, target, g.other);
    const lose = support > loyalty && loyalty > 0 ? g.other : loyalty > support && support > 0 ? actor : null;
    result = !lose ? "decline" : lose === g.other ? "withdraw" : "backfire";
    if (lose) loseSupport(s, target, lose);
  }
  const viewers = event.witnesses.filter(id => humanAvatar(id) && humanPresent(s, id));
  g.response = { seq: event.seq, turn: s.turn, place: event.locationId, target, result, viewers };
  if (g.kind === "pestering") g.response.item = incident.itemId;
  log(s, "World", responseText(actor, g, g.response), {
    kind: "narration", actorId: actor, targetId: target, witnesses: event.witnesses,
    locationId: event.locationId, consequence: true,
  });
}

export function grievanceMemories(s, actor) {
  const rows = [];
  for (const [speaker, list] of Object.entries(s.motives?.grievances ?? {})) {
    for (const g of list) {
      const r = g.response;
      if (!r) continue;
      if (r.viewers.includes(actor)) rows.push({ seq: r.seq, turn: r.turn, place: r.place,
        text: responseText(speaker, g, r), minor: r.result === "direct" ? "eight-of-swords" :
          r.result === "decline" ? "nine-of-swords" : "five-of-swords" });
      rows.push(...aftermathMemories(speaker, g, actor));
    }
  }
  return rows;
}

export function validResponses(s) {
  const used = new Set();
  for (const [actor, list] of Object.entries(s.motives?.grievances ?? {})) {
    for (const g of list) {
      const r = g.response;
      if (r === undefined) {
        if (g.comparison !== undefined || g.space !== undefined) return false;
        continue;
      }
      const request = g.kind === "pestering";
      if (!r || Object.keys(r).length !== (request ? 7 : 6) || humanAvatar(actor) || !g.incident ||
          (request && !Object.hasOwn(s.items, r.item)) ||
          !["pestering", "threat"].includes(g.kind) || !Number.isSafeInteger(r.turn) ||
          r.turn <= g.turn || r.turn > s.turn || !Number.isSafeInteger(r.seq) || used.has(r.seq) ||
          r.seq <= Number(g.incident.slice(6)) || r.seq > s.eventSeq ||
          !Object.hasOwn(places, r.place) || !Object.hasOwn(s.actors, r.target) || actor === r.target ||
          (r.target === g.other ? r.result !== "direct" : humanAvatar(r.target) ||
            !["withdraw", "backfire", "decline"].includes(r.result)) ||
          !Array.isArray(r.viewers) || new Set(r.viewers).size !== r.viewers.length ||
          r.viewers.some(id => !humanAvatar(id))) return false;
      const cause = s.log.find(e => "event:" + e.seq === g.incident);
      if (cause && (cause.actorId !== g.other || cause.targetId !== actor || cause.turn !== g.turn ||
          !cause.witnesses?.includes(r.target) || cause.generated ||
          (request && (cause.verb !== "ask" || cause.accepted !== false || cause.itemId !== r.item)))) return false;
      const e = s.log.find(e => e.seq === r.seq);
      if (e && (e.kind !== "action" || e.generated || e.verb !== "talk" || e.actorId !== actor ||
          e.targetId !== r.target || e.locationId !== r.place || e.turn !== r.turn ||
          r.viewers.some(id => !e.witnesses?.includes(id)))) return false;
      if (!validAftermath(s, actor, g)) return false;
      used.add(r.seq);
    }
  }
  return true;
}
