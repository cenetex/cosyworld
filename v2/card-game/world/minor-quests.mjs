import stories from "../arc-stories.json" with { type: "json" };
import { MINOR_ARCANA, minorCard } from "../minor-arcana.mjs";
import { minorForWant } from "./minor-want.mjs";
import { places } from "./catalog.mjs";
import { legalActions } from "./legal-actions.mjs";
import { toldWant } from "../talk-quest.mjs";

const byId = new Map(MINOR_ARCANA.map(card => [card.id, card]));
const events = Object.values(stories ?? {});
function escort(source, want) {
  return want.kind === "person" && want.step?.verb === "bring" &&
    events.some(e => e.verb === "accompany" && e.minor === "knight-of-swords" &&
      e.source === source && e.source === want.target && e.place === want.step.at);
}

export function receiptMinor(receipt) {
  if (!receipt?.want) return null;
  const { kind, source, want, use } = receipt;
  return minorForWant(want, {
    kind, source, shared: use === "shared", contested: use === "first",
    publicHearing: escort(source, want), shelter: Boolean(places[want.step?.at ?? want.target]?.sanctuary),
  });
}

// Use the same legal alternatives that the server would settle. A lone
// request for an object, even a unique one, is not evidence of a rival.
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
    kind, source, phase: q.phase, responseSuit: response?.suit, publicHearing: escort(source, q),
    shelter: Boolean(places[q.step?.at ?? q.target]?.sanctuary),
    contested: !q.personal && competing(s, actor, source, q),
  });
}

export function memoryMinor(s, actor, memory) {
  if (!memory) return null;
  if (memory.id) return byId.get(stories?.[memory.id]?.minor) ?? null;
  return byId.get(memory.minor) ?? null;
}

// The face of a play can differ from its parent request. Sharing one meal
// and picking a single recipient remain different possibilities.
export function playMinor(s, actor, action, quest = null) {
  if (!action || action.actor !== actor) return null;
  if (action.minor) return byId.get(action.minor) ?? null;
  const main = quest?.minor ?? questMinor(s, actor, quest);
  switch (action.kind) {
    case "trade": return minorCard("Coins", "Two");
    case "take": return minorCard("Coins", "Ace");
    case "ask": {
      const repeated = s.log.some(e => !e.generated && e.kind === "action" && e.verb === "ask" &&
        e.actorId === actor && e.targetId === action.target && e.itemId === action.item &&
        e.accepted === false && s.turn + 1 - e.turn <= 6 && e.witnesses?.includes(actor));
      return repeated ? minorCard("Swords", "Eight") : minorCard("Coins", "Seven");
    }
    case "talk": return main ?? minorCard("Cups", s.actors[actor].talked?.includes(action.target) ? "Page" : "Ace");
    case "accompany": return main ?? minorCard("Batons", "Three");
    case "assist": return main ?? minorCard("Cups", "Two");
    case "move": return main ?? minorCard("Batons", s.actors[actor].visited.includes(action.target) ? "Six" : "Ace");
    case "wait": return action.sleep ? minorCard("Batons", "Four") : main;
    case "give": return main ?? minorCard("Coins", "Knight");
    default: return main;
  }
}
