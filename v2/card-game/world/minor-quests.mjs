import stories from "../arc-stories.json" with { type: "json" };
import { DAYLIGHT_TURNS } from "../level-tiers.mjs";
import { accomplishments } from "./arc-memory.mjs";
import { MINOR_ARCANA, minorCard } from "../minor-arcana.mjs";
import { minorForWant } from "./minor-want.mjs";
import { places } from "./catalog.mjs";
import { legalActions } from "./legal-actions.mjs";
import { toldWant } from "../talk-quest.mjs";

const byId = new Map(MINOR_ARCANA.map(card => [card.id, card]));
const oldSuits = new Map([["Batons", "Moth"], ["Coins", "Lamp"], ["Cups", "Scarf"], ["Swords", "Bell"]]);
for (const [old, suit] of oldSuits) {
  for (const card of MINOR_ARCANA) {
    if (card.suit === suit) byId.set(`${card.rank}-of-${old}`.toLowerCase(), card);
  }
}
const events = Object.values(stories ?? {});
function escort(source, want) {
  return want.kind === "person" && want.step?.verb === "bring" &&
    events.some(e => e.verb === "accompany" && byId.get(e.minor) === minorCard("Bell", "Knight") &&
      e.source === source && e.source === want.target && e.place === want.step.at);
}

export function receiptMinor(receipt) {
  if (!receipt?.want) return null;
  const { kind, source, want, use } = receipt;
  if (use === "trade") return minorCard("Lamp", "Two");
  return minorForWant(want, {
    kind, source, shared: use === "shared", contested: use === "first",
    publicHearing: escort(source, want), shelter: Boolean(places[want.step?.at ?? want.target]?.sanctuary),
  });
}

function competing(s, actor, source, want) {
  if (!s.actors[source] || s.actors[source].place !== s.actors[actor].place ||
      !(want.kind === "item" || want.step?.verb === "lay") || !toldWant(s, actor, source)) return false;
  const item = want.step?.verb === "lay" ? want.step.items[0] : want.target;
  if (s.items[item]?.holder !== actor) return false;
  return legalActions(s, actor).some(a => a.decision && a.target === source && a.item === item &&
    toldWant(s, actor, a.decision.other));
}

export function questMinor(s, actor, q) {
  if (!q?.target || q.unheard || q.layers || q.pendingTarot || q.maxLevel ||
      q.kind === "arcanum" || q.face === "offered" || q.blocked) return null;
  const source = q.assisting ?? q.offer ?? q.from?.split(":").at(-1);
  const kind = q.returnTrip ? "route" : s.actors[source] ? "avatar" : s.items[source] ? "item" : "place";
  const w = s.actors[source]?.want;
  const response = w && s.log.findLast(e => e.turn === w.since && e.actorId === source &&
    e.suit && e.consequence && !e.generated && e.witnesses?.includes(actor));
  return minorForWant(q, {
    kind, source, phase: q.phase, publicHearing: escort(source, q),
    responseSuit: oldSuits.get(response?.suit) ?? response?.suit,
    shelter: Boolean(places[q.step?.at ?? q.target]?.sanctuary),
    contested: !q.personal && competing(s, actor, source, q),
  });
}

export function memoryMinor(s, actor, memory) {
  if (!memory) return null;
  if (memory.id) return byId.get(stories?.[memory.id]?.minor) ?? null;
  return byId.get(memory.minor) ?? null;
}

export function restAccomplishment(s, actor, turn = s.turn) {
  const last = s.log.findLast(e => e.actorId === actor && e.rest === "long" && e.turn < turn);
  const since = Math.max(last?.turn ?? 0, turn - 2 * DAYLIGHT_TURNS);
  for (const { seq, turn: at, place, memory, receipt } of accomplishments(s, actor).reverse()) {
    if (at <= since) break;
    if (!seq || at >= turn) continue;
    const deed = s.placeMemory?.[place]?.find(e => e.seq === seq && e.turn === at && e.witnesses.includes(actor));
    if (deed) return { deed, minor: memoryMinor(s, actor, memory) ?? receiptMinor(receipt) };
  }
  return null;
}

export function playMinor(s, actor, action, quest = null) {
  if (!action || action.actor !== actor) return null;
  if (action.minor) return byId.get(action.minor) ?? null;
  const main = quest?.minor ?? questMinor(s, actor, quest);
  switch (action.kind) {
    case "trade": return minorCard("Lamp", "Two");
    case "take": return minorCard("Lamp", "Ace");
    case "ask": {
      const repeated = s.log.some(e => !e.generated && e.kind === "action" && e.verb === "ask" &&
        e.actorId === actor && e.targetId === action.target && e.itemId === action.item &&
        e.accepted === false && s.turn + 1 - e.turn <= 6 && e.witnesses?.includes(actor));
      return repeated ? minorCard("Bell", "Eight") : minorCard("Lamp", "Seven");
    }
    case "talk": return main ?? minorCard("Scarf", s.actors[actor].talked?.includes(action.target) ? "Page" : "Ace");
    case "accompany": return main ?? minorCard("Moth", "Three");
    case "assist": return main ?? minorCard("Scarf", "Two");
    case "move": return main ?? minorCard("Moth", s.actors[actor].visited.includes(action.target) ? "Six" : "Ace");
    case "wait": return action.sleep ? minorCard("Moth", "Four") : main;
    case "give": return main ?? minorCard("Lamp", "Knight");
    default: return main;
  }
}
