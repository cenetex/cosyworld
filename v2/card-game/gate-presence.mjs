import { humanPresent } from "./human-cast.mjs";
import { renewTrust } from "./world/company.mjs";
import life from "./world-life.json" with { type: "json" };
import { packDefinitions, packPeople, entityActive } from "./pack-registry.mjs";
import { guardAuthority, guardShields, shieldlessGuardId } from "./guard-shields.mjs";
import { judgedIn } from "./world/law-state.mjs";
const guardFaction = (id) => guardShields().find((f) => f.guard === id)?.id ?? null;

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
const guardAt = (s, id, place) => {
  const a = s.actors?.[id];
  return Boolean(a) && a.place === place && entityActive(s, id) &&
    !["shade", "grave"].includes(a.fate?.state);
};
export function kingTrusts(s, guard, other) {
  const king = guardAuthority(s, guard);
  if (!king || !other) return false;
  return other === king || (s.actors?.[king]?.trust?.[other] ?? 0) > 0;
}
const trustedOpener = (s, place, guards, opener, allGuards = gateGuardIds()) => {
  const a = s.actors?.[opener];
  return Boolean(a) && !allGuards.includes(opener) && a.place === place && !a.fate && entityActive(s, opener) &&
    guards.every((id) => kingTrusts(s, id, opener));
};
export function gateOpenBy(s, place) {
  const openers = s.gateOpen?.[place];
  if (!Array.isArray(openers) || !openers.length) return null;
  const allGuards = gateGuardIds();
  const guards = allGuards.filter((id) => guardAt(s, id, place));
  if (!guards.length) return null;
  return openers.find((id) => trustedOpener(s, place, guards, id, allGuards)) ?? null;
}
export function openGateOnTalk(s, a, b, event = null) {
  const here = s.actors?.[a]?.place;
  if (!here || s.actors?.[b]?.place !== here || !gatePost(here)) return false;
  const guards = gateGuardIds();
  if (guards.includes(a) && guards.includes(b)) return false;
  const pair = guards.includes(a) ? [a, b] : guards.includes(b) ? [b, a] : null;
  if (!pair) return false;
  const [guard, other] = pair;
  if (!guardAt(s, guard, here) || s.actors[other]?.fate || !entityActive(s, other)) return false;
  const present = guards.filter((id) => guardAt(s, id, here));
  if (!present.length || !present.every((id) => kingTrusts(s, id, other))) return false;
  const list = s.gateOpen?.[here] ?? [];
  if (!list.includes(other)) {
    (s.gateOpen ??= {})[here] = [...list, other].sort();
    if (event?.actorId === other && !event.generated && humanPresent(s, other))
      for (const id of present) renewTrust(s, s.actors[guardAuthority(s, id)], other);
  }
  return true;
}
export function settleGateOpen(s) {
  if (!s.gateOpen) return;
  const all = gateGuardIds();
  for (const [place, openers] of Object.entries(s.gateOpen)) {
    const guards = gatePost(place) ? all.filter((id) => guardAt(s, id, place)) : [];
    const kept = guards.length && Array.isArray(openers)
      ? openers.filter((id) => trustedOpener(s, place, guards, id, all))
      : [];
    if (kept.length) s.gateOpen[place] = kept;
    else delete s.gateOpen[place];
  }
  if (!Object.keys(s.gateOpen).length) delete s.gateOpen;
}
export function gateHeld(s, place, to, traveller = null) {
  const gate = gatePost(place), a = s.actors[traveller];
  const back = a?.place === place ? a.cameFrom : undefined;
  if (!gate || (back === undefined ? to !== gate.to : to === back)) return null;
  return gateGuard(s, gate.from, gate.to, traveller);
}
export function gateGuard(s, from, to, traveller = null) {
  const gate = (life.guardable || []).find((g) =>
    (g.from === from && g.to === to) || (g.from === to && g.to === from));
  if (!gate) return null;
  const guards = gateGuardIds();
  if (guards.includes(traveller) || packPeople[traveller]?.prophesies) return null;
  const barred = judgedIn(s, traveller);
  const holder = barred.length && guards.find((id) => guardAt(s, id, gate.from) && barred.includes(guardFaction(id)));
  if (holder) return holder;
  if (gateOpenBy(s, gate.from)) return null;
  return guards.find((id) => guardAt(s, id, gate.from)) ?? null;
}
