// The scapegoat: a room knotted by rivalry turns on one resident and finds
// peace. When three or more residents in a room hold rival grievances
// against each other, the crowd lays the Exile curse on the resident it
// resents most, its rivalries with each other are repaired, and each of
// them trusts the victim one less. Residents only, once a game day, never
// at a sanctuary or in the wilderness.
import { controlledByHuman } from "../human-cast.mjs";
import { activeGrievances, resentment } from "../motives.mjs";
import { dormant, entityActive } from "../pack-registry.mjs";
import { loseSupport } from "./aftermath.mjs";
import { nameOf, sanctuaries } from "./catalog.mjs";
import { fateFits, isFateAvatar, layFate } from "./fate-cards.mjs";
import { seeded } from "./fates.mjs";
import { dayOf } from "./rumours.mjs";
import { sanctuaryFound } from "./wild-sanctuaries.mjs";
import { isWildernessMonster, isWildernessRoom } from "./wilderness.mjs";

export const KNOT_SIZE = 3;

const resident = (s, id) =>
  !controlledByHuman(s, id) &&
  !isFateAvatar(id) &&
  !isWildernessMonster(id) &&
  !s.actors[id].fate &&
  !dormant(s, id) &&
  entityActive(s, id);

const refuge = (s, room) =>
  sanctuaries.includes(room) || sanctuaryFound(s, room) || isWildernessRoom(room);

const listed = (ids) =>
  ids.length < 2 ? ids.join("") : `${ids.slice(0, -1).join(", ")} and ${ids.at(-1)}`;

// The residents of a room tied together by rival grievances they hold
// against each other.
export function rivalKnot(s, here) {
  const knot = new Set();
  for (const id of here)
    for (const g of activeGrievances(s, id))
      if (g.kind === "rival" && here.includes(g.other)) knot.add(id).add(g.other);
  return [...knot].sort();
}

export function turnOnScapegoat(s) {
  if (!s.motives) return [];
  if (s.motives.scapegoatTurn !== undefined && dayOf({ turn: s.motives.scapegoatTurn }) === dayOf(s))
    return [];
  const rooms = new Map();
  for (const id of Object.keys(s.actors).sort()) {
    const room = s.actors[id].place;
    if (!room || refuge(s, room) || !resident(s, id)) continue;
    if (!rooms.has(room)) rooms.set(room, []);
    rooms.get(room).push(id);
  }
  for (const [room, here] of [...rooms].sort(([a], [b]) => a.localeCompare(b))) {
    const crowd = rivalKnot(s, here);
    if (crowd.length < KNOT_SIZE) continue;
    const blame = (v) => crowd.reduce((n, c) => n + (c === v ? 0 : resentment(s, c, v)), 0);
    const accuser = (v) => {
      const most = Math.max(...crowd.map((c) => (c === v ? 0 : resentment(s, c, v))));
      return seeded(s, `scapegoat-accuser:${v}`, crowd.filter((c) => c !== v && resentment(s, c, v) === most));
    };
    const fits = here.filter((v) => blame(v) > 0 && fateFits(s, v, accuser(v), "exile"));
    if (!fits.length) continue;
    const worst = Math.max(...fits.map(blame));
    const victim = seeded(s, `scapegoat:${room}`, fits.filter((v) => blame(v) === worst));
    const by = accuser(victim);
    if (!layFate(s, victim, by, "exile")) continue;
    const others = crowd.filter((c) => c !== victim);
    for (const c of others) {
      for (const g of s.motives.grievances[c] || [])
        if (g.kind === "rival" && others.includes(g.other)) g.repaired = true;
      loseSupport(s, c, victim);
    }
    s.motives.scapegoatTurn = s.turn;
    return [{ room, victim, text: `${listed(others.map(nameOf))} turn on ${nameOf(victim)}.` }];
  }
  return [];
}
