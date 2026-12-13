import { authorityActive, dormant, packDefinitions, packThings } from "../pack-registry.mjs";
import { usedUp } from "../item-use.mjs";
import { runHash } from "../pack-rules.mjs";
import { rootHolder } from "./items.mjs";

export function seeded(s, key, ids) {
  let best = null, low;
  for (const id of ids) {
    const hash = runHash(s, `${key}:${id}`);
    if (best === null || hash < low || (hash === low && id.localeCompare(best) < 0)) [best, low] = [id, hash];
  }
  return best;
}

let offices;
export const OFFICES = () => (offices ??= Object.keys(packThings).filter((id) => packThings[id].office).sort());
export const officePlace = (item) => packThings[item].office;
export const inPlay = (s, item) => Boolean(s.items[item]) && !usedUp(s, item);
export const king = (s, id) => Boolean(s.actors[id]) && !s.actors[id].fate && authorityActive(s, id) && !dormant(s, id);
export const alive = (s, id) => Boolean(s.actors[id]) && !s.actors[id].fate;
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

const heirDraws = new WeakMap();
export function heirOf(s, id) {
  const ids = Object.keys(s.actors), seed = s.run?.seed;
  let draws = heirDraws.get(s.actors);
  if (!draws || draws.seed !== seed || draws.ids.length !== ids.length ||
    ids.some((actor, i) => actor !== draws.ids[i])) {
    draws = { seed, ids, sorted: [...ids].sort(), first: new Map() };
    heirDraws.set(s.actors, draws);
  }
  if (!draws.first.has(id))
    draws.first.set(id, seeded(s, `heir:${id}`, draws.sorted.filter((other) => other !== id)));
  let heir = draws.first.get(id);
  if (!heir || alive(s, heir)) return heir;
  const seen = new Set([id]);
  do {
    seen.add(heir);
    heir = seeded(s, `heir:${heir}`, draws.sorted.filter((other) => !seen.has(other)));
  } while (heir && !alive(s, heir));
  return heir;
}
export function claimant(s, line) {
  const head = line.find((id) => unburied(s, id));
  return head ? { id: head, hidden: false } : { id: heirOf(s, line.at(-1)), hidden: true };
}
export const claimants = (s, r) => r.rivals.map((line) => claimant(s, line).id);
const crowned = (s, item, id) => !rivalryOf(item) || claimants(s, rivalryOf(item)).includes(id);
export const officesOf = (s, id) =>
  OFFICES().filter((item) => inPlay(s, item) && rootHolder(s, item) === id && crowned(s, item, id));
export const heldCrown = (s, id, item) =>
  Boolean(id) && OFFICES().includes(item) && inPlay(s, item) && rootHolder(s, item) === id && crowned(s, item, id);
export function kingOf(s, r) {
  const id = inPlay(s, r.office) ? rootHolder(s, r.office) : null;
  return id && king(s, id) && claimants(s, r).includes(id) ? id : null;
}
export const officeOpen = (s, r) => inPlay(s, r.office) && !kingOf(s, r);
export const hiddenHeirs = (s) =>
  [...new Map(rivalries().flatMap((r) => r.rivals).map((line) => [line.at(-1), claimant(s, line)])
    .filter(([, c]) => c.hidden && c.id).map(([of, c]) => [of, c.id]))];
