import life from "./world-life.json" with { type: "json" };
import { packDefinitions, entityActive } from "./pack-registry.mjs";
import { shieldlessGuardId } from "./guard-shields.mjs";

export const gateGuardIds = () => [...new Set([
  shieldlessGuardId,
  ...Object.entries(life.residents || {}).filter(([, r]) => r.guards).map(([id]) => id),
  ...packDefinitions.flatMap((p) => Object.values(p.factions || {}).map((f) => f.guard).filter(Boolean)),
])].sort();
export const isGate = (from, to) => (life.guardable || []).some((g) =>
  (g.from === from && g.to === to) || (g.from === to && g.to === from));
export function arriveAt(a, from, to) {
  a.place = to;
  if (gatePost(to)) a.cameFrom = from;
  else delete a.cameFrom;
}
export const gatePost = (place) => (life.guardable || []).find((g) => g.from === place) ?? null;
export function gateHeld(s, place, to, traveller = null) {
  const gate = gatePost(place), back = s.actors[traveller]?.cameFrom;
  if (!gate || (back === undefined ? to !== gate.to : to === back)) return null;
  return gateGuard(s, gate.from, gate.to, traveller);
}
export function gateGuard(s, from, to, traveller = null) {
  const gate = (life.guardable || []).find((g) =>
    (g.from === from && g.to === to) || (g.from === to && g.to === from));
  if (!gate) return null;
  const guards = gateGuardIds();
  if (guards.includes(traveller)) return null;
  return guards.find((id) => {
    const a = s.actors[id];
    return a?.place === gate.from && entityActive(s, id) &&
      !["shade", "grave"].includes(a.fate?.state);
  }) ?? null;
}
