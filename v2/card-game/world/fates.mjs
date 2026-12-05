import { entityActive, packPeople, packPlaces } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { humanAvatarIds } from "../human-cast.mjs";
import { levelTier } from "../level-tiers.mjs";

export const WELL_TRAVELLED = 6;
const seeded = (s, key, ids) =>
  ids
    .map((id) => [runHash(s, `${key}:${id}`), id])
    .sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]))[0]?.[1] ?? null;
const acquainted = (s, id, other) =>
  [[id, other], [other, id]].some(
    ([a, b]) => (s.actors[a].trust?.[b] ?? 0) > 0 || s.actors[a].talked?.includes(b),
  );

export function exileHome(s, id) {
  const a = s.actors[id], person = packPeople[id];
  if (new Set(a.visited).size >= WELL_TRAVELLED) return null;
  const strange = Object.keys(packPlaces).filter(
    (place) =>
      packPlaces[place].packId === person.packId &&
      place !== person.home &&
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
  if (form.exile && !Object.hasOwn(a, "exile")) a.exile = exileHome(s, id);
  const foe = form.mad && friendToFight(s, id);
  if (foe) a.want = { kind: "person", target: foe, since: s.turn, refusals: 0, step: { verb: "attack" } };
}

export const CURSES = ["blind", "death", "mute", "exile", "unbelieved", "mad"];
const CURSE_FORMS = {
  blind: { senses: ["blind"] },
  death: {},
  mute: { expression: "emoji" },
  exile: { exile: true },
  unbelieved: { unbelieved: true },
  mad: { mad: true },
};
const cursesFor = (id) =>
  humanAvatarIds.includes(id)
    ? CURSES.filter((fate) => !["exile", "mad", "mute"].includes(fate))
    : CURSES.filter((fate) => fate !== "exile" || packPeople[id]);
export const curseForm = (world, id) => {
  const curse = world?.actors?.[id]?.curse;
  return curse && Object.hasOwn(curse, "landed") ? CURSE_FORMS[curse.fate] : null;
};

function bereave(s, dead) {
  const mourners = Object.keys(s.actors).filter(
    (id) =>
      id !== dead && !s.actors[id].fate && !s.actors[id].curse &&
      (s.actors[id].trust?.[dead] ?? 0) > 0 && entityActive(s, id),
  );
  const most = Math.max(0, ...mourners.map((id) => s.actors[id].trust[dead]));
  const id = seeded(s, `bereaved:${dead}`, mourners.filter((other) => s.actors[other].trust[dead] === most));
  if (id) s.actors[id].curse = { fate: seeded(s, `curse:${dead}:${id}`, cursesFor(id)), by: dead, turn: s.turn };
  return id;
}

export function settleCurses(s, level) {
  for (const [id, a] of Object.entries(s.actors)) {
    const curse = a.curse;
    if (!curse || Object.hasOwn(curse, "landed") || a.fate || !((a.metTurn ?? -1) > curse.turn)) continue;
    curse.landed = s.turn;
    if (curse.fate === "death")
      a.doom ??= { by: curse.by, turn: curse.turn, tier: levelTier(level(s, id)).rank, want: true };
    else turnForm(s, id, a, CURSE_FORMS[curse.fate]);
  }
  for (const [id, a] of Object.entries(s.actors))
    if (a.fate?.turn === s.turn && !Object.hasOwn(a.fate, "mourner")) a.fate.mourner = bereave(s, id);
}
