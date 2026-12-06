import { becameOf, dormant, entityActive, packDefinitions, packThings } from "../pack-registry.mjs";
import { sendHome, usedUp } from "../item-use.mjs";
import { homeOf } from "../resident-home.mjs";
import { seeded } from "./fates.mjs";
import { layCurse } from "./fate-cards.mjs";
import { rootHolder } from "./items.mjs";

let offices;
const OFFICES = () => (offices ??= Object.keys(packThings).filter((id) => packThings[id].office).sort());
export const officePlace = (item) => packThings[item].office;
const inPlay = (s, item) => Boolean(s.items[item]) && !usedUp(s, item);
export const king = (s, id) => Boolean(s.actors[id]) && !s.actors[id].fate && entityActive(s, id) && !dormant(s, id);
const alive = (s, id) => Boolean(s.actors[id]) && !s.actors[id].fate;
const unburied = (s, id) => Boolean(s.actors[id]) && s.actors[id].fate?.state !== "grave";

export const rivalData = { override: null };
let rivalSource, rivalTable;
export function rivalries() {
  const from = rivalData.override ?? packDefinitions;
  if (rivalSource !== from)
    rivalTable = rivalData.override ?? packDefinitions.flatMap((pack) =>
      Object.entries(pack.factions ?? {})
        .filter(([, f]) => f.rivals && packThings[f.want]?.office)
        .map(([id, f]) => ({ id, office: f.want, place: packThings[f.want].office, members: f.members, guard: f.guard, rivals: f.rivals.map((r) => [r].flat()) })));
  rivalSource = from;
  return rivalTable;
}
const rivalryOf = (item) => rivalries().find((r) => r.office === item);

export function heirOf(s, id) {
  const ids = Object.keys(s.actors).sort(), seen = new Set([id]);
  for (let heir = id; ;) {
    heir = seeded(s, `heir:${heir}`, ids.filter((other) => !seen.has(other)));
    if (!heir || alive(s, heir)) return heir;
    seen.add(heir);
  }
}
export function claimant(s, line) {
  const head = line.find((id) => unburied(s, id));
  return head ? { id: head, hidden: false } : { id: heirOf(s, line.at(-1)), hidden: true };
}
const claimants = (s, r) => r.rivals.map((line) => claimant(s, line).id);
const crowned = (s, item, id) => !rivalryOf(item) || claimants(s, rivalryOf(item)).includes(id);
export const claimsOffice = (s, id, item) => Boolean(rivalryOf(item)) && claimants(s, rivalryOf(item)).includes(id);
export const officesOf = (s, id) =>
  OFFICES().filter((item) => inPlay(s, item) && rootHolder(s, item) === id && crowned(s, item, id));
export function kingOf(s, r) {
  const id = inPlay(s, r.office) ? rootHolder(s, r.office) : null;
  return id && king(s, id) && claimants(s, r).includes(id) ? id : null;
}
export const officeOpen = (s, r) => inPlay(s, r.office) && !kingOf(s, r);
export const hiddenHeirs = (s) =>
  [...new Map(rivalries().flatMap((r) => r.rivals).map((line) => [line.at(-1), claimant(s, line)])
    .filter(([, c]) => c.hidden && c.id).map(([of, c]) => [of, c.id]))];

export function learnHeirs(s, id) {
  const known = hiddenHeirs(s).map(([of]) => of);
  if (known.length) s.actors[id].foreseen = [...new Set([...(s.actors[id].foreseen ?? []), ...known])].sort();
}

const metRank = (a, id) => {
  const met = [...Object.keys(a.trust ?? {}).filter((other) => a.trust[other] > 0), ...(a.talked ?? [])].indexOf(id);
  return met < 0 ? Infinity : met;
};
export function crownFor(s, id, r) {
  const a = s.actors[id];
  return r.rivals.map((line) => {
    const c = claimant(s, line), knows = !c.hidden || Boolean(a.foreseen?.includes(line.at(-1)));
    const ids = knows && c.id ? [...line, c.id] : line;
    return {
      to: knows ? c.id : null,
      trust: Math.max(...ids.map((other) => a.trust?.[other] ?? 0)),
      met: Math.min(...ids.map((other) => metRank(a, other))),
    };
  }).filter((line) => line.met < Infinity).sort((x, y) => y.trust - x.trust || x.met - y.met)[0] ?? null;
}
export function crownWant(s, id) {
  if (!alive(s, id)) return null;
  for (const r of rivalries()) {
    if (!r.members.some((m) => becameOf(s, m) === id) || id === r.guard || claimants(s, r).includes(id) || !officeOpen(s, r))
      continue;
    const pick = crownFor(s, id, r);
    if (pick && (pick.to || rootHolder(s, r.office) !== id))
      return { kind: "item", target: r.office, since: s.turn, refusals: 0, ...(pick.to && { step: { verb: "give", to: pick.to } }) };
  }
  return null;
}

const kings = (s) => [...new Set(OFFICES().filter((item) => inPlay(s, item)).map((item) => rootHolder(s, item)))]
  .filter((id) => king(s, id) && officesOf(s, id).length);
const wantsOf = (a) => (a?.want ? [a.want, ...(a.under || [])] : []);

export function rivalCurse(s, id, want) {
  if (!want?.target || !officesOf(s, id).length) return;
  const rivals = kings(s).filter(
    (other) => other !== id && wantsOf(s.actors[other]).some((w) => w.kind === want.kind && w.target === want.target),
  );
  const by = seeded(s, `rival:${id}`, rivals);
  if (by) layCurse(s, id, by);
}

export function guestHarmed(s, id, victim, here) {
  const offices = officesOf(s, id);
  if (!offices.length || !s.actors[victim] || victim === id) return;
  if (here === homeOf(id, s) || offices.some((item) => officePlace(item) === here)) layCurse(s, id, victim);
}

export function officesFall(s) {
  for (const item of OFFICES()) {
    if (!inPlay(s, item)) continue;
    const id = rootHolder(s, item), a = s.actors[id];
    if (!a || !(a.fate?.turn === s.turn || Object.values(a.curses ?? {}).some((c) => c.turn === s.turn))) continue;
    const rest = packThings[item].home ?? packThings[item].holder;
    sendHome(s, item, rest === id || s.actors[rest]?.fate ? officePlace(item) : rest);
  }
}
