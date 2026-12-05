import { dormant, entityActive, packThings } from "../pack-registry.mjs";
import { sendHome, usedUp } from "../item-use.mjs";
import { homeOf } from "../resident-home.mjs";
import { seeded } from "./fates.mjs";
import { layCurse } from "./fate-cards.mjs";
import { rootHolder } from "./items.mjs";

let offices;
const OFFICES = () => (offices ??= Object.keys(packThings).filter((id) => packThings[id].office).sort());
export const officePlace = (item) => packThings[item].office;
const inPlay = (s, item) => Boolean(s.items[item]) && !usedUp(s, item);
export const officesOf = (s, id) => OFFICES().filter((item) => inPlay(s, item) && rootHolder(s, item) === id);
export const king = (s, id) => Boolean(s.actors[id]) && !s.actors[id].fate && entityActive(s, id) && !dormant(s, id);
const kings = (s) => [...new Set(OFFICES().filter((item) => inPlay(s, item)).map((item) => rootHolder(s, item)))]
  .filter((id) => king(s, id));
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
