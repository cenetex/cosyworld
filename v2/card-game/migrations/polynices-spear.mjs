import { carried, rootHolder } from "../world/items.mjs";

export const VOTIVE_SPEAR = "greek-votive-spear";
export const ASH_SPEAR = "greek-guards-spear";

export const historicalSpearReceipt = (receipt) =>
  receipt?.item === ASH_SPEAR && receipt.formerly === VOTIVE_SPEAR;

// Earlier deliveries keep their turn and traveler. The two spears were
// distinct physical cards, so only the ritual record changes identity.
export function retireVotiveSpear(s) {
  const ritual = s.polynicesRitual;
  if (Array.isArray(ritual?.offerings))
    ritual.offerings = ritual.offerings.map((id) => id === VOTIVE_SPEAR ? ASH_SPEAR : id);
  if (Array.isArray(ritual?.deliveries))
    for (const receipt of ritual.deliveries)
      if (receipt?.item === VOTIVE_SPEAR && receipt.formerly === undefined)
        Object.assign(receipt, { item: ASH_SPEAR, formerly: VOTIVE_SPEAR });

  const keeper = s.items?.[VOTIVE_SPEAR] && rootHolder(s, VOTIVE_SPEAR);
  const allowances = s.sharedMigration?.inventoryAllowances;
  if (allowances?.[keeper]) {
    const count = carried(s, keeper).length - 1;
    if (count > 3) allowances[keeper] = count;
    else delete allowances[keeper];
  }
  const without = (ids) => ids.filter((id) => id !== VOTIVE_SPEAR);
  if (Array.isArray(s.gone)) {
    s.gone = without(s.gone);
    if (!s.gone.length) delete s.gone;
  }
  for (const actor of Object.values(s.actors || {})) {
    if (actor.gaveUp?.target === VOTIVE_SPEAR) delete actor.gaveUp;
    if (!Array.isArray(actor.rumours)) continue;
    actor.rumours = actor.rumours.filter((r) => r?.subject !== VOTIVE_SPEAR && r?.holder !== VOTIVE_SPEAR);
    if (!actor.rumours.length) delete actor.rumours;
  }
  for (const grievances of Object.values(s.motives?.grievances || {}))
    for (const g of grievances) if (g.item === VOTIVE_SPEAR) delete g.item;
  const w = s.wilderness;
  if (Array.isArray(w?.listenerItems)) w.listenerItems = without(w.listenerItems);
  for (const [depth, ids] of Object.entries(w?.finds || {}))
    if (Array.isArray(ids)) w.finds[depth] = without(ids);
  for (const trip of Object.values(w?.active || {})) {
    if (trip.lost === VOTIVE_SPEAR) {
      delete trip.lost;
      delete trip.rope;
    }
    for (const stop of trip.stops || [])
      if (stop.toll === VOTIVE_SPEAR) {
        delete stop.toll;
        delete stop.tollTag;
      }
  }
}
