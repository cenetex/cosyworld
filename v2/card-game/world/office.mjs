import { becameOf, packThings } from "../pack-registry.mjs";
import { sendHome } from "../item-use.mjs";
import { homeOf } from "../resident-home.mjs";
import { seeded } from "./fates.mjs";
import { layCurse } from "./fate-cards.mjs";
import { rootHolder } from "./items.mjs";
import { OFFICES, inPlay, king, alive, rivalries, claimant, claimants, officesOf, heldCrown, officeOpen, hiddenHeirs, officePlace } from "./office-authority.mjs";
export { officePlace, king, rivalData, rivalries, heirOf, claimant, officesOf, heldCrown, kingOf, officeOpen, hiddenHeirs } from "./office-authority.mjs";
export const claimsOffice = (s, id, item) => {
  const r = rivalries().find((entry) => entry.office === item);
  return Boolean(r) && claimants(s, r).includes(id);
};

export function learnHeirs(s, id) {
  const known = hiddenHeirs(s).map(([of]) => of);
  if (known.length) s.actors[id].foreseen = [...new Set([...(s.actors[id].foreseen ?? []), ...known])].sort();
}

const metRank = (a, id) => {
  const met = [...Object.keys(a.trust ?? {}).filter((other) => a.trust[other] > 0), ...(a.talked ?? [])].indexOf(id);
  return met < 0 ? Infinity : met;
};
const KIN_LOYAL = { "greek-ismene": "greek-colonus-keeper" };
export function crownFor(s, id, r) {
  const a = s.actors[id];
  const kin = KIN_LOYAL[id] ?? null;
  return r.rivals.map((line) => {
    const c = claimant(s, line), knows = !c.hidden || Boolean(a.foreseen?.includes(line.at(-1)));
    const ids = knows && c.id ? [...line, c.id] : line;
    const bound = Boolean(kin && ids.includes(kin));
    if (kin && !bound) return null;
    return {
      to: knows ? c.id : null,
      trust: Math.max(...ids.map((other) => a.trust?.[other] ?? 0), bound ? 1 : 0),
      met: Math.min(...ids.map((other) => metRank(a, other)), bound ? -1 : Infinity),
    };
  }).filter((line) => line && line.met < Infinity).sort((x, y) => y.trust - x.trust || x.met - y.met)[0] ?? null;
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
export const crownCarried = (s, id, item) =>
  Boolean(id) &&
  OFFICES().includes(item) &&
  rootHolder(s, item) === id &&
  (Boolean(KIN_LOYAL[id]) ||
    (s.actors[id]?.want?.kind === "item" &&
      s.actors[id].want.target === item &&
      s.actors[id].want.step?.verb === "give")) &&
  crownWant(s, id)?.target === item;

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

export function officesFall(s, log = null, nameOf = null, theName = null) {
  for (const item of OFFICES()) {
    if (!inPlay(s, item)) continue;
    const id = rootHolder(s, item), a = s.actors[id];
    const formFate = officesOf(s, id).includes(item) &&
      Object.values(a?.fateCards ?? {}).includes(s.turn);
    if (!a || !(a.fate?.turn === s.turn || Object.values(a.curses ?? {}).some((c) => c.turn === s.turn) || formFate)) continue;
    const rest = packThings[item].home ?? packThings[item].holder;
    const dest = rest === id || s.actors[rest]?.fate ? officePlace(item) : rest;
    const where = a.place;
    sendHome(s, item, dest);
    if (log && nameOf && theName)
      log(`${nameOf(id)} loses ${theName(item)}; it ${s.actors[dest] ? `returns to ${nameOf(dest)}` : `lies unclaimed at ${nameOf(dest)}`}.`, where);
  }
}
