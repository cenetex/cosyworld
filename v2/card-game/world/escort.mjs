import { controlledByHuman } from "../human-cast.mjs";
import { becameOf, entityActive } from "../pack-registry.mjs";
import { keepsHome, needsEscort, wanders } from "../resident-home.mjs";
import {
  CONTENT_TURNS,
  MAX_HELD,
  heldOf,
  newWant,
  releaseQuest,
  sameQuest,
  setWant,
  settleCrowns,
  slotsUsed,
  travels,
  wantOf,
  wantless,
} from "../want.mjs";
import { rootHolder } from "./items.mjs";
import { claimants, rivalries } from "./office-authority.mjs";
import { planningReadsFor } from "./legal-actions.mjs";
import { routeBetween as routeIn } from "./routing.mjs";

const errandOf = (s, id) => {
  const w = wantOf(s, id);
  return w?.kind === "item" &&
    w.step?.verb === "give" &&
    rootHolder(s, w.target) === id &&
    entityActive(s, w.step.to)
    ? w
    : null;
};
const needsOne = (s, id) =>
  needsEscort(id) && entityActive(s, id) && !s.actors[id].fate && !s.actors[id].doom;
const routeBetween = (s, from, to, actor) => routeIn(s, from, to, actor, planningReadsFor(s));
const houseOf = (s, r) => r.members.map((m) => becameOf(s, m));
const walker = (s, id) => (travels(id, s) || wanders(s, id)) && !keepsHome(s, id);

export function escortWant(s, id) {
  const a = s.actors[id];
  if (!a || !entityActive(s, id) || a.fate || controlledByHuman(s, id) || wantless(id) || !walker(s, id) || needsEscort(id)) return null;
  for (const r of rivalries()) {
    const house = houseOf(s, r);
    if (!house.includes(id) || becameOf(s, r.guard) === id || claimants(s, r).includes(id)) continue;
    for (const courier of house) {
      const w = courier === id ? null : errandOf(s, courier);
      if (!w || w.target !== r.office || !needsOne(s, courier)) continue;
      const at = s.actors[courier].place;
      const dest = s.actors[w.step.to]?.place;
      if (!dest || dest === at || !entityActive(s, dest) || !routeBetween(s, at, dest, courier)) continue;
      if (at !== a.place && !routeBetween(s, a.place, at, id)) continue;
      if (a.gaveUp?.target === courier && s.turn - a.gaveUp.turn < CONTENT_TURNS) continue;
      return { ...newWant("person", courier, s.turn), step: { verb: "bring", to: w.step.to } };
    }
  }
  return null;
}

const isEscort = (s, id, w) =>
  w?.kind === "person" &&
  w.step?.verb === "bring" &&
  typeof w.step.to === "string" &&
  rivalries().some((r) => {
    const house = houseOf(s, r);
    return house.includes(id) && house.includes(w.target) && claimants(s, r).includes(w.step.to);
  });

export function settleEscorts(s) {
  const ids = [...new Set(rivalries().flatMap((r) => houseOf(s, r)))].sort();
  for (const id of ids) {
    const a = s.actors[id];
    if (!a) continue;
    const want = escortWant(s, id);
    for (const held of heldOf(a).filter((w) => isEscort(s, id, w)))
      if (!want || !sameQuest(held, want)) {
        releaseQuest(a, held);
        if (!a.want) a.content = true;
      }
    if (want && !a.want && slotsUsed(a) < MAX_HELD) setWant(a, want);
  }
}

export function bringLeg(s, actor) {
  const w = wantOf(s, actor);
  if (w?.kind !== "person" || w.step?.verb !== "bring" || !w.step.to || !entityActive(s, w.target)) return null;
  const dest = s.actors[w.step.to]?.place;
  const here = s.actors[actor].place;
  const at = s.actors[w.target]?.place;
  if (!dest || !at || dest === at || !entityActive(s, dest) || !walker(s, actor)) return null;
  if (at !== here) return { place: at, courier: null };
  const next = routeBetween(s, here, dest, actor)?.[1];
  return next ? { place: next, courier: w.target } : null;
}

export function settleHouses(s) {
  settleCrowns(s);
  settleEscorts(s);
}
