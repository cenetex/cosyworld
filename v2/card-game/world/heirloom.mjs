import { becameOf, entityActive, packDefinitions, packPeople, packThings, transports } from "../pack-registry.mjs";
import { bringBack, gone, usedUp, useUp } from "../item-use.mjs";
import { homeOf } from "../resident-home.mjs";
import { seeded } from "./fates.mjs";
import { itemPlace, rootHolder } from "./items.mjs";

export const heirloomData = { override: null };
let source, table;
export function heirloomTable() {
  const from = heirloomData.override ?? packDefinitions;
  if (source !== from)
    table = heirloomData.override ?? {
      heirs: packDefinitions.flatMap((pack) =>
        Object.entries(pack.avatars ?? {}).filter(([, a]) => a.heirloom).map(([heir, a]) => ({
          heir,
          pieces: a.heirloom,
          members: Object.values(pack.factions ?? {}).filter((f) => f.members.includes(heir))
            .flatMap((f) => f.members.filter((m) => m !== heir && m !== f.guard)).concat(a.heirloomKin ?? []),
        }))),
      ships: Object.values(transports).map((t) => t.place),
      scatter: Object.fromEntries(packDefinitions.flatMap((pack) =>
        Object.entries(pack.items ?? {}).filter(([, i]) => i.scattersAboard).map(([id]) => [
          id,
          Object.keys(pack.places).filter((p) => !Object.values(transports).some((t) => t.place === p)).sort(),
        ]))),
    };
  source = from;
  return table;
}

const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const inPlay = (s, item) => Boolean(s.items[item]) && !usedUp(s, item);
const alive = (s, id) => Boolean(s.actors[id]) && !s.actors[id].fate;
const his = (s, heir, item) => {
  const home = homeOf(heir, s);
  return home ? itemPlace(s, item) === home : rootHolder(s, item) === heir;
};
const strung = (s, heir, item) => Object.entries(packThings).some(([id, t]) =>
  t.locked?.consumes?.includes(item) && !t.home && !t.locked.tool && inPlay(s, id) && rootHolder(s, id) === heir);
export const claimsHeirloom = (s, id, item) =>
  heirloomTable().heirs.some((h) => becameOf(s, h.heir) === id && h.pieces.includes(item));
const want = (s, target, step) => ({ kind: "item", target, since: s.turn, refusals: 0, ...(step && { step }) });

export function heirloomWant(s, id) {
  if (!alive(s, id)) return null;
  for (const h of heirloomTable().heirs) {
    const heir = becameOf(s, h.heir);
    if (!alive(s, heir) || (heir !== id && !h.members.some((m) => becameOf(s, m) === id))) continue;
    const missing = h.pieces.filter((item) => strung(s, heir, item) ? false : inPlay(s, item)
      ? !his(s, heir, item)
      : s.items[item] && packThings[item]?.locked?.tool && !gone(s, item));
    if (heir === id) {
      const home = homeOf(heir, s);
      if (missing.length) return { ...want(s, missing[0], home && { verb: "bring", at: home }), ...(home && { story: true }) };
    } else {
      const piece = missing.find((item) => rootHolder(s, item) !== heir);
      if (piece) return want(s, piece, { verb: "give", to: heir });
    }
  }
  return null;
}

export function scatterAboard(s, nameOf, log) {
  const { ships, scatter } = heirloomTable();
  for (const [item, places] of Object.entries(scatter)) {
    if (!inPlay(s, item)) continue;
    const ship = itemPlace(s, item);
    if (!ships.includes(ship)) continue;
    const to = seeded(s, `scatter:${item}:${s.turn}`, places.filter((p) => entityActive(s, p)));
    if (!to) continue;
    const [first, ...rest] = packPeople[packThings[item]?.locked?.by] && !packThings[item].home && !packThings[item].locked.tool ? packThings[item].locked.consumes : [item];
    if (first !== item) {
      useUp(s, item, packThings[item].holder);
      bringBack(s, first, ship);
    }
    s.items[first].holder = to;
    s.items[first].history = [...(s.items[first].history ?? []), `Turn ${s.turn}: The sea took it to ${nameOf(to)}.`].slice(-12);
    log(`The sea takes ${the(nameOf(item))}.${rest.map((id) => ` ${capital(the(nameOf(id)))} is lost.`).join("")}`, ship);
  }
}
