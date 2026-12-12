// Synchronous simulations only. Never store observer state on a world.
let observer = null;
export const outcomeObserver = () => observer;
export function withOutcomeTelemetry(observe, run) {
  const previous = observer;
  observer = observe;
  try { return run(); }
  finally { observer = previous; }
}

// Count each useful direction once. Reversing a transfer cancels its credit,
// including when the other party asks for it back or reverses one trade leg.
export function createOutcomeCounter(include = () => true) {
  const verbs = {}, seen = new Set(), last = new Map(), credits = new Set();
  let acceptedDeals = 0, reversals = 0, voyages = 0;
  function observe(event) {
    const { kind, actor, target, item, receive, accepted, useful } = event;
    if (kind === "voyage") { voyages++; return; }
    const counted = include(actor);
    if (counted) verbs[kind] = (verbs[kind] || 0) + 1;
    if (!accepted || !["ask", "give", "trade"].includes(kind)) return;
    if (counted && kind !== "ask") acceptedDeals++;
    const legs = kind === "ask" ? [[item, target, actor]] : [[item, actor, target]];
    if (kind === "trade") legs.push([receive, target, actor]);
    let reversed = false, fresh = true;
    for (const [id, from, to] of legs) {
      const prior = last.get(id);
      if (prior?.from === to && prior.to === from) {
        reversed = true;
        credits.delete(prior.event);
      }
      const key = JSON.stringify([id, from, to]);
      if (seen.has(key)) fresh = false;
      seen.add(key);
      if (prior?.from !== from || prior.to !== to) last.set(id, { from, to, event });
    }
    if (counted && reversed) reversals++;
    if (counted && useful && kind !== "ask" && fresh && !reversed) credits.add(event);
  }
  return { observe, summary: () => ({ verbs, acceptedDeals, usefulDeals: credits.size, reversals, voyages }) };
}
