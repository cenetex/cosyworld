import { entityActive, packPeople, packPlaces } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { heldFate } from "./fate-cards.mjs";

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
    (other) =>
      trust[other] > 0 && s.actors[other] && !s.actors[other].fate && entityActive(s, other) &&
      !heldFate(s, other, "death"),
  );
  const most = Math.max(0, ...friends.map((other) => trust[other]));
  return seeded(s, `mad:${id}`, friends.filter((other) => trust[other] === most));
}

export const madWant = (w) => w?.kind === "person" && w.step?.verb === "attack";
export const aimMad = (s, id, a) => {
  const foe = friendToFight(s, id);
  if (foe) a.want = { kind: "person", target: foe, since: s.turn, refusals: 0, step: { verb: "attack" } };
  return foe;
};

export function turnForm(s, id, a, form) {
  if (form.exile && !form.lastWalk && !Object.hasOwn(a, "exile")) a.exile = exileHome(s, id);
  if (form.mad) aimMad(s, id, a);
}

export const CURSES = ["blind", "death", "mute", "exile", "raving", "mad"];
export const canonicalFate = (id) => id === "unbelieved" ? "raving" : id;
export const CURSE_FORMS = {
  blind: { senses: ["blind"] },
  death: {},
  mute: { expression: "movement" },
  exile: { exile: true },
  raving: { expression: "emoji", unbelieved: true },
  mad: { mad: true },
};
export const curseForm = (world, id) => {
  const curses = Object.keys(world?.actors?.[id]?.curses ?? {});
  return curses.length ? Object.assign({}, ...curses.map((fate) => CURSE_FORMS[canonicalFate(fate)])) : null;
};
