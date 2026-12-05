import { dormant, entityActive, packPeople, packPlaces } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { levelTier } from "../level-tiers.mjs";

export const WELL_TRAVELLED = 6;
export const seeded = (s, key, ids) =>
  ids
    .map((id) => [runHash(s, `${key}:${id}`), id])
    .sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]))[0]?.[1] ?? null;
const acquainted = (s, id, other) =>
  [[id, other], [other, id]].some(
    ([a, b]) => (s.actors[a].trust?.[b] ?? 0) > 0 || s.actors[a].talked?.includes(b),
  );

export function exileHome(s, id) {
  const a = s.actors[id], packId = packPeople[id]?.packId ?? packPlaces[a.place]?.packId;
  if (new Set(a.visited).size >= WELL_TRAVELLED) return null;
  const strange = Object.keys(packPlaces).filter(
    (place) =>
      packPlaces[place].packId === packId &&
      place !== packPeople[id]?.home &&
      !a.visited.includes(place) &&
      entityActive(s, place) &&
      !Object.keys(s.actors).some(
        (other) =>
          other !== id &&
          (s.actors[other].place === place || packPeople[other]?.home === place) &&
          acquainted(s, id, other),
      ),
  );
  return seeded(s, `exile:${id}`, strange);
}

export function friendToFight(s, id) {
  const trust = s.actors[id].trust || {};
  const friends = Object.keys(trust).filter(
    (other) => trust[other] > 0 && s.actors[other] && !s.actors[other].fate && entityActive(s, other),
  );
  const most = Math.max(0, ...friends.map((other) => trust[other]));
  return seeded(s, `mad:${id}`, friends.filter((other) => trust[other] === most));
}

export function turnForm(s, id, a, form) {
  if (form.exile && !form.lastWalk && !Object.hasOwn(a, "exile")) a.exile = exileHome(s, id);
  const foe = form.mad && friendToFight(s, id);
  if (foe) a.want = { kind: "person", target: foe, since: s.turn, refusals: 0, step: { verb: "attack" } };
}

export const CURSES = ["blind", "death", "mute", "exile", "raving", "mad"];
export const canonicalFate = (id) => id === "unbelieved" ? "raving" : id;
const CURSE_FORMS = {
  blind: { senses: ["blind"] },
  death: {},
  mute: { expression: "movement" },
  exile: { exile: true },
  raving: { expression: "emoji", unbelieved: true },
  mad: { mad: true },
};
export const curseForm = (world, id) => {
  const curse = world?.actors?.[id]?.curse;
  return curse && Object.hasOwn(curse, "landed") ? CURSE_FORMS[canonicalFate(curse.fate)] : null;
};

function bereave(s, dead) {
  const mourners = Object.keys(s.actors).filter(
    (id) =>
      id !== dead && !s.actors[id].fate && !s.actors[id].curse &&
      (s.actors[id].trust?.[dead] ?? 0) > 0 && entityActive(s, id),
  );
  const most = Math.max(0, ...mourners.map((id) => s.actors[id].trust[dead]));
  const id = seeded(s, `bereaved:${dead}`, mourners.filter((other) => s.actors[other].trust[dead] === most));
  if (id) layCurse(s, id, dead);
  return id;
}

export function layCurse(s, id, by) {
  const a = s.actors[id];
  if (!a || id === by || a.fate || a.curse || dormant(s, id)) return false;
  a.curse = { fate: seeded(s, `curse:${by}:${id}`, CURSES), by, turn: s.turn };
  return true;
}

export function settleCurses(s, level) {
  for (const [id, a] of Object.entries(s.actors)) {
    const curse = a.curse;
    if (!curse || Object.hasOwn(curse, "landed") || a.fate || !((a.metTurn ?? -1) > curse.turn)) continue;
    curse.landed = s.turn;
    if (curse.fate === "death")
      a.doom ??= { by: curse.by, turn: curse.turn, tier: levelTier(level(s, id)).rank, want: true };
    else turnForm(s, id, a, CURSE_FORMS[canonicalFate(curse.fate)]);
  }
  for (const [id, a] of Object.entries(s.actors))
    if (a.fate?.turn === s.turn && !Object.hasOwn(a.fate, "mourner")) a.fate.mourner = bereave(s, id);
}
